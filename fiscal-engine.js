(function (root, factory) {
  const isNode = typeof module === "object" && module.exports;
  const api = factory(isNode ? require("./fiscal-data.js") : root.FiscalData);
  if (isNode) module.exports = api;
  else root.FiscalEngine = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function (FiscalData) {
  "use strict";

  const SCALE_DIGITS = 12;
  const SCALE = 10n ** BigInt(SCALE_DIGITS);
  const MONEY_TOLERANCE = "0.01";
  const ROUNDING_LIMIT = "0.05";

  function pow10(value) { return 10n ** BigInt(value); }

  class Decimal {
    constructor(units) { this.units = units; }
    static from(value) {
      if (value instanceof Decimal) return value;
      // Numeros JS viram texto com 12 casas para evitar notacao exponencial (1e-7).
      let text = value === null || value === undefined || value === "" ? "0"
        : typeof value === "number" ? (Number.isFinite(value) ? value.toFixed(SCALE_DIGITS) : "0")
        : String(value).trim();
      if (text.includes(",")) text = text.replace(/\./g, "").replace(",", ".");
      const match = text.match(/^(-?)(\d+)(?:\.(\d+))?$/);
      if (!match) return new Decimal(0n);
      const fraction = (match[3] || "").slice(0, SCALE_DIGITS).padEnd(SCALE_DIGITS, "0");
      const units = BigInt(match[2]) * SCALE + BigInt(fraction || "0");
      return new Decimal(match[1] ? -units : units);
    }
    add(value) { return new Decimal(this.units + Decimal.from(value).units); }
    sub(value) { return new Decimal(this.units - Decimal.from(value).units); }
    mul(value) { return new Decimal(divRound(this.units * Decimal.from(value).units, SCALE)); }
    div(value) {
      const divisor = Decimal.from(value).units;
      return divisor === 0n ? new Decimal(0n) : new Decimal(divRound(this.units * SCALE, divisor));
    }
    abs() { return new Decimal(this.units < 0n ? -this.units : this.units); }
    round(digits) {
      const factor = pow10(SCALE_DIGITS - digits);
      return new Decimal(divRound(this.units, factor) * factor);
    }
    compare(value) { const other = Decimal.from(value).units; return this.units < other ? -1 : this.units > other ? 1 : 0; }
    isZero() { return this.units === 0n; }
    toNumber() { return Number(this.units) / Number(SCALE); }
    toString(digits) {
      const rounded = digits === undefined ? this : this.round(digits);
      const negative = rounded.units < 0n;
      const absolute = negative ? -rounded.units : rounded.units;
      const integer = absolute / SCALE;
      let fraction = (absolute % SCALE).toString().padStart(SCALE_DIGITS, "0");
      fraction = digits === undefined ? fraction.replace(/0+$/, "") : fraction.slice(0, digits);
      return `${negative ? "-" : ""}${integer}${fraction ? `.${fraction}` : ""}`;
    }
  }

  // Vigencia do codigo especial "SEM CBENEF" (SP) vem de data/cbenef-sp.js.
  const SEM_CBENEF_FILTER = { tipo: "codigo-especial", codigo: "SEM CBENEF" };

  function semCbenefDeactivationDate() {
    const record = FiscalData.tabela("cbenef-sp").registros.find((entry) => entry.tipo === SEM_CBENEF_FILTER.tipo && entry.codigo === SEM_CBENEF_FILTER.codigo);
    if (!record || !record.vigenciaFim) return null;
    const next = new Date(`${record.vigenciaFim}T00:00:00-03:00`);
    next.setUTCDate(next.getUTCDate() + 1);
    return next;
  }

  const SP_CBENEF_DEACTIVATION_DATE = semCbenefDeactivationDate();

  function parseFiscalDate(value) {
    const text = String(value === null || value === undefined ? "" : value).trim();
    if (!text || text === "-") return null;

    // Exige data ISO no inicio (dhEmi e dEmi seguem esse formato) e valida o
    // calendario antes de converter: o V8 aceita 2026-02-30 e rola para marco,
    // o que daria vigencia silenciosamente errada e variaria entre motores.
    const parts = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!parts) return null;
    const year = Number(parts[1]);
    const month = Number(parts[2]);
    const day = Number(parts[3]);
    const probe = new Date(Date.UTC(year, month - 1, day));
    if (probe.getUTCFullYear() !== year || probe.getUTCMonth() !== month - 1 || probe.getUTCDate() !== day) return null;

    const normalized = text.length === 10 ? `${text}T00:00:00-03:00` : text;
    const parsed = new Date(normalized);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  // Desativado = existe data de emissao valida e o codigo nao esta vigente nela.
  // A comparacao usa a data civil escrita no documento (o fuso do emitente nao
  // desloca a fronteira).
  function isSemCbenefDeactivatedAt(issuedAt) {
    if (!(issuedAt instanceof Date) && !parseFiscalDate(issuedAt)) return false;
    const result = FiscalData.vigente("cbenef-sp", { data: issuedAt, ...SEM_CBENEF_FILTER });
    return result.verificado && result.registro === null;
  }

  function divRound(numerator, denominator) {
    if (denominator === 0n) return 0n;
    const negative = (numerator < 0n) !== (denominator < 0n);
    const a = numerator < 0n ? -numerator : numerator;
    const b = denominator < 0n ? -denominator : denominator;
    const quotient = a / b;
    const rounded = a % b * 2n >= b ? quotient + 1n : quotient;
    return negative ? -rounded : rounded;
  }

  const D = Decimal.from;
  const percentFactor = (rate) => D(rate).div(100);
  const output = (value, digits) => ({ raw: D(value).toString(digits), value: D(value).toNumber() });

  function compareFiscalValues(xmlValue, calculatedValue, config) {
    const tolerance = D(config && config.tolerance || MONEY_TOLERANCE);
    const roundingLimit = D(config && config.roundingLimit || ROUNDING_LIMIT);
    const difference = D(calculatedValue).sub(xmlValue);
    const absolute = difference.abs();
    const classification = absolute.compare(tolerance) <= 0 ? "exact" : absolute.compare(roundingLimit) <= 0 ? "rounding" : "divergent";
    return { xml: output(xmlValue), calculated: output(calculatedValue), difference: output(difference), absoluteDifference: output(absolute), classification };
  }

  // Componentes candidatos da base, por tributo. `standard` indica a inclusao
  // mais comum e so serve para desempatar candidatos com a mesma diferenca.
  // Nao e regra fiscal: a evidencia vem sempre do valor informado no XML.
  const componentDefinitions = [
    { key: "discount", label: "Desconto", sign: -1, optional: true, standard: true },
    { key: "freight", label: "Frete", sign: 1, optional: true, standard: true },
    { key: "insurance", label: "Seguro", sign: 1, optional: true, standard: true },
    { key: "other", label: "Outras despesas", sign: 1, optional: true, standard: true },
    { key: "ipi", label: "IPI", sign: 1, optional: true, standard: false },
  ];

  const BASE_COMPONENTS = {
    ICMS: componentDefinitions,
    IPI: componentDefinitions.filter((entry) => entry.key !== "ipi"),
    PIS: [
      { key: "discount", label: "Desconto", sign: -1, optional: true, standard: true },
      { key: "freight", label: "Frete", sign: 1, optional: true, standard: false },
      { key: "insurance", label: "Seguro", sign: 1, optional: true, standard: false },
      { key: "other", label: "Outras despesas", sign: 1, optional: true, standard: false },
      { key: "ipi", label: "IPI", sign: 1, optional: true, standard: false },
      { key: "icms", label: "ICMS", sign: -1, optional: true, standard: false },
    ],
  };
  BASE_COMPONENTS.COFINS = BASE_COMPONENTS.PIS;

  function compositionCandidates(values, definitions) {
    const active = (definitions || componentDefinitions).filter((entry) => !D(values[entry.key]).isZero());
    const candidates = [];
    for (let mask = 0; mask < (1 << active.length); mask += 1) {
      let total = D(values.product);
      const components = [{ key: "product", label: "Mercadoria", sign: 1, included: true, amount: output(values.product) }];
      active.forEach((entry, index) => {
        const included = Boolean(mask & (1 << index));
        if (included) total = entry.sign > 0 ? total.add(values[entry.key]) : total.sub(values[entry.key]);
        components.push({ ...entry, included, amount: output(values[entry.key]) });
      });
      const standardMatches = active.reduce((score, entry, index) => score + (Boolean(mask & (1 << index)) === entry.standard ? 1 : 0), 0);
      candidates.push({ total, components, standardMatches });
    }
    return candidates;
  }

  function confidenceFor(comparison, candidateCount) {
    if (comparison.classification === "exact") return candidateCount === 1 ? "high" : "medium";
    if (comparison.classification === "rounding") return "medium";
    return "low";
  }

  function chooseComposition(values, target, transform, definitions) {
    const ranked = compositionCandidates(values, definitions).map((candidate) => {
      const transformed = transform ? transform(candidate.total) : candidate.total;
      const comparison = compareFiscalValues(target, transformed);
      return { ...candidate, transformed, comparison };
    }).sort((a, b) => a.comparison.absoluteDifference.value - b.comparison.absoluteDifference.value || b.standardMatches - a.standardMatches);
    const best = ranked[0];
    const tied = ranked.filter((entry) => entry.comparison.absoluteDifference.raw === best.comparison.absoluteDifference.raw).length;
    return {
      components: best.components.filter((entry) => entry.included),
      excludedComponents: best.components.filter((entry) => entry.included === false),
      calculated: output(best.total),
      transformed: output(best.transformed),
      xml: output(target),
      difference: best.comparison.difference,
      comparison: best.comparison,
      confidence: confidenceFor(best.comparison, tied),
      alternativesWithSameDifference: tied,
    };
  }

  // Evidencia da composicao da base de um tributo num item.
  // input: { tax: "ICMS"|"IPI"|"PIS"|"COFINS", values: { product, discount,
  //   freight, insurance, other, ipi, icms }, base (vBC informado), reduction (%) }
  // Retorna a combinacao de componentes que reproduz a base informada, a
  // formula em texto, os componentes presentes mas excluidos e a confianca.
  function analyzeBaseComposition(input) {
    const definitions = BASE_COMPONENTS[input.tax] || componentDefinitions;
    const reduction = D(input.reduction || 0);
    const factor = D(1).sub(percentFactor(reduction));
    const transform = reduction.isZero() ? null : (total) => total.mul(factor).round(2);
    const result = chooseComposition(input.values, input.base || 0, transform, definitions);
    const formula = result.components.map((entry, index) => `${index === 0 ? "" : entry.sign < 0 ? " - " : " + "}${entry.label}`).join("");
    return {
      tax: input.tax,
      formula: reduction.isZero() ? formula : `(${formula}) x (1 - ${reduction.toString()}%)`,
      included: result.components.map((entry) => entry.key),
      excluded: result.excludedComponents.map((entry) => entry.key),
      excludedLabels: result.excludedComponents.map((entry) => entry.label),
      reduction: reduction.toString(),
      classification: result.comparison.classification,
      confidence: result.confidence,
      ambiguous: result.alternativesWithSameDifference > 1,
      calculated: result.transformed,
      xml: result.xml,
      difference: result.comparison.difference,
    };
  }

  function analyzeIcmsBaseComposition(item) {
    return chooseComposition(item, item.icmsBase || 0);
  }

  function calculateOwnIcms(item, composition) {
    const base = item.icmsBase !== undefined && item.icmsBase !== "" ? item.icmsBase : composition ? composition.calculated.raw : 0;
    const calculated = D(base).mul(percentFactor(item.icmsRate || 0)).round(2);
    return { base: output(base), rate: output(item.icmsRate || 0, 6), calculated: output(calculated), xml: output(item.icmsValue || 0), comparison: compareFiscalValues(item.icmsValue || 0, calculated) };
  }

  function inferMva(params) {
    const base = D(params.baseBeforeMva);
    const reductionFactor = D(1).sub(percentFactor(params.reduction || 0));
    if (base.compare(0) <= 0 || reductionFactor.compare(0) <= 0) return null;
    const beforeReduction = D(params.stBase).div(reductionFactor);
    const value = beforeReduction.div(base).sub(1).mul(100);
    return { ...output(value, 6), source: "inferred" };
  }

  function calculateMvaAdjusted(params) {
    if (params.originalMva === undefined || params.interstateRate === undefined || params.internalRate === undefined) return null;
    const denominator = D(1).sub(percentFactor(params.internalRate));
    if (denominator.compare(0) <= 0) return null;
    const adjusted = D(1).add(percentFactor(params.originalMva)).mul(D(1).sub(percentFactor(params.interstateRate))).div(denominator).sub(1).mul(100);
    return { ...output(adjusted, 6), source: "calculated-adjusted" };
  }

  function analyzeIcmsStBaseComposition(item, mva) {
    const reductionFactor = D(1).sub(percentFactor(item.stReduction || 0));
    const transform = mva ? (base) => base.mul(D(1).add(percentFactor(mva.raw))).mul(reductionFactor).round(2) : null;
    return chooseComposition(item, item.stBase || 0, transform);
  }

  function reverseCalculateOwnIcmsFromSt(params) {
    const implicit = D(params.stBase).mul(percentFactor(params.stRate)).round(2).sub(params.stValue).round(2);
    return { implicit: output(implicit), xmlComparison: compareFiscalValues(params.ownXml || 0, implicit), calculatedComparison: compareFiscalValues(params.ownCalculated || 0, implicit) };
  }

  // Modalidades de modBCST (NF-e). Apenas a 4 (MVA) permite reconstruir a base
  // ST a partir da operacao; nas demais a base e declarada (pauta, preco
  // tabelado, listas, valor da operacao) e so a aritmetica do imposto e conferida.
  const ST_MODES = {
    "0": "Preco tabelado ou maximo sugerido",
    "1": "Lista negativa",
    "2": "Lista positiva",
    "3": "Lista neutra",
    "4": "Margem de Valor Agregado",
    "5": "Pauta",
    "6": "Valor da operacao",
  };
  const MVA_MODE = "4";

  function stModeInfo(mode) {
    const code = mode === undefined || mode === null ? "" : String(mode).trim();
    if (code === "") return { code: "", label: "Modalidade nao informada", usesMva: null, known: false };
    if (!Object.prototype.hasOwnProperty.call(ST_MODES, code)) return { code, label: "Modalidade desconhecida", usesMva: null, known: false };
    return { code, label: ST_MODES[code], usesMva: code === MVA_MODE, known: true };
  }

  function isFilled(value) {
    return value !== undefined && value !== null && String(value).trim() !== "";
  }

  // Classificacao de uma etapa: exact | rounding | divergent | hypothesis | not-checked
  function stepFromComparison(comparison) {
    return { status: comparison.classification, comparison, reason: "" };
  }

  // Status geral: divergencia material prevalece; depois nao conferido;
  // depois arredondamento; depois hipotese (MVA inferida); senao sucesso.
  function overallStatus(steps, stComposition) {
    const list = steps.filter(Boolean);
    if (list.some((step) => step.status === "divergent")) {
      const baseDivergent = steps[0] && steps[0].status === "divergent";
      const valueOk = steps[1] && steps[1].status !== "divergent";
      return baseDivergent && valueOk && stComposition && stComposition.confidence === "low" ? "unidentified-base" : "divergent";
    }
    if (list.some((step) => step.status === "not-checked")) return "not-checked";
    if (list.some((step) => step.status === "rounding")) return "rounding";
    if (list.some((step) => step.status === "hypothesis")) return "hypothesis";
    return "success";
  }

  function calculateIcmsSt(item, config) {
    const mode = stModeInfo(item.stMode);
    const ownComposition = analyzeIcmsBaseComposition(item);
    const ownIcms = calculateOwnIcms(item, ownComposition);
    const sources = { stBase: "xml", stRate: "xml", ownDeduction: item.hasOwnIcmsValue ? "xml" : "calculated", mva: "none" };
    // Modalidade informada e diferente de MVA: nao reconstruir a base.
    const mvaApplies = mode.usesMva !== false;
    let mva = null;
    let stComposition;
    let mvaHypothesis = false;
    if (mvaApplies && item.hasMva) {
      mva = { ...output(item.mva, 6), source: "xml" };
      sources.mva = "xml";
      stComposition = analyzeIcmsStBaseComposition(item, mva);
    } else if (mvaApplies) {
      const baseCandidate = ownComposition.comparison.classification !== "divergent" ? ownComposition.calculated.raw : chooseComposition(item, item.product).calculated.raw;
      mva = inferMva({ baseBeforeMva: baseCandidate, stBase: item.stBase, reduction: item.stReduction });
      if (mva) { mvaHypothesis = true; sources.mva = "inferred-from-declared-base"; }
      stComposition = analyzeIcmsStBaseComposition(item, mva);
    } else {
      stComposition = chooseComposition(item, item.product);
    }

    const baseBeforeMva = D(stComposition.calculated.raw);
    const baseAfterMva = mva ? baseBeforeMva.mul(D(1).add(percentFactor(mva.raw))) : baseBeforeMva;
    const stBaseCalculated = mvaApplies
      ? baseAfterMva.mul(D(1).sub(percentFactor(item.stReduction || 0))).round(2)
      : D(item.stBase || 0).round(2);
    const presumed = D(item.stBase || stBaseCalculated).mul(percentFactor(item.stRate || 0)).round(2);
    const ownDeduction = item.hasOwnIcmsValue ? D(item.icmsValue) : D(ownIcms.calculated.raw);
    const stCalculated = presumed.sub(ownDeduction).round(2);
    const baseComparison = compareFiscalValues(item.stBase || 0, stBaseCalculated, config);
    const valueComparison = compareFiscalValues(item.stValue || 0, stCalculated, config);

    // Etapa 1: base ST
    let baseStep;
    if (!isFilled(item.stBase)) baseStep = { status: "not-checked", comparison: null, reason: "vBCST ausente no XML" };
    else if (!mvaApplies) baseStep = { status: "declared", comparison: null, reason: `Base declarada na modalidade ${mode.code} (${mode.label}); reconstrucao por MVA nao se aplica` };
    else if (!mva) baseStep = { status: "not-checked", comparison: null, reason: "MVA ausente e nao foi possivel estima-la a partir da operacao" };
    else if (mvaHypothesis) baseStep = { status: "hypothesis", comparison: baseComparison, reason: "MVA inferida a partir da propria vBCST informada; a coincidencia da base e matematica, nao uma conferencia" };
    else baseStep = stepFromComparison(baseComparison);

    // Etapa 2: imposto ST sobre a base declarada
    let valueStep;
    if (!isFilled(item.stBase) || !isFilled(item.stRate)) valueStep = { status: "not-checked", comparison: null, reason: `${!isFilled(item.stBase) ? "vBCST" : "pICMSST"} ausente no XML` };
    else valueStep = stepFromComparison(valueComparison);

    const baseForStatus = baseStep.status === "declared" ? null : baseStep;
    const status = overallStatus([baseForStatus, valueStep], stComposition);
    const reverse = reverseCalculateOwnIcmsFromSt({ stBase: item.stBase, stRate: item.stRate, stValue: item.stValue, ownXml: item.icmsValue, ownCalculated: ownIcms.calculated.raw });
    const result = {
      xmlValues: item,
      mode,
      mvaApplies,
      mvaHypothesis,
      sources,
      ownBaseComposition: ownComposition,
      stBaseComposition: stComposition,
      ownIcms,
      mva,
      calculatedValues: { baseBeforeMva: output(baseBeforeMva), baseAfterMva: output(baseAfterMva), stBase: output(stBaseCalculated), presumedIcms: output(presumed), ownDeduction: output(ownDeduction), stValue: output(stCalculated) },
      differences: { stBase: baseComparison, stValue: valueComparison },
      steps: { base: baseStep, value: valueStep },
      reverse,
      adjustedMva: calculateMvaAdjusted(item.adjustedMvaParams || {}),
      status,
    };
    result.explanation = generateIcmsStExplanation(result);
    return result;
  }

  function generateIcmsStExplanation(result) {
    const included = result.ownBaseComposition.components.map((entry) => entry.label).join(", ");
    const parts = [];
    if (!result.mvaApplies) {
      parts.push(`Modalidade ${result.mode.code} (${result.mode.label}): a base ST foi usada como declarada no XML e apenas a aritmetica do imposto foi conferida.`);
    } else {
      if (!result.mode.known) parts.push(`${result.mode.label}; a reconstrucao por MVA foi tentada como na modalidade 4.`);
      parts.push(`A composicao mais provavel da base propria utiliza: ${included}.`);
      if (!result.mva) parts.push("Nao havia MVA suficiente para esta reconstrucao.");
      else if (result.mva.source === "xml") parts.push(`A MVA informada no XML foi ${result.mva.raw}%.`);
      else parts.push(`A MVA de ${result.mva.raw}% e uma hipotese: foi inferida a partir da propria base ST informada, entao a base nao foi conferida de forma independente.`);
    }
    parts.push(result.xmlValues.hasOwnIcmsValue ? "Foi deduzido prioritariamente o ICMS proprio informado no XML." : "Na ausencia de vICMS, foi deduzido o ICMS proprio reconstruido.");
    const outcome = {
      success: "reproduz os valores do XML",
      hypothesis: "reproduz o imposto, mas a base depende de MVA inferida",
      rounding: "apresenta pequena diferenca compativel com arredondamento",
      "not-checked": "nao pode ser conferido integralmente por falta de dados",
    }[result.status] || "nao reproduz integralmente os valores do XML";
    parts.push(`O resultado ${outcome}.`);
    return parts.join(" ");
  }

  // ---------------------------------------------------------------------
  // Conferencia de totais (Melhoria 02). Cada conferencia tem tres estados:
  // ok | divergent | not-checked (com motivo). `ok` e mantido por compatibilidade.
  // ---------------------------------------------------------------------
  function totalCheck(label, actual, expected, extra) {
    if (expected === null || expected === undefined) {
      return { label, actual: D(actual || 0).toNumber(), expected: null, diff: null, status: "not-checked", ok: false, reason: (extra && extra.reason) || "Dados insuficientes", rule: extra && extra.rule };
    }
    const diff = D(actual || 0).sub(expected).round(2);
    const ok = diff.abs().compare(MONEY_TOLERANCE) <= 0;
    return { label, actual: D(actual || 0).toNumber(), expected: D(expected).round(2).toNumber(), diff: diff.toNumber(), status: ok ? "ok" : "divergent", ok, reason: (extra && extra.reason) || "", rule: extra && extra.rule };
  }

  // Regra W07-10: vProd total = soma de vProd dos itens com indTot = 1.
  function checkProductTotal(declared, items) {
    const invalid = items.filter((item) => !["0", "1"].includes(String(item.indTot === undefined || item.indTot === null ? "" : item.indTot).trim()));
    if (invalid.length) {
      const list = invalid.map((item) => item.index).join(", ");
      return totalCheck("vProd", declared, null, { rule: "W07-10", reason: `indTot ausente ou invalido no(s) item(ns) ${list}; nao e possivel saber quais compoem o total` });
    }
    const expected = items.filter((item) => String(item.indTot).trim() === "1").reduce((total, item) => total.add(item.vProd || 0), D(0));
    const excluded = items.filter((item) => String(item.indTot).trim() === "0").length;
    return totalCheck("vProd", declared, expected, { rule: "W07-10", reason: excluded ? `${excluded} item(ns) com indTot=0 fora da soma` : "" });
  }

  // NFS-e: so confere o que o leiaute permite comprovar.
  // input: { layout, services, discounts, net, hasNet, retentions, issBase, issRate, hasIssRate, iss, hasIss }
  function checkNfseTotals(input) {
    const checks = [];
    if (!input.hasNet) checks.push(totalCheck("Valor liquido NFS-e", 0, null, { reason: "Valor liquido nao informado no XML" }));
    else if (D(input.retentions || 0).compare(0) > 0) checks.push(totalCheck("Valor liquido NFS-e", input.net, null, { reason: "Ha retencoes declaradas; a composicao do liquido varia por leiaute e nao foi comprovada para este documento" }));
    else checks.push(totalCheck("Valor liquido NFS-e", input.net, D(input.services || 0).sub(input.discounts || 0)));

    if (!input.hasIss) {
      // sem ISS declarado nao ha o que conferir
    } else if (input.layout !== "nacional") {
      checks.push(totalCheck("ISS calculado", input.iss, null, { reason: "Formula do ISS nao comprovada para este leiaute municipal (a aliquota pode vir como fracao ou percentual)" }));
    } else if (!input.hasIssRate) {
      checks.push(totalCheck("ISS calculado", input.iss, null, { reason: "Aliquota do ISS (pAliqAplic) nao informada" }));
    } else {
      checks.push(totalCheck("ISS calculado", input.iss, D(input.issBase || 0).mul(percentFactor(input.issRate)).round(2), { rule: "NFS-e Nacional: vISSQN = vBC x pAliqAplic" }));
    }
    return checks;
  }

  return { Decimal, BASE_COMPONENTS, analyzeBaseComposition, ST_MODES, stModeInfo, totalCheck, checkProductTotal, checkNfseTotals, compareFiscalValues, analyzeIcmsBaseComposition, calculateOwnIcms, analyzeIcmsStBaseComposition, calculateIcmsSt, calculateMvaAdjusted, inferMva, reverseCalculateOwnIcmsFromSt, generateIcmsStExplanation, parseFiscalDate, isSemCbenefDeactivatedAt, SP_CBENEF_DEACTIVATION_DATE };
});
