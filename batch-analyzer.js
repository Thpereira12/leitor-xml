/*
 * Analise em lote do Leitor XML (sem interface).
 *
 * Recebe varios XMLs, analisa cada um com o nucleo (xml-analyzer.js) e guarda
 * so um resumo por nota, para aguentar centenas de arquivos. Produz:
 *   - documentos: um resumo por XML (ou a falha, se nao foi possivel analisar);
 *   - cenarios: itens agrupados pela chave fiscal (ver SCENARIO_FIELDS);
 *   - ocorrencias: validacoes agregadas por ruleId;
 *   - duplicatas: mesma chave de acesso analisada mais de uma vez.
 *
 * Uso incremental (a interface processa em fatias para nao travar):
 *   const lote = BatchAnalyzer.createBatch();
 *   lote.add("nota1.xml", texto1); lote.add("nota2.xml", texto2);
 *   const resultado = lote.result();
 * Ou de uma vez: BatchAnalyzer.analyzeBatch([{ name, text }, ...]).
 */
(function (root, factory) {
  const isNode = typeof module === "object" && module.exports;
  const analyzer = isNode ? require("./xml-analyzer.js") : root.XmlAnalyzer;
  const fiscal = isNode ? require("./fiscal-engine.js") : root.FiscalEngine;
  const api = factory(analyzer, fiscal);
  if (isNode) module.exports = api;
  else root.BatchAnalyzer = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function (XmlAnalyzer, FiscalEngine) {
  "use strict";

  const D = FiscalEngine.Decimal.from;
  const MAX_EXAMPLES = 3;
  const MAX_NCMS = 10;

  // Campos que definem um cenario fiscal. Valores (aliquotas, reducao, MVA) e
  // NCM ficam de fora de proposito: aparecem como "observados" dentro do
  // cenario, para que uma variacao chame atencao em vez de virar outro cenario.
  const SCENARIO_FIELDS = [
    { key: "documento", label: "Documento" },
    { key: "operacao", label: "Operacao" },
    { key: "finalidade", label: "Finalidade" },
    { key: "crtEmitente", label: "CRT emitente" },
    { key: "ufOrigem", label: "UF origem" },
    { key: "ufDestino", label: "UF destino" },
    { key: "idDest", label: "idDest" },
    { key: "indIEDest", label: "indIEDest" },
    { key: "indFinal", label: "indFinal" },
    { key: "cfop", label: "CFOP / servico" },
    { key: "origem", label: "Origem" },
    { key: "cstIcms", label: "CST/CSOSN ICMS" },
    { key: "modBCST", label: "modBCST" },
    { key: "cBenef", label: "cBenef" },
    { key: "cstIpi", label: "CST IPI" },
    { key: "cstPis", label: "CST PIS" },
    { key: "cstCofins", label: "CST COFINS" },
    { key: "cstIbsCbs", label: "CST IBS/CBS" },
    { key: "cClassTrib", label: "cClassTrib" },
    { key: "retencao", label: "Retencao" },
  ];

  const SUM_FIELDS = [
    { key: "vProd", label: "Valor itens" },
    { key: "bcIcms", label: "BC ICMS" },
    { key: "icms", label: "ICMS" },
    { key: "bcSt", label: "BC ST" },
    { key: "st", label: "ICMS ST" },
    { key: "ipi", label: "IPI" },
    { key: "pis", label: "PIS" },
    { key: "cofins", label: "COFINS" },
    { key: "ibs", label: "IBS" },
    { key: "cbs", label: "CBS" },
  ];

  // Ocorrencias que so descrevem o proprio leitor e nao dizem nada da nota.
  const IGNORED_RULES = new Set(["GERAL.VALIDACAO_LOCAL"]);

  const clean = (value) => {
    const text = value === null || value === undefined ? "" : String(value).trim();
    return text === "-" ? "" : text;
  };

  function scenarioOf(analysis, item) {
    const { invoice, parties, totals } = analysis;
    const isNfse = invoice.documentType === "nfse";
    const icms = item.icms || {};
    const ibs = item.ibsCbs && item.ibsCbs.present ? item.ibsCbs : null;
    const meta = (totals && totals.nfseMeta) || {};
    return {
      documento: isNfse ? "NFS-e" : `NF-e ${clean(invoice.model)}`.trim(),
      operacao: isNfse ? "Servico" : clean(invoice.operationType),
      finalidade: isNfse ? "" : clean(invoice.purpose),
      crtEmitente: clean(parties.issuer.crt),
      ufOrigem: clean(parties.issuer.uf),
      ufDestino: clean(parties.recipient.uf),
      idDest: clean(invoice.idDest),
      indIEDest: clean(parties.recipient.ieIndicator),
      indFinal: clean(invoice.indFinal),
      cfop: clean(item.cfop),
      origem: isNfse ? "" : clean(icms.origin),
      cstIcms: isNfse ? "" : clean(icms.cst),
      modBCST: item.icmsST && item.icmsST.hasST ? clean(item.icmsST.mode) || "?" : "",
      cBenef: clean(item.cBenef),
      cstIpi: item.ipi ? clean(item.ipi.cst) : "",
      cstPis: item.pis ? clean(item.pis.cst) : "",
      cstCofins: item.cofins ? clean(item.cofins.cst) : "",
      cstIbsCbs: ibs ? clean(ibs.cst) : "",
      cClassTrib: ibs ? clean(ibs.cClassTrib) : "",
      retencao: isNfse ? (D(meta.retentions || 0).compare(0) > 0 ? "Com retencao" : "Sem retencao") : "",
    };
  }

  function valuesOf(item) {
    const icms = item.icms || {};
    const st = item.icmsST && item.icmsST.hasST ? item.icmsST : null;
    const ibs = item.ibsCbs && item.ibsCbs.present ? item.ibsCbs : null;
    return {
      vProd: item.total || 0,
      bcIcms: icms.base || 0,
      icms: icms.value || 0,
      bcSt: st ? st.base || 0 : 0,
      st: st ? st.value || 0 : 0,
      ipi: item.ipi ? item.ipi.value || 0 : 0,
      pis: item.pis ? item.pis.value || 0 : 0,
      cofins: item.cofins ? item.cofins.value || 0 : 0,
      ibs: ibs ? ibs.ibs || 0 : 0,
      cbs: ibs && ibs.cbs ? ibs.cbs.value || 0 : 0,
    };
  }

  function observedOf(item) {
    const icms = item.icms || {};
    const st = item.icmsST && item.icmsST.hasST ? item.icmsST : null;
    return {
      aliquotaIcms: item.icms ? D(icms.rateRaw || icms.rate || 0).toString() : null,
      reducaoIcms: icms.reduction ? D(icms.reduction).toString() : null,
      aliquotaSt: st ? D(st.rateRaw || st.rate || 0).toString() : null,
      mva: st && st.mvaRawUsed ? `${D(st.mvaRawUsed).toString(4)}${st.mvaStatus === "inferred" ? " (inferida)" : ""}` : null,
      ncm: clean(item.ncm) && item.ncm !== "Servico" ? item.ncm : null,
    };
  }

  function documentLabel(summary) {
    if (!summary.number) return summary.file;
    return `NF ${summary.number}${summary.series ? `/${summary.series}` : ""} (${summary.file})`;
  }

  function createBatch() {
    const documents = [];
    const duplicates = [];
    const seenKeys = new Map();
    const scenarios = new Map();
    const occurrences = new Map();

    function addScenarioItem(summary, analysis, item) {
      const scenario = scenarioOf(analysis, item);
      const id = SCENARIO_FIELDS.map((field) => scenario[field.key]).join("|");
      let entry = scenarios.get(id);
      if (!entry) {
        entry = { chave: scenario, documentos: new Set(), itens: 0, somas: Object.fromEntries(SUM_FIELDS.map((field) => [field.key, D(0)])), aliquotasIcms: new Set(), reducoesIcms: new Set(), aliquotasSt: new Set(), mvas: new Set(), ncms: new Map(), exemplos: [] };
        scenarios.set(id, entry);
      }
      entry.itens += 1;
      if (!entry.documentos.has(summary.id)) {
        entry.documentos.add(summary.id);
        if (entry.exemplos.length < MAX_EXAMPLES) entry.exemplos.push(documentLabel(summary));
      }
      const values = valuesOf(item);
      SUM_FIELDS.forEach((field) => { entry.somas[field.key] = entry.somas[field.key].add(values[field.key]); });
      const observed = observedOf(item);
      if (observed.aliquotaIcms !== null) entry.aliquotasIcms.add(observed.aliquotaIcms);
      if (observed.reducaoIcms !== null) entry.reducoesIcms.add(observed.reducaoIcms);
      if (observed.aliquotaSt !== null) entry.aliquotasSt.add(observed.aliquotaSt);
      if (observed.mva !== null) entry.mvas.add(observed.mva);
      if (observed.ncm) entry.ncms.set(observed.ncm, (entry.ncms.get(observed.ncm) || 0) + 1);
    }

    function addOccurrences(summary, validations) {
      validations.forEach((issue) => {
        if (IGNORED_RULES.has(issue.ruleId)) return;
        let entry = occurrences.get(issue.ruleId);
        if (!entry) {
          entry = { ruleId: issue.ruleId, severidade: issue.severity, titulo: String(issue.title || "").replace(/^Item [^:]+:\s*/, ""), ocorrencias: 0, documentos: new Set(), exemplos: [] };
          occurrences.set(issue.ruleId, entry);
        }
        entry.ocorrencias += 1;
        if (!entry.documentos.has(summary.id)) {
          entry.documentos.add(summary.id);
          if (entry.exemplos.length < MAX_EXAMPLES) entry.exemplos.push(documentLabel(summary) + (issue.item ? ` item ${issue.item}` : ""));
        }
      });
    }

    function add(name, text) {
      const file = String(name || `arquivo-${documents.length + 1}.xml`);
      const result = XmlAnalyzer.analyzeXml(text);
      if (!result.ok) {
        const failure = { id: documents.length, file, status: "falha", motivo: result.message, tipoFalha: result.kind };
        documents.push(failure);
        return failure;
      }
      const { analysis } = result;
      const { invoice, parties, totals, items, validations } = analysis;
      const key = clean(invoice.key);
      if (key && seenKeys.has(key)) {
        const duplicate = { file, chave: key, primeiroArquivo: seenKeys.get(key) };
        duplicates.push(duplicate);
        return { status: "duplicata", ...duplicate };
      }
      if (key) seenKeys.set(key, file);
      const counts = { error: 0, warn: 0, info: 0 };
      validations.forEach((issue) => { counts[issue.severity] = (counts[issue.severity] || 0) + 1; });
      const summary = {
        id: documents.length,
        file,
        status: "ok",
        documentType: invoice.documentType,
        key,
        number: clean(invoice.number),
        series: clean(invoice.series),
        model: clean(invoice.model),
        issuedAt: clean(invoice.issuedAt),
        operationType: clean(invoice.operationType),
        issuer: { document: clean(parties.issuer.document), name: clean(parties.issuer.name), uf: clean(parties.issuer.uf) },
        recipient: { document: clean(parties.recipient.document), name: clean(parties.recipient.name), uf: clean(parties.recipient.uf) },
        vNF: totals.vNF || 0,
        itemCount: items.length,
        errors: counts.error,
        warnings: counts.warn,
      };
      documents.push(summary);
      items.forEach((item) => addScenarioItem(summary, analysis, item));
      addOccurrences(summary, validations);
      return summary;
    }

    // Arquivo que nem chegou a ser lido (erro de leitura no navegador/disco).
    function addFailure(name, reason) {
      const failure = { id: documents.length, file: String(name || `arquivo-${documents.length + 1}.xml`), status: "falha", motivo: reason || "Nao foi possivel ler o arquivo.", tipoFalha: "read" };
      documents.push(failure);
      return failure;
    }

    function result() {
      const severityOrder = { error: 0, warn: 1, info: 2 };
      const cenarios = Array.from(scenarios.values())
        .sort((a, b) => b.documentos.size - a.documentos.size || b.itens - a.itens)
        .map((entry, index) => ({
          id: `C${String(index + 1).padStart(3, "0")}`,
          chave: entry.chave,
          documentos: entry.documentos.size,
          itens: entry.itens,
          somas: Object.fromEntries(SUM_FIELDS.map((field) => [field.key, entry.somas[field.key].round(2).toNumber()])),
          aliquotasIcms: sortNumeric(entry.aliquotasIcms),
          reducoesIcms: sortNumeric(entry.reducoesIcms),
          aliquotasSt: sortNumeric(entry.aliquotasSt),
          mvas: Array.from(entry.mvas).sort(),
          ncms: Array.from(entry.ncms.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, MAX_NCMS).map(([ncm, itens]) => ({ ncm, itens })),
          ncmsDistintos: entry.ncms.size,
          variacao: entry.aliquotasIcms.size > 1 || entry.aliquotasSt.size > 1 || entry.reducoesIcms.size > 1,
          exemplos: entry.exemplos.slice(),
        }));
      const ocorrencias = Array.from(occurrences.values())
        .sort((a, b) => (severityOrder[a.severidade] ?? 3) - (severityOrder[b.severidade] ?? 3) || b.documentos.size - a.documentos.size)
        .map((entry) => ({ ruleId: entry.ruleId, severidade: entry.severidade, titulo: entry.titulo, ocorrencias: entry.ocorrencias, documentos: entry.documentos.size, exemplos: entry.exemplos.slice() }));
      const analisados = documents.filter((doc) => doc.status === "ok");
      return {
        resumo: {
          arquivos: documents.length + duplicates.length,
          analisados: analisados.length,
          falhas: documents.length - analisados.length,
          duplicatas: duplicates.length,
          itens: analisados.reduce((total, doc) => total + doc.itemCount, 0),
          cenarios: cenarios.length,
          cenariosComVariacao: cenarios.filter((entry) => entry.variacao).length,
          valorTotal: analisados.reduce((total, doc) => total.add(doc.vNF), D(0)).round(2).toNumber(),
        },
        documentos: documents.slice(),
        duplicatas: duplicates.slice(),
        cenarios,
        ocorrencias,
      };
    }

    return { add, addFailure, result };
  }

  function sortNumeric(set) {
    return Array.from(set).sort((a, b) => D(a).compare(b));
  }

  function analyzeBatch(files) {
    const batch = createBatch();
    (files || []).forEach((entry) => batch.add(entry.name, entry.text));
    return batch.result();
  }

  // ---------------------------------------------------------------------
  // CSV no padrao do Excel em portugues: ";" como separador, virgula
  // decimal, UTF-8 com BOM e CRLF.
  // ---------------------------------------------------------------------
  const BOM = "﻿";

  function csvCell(value) {
    const text = value === null || value === undefined ? "" : String(value);
    return /[;"\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  }

  function csvNumber(value) {
    return D(value || 0).toString(2).replace(".", ",");
  }

  function csvRate(value) {
    return String(value).replace(".", ",");
  }

  function toCsv(header, rows) {
    return BOM + [header, ...rows].map((row) => row.map(csvCell).join(";")).join("\r\n") + "\r\n";
  }

  function scenariosCsv(result) {
    const header = ["Cenario", ...SCENARIO_FIELDS.map((field) => field.label), "Notas", "Itens", ...SUM_FIELDS.map((field) => field.label), "Aliquotas ICMS", "Reducoes BC ICMS", "Aliquotas ST", "MVA", "NCMs (itens)", "NCMs distintos", "Variacao de aliquota", "Exemplos"];
    const rows = result.cenarios.map((entry) => [
      entry.id,
      ...SCENARIO_FIELDS.map((field) => entry.chave[field.key]),
      entry.documentos,
      entry.itens,
      ...SUM_FIELDS.map((field) => csvNumber(entry.somas[field.key])),
      entry.aliquotasIcms.map(csvRate).join(" / "),
      entry.reducoesIcms.map(csvRate).join(" / "),
      entry.aliquotasSt.map(csvRate).join(" / "),
      entry.mvas.map(csvRate).join(" / "),
      entry.ncms.map((ncm) => `${ncm.ncm} (${ncm.itens})`).join(", "),
      entry.ncmsDistintos,
      entry.variacao ? "Sim" : "Nao",
      entry.exemplos.join(" | "),
    ]);
    return toCsv(header, rows);
  }

  function occurrencesCsv(result) {
    const header = ["Regra", "Severidade", "Titulo", "Ocorrencias", "Notas afetadas", "Exemplos"];
    const label = { error: "Erro", warn: "Alerta", info: "Info" };
    const rows = result.ocorrencias.map((entry) => [entry.ruleId, label[entry.severidade] || entry.severidade, entry.titulo, entry.ocorrencias, entry.documentos, entry.exemplos.join(" | ")]);
    return toCsv(header, rows);
  }

  function documentsCsv(result) {
    const header = ["Arquivo", "Status", "Tipo", "Chave", "Numero", "Serie", "Emissao", "Emitente", "CNPJ/CPF emitente", "UF emitente", "Destinatario", "UF destino", "Valor total", "Itens", "Erros", "Alertas", "Motivo"];
    const rows = result.documentos.map((doc) => doc.status === "ok"
      ? [doc.file, "Analisado", doc.documentType === "nfse" ? "NFS-e" : `NF-e ${doc.model}`, doc.key, doc.number, doc.series, doc.issuedAt, doc.issuer.name, doc.issuer.document, doc.issuer.uf, doc.recipient.name, doc.recipient.uf, csvNumber(doc.vNF), doc.itemCount, doc.errors, doc.warnings, ""]
      : [doc.file, "Falha", "", "", "", "", "", "", "", "", "", "", "", "", "", "", doc.motivo]);
    result.duplicatas.forEach((dup) => rows.push([dup.file, "Duplicata", "", dup.chave, "", "", "", "", "", "", "", "", "", "", "", "", `Mesma chave de ${dup.primeiroArquivo}`]));
    return toCsv(header, rows);
  }

  return { SCENARIO_FIELDS, SUM_FIELDS, createBatch, analyzeBatch, scenariosCsv, occurrencesCsv, documentsCsv };
});
