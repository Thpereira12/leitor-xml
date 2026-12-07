/**
 * Motor de leitura e conferencia do IBS, da CBS e do Imposto Seletivo.
 *
 * Base normativa: NT 2025.002-RTC v1.51 (NF-e / NFC-e), grupos UB (item),
 * VB (vItem) e W03 (totais), e NT SE/CGNFS-e n. 005 para a NFS-e nacional.
 *
 * O modulo nao le XML: recebe valores ja extraidos (como texto, para preservar
 * a precisao informada) e devolve memoria de calculo, conferencias e ocorrencias.
 */
(function (root, factory) {
  const fiscal = typeof module === "object" && module.exports ? require("./fiscal-engine.js") : root.FiscalEngine;
  const api = factory(fiscal);
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.IbsCbsEngine = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function (FiscalEngine) {
  "use strict";

  const Decimal = FiscalEngine.Decimal;
  const MONEY_TOLERANCE = "0.01";
  const ROUNDING_LIMIT = "0.05";
  const RATE_TOLERANCE = "0.0001";

  /**
   * CST do IBS e da CBS (3 digitos). Apenas os codigos, que sao estaveis.
   * A tabela de cClassTrib (6 digitos) muda com frequencia e nao e embutida:
   * ver docs/melhorias/06-aba-ibs-cbs.md, item 6.
   */
  const CST_TABLE = {
    "000": { label: "Tributacao integral", group: "gIBSCBS", benefit: false },
    "010": { label: "Tributacao com aliquotas uniformes", group: "gIBSCBS", benefit: false },
    "011": { label: "Tributacao com aliquotas uniformes reduzidas", group: "gIBSCBS", benefit: true },
    "200": { label: "Aliquota zero ou reduzida", group: "gIBSCBS", benefit: true },
    "210": { label: "Aliquota reduzida com redutor de base de calculo", group: "gIBSCBS", benefit: true },
    "220": { label: "Aliquota fixa", group: "gIBSCBS", benefit: true },
    "221": { label: "Aliquota fixa proporcional", group: "gIBSCBS", benefit: true },
    "222": { label: "Reducao de base de calculo", group: "gIBSCBS", benefit: true },
    "400": { label: "Isencao", group: "gIBSCBS", benefit: true },
    "410": { label: "Imunidade e nao incidencia", group: "gIBSCBS", benefit: true },
    "510": { label: "Diferimento", group: "gIBSCBS", benefit: true },
    "515": { label: "Diferimento com reducao de aliquota", group: "gIBSCBS", benefit: true },
    "550": { label: "Suspensao", group: "gIBSCBS", benefit: true },
    "620": { label: "Tributacao monofasica", group: "gIBSCBSMono", benefit: false },
    "800": { label: "Transferencia de credito", group: "gTransfCred", benefit: false },
    "810": { label: "Credito presumido de IBS na ZFM", group: "gCredPresIBSZFM", benefit: true },
    "811": { label: "Ajustes", group: "gAjusteCompet", benefit: false },
    "820": { label: "Tributacao em declaracao de regime especifico", group: "gIBSCBS", benefit: true },
    "830": { label: "Exclusao de base de calculo", group: "gIBSCBS", benefit: true },
  };

  /**
   * Aliquotas previstas na LC 214/2025 por ano de emissao (RV UB18-10, UB37-10,
   * UB56-10). A partir de 2029 dependem de aliquota de referencia ainda nao
   * publicada: nesses anos o motor nao afirma nada sobre o percentual.
   */
  function rateRulesForYear(year) {
    const reference = Number(year);
    if (!Number.isFinite(reference)) return null;
    if (reference <= 2024) return null;
    if (reference <= 2026) {
      return { year: reference, ibsUf: "0.1", ibsMun: "0", cbs: "0.9", source: "Art. 343 da LC 214/2025", known: true };
    }
    if (reference <= 2028) {
      return { year: reference, ibsUf: "0.05", ibsMun: "0.05", cbs: null, source: "Art. 344 da LC 214/2025", known: true };
    }
    return { year: reference, ibsUf: null, ibsMun: null, cbs: null, source: "Aliquota de referencia a publicar", known: false };
  }

  function cstInfo(cst) {
    return CST_TABLE[String(cst || "").trim()] || null;
  }

  function cstLabel(cst) {
    const info = cstInfo(cst);
    return info ? info.label : "CST nao catalogado";
  }

  // ---------------------------------------------------------------------------
  // Memoria de calculo do item
  // ---------------------------------------------------------------------------

  /**
   * Reproduz os valores do item conforme as RV UB28-10, UB36-10, UB47-10,
   * UB54a-10 e as equivalentes da CBS.
   *
   *   pAliqEfet = pNominal x (1 - pRedAliq/100) x (1 - pRedutor/100)
   *   vTributo  = vBC x pAliqEfet/100 - vDif - vDevTrib
   *   vIBS      = vIBSUF + vIBSMun [- vCredPres quando indDeduzCredPres = 1]
   */
  function analyzeItem(input) {
    const data = input || {};
    const base = Decimal.from(data.base || "0");
    const govReducer = Decimal.from(data.govReducer || "0");
    const lines = [];

    const uf = analyzeComponent("IBS UF", base, govReducer, data.ibsUf, lines);
    const mun = analyzeComponent("IBS Municipal", base, govReducer, data.ibsMun, lines);
    const cbs = analyzeComponent("CBS", base, govReducer, data.cbs, lines);

    let expectedIbs = uf.expectedValue.add(mun.expectedValue);
    const credPres = Decimal.from(data.credPres || "0");
    if (data.deduzCredPres && !credPres.isZero()) expectedIbs = expectedIbs.sub(credPres);
    expectedIbs = expectedIbs.round(2);
    pushComparison(lines, {
      label: "vIBS",
      formula: data.deduzCredPres && !credPres.isZero()
        ? "vIBSUF + vIBSMun - vCredPres"
        : "vIBSUF + vIBSMun",
      expected: expectedIbs,
      actual: Decimal.from(data.ibs || "0"),
      kind: "money",
    });

    const status = worstStatus(lines);
    return {
      status,
      lines,
      computed: {
        ibsUf: uf.expectedValue,
        ibsMun: mun.expectedValue,
        ibs: expectedIbs,
        cbs: cbs.expectedValue,
        effUf: uf.expectedRate,
        effMun: mun.expectedRate,
        effCbs: cbs.expectedRate,
        total: expectedIbs.add(cbs.expectedValue).round(2),
      },
      explanation: explain(status),
    };
  }

  function analyzeComponent(label, base, govReducer, component, lines) {
    const group = component || {};
    const nominal = Decimal.from(group.rate || "0");
    const reduction = Decimal.from(group.redRate || "0");
    const dif = Decimal.from(group.dif || "0");
    const devTrib = Decimal.from(group.devTrib || "0");

    let expectedRate = nominal;
    if (!reduction.isZero()) expectedRate = expectedRate.mul(Decimal.from("1").sub(reduction.div("100")));
    if (!govReducer.isZero()) expectedRate = expectedRate.mul(Decimal.from("1").sub(govReducer.div("100")));
    expectedRate = expectedRate.round(4);

    if (group.hasEffectiveRate) {
      pushComparison(lines, {
        label: `${label}: aliquota efetiva`,
        formula: govReducer.isZero()
          ? "pNominal x (1 - pRedAliq/100)"
          : "pNominal x (1 - pRedAliq/100) x (1 - pRedutor/100)",
        expected: expectedRate,
        actual: Decimal.from(group.effRate || "0"),
        kind: "rate",
      });
    }

    const appliedRate = group.hasEffectiveRate ? Decimal.from(group.effRate || "0") : expectedRate;
    const expectedValue = base.mul(appliedRate.div("100")).sub(dif).sub(devTrib).round(2);
    pushComparison(lines, {
      label: `${label}: valor`,
      formula: "vBC x pAliquota/100 - vDif - vDevTrib",
      expected: expectedValue,
      actual: Decimal.from(group.value || "0"),
      kind: "money",
    });

    return { expectedRate, expectedValue };
  }

  function pushComparison(lines, entry) {
    const diff = entry.actual.sub(entry.expected);
    const tolerance = entry.kind === "rate" ? RATE_TOLERANCE : MONEY_TOLERANCE;
    const absolute = diff.abs();
    const ok = absolute.compare(tolerance) <= 0;
    const rounding = !ok && entry.kind === "money" && absolute.compare(ROUNDING_LIMIT) <= 0;
    lines.push({
      label: entry.label,
      formula: entry.formula,
      kind: entry.kind,
      expected: entry.expected.toString(entry.kind === "rate" ? 4 : 2),
      actual: entry.actual.toString(entry.kind === "rate" ? 4 : 2),
      diff: diff.toString(entry.kind === "rate" ? 4 : 2),
      expectedNumber: entry.expected.toNumber(),
      actualNumber: entry.actual.toNumber(),
      diffNumber: diff.toNumber(),
      status: ok ? "success" : rounding ? "rounding" : "divergent",
      ok,
    });
  }

  function worstStatus(lines) {
    if (lines.some((line) => line.status === "divergent")) return "divergent";
    if (lines.some((line) => line.status === "rounding")) return "rounding";
    return "success";
  }

  function explain(status) {
    if (status === "success") return "Os valores de IBS, CBS e aliquota efetiva foram reproduzidos a partir da base e das aliquotas do proprio XML.";
    if (status === "rounding") return "A reconstrucao chegou perto dos valores do XML; a diferenca e compativel com arredondamento.";
    return "A reconstrucao nao reproduz os valores informados no XML. Confira base, aliquota, reducao, diferimento e devolucao de tributos.";
  }

  // ---------------------------------------------------------------------------
  // Agrupamento por CST / cClassTrib
  // ---------------------------------------------------------------------------

  function summarize(items) {
    const map = new Map();
    (items || []).forEach((item) => {
      const group = item && item.ibsCbs;
      if (!group || !group.present) return;
      const key = `${group.cst}|${group.cClassTrib}`;
      const current = map.get(key) || {
        cst: group.cst,
        cClassTrib: group.cClassTrib,
        label: cstLabel(group.cst),
        base: 0,
        ibs: 0,
        cbs: 0,
        regularIbs: 0,
        regularCbs: 0,
        credPres: 0,
        itemCount: 0,
        effIbsRates: [],
        effCbsRates: [],
        hasRegular: false,
      };
      const mono = group.mono && group.mono.present;
      current.base += toNumber(group.base);
      current.ibs += toNumber(mono ? group.mono.ibsTotal : group.ibs);
      current.cbs += toNumber(mono ? group.mono.cbsTotal : group.cbs.value);
      current.credPres += toNumber(group.credPres && group.credPres.value);
      current.itemCount += 1;
      addRate(current.effIbsRates, group.effIbsTotalRate);
      addRate(current.effCbsRates, group.effCbsRate);
      const regular = regularValuesOf(group);
      if (regular) {
        current.hasRegular = true;
        current.regularIbs += regular.ibs;
        current.regularCbs += regular.cbs;
      }
      map.set(key, current);
    });
    return Array.from(map.values())
      .map((entry) => ({
        ...entry,
        total: round2(entry.ibs + entry.cbs),
        regularTotal: round2(entry.regularIbs + entry.regularCbs),
        waived: entry.hasRegular ? round2(entry.regularIbs + entry.regularCbs - entry.ibs - entry.cbs) : 0,
      }))
      .sort((a, b) => String(a.cst).localeCompare(String(b.cst)) || String(a.cClassTrib).localeCompare(String(b.cClassTrib)));
  }

  /**
   * Quanto seria devido sem o beneficio: usa gTribRegular quando o XML o traz e,
   * na falta dele, recompoe pela reducao de aliquota informada em gRed.
   */
  function regularValuesOf(group) {
    if (group.tribRegular && group.tribRegular.present) {
      return {
        ibs: round2(toNumber(group.tribRegular.ibsUf) + toNumber(group.tribRegular.ibsMun)),
        cbs: round2(toNumber(group.tribRegular.cbs)),
        source: "gTribRegular",
      };
    }
    const hasReduction = group.ibsUf.redRateNumber > 0 || group.ibsMun.redRateNumber > 0 || group.cbs.redRateNumber > 0;
    if (!hasReduction) return null;
    const base = toNumber(group.base);
    const ibsUf = round2(base * toNumber(group.ibsUf.rateNumber) / 100);
    const ibsMun = round2(base * toNumber(group.ibsMun.rateNumber) / 100);
    const cbs = round2(base * toNumber(group.cbs.rateNumber) / 100);
    return { ibs: round2(ibsUf + ibsMun), cbs, source: "pRedAliq" };
  }

  function addRate(list, rate) {
    const value = Number(rate) || 0;
    if (!list.some((current) => Math.abs(current - value) < 0.00005)) list.push(value);
  }

  // ---------------------------------------------------------------------------
  // Conferencias de totais (grupo W03)
  // ---------------------------------------------------------------------------

  function buildChecks(totals, items) {
    const withGroup = (items || []).filter((item) => item.ibsCbs && item.ibsCbs.present);
    const withIs = (items || []).filter((item) => item.is && item.is.present);
    const checks = [];
    if (!totals.present && !withGroup.length && !withIs.length) return checks;

    if (totals.present) {
      checks.push(check("vBCIBSCBS", "W35-10", totals.base, sumBy(withGroup, (item) => item.ibsCbs.base)));
      checks.push(check("vIBSUF total", "W41-10", totals.ibsUf, sumBy(withGroup, (item) => item.ibsCbs.ibsUf.value)));
      checks.push(check("vIBSMun total", "W46-10", totals.ibsMun, sumBy(withGroup, (item) => item.ibsCbs.ibsMun.value)));
      checks.push(check("vIBS total", "W47-10", totals.ibs, sumBy(withGroup, (item) => item.ibsCbs.ibs)));
      checks.push(check("vCBS total", "W56-10", totals.cbs, sumBy(withGroup, (item) => item.ibsCbs.cbs.value)));
    }
    if (totals.isPresent || withIs.length) {
      checks.push(check("vIS total", "W33-10", totals.is, sumBy(withIs, (item) => item.is.value)));
    }
    if (totals.hasNFTot) {
      checks.push(check("vNFTot", "W60-10", totals.nfTot, sumBy(items, (item) => item.itemTotal)));
    }
    return checks;
  }

  function check(label, rule, actual, expected) {
    const diff = round2(actual - expected);
    return { label, rule, actual, expected: round2(expected), diff, ok: Math.abs(diff) <= 0.01 };
  }

  function sumBy(items, mapper) {
    return round2((items || []).reduce((total, item) => total + (Number(mapper(item)) || 0), 0));
  }

  // ---------------------------------------------------------------------------
  // Ocorrencias
  // ---------------------------------------------------------------------------

  function validate(context) {
    const { invoice, items, totals, checks } = context;
    const issues = [];
    const withGroup = (items || []).filter((item) => item.ibsCbs && item.ibsCbs.present);
    const withIs = (items || []).filter((item) => item.is && item.is.present);
    const rules = rateRulesForYear(invoice.year);

    if (!withGroup.length && !totals.present) {
      if (invoice.year >= 2026) {
        add(issues, "info", "Sem grupos de IBS/CBS", `A nota foi emitida em ${invoice.year} e nao traz o grupo IBSCBS. A partir de 2026 o grupo passa a ser exigido pela NT 2025.002; confira se o emissor ja foi atualizado.`);
      }
      return issues;
    }

    add(issues, "info", "Leitura de IBS/CBS", `Base normativa: NT 2025.002-RTC v1.51 (grupos UB, VB e W03). ${rules && rules.known ? `Aliquotas previstas para ${rules.year}: IBS UF ${rules.ibsUf}%, IBS Municipal ${rules.ibsMun}%${rules.cbs ? `, CBS ${rules.cbs}%` : ", CBS pela aliquota de referencia"} (${rules.source}).` : "A aliquota de referencia do ano da emissao ainda nao foi publicada, entao os percentuais nao sao conferidos contra a lei."}`);

    if (invoice.year >= 2027 && invoice.year <= 2032) {
      add(issues, "info", "Periodo de transicao", `Em ${invoice.year} convivem o sistema antigo e o novo. O total do documento com IBS/CBS/IS (vNFTot) e diferente do total da nota do ICMS (vNF): sao medidas distintas, nao divergencia.`);
    }

    // Presenca dos grupos de totais (RV W31-10/20 e W34-10/20).
    if (withGroup.length && !totals.present) {
      add(issues, "error", "Total de IBS e CBS nao informado", "Existem itens com o grupo IBSCBS, mas o grupo total/IBSCBSTot nao foi informado (RV W34-20, rejeicao 1119).");
    }
    if (!withGroup.length && totals.present) {
      add(issues, "error", "Total de IBS e CBS informado indevidamente", "O grupo total/IBSCBSTot foi informado, mas nenhum item possui o grupo IBSCBS (RV W34-10, rejeicao 1118).");
    }
    if (withIs.length && !totals.isPresent) {
      add(issues, "error", "Total de IS nao informado", "Existem itens com Imposto Seletivo, mas o grupo total/ISTot nao foi informado (RV W31-20, rejeicao 1117).");
    }
    if (!withIs.length && totals.isPresent) {
      add(issues, "error", "Total de IS informado indevidamente", "O grupo total/ISTot foi informado, mas nenhum item possui o grupo IS (RV W31-10, rejeicao 1073).");
    }

    // Totais divergentes sao rejeicao na SEFAZ, por isso entram como erro.
    (checks || []).filter((entry) => !entry.ok).forEach((entry) => {
      add(issues, "error", `Total de IBS/CBS divergente: ${entry.label}`, `RV ${entry.rule}: informado ${money(entry.actual)}, soma dos itens ${money(entry.expected)}, diferenca ${money(entry.diff)}.`);
    });

    withGroup.forEach((item) => validateItem(issues, item, rules, invoice));
    withIs.forEach((item) => validateIsItem(issues, item));

    if (!totals.hasNFTot && totals.present) {
      add(issues, "info", "vNFTot ausente", "O grupo IBSCBSTot foi informado sem a tag vNFTot. A NT trata a obrigatoriedade como implementacao futura (RV W60-05).");
    }
    return issues;
  }

  function validateItem(issues, item, rules, invoice) {
    const group = item.ibsCbs;
    const prefix = `Item ${item.index}`;
    const info = cstInfo(group.cst);

    if (!group.cst) {
      add(issues, "error", `${prefix}: CST do IBS/CBS ausente`, "O grupo IBSCBS exige a tag CST (UB13).");
    } else if (!info) {
      add(issues, "warn", `${prefix}: CST do IBS/CBS nao catalogado`, `CST ${group.cst} nao consta na tabela de CST do IBS/CBS conhecida pelo leitor. Confira o Informe Tecnico 2025.002 vigente.`);
    }

    if (!group.cClassTrib) {
      add(issues, "error", `${prefix}: cClassTrib ausente`, "O grupo IBSCBS exige a tag cClassTrib (UB14).");
    } else if (!/^\d{6}$/.test(group.cClassTrib)) {
      add(issues, "warn", `${prefix}: cClassTrib com formato invalido`, `cClassTrib ${group.cClassTrib} deve ter 6 digitos numericos.`);
    } else if (group.cst && group.cClassTrib.slice(0, 3) !== group.cst) {
      add(issues, "warn", `${prefix}: cClassTrib incoerente com o CST`, `Os tres primeiros digitos do cClassTrib devem repetir o CST: CST ${group.cst} com cClassTrib ${group.cClassTrib}.`);
    }

    if (info && info.group === "gIBSCBSMono" && !group.mono.present) {
      add(issues, "warn", `${prefix}: monofasia sem o grupo gIBSCBSMono`, `CST ${group.cst} indica tributacao monofasica, mas o item nao traz o grupo gIBSCBSMono.`);
    }

    validateRate(issues, prefix, "IBS da UF (pIBSUF)", group.ibsUf, rules && rules.ibsUf, "UB18-10", group, invoice);
    validateRate(issues, prefix, "IBS do Municipio (pIBSMun)", group.ibsMun, rules && rules.ibsMun, "UB37-10", group, invoice);
    validateRate(issues, prefix, "CBS (pCBS)", group.cbs, rules && rules.cbs, "UB56-10", group, invoice);

    if (group.analysis) {
      group.analysis.lines.filter((line) => !line.ok).forEach((line) => {
        const severity = line.status === "rounding" ? "warn" : "error";
        add(issues, severity, `${prefix}: ${line.label} divergente`, `${line.formula} resulta ${line.expected}, o XML informa ${line.actual} (diferenca ${line.diff}).`);
      });
    }

    if (info && info.benefit && !group.tribRegular.present && !hasReduction(group)) {
      add(issues, "info", `${prefix}: beneficio sem comparativo`, `CST ${group.cst} (${info.label}) sem gTribRegular e sem pRedAliq. Nao foi possivel calcular quanto seria devido na tributacao regular.`);
    }

    if (group.tribRegular.present) {
      const zeroRates = group.ibsUf.rateNumber === 0 && group.ibsMun.rateNumber === 0 && group.cbs.rateNumber === 0;
      if (!zeroRates) {
        add(issues, "warn", `${prefix}: gTribRegular com aliquotas nao zeradas`, "Quando o cClassTrib exige o grupo de tributacao regular (ind_gTribRegular = 1), pIBSUF, pIBSMun e pCBS devem ser zero (excecoes das RV UB18-10, UB37-10 e UB56-10).");
      }
    }

    if (item.is && item.is.present) {
      const expectedBase = round2(item.productValue + item.is.value);
      if (Math.abs(expectedBase - group.base) > 0.01) {
        add(issues, "warn", `${prefix}: base do IBS/CBS nao inclui o IS`, `O Imposto Seletivo integra a base do IBS e da CBS: vProd ${money(item.productValue)} + vIS ${money(item.is.value)} = ${money(expectedBase)}, mas vBC informado e ${money(group.base)}.`);
      }
    }
  }

  function validateRate(issues, prefix, label, component, expected, rule, group, invoice) {
    if (!component.present || expected === null || expected === undefined) return;
    if (group.tribRegular.present) return; // excecao 1 das proprias RV
    if (invoice.creditPurpose === "04") return; // excecao 2: tpNFCredito = 04
    const diff = Math.abs(component.rateNumber - Number(expected));
    if (diff > 0.0001) {
      add(issues, "warn", `${prefix}: aliquota de ${label} fora da vigencia`, `RV ${rule}: para emissao em ${invoice.year} a aliquota prevista e ${expected}%, o XML informa ${component.rateNumber}%.`);
    }
  }

  function validateIsItem(issues, item) {
    const is = item.is;
    const prefix = `Item ${item.index}`;
    if (!is.cst) add(issues, "error", `${prefix}: CSTIS ausente`, "O grupo IS exige a tag CSTIS (UB02).");
    if (!is.cClassTrib) add(issues, "error", `${prefix}: cClassTribIS ausente`, "O grupo IS exige a tag cClassTribIS (UB03).");
    if (is.rate > 0 && is.base > 0) {
      const expected = round2(is.base * is.rate / 100);
      if (Math.abs(expected - is.value) > 0.01) {
        add(issues, "warn", `${prefix}: valor do Imposto Seletivo divergente`, `vBCIS ${money(is.base)} x pIS ${is.rate}% = ${money(expected)}, o XML informa ${money(is.value)}.`);
      }
    }
  }

  function hasReduction(group) {
    return group.ibsUf.redRateNumber > 0 || group.ibsMun.redRateNumber > 0 || group.cbs.redRateNumber > 0;
  }

  function add(issues, severity, title, detail) {
    issues.push({ severity, title, detail });
  }

  function money(value) {
    return `R$ ${(Number(value) || 0).toFixed(2).replace(".", ",")}`;
  }

  function toNumber(value) {
    return Number(value) || 0;
  }

  function round2(value) {
    return Math.round(((Number(value) || 0) + Number.EPSILON) * 100) / 100;
  }

  return { CST_TABLE, cstInfo, cstLabel, rateRulesForYear, analyzeItem, summarize, buildChecks, validate, regularValuesOf };
});
