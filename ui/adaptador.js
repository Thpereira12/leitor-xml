/*
 * Adaptador da interface: transforma a saida real do nucleo (xml-analyzer.js)
 * e do lote (batch-analyzer.js) no modelo que as telas desenham.
 * As telas nao leem XML nem conhecem a estrutura interna da analise.
 */
(function (root, factory) {
  const isNode = typeof module === "object" && module.exports;
  const fiscal = isNode ? require("../fiscal-engine.js") : root.FiscalEngine;
  const api = factory(fiscal);
  if (isNode) module.exports = api;
  else root.Adaptador = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function (FiscalEngine) {
  "use strict";

  const SEV = { error: "err", warn: "warn", info: "info" };
  const PESO = { na: 0, ok: 1, info: 1, hyp: 2, warn: 3, err: 4 };
  const ROTULO_COL = { ICMS: "ICMS", ST: "ICMS ST", IPI: "IPI", PIS: "PIS", COFINS: "COFINS", ISS: "ISS", II: "II", IS: "Imp. Seletivo", IBSCBS: "IBS/CBS", cBenef: "cBenef" };
  const ORDEM_COL = ["ICMS", "ST", "IPI", "PIS", "COFINS", "ISS", "II", "IS", "IBSCBS", "cBenef"];

  // O que fazer, por regra. O motor nao gera esse texto; regra sem entrada
  // aparece sem sugestao (nunca com palpite).
  const ACOES = {
    "CBENEF.SEM_CBENEF_DESATIVADO": "Informar no cadastro do produto o cBenef da tabela SP correspondente ao CST.",
    "CBENEF.AUSENTE": "Cadastrar o cBenef correspondente ao beneficio indicado pelo CST.",
    "CBENEF.CST00": "Rever o uso de cBenef em saida tributada integralmente (CST 00).",
    "CBENEF.FORMATO_SP": "Conferir o codigo: em SP o padrao e SP seguido de 6 digitos.",
    "ITEM.VPROD_QCOM_VUNCOM": "Conferir o arredondamento do preco unitario ou da quantidade na emissao.",
    "ITEM.NCM_AUSENTE": "Informar o NCM no cadastro do produto.",
    "ITEM.NCM_FORMATO": "Corrigir o NCM no cadastro do produto (8 digitos).",
    "ITEM.CFOP_AUSENTE": "Informar o CFOP do item.",
    "ITEM.CFOP_FORMATO": "Corrigir o CFOP do item (4 digitos).",
    "ITEM.CFOP_ENTRADA": "Conferir o CFOP: em entrada ele comeca com 1, 2 ou 3.",
    "ITEM.CFOP_SAIDA": "Conferir o CFOP: em saida ele comeca com 5, 6 ou 7.",
    "ITEM.CEST_AUSENTE": "Verificar a obrigatoriedade de CEST para o NCM com ST.",
    "ITEM.ICMS_AUSENTE": "Conferir o grupo de ICMS do item na regra fiscal.",
    "ST.MVA_NAO_INFERIDA": "Conferir a MVA e a composicao da base ST na legislacao do NCM e da UF.",
    "ST.HIPOTESE": "Confirmar a MVA do NCM na legislacao da UF; a base ST nao foi conferida de forma independente.",
    "ST.DIVERGENTE": "Recalcular a ST do item: o valor informado nao reproduz o calculo.",
    "TRIB.CST_AUSENTE": "Preencher o CST/CSOSN do tributo na regra fiscal do item.",
    "TRIB.CST_INCOMUM": "Conferir se o CST e valido para o tributo e a operacao.",
    "TRIB.ALIQUOTA_AUSENTE": "Conferir se a aliquota deveria estar informada no grupo do tributo.",
    "TRIB.FEDERAL_CALCULO": "Recalcular o tributo: base x aliquota nao reproduz o valor.",
    "NFE.CHAVE_DV": "Conferir a chave de acesso: o digito verificador nao confere.",
    "NFE.CHAVE_INVALIDA": "Conferir a chave de acesso: ela deve ter 44 digitos.",
    "DOC.EMITENTE_AUSENTE": "Conferir o CNPJ/CPF do emitente no XML.",
    "DOC.DESTINATARIO_AUSENTE": "Conferir o CNPJ/CPF ou identificacao do destinatario.",
    "XML.CARACTER_INVALIDO": "Remover o caractere invalido do campo e gerar o XML de novo.",
    "XML.ENTIDADE_NAO_ESCAPADA": "Trocar & por &amp; no campo de texto e gerar o XML de novo.",
    "TEXTO.CODIFICACAO": "Corrigir os acentos corrompidos no cadastro de origem.",
    "TEXTO.CARACTER_PERFIL": "Remover os caracteres especiais do campo no cadastro.",
  };
  const acaoPara = (ruleId) => ACOES[ruleId] || (/^TOTAL\./.test(ruleId) && !/NAO_CONFERIDO/.test(ruleId) ? "Conferir a soma dos itens com o total informado no XML." : /^IBSCBS\./.test(ruleId) ? "Conferir CST e cClassTrib do IBS/CBS na tabela vigente." : "");

  const limpo = (v) => (v === undefined || v === null || v === "-" ? "" : String(v));
  const pct = (v) => `${String(Number(v || 0).toLocaleString("pt-BR", { maximumFractionDigits: 4 }))}%`;
  const num = (v) => Number(v || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  function tributoDaOcorrencia(issue) {
    const id = issue.ruleId || "";
    if (id.startsWith("CBENEF.")) return "cBenef";
    if (id.startsWith("ST.")) return "ST";
    if (id.startsWith("IBSCBS.")) return "IBSCBS";
    if (id.startsWith("TRIB.")) {
      const m = /Item [^:]+:\s*(ICMS|IPI|PIS|COFINS|ISS|II|IS|IBS|CBS)\b/.exec(issue.title || "");
      if (m) return m[1] === "IBS" || m[1] === "CBS" ? "IBSCBS" : m[1];
    }
    if (id === "ITEM.CEST_AUSENTE") return "ST";
    return null;
  }

  function ocorrencias(analysis) {
    const lista = analysis.validations.map((issue) => ({
      ruleId: issue.ruleId,
      sev: SEV[issue.severity] || "info",
      titulo: String(issue.title || "").replace(/^Item [^:]+:\s*/, ""),
      detalhe: issue.detail || "",
      acao: acaoPara(issue.ruleId),
      item: issue.item ? String(issue.item) : null,
      tributo: tributoDaOcorrencia(issue),
      xmlPath: issue.xmlPath || null,
      origem: "regra",
    })).filter((o) => o.ruleId !== "GERAL.VALIDACAO_LOCAL");
    // Conferencia de ST que nao e "sucesso" vira ocorrencia derivada, para
    // aparecer na fila de atencao (o motor so a expoe dentro do item).
    analysis.items.forEach((item) => {
      const st = item.icmsST && item.icmsST.hasST && item.icmsST.analysis;
      if (!st) return;
      const n = String(item.index);
      if (st.status === "hypothesis") lista.push({ ruleId: "ST.HIPOTESE", sev: "warn", titulo: "MVA inferida (hipotese)", detalhe: st.steps.base.reason, acao: acaoPara("ST.HIPOTESE"), item: n, tributo: "ST", origem: "conferencia" });
      if (st.status === "divergent" || st.status === "unidentified-base") lista.push({ ruleId: "ST.DIVERGENTE", sev: "warn", titulo: "ICMS ST nao reproduz o calculo", detalhe: st.explanation, acao: acaoPara("ST.DIVERGENTE"), item: n, tributo: "ST", origem: "conferencia" });
    });
    const ordem = { err: 0, warn: 1, info: 2 };
    return lista.sort((a, b) => ordem[a.sev] - ordem[b.sev]);
  }

  function colunas(analysis) {
    const presentes = new Set();
    analysis.items.forEach((item) => {
      (item.taxes || []).forEach((tax) => {
        const nome = /^(IBS|CBS)/.test(tax.tax) ? "IBSCBS" : tax.tax === "IS" || /Seletivo/i.test(tax.tax) ? "IS" : tax.tax;
        if (ROTULO_COL[nome]) presentes.add(nome);
      });
      if (item.icmsST && item.icmsST.hasST) presentes.add("ST");
      if (item.ibsCbs && item.ibsCbs.present) presentes.add("IBSCBS");
    });
    if (analysis.invoice.documentType !== "nfse") { presentes.add("ICMS"); presentes.add("cBenef"); }
    return ORDEM_COL.filter((k) => presentes.has(k)).map((k) => [k, ROTULO_COL[k]]);
  }

  function statusSt(status) {
    return { success: "ok", hypothesis: "hyp", rounding: "warn", divergent: "err", "unidentified-base": "warn", "not-checked": "warn" }[status] || "warn";
  }

  function celula(item, chave, ocorrs) {
    const minhas = ocorrs.filter((o) => o.item === String(item.index) && o.tributo === chave && o.sev !== "info");
    const pior = minhas.reduce((p, o) => (PESO[o.sev] > PESO[p] ? o.sev : p), "na");
    const grupo = (nome) => (item.taxes || []).find((t) => t.tax === nome);
    let c;
    switch (chave) {
      case "ICMS": {
        const g = item.icms;
        if (!g) { c = ["na"]; break; }
        const naoTrib = ["40", "41", "50", "103", "300", "400"].includes(String(g.cst)) && !g.value;
        c = naoTrib ? ["na", `CST ${g.cst}`] : ["ok", `${pct(g.rate)}${g.reduction ? ` · red. ${pct(g.reduction)}` : ""}`, g.value];
        break;
      }
      case "ST": {
        const st = item.icmsST;
        if (!st || !st.hasST) { c = ["na"]; break; }
        const a = st.analysis;
        c = [statusSt(a && a.status), `${a && a.mode && a.mode.code ? `mod. ${a.mode.code}` : ""}${st.mvaStatus === "inferred" ? " · MVA inferida" : st.mvaRawUsed ? ` · MVA ${pct(st.mvaRawUsed)}` : ""}`.replace(/^ · /, ""), st.value];
        break;
      }
      case "IPI": case "PIS": case "COFINS": case "II": {
        const g = chave === "IPI" ? item.ipi : chave === "PIS" ? item.pis : chave === "COFINS" ? item.cofins : item.ii;
        c = g ? ["ok", g.cst && g.cst !== "-" ? `CST ${g.cst}${g.rate ? ` · ${pct(g.rate)}` : ""}` : pct(g.rate), g.value] : ["na"];
        break;
      }
      case "ISS": {
        const g = grupo("ISS");
        c = g ? ["ok", pct(g.rate), g.value] : ["na"];
        break;
      }
      case "IS": {
        c = item.is && item.is.present ? ["ok", item.is.asTax ? `CST ${item.is.asTax.cst}` : "", item.is.value] : ["na"];
        break;
      }
      case "IBSCBS": {
        const g = item.ibsCbs;
        if (!g || !g.present) { c = ["na"]; break; }
        const an = g.analysis && g.analysis.status;
        c = [an === "divergent" ? "err" : an === "rounding" ? "warn" : "ok", `${g.cst}${g.cClassTrib ? ` · ${g.cClassTrib}` : ""}`, (g.ibs || 0) + ((g.cbs && g.cbs.value) || 0)];
        break;
      }
      case "cBenef": {
        const v = limpo(item.cBenef);
        c = v ? ["ok", v] : ["na"];
        if (!v && minhas.length) c = ["warn", "ausente"];
        break;
      }
      default: c = ["na"];
    }
    if (PESO[pior] > PESO[c[0]]) c = [pior, c[1] || "", c[2]];
    return c;
  }

  function passos(item) {
    const out = [];
    const g = item.icms;
    if (g && g.base > 0) {
      const ev = FiscalEngine.analyzeBaseComposition({
        tax: "ICMS",
        values: { product: item.total, discount: item.discount, freight: item.freight, insurance: item.insurance, other: item.other, ipi: item.ipi ? item.ipi.value : 0, icms: g.value },
        base: g.baseRaw, reduction: g.reduction,
      });
      out.push(["Base ICMS", ev.classification === "divergent" ? "nenhuma combinacao de componentes reproduz a base informada" : ev.formula, num(g.base)]);
      out.push([`ICMS ${pct(g.rate)}`, `${num(g.base)} x ${pct(g.rate)}`, num(g.value)]);
    }
    const st = item.icmsST && item.icmsST.hasST && item.icmsST.analysis;
    if (st) {
      const cv = st.calculatedValues;
      if (st.mvaApplies) out.push(["Base ST", `${num(cv.baseBeforeMva.value)} x (1 + MVA ${st.mva ? pct(st.mva.raw) : "?"})${st.mvaHypothesis ? " · MVA inferida" : ""}`, num(cv.stBase.value)]);
      else out.push(["Base ST", `declarada (modalidade ${st.mode.code} - ${st.mode.label})`, num(item.icmsST.base)]);
      out.push(["ICMS presumido", `base ST x ${pct(item.icmsST.rate)}`, num(cv.presumedIcms.value)]);
      out.push(["ICMS ST", `presumido - ICMS proprio (${num(cv.ownDeduction.value)})`, num(cv.stValue.value)]);
    }
    if (item.quantity && item.unitValue) {
      const esperado = FiscalEngine.Decimal.from(item.quantity).mul(item.unitValue).round(2).toNumber();
      if (Math.abs(esperado - item.total) > 0.009) out.push(["qCom x vUnCom", `${item.quantity} x ${num(item.unitValue)}`, `${num(esperado)} (XML ${num(item.total)})`]);
    }
    (item.taxes || []).filter((t) => t.tax === "ISS").forEach((t) => out.push(["ISS", `${num(t.base)} x ${pct(t.rate)}`, num(t.value)]));
    return out;
  }

  function baseDoItem(item) {
    const g = item.icms;
    if (!g || !(g.base > 0)) return "";
    const ev = FiscalEngine.analyzeBaseComposition({
      tax: "ICMS",
      values: { product: item.total, discount: item.discount, freight: item.freight, insurance: item.insurance, other: item.other, ipi: item.ipi ? item.ipi.value : 0, icms: g.value },
      base: g.baseRaw, reduction: g.reduction,
    });
    if (ev.classification === "divergent") return "base nao reproduzida";
    return `${ev.formula}${ev.excludedLabels.length ? ` (fora: ${ev.excludedLabels.join(", ")})` : ""}`;
  }

  // Marca no XML formatado as linhas ligadas a cada ocorrencia.
  const TAG_REGRA = [
    [/^CBENEF\.(AUSENTE)/, "prod"], [/^CBENEF\./, "cBenef"], [/^ITEM\.VPROD/, "vProd"], [/^ITEM\.NCM/, "NCM"], [/^ITEM\.CFOP/, "CFOP"],
    [/^ITEM\.CEST/, "NCM"], [/^ST\./, "vBCST"], [/^IBSCBS\./, "IBSCBS"], [/^ITEM\.ICMS/, "imposto"],
    [/^NFE\.CHAVE/, "infNFe"], [/^NFE\.PROTOCOLO/, "nfeProc"], [/^DOC\.EMITENTE/, "emit"], [/^DOC\.DESTINATARIO/, "dest"], [/^TOTAL\./, "ICMSTot"],
  ];
  function linhasXml(formattedXml, ocorrs) {
    const linhas = String(formattedXml || "").split("\n").map((txt) => ({ txt }));
    const acha = (tag, de = 0, ate = linhas.length) => {
      const rx = new RegExp(`<(?:[\\w]+:)?${tag}[\\s>/]`);
      for (let i = de; i < ate; i += 1) if (rx.test(linhas[i].txt)) return i;
      return -1;
    };
    const blocoItem = (n) => {
      const ini = linhas.findIndex((l) => new RegExp(`<(?:\\w+:)?det[^>]*nItem="${n}"`).test(l.txt));
      if (ini < 0) return null;
      let fim = ini + 1;
      while (fim < linhas.length && !/<\/(?:\w+:)?det>/.test(linhas[fim].txt)) fim += 1;
      return [ini, fim];
    };
    ocorrs.filter((o) => o.sev !== "info" || o.xmlPath).forEach((o) => {
      let tag = (TAG_REGRA.find(([rx]) => rx.test(o.ruleId)) || [])[1];
      if (o.ruleId.startsWith("TRIB.") && o.tributo) tag = o.tributo === "IBSCBS" ? "IBSCBS" : o.tributo;
      if (o.xmlPath) tag = o.xmlPath.split("/").pop();
      let i = -1;
      if (o.item) {
        const b = blocoItem(o.item);
        if (b) { i = tag ? acha(tag, b[0], b[1] + 1) : -1; if (i < 0) i = b[0]; }
      } else if (tag) i = acha(tag);
      if (i < 0) return;
      const atual = linhas[i];
      if (!atual.sev || PESO[o.sev] > PESO[atual.sev]) Object.assign(atual, { sev: o.sev, regra: o.ruleId, item: o.item, titulo: o.titulo });
    });
    return linhas;
  }

  function modeloNota(analysis, arquivo) {
    const inv = analysis.invoice;
    const p = analysis.parties;
    const ocorrs = ocorrencias(analysis);
    const cols = colunas(analysis);
    const itens = analysis.items.map((item) => ({
      n: String(item.index),
      cod: limpo(item.code),
      desc: item.description,
      ncm: limpo(item.ncm),
      cfop: limpo(item.cfop),
      cst: item.icms ? limpo(item.icms.cst) : "",
      vProd: item.total || 0,
      trib: Object.fromEntries(cols.map(([k]) => [k, celula(item, k, ocorrs)])),
      base: baseDoItem(item),
      calc: passos(item),
      bruto: item,
    }));
    const t = analysis.totals;
    const conferencias = analysis.totalChecks.map((c) => ({ rotulo: c.label, status: c.status === "ok" ? "ok" : c.status === "divergent" ? "err" : "na", informado: c.actual, calculado: c.expected, diferenca: c.diff, motivo: c.reason || "" }));
    return {
      arquivo,
      tipo: inv.documentType,
      nota: {
        numero: limpo(inv.number) || "s/n", serie: limpo(inv.series), modelo: limpo(inv.model), emissao: inv.issuedAt, natureza: limpo(inv.nature),
        chave: limpo(inv.key), operacao: limpo(inv.operationType), finalidade: limpo(inv.purpose), idDest: limpo(inv.idDest), indFinal: limpo(inv.indFinal), indPres: limpo(inv.indPres),
        protocolo: limpo(inv.protocol), autorizacao: limpo(inv.authorization), status: limpo(inv.statusCode), schema: limpo(inv.schemaVersion),
        emitente: { nome: limpo(p.issuer.name) || "Emitente nao identificado", fantasia: limpo(p.issuer.tradeName), doc: limpo(p.issuer.document), uf: limpo(p.issuer.uf), crt: limpo(p.issuer.crt), ie: limpo(p.issuer.ie) },
        destinatario: { nome: limpo(p.recipient.name) || "Destinatario nao identificado", fantasia: limpo(p.recipient.tradeName), doc: limpo(p.recipient.document), uf: limpo(p.recipient.uf), ie: limpo(p.recipient.ie), ieIndicador: limpo(p.recipient.ieIndicator) },
        totais: t,
        conferencias,
      },
      colunas: cols,
      itens,
      ocorrencias: ocorrs,
      st: analysis.stItems.map((item) => ({ n: String(item.index), desc: item.description, ncm: limpo(item.ncm), cfop: limpo(item.cfop), st: item.icmsST, passos: passos(item) })),
      importacao: analysis.imports || [],
      ibsCbs: analysis.ibsCbs,
      impostos: analysis.taxSummary,
      xml: analysis.formattedXml,
      linhasXml: linhasXml(analysis.formattedXml, ocorrs),
      relatorioTexto: analysis.report,
    };
  }

  // Pecas da composicao da base a partir do resumo do batch-analyzer.
  function pecasDeBase(resumo) {
    if (!resumo) return null;
    const inc = String(resumo.formula || "").replace(/^Mercadoria\s*/, "").split(/\s(?=[+-]\s)/).map((s) => s.trim()).filter(Boolean)
      .map((s) => (s.startsWith("+ ") ? s.slice(2) : s));
    return {
      inc: resumo.reproduzidos ? inc : [],
      exc: resumo.naoInclui || [],
      mix: (resumo.mistos || []).map((m) => [m.rotulo, m.incluido, m.excluido]),
      nob: resumo.naoObservados || [],
      red: resumo.reducoes && resumo.reducoes.length ? `reducao de BC ${resumo.reducoes.map((r) => `${String(r).replace(".", ",")}%`).join(" / ")}` : "",
      naoReproduzidos: resumo.naoReproduzidos || 0,
      itens: resumo.itens,
    };
  }

  return { modeloNota, ocorrencias, colunas, linhasXml, pecasDeBase, acaoPara, ROTULO_COL };
});
