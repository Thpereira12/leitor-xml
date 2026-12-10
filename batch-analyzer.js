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

  // Evidencia de composicao da base por tributo no item (passo 4a).
  const BASE_TAXES = ["ICMS", "IPI", "PIS", "COFINS"];

  function baseEvidenceOf(item) {
    const values = {
      product: item.total || 0,
      discount: item.discount || 0,
      freight: item.freight || 0,
      insurance: item.insurance || 0,
      other: item.other || 0,
      ipi: item.ipi ? item.ipi.value || 0 : 0,
      icms: item.icms ? item.icms.value || 0 : 0,
    };
    const groups = { ICMS: item.icms, IPI: item.ipi, PIS: item.pis, COFINS: item.cofins };
    const evidence = {};
    BASE_TAXES.forEach((tax) => {
      const group = groups[tax];
      if (!group || !(group.base > 0)) return;
      evidence[tax] = FiscalEngine.analyzeBaseComposition({
        tax,
        values,
        base: group.baseRaw || group.base,
        reduction: tax === "ICMS" ? group.reduction || 0 : 0,
      });
    });
    return evidence;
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
        entry = { chave: scenario, documentos: new Set(), itens: 0, somas: Object.fromEntries(SUM_FIELDS.map((field) => [field.key, D(0)])), aliquotasIcms: new Set(), reducoesIcms: new Set(), aliquotasSt: new Set(), mvas: new Set(), ncms: new Map(), exemplos: [], st: {}, bases: {} };
        scenarios.set(id, entry);
      }
      entry.itens += 1;
      if (!entry.documentos.has(summary.id)) {
        entry.documentos.add(summary.id);
        if (entry.exemplos.length < MAX_EXAMPLES) entry.exemplos.push({ documento: summary.id, label: documentLabel(summary) });
      }
      const values = valuesOf(item);
      SUM_FIELDS.forEach((field) => { entry.somas[field.key] = entry.somas[field.key].add(values[field.key]); });
      const observed = observedOf(item);
      if (observed.aliquotaIcms !== null) entry.aliquotasIcms.add(observed.aliquotaIcms);
      if (observed.reducaoIcms !== null) entry.reducoesIcms.add(observed.reducaoIcms);
      if (observed.aliquotaSt !== null) entry.aliquotasSt.add(observed.aliquotaSt);
      if (observed.mva !== null) entry.mvas.add(observed.mva);
      if (observed.ncm) entry.ncms.set(observed.ncm, (entry.ncms.get(observed.ncm) || 0) + 1);
      const evidence = baseEvidenceOf(item);
      Object.keys(evidence).forEach((tax) => {
        const found = evidence[tax];
        const bucket = entry.bases[tax] || (entry.bases[tax] = { itens: 0, naoReproduzidos: 0, arredondamento: 0, ambiguos: 0, componentes: new Map() });
        bucket.itens += 1;
        if (found.classification === "divergent") {
          bucket.naoReproduzidos += 1;
          return;
        }
        if (found.classification === "rounding") bucket.arredondamento += 1;
        if (found.ambiguous) bucket.ambiguos += 1;
        // Ambiguo: mais de uma combinacao reproduz a base; nao serve de evidencia por componente.
        if (found.ambiguous) return;
        found.included.filter((key) => key !== "product").forEach((key) => {
          const component = bucket.componentes.get(key) || { incluido: 0, excluido: 0 };
          component.incluido += 1;
          bucket.componentes.set(key, component);
        });
        found.excluded.forEach((key) => {
          const component = bucket.componentes.get(key) || { incluido: 0, excluido: 0 };
          component.excluido += 1;
          bucket.componentes.set(key, component);
        });
      });
      const stStatus = item.icmsST && item.icmsST.hasST && item.icmsST.analysis ? item.icmsST.analysis.status : null;
      if (stStatus) entry.st[stStatus] = (entry.st[stStatus] || 0) + 1;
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
          if (entry.exemplos.length < MAX_EXAMPLES) entry.exemplos.push({ documento: summary.id, item: issue.item || null, label: documentLabel(summary) + (issue.item ? ` item ${issue.item}` : "") });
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
        purpose: clean(invoice.purpose),
        issuer: { document: clean(parties.issuer.document), name: clean(parties.issuer.name), uf: clean(parties.issuer.uf), crt: clean(parties.issuer.crt) },
        recipient: { document: clean(parties.recipient.document), name: clean(parties.recipient.name), uf: clean(parties.recipient.uf) },
        vNF: totals.vNF || 0,
        itemCount: items.length,
        errors: counts.error,
        warnings: counts.warn,
        totalsDivergent: (analysis.totalChecks || []).filter((check) => check.status === "divergent").map((check) => check.label),
        totalsNotChecked: (analysis.totalChecks || []).filter((check) => check.status === "not-checked").map((check) => check.label),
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
          conferenciaSt: { ...entry.st },
          bases: withReductions(summarizeBases(entry.bases), entry.reducoesIcms),
          variacaoBase: Object.values(summarizeBases(entry.bases)).some((summary) => summary.variacao),
          exemplos: entry.exemplos.map((example) => example.label),
          exemplosRef: entry.exemplos.map((example) => ({ documento: example.documento })),
        }));
      const ocorrencias = Array.from(occurrences.values())
        .sort((a, b) => (severityOrder[a.severidade] ?? 3) - (severityOrder[b.severidade] ?? 3) || b.documentos.size - a.documentos.size)
        .map((entry) => ({ ruleId: entry.ruleId, severidade: entry.severidade, titulo: entry.titulo, ocorrencias: entry.ocorrencias, documentos: entry.documentos.size, exemplos: entry.exemplos.map((example) => example.label), exemplosRef: entry.exemplos.map((example) => ({ documento: example.documento, item: example.item })) }));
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
          cenariosComVariacaoBase: cenarios.filter((entry) => entry.variacaoBase).length,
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

  // Consolida a evidencia por componente: incluido / excluido / misto /
  // nao observado (valor zero em todos os itens, logo sem evidencia).
  function summarizeBases(bases) {
    return Object.fromEntries(BASE_TAXES.filter((tax) => bases[tax]).map((tax) => {
      const bucket = bases[tax];
      const definitions = FiscalEngine.BASE_COMPONENTS[tax];
      const componentes = definitions.map((definition) => {
        const seen = bucket.componentes.get(definition.key) || { incluido: 0, excluido: 0 };
        const situacao = !seen.incluido && !seen.excluido ? "nao-observado" : seen.incluido && seen.excluido ? "misto" : seen.incluido ? "incluido" : "excluido";
        return { chave: definition.key, rotulo: definition.label, sinal: definition.sign, incluido: seen.incluido, excluido: seen.excluido, situacao };
      });
      const included = componentes.filter((entry) => entry.situacao === "incluido");
      const formula = ["Mercadoria", ...included.map((entry) => `${entry.sinal < 0 ? "- " : "+ "}${entry.rotulo}`)].join(" ");
      return [tax, {
        itens: bucket.itens,
        reproduzidos: bucket.itens - bucket.naoReproduzidos,
        naoReproduzidos: bucket.naoReproduzidos,
        arredondamento: bucket.arredondamento,
        ambiguos: bucket.ambiguos,
        formula,
        naoInclui: componentes.filter((entry) => entry.situacao === "excluido").map((entry) => entry.rotulo),
        mistos: componentes.filter((entry) => entry.situacao === "misto").map((entry) => ({ rotulo: entry.rotulo, incluido: entry.incluido, excluido: entry.excluido })),
        naoObservados: componentes.filter((entry) => entry.situacao === "nao-observado").map((entry) => entry.rotulo),
        variacao: componentes.some((entry) => entry.situacao === "misto"),
      }];
    }));
  }

  function withReductions(bases, reductions) {
    if (bases.ICMS) bases.ICMS.reducoes = sortNumeric(reductions);
    return bases;
  }

  // Texto curto da evidencia de base, ex.:
  // "Mercadoria - Desconto + Frete; nao inclui IPI; misto: IPI (1 inclui, 2 excluem) [3 itens]"
  function baseLabel(summary) {
    if (!summary) return "";
    const parts = [summary.reproduzidos ? summary.formula : "base nao reproduzida"];
    if (summary.naoInclui.length) parts.push(`nao inclui ${summary.naoInclui.join(", ")}`);
    if (summary.reducoes && summary.reducoes.length) parts[0] = `(${parts[0]}) com reducao de BC ${summary.reducoes.map((value) => `${String(value).replace(".", ",")}%`).join(" / ")}`;
    if (summary.mistos.length) parts.push(`misto: ${summary.mistos.map((entry) => `${entry.rotulo} (${entry.incluido} ${entry.incluido === 1 ? "inclui" : "incluem"}, ${entry.excluido} ${entry.excluido === 1 ? "exclui" : "excluem"})`).join(", ")}`);
    if (summary.naoReproduzidos && summary.reproduzidos) parts.push(`${summary.naoReproduzidos} nao reproduzido(s)`);
    if (summary.ambiguos) parts.push(`${summary.ambiguos} ambiguo(s)`);
    return `${parts.join("; ")} [${summary.itens} ${summary.itens === 1 ? "item" : "itens"}]`;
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
    const header = ["Cenario", ...SCENARIO_FIELDS.map((field) => field.label), "Notas", "Itens", ...SUM_FIELDS.map((field) => field.label), "Aliquotas ICMS", "Reducoes BC ICMS", "Aliquotas ST", "MVA", ...BASE_TAXES.map((tax) => `Base ${tax} (evidencia)`), "Variacao de base", "NCMs (itens)", "NCMs distintos", "Variacao de aliquota", "Exemplos"];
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
      ...BASE_TAXES.map((tax) => baseLabel(entry.bases[tax])),
      entry.variacaoBase ? "Sim" : "Nao",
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

  // ---------------------------------------------------------------------
  // Relatorio Markdown para analise posterior por IA.
  //
  // Estrutura: front matter YAML (metadados) -> instrucoes de leitura para a
  // IA (dicionario dos dados) -> resumo e perfil do lote -> sinais calculados
  // (fatos, sem interpretacao) -> cenarios -> ocorrencias -> falhas -> JSON.
  // O metodo de analise NAO fica aqui: fica na skill ANALYSIS_SKILL.
  // Com anonimizar (padrao), nomes, CNPJ/CPF, chaves e nomes de arquivo sao
  // trocados por rotulos (E1, D1, Doc 3), porque o texto vai para fora.
  // ---------------------------------------------------------------------
  const REPORT_FORMAT_VERSION = "2";
  // Skill que contem o metodo de analise (o relatorio traz dados + dicionario).
  const ANALYSIS_SKILL = "analise-fiscal-lote-leitor-xml";
  const SEVERITY_LABEL = { error: "Erro", warn: "Alerta", info: "Info" };

  function mdCell(value) {
    const text = value === null || value === undefined || value === "" ? "-" : String(value);
    return text.replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
  }

  function mdTable(header, rows) {
    if (!rows.length) return "_Nenhum registro._\n";
    return [`| ${header.map(mdCell).join(" | ")} |`, `| ${header.map(() => "---").join(" | ")} |`, ...rows.map((row) => `| ${row.map(mdCell).join(" | ")} |`)].join("\n") + "\n";
  }

  function brl(value) {
    const [integer, fraction] = D(value || 0).toString(2).split(".");
    const negative = integer.startsWith("-");
    const digits = negative ? integer.slice(1) : integer;
    return `${negative ? "-" : ""}R$ ${digits.replace(/\B(?=(\d{3})+(?!\d))/g, ".")},${fraction || "00"}`;
  }

  const pct = (values) => (values && values.length ? values.map((value) => `${String(value).replace(".", ",")}%`).join(" / ") : "-");

  function yamlString(value) {
    return `"${String(value === null || value === undefined ? "" : value).replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
  }

  function countBy(list, keyOf) {
    const map = new Map();
    list.forEach((entry) => {
      const key = keyOf(entry) || "-";
      map.set(key, (map.get(key) || 0) + 1);
    });
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])));
  }

  // Data/hora local com fuso (ex.: 2026-12-09T21:30:00-03:00), nao UTC.
  function localIsoString(date) {
    const value = date || new Date();
    const offset = -value.getTimezoneOffset();
    const shifted = new Date(value.getTime() + offset * 60000).toISOString().slice(0, 19);
    const sign = offset >= 0 ? "+" : "-";
    const abs = Math.abs(offset);
    return `${shifted}${sign}${String(Math.floor(abs / 60)).padStart(2, "0")}:${String(abs % 60).padStart(2, "0")}`;
  }

  function batchMarkdown(result, options) {
    const opts = { anonimizar: true, titulo: "Relatorio de analise em lote - Leitor XML Fiscal", ...(options || {}) };
    const generatedAt = opts.geradoEm || localIsoString();
    const analyzed = result.documentos.filter((doc) => doc.status === "ok");
    const byId = new Map(result.documentos.map((doc) => [doc.id, doc]));

    // Rotulos estaveis para participantes quando anonimizado
    const issuerLabels = new Map();
    const recipientLabels = new Map();
    analyzed.forEach((doc) => {
      const issuerKey = doc.issuer.document || doc.issuer.name || `doc${doc.id}`;
      if (!issuerLabels.has(issuerKey)) issuerLabels.set(issuerKey, `E${issuerLabels.size + 1}`);
      const recipientKey = doc.recipient.document || doc.recipient.name || `doc${doc.id}`;
      if (!recipientLabels.has(recipientKey)) recipientLabels.set(recipientKey, `D${recipientLabels.size + 1}`);
    });
    const issuerOf = (doc) => {
      const label = issuerLabels.get(doc.issuer.document || doc.issuer.name || `doc${doc.id}`);
      return opts.anonimizar ? label : `${label} - ${doc.issuer.name || "-"} (${doc.issuer.document || "-"})`;
    };
    const docRef = (id, item) => {
      const doc = byId.get(id);
      if (!doc) return "-";
      const number = doc.number ? `NF ${doc.number}${doc.series ? `/${doc.series}` : ""}` : "";
      const base = opts.anonimizar ? (number ? `${number} [Doc ${id + 1}]` : `Doc ${id + 1}`) : `${number || "Documento"} (${doc.file})`;
      return item ? `${base} item ${item}` : base;
    };

    const dates = analyzed.map((doc) => String(doc.issuedAt || "").slice(0, 10)).filter((date) => /^\d{4}-\d{2}-\d{2}$/.test(date)).sort();
    const period = dates.length ? { inicio: dates[0], fim: dates[dates.length - 1] } : null;
    const r = result.resumo;
    const lines = [];
    const push = (...parts) => lines.push(...parts);

    // Front matter
    push("---",
      `tipo: relatorio-lote-leitor-xml`,
      `formato_versao: ${REPORT_FORMAT_VERSION}`,
      `gerado_em: ${yamlString(generatedAt)}`,
      `ferramenta: ${yamlString("Leitor XML Fiscal - analise local (nao substitui validacao oficial SEFAZ/prefeitura)")}`,
      `skill_analise: ${ANALYSIS_SKILL}`,
      `anonimizado: ${opts.anonimizar ? "true" : "false"}`,
      `arquivos: ${r.arquivos}`,
      `documentos_analisados: ${r.analisados}`,
      `falhas: ${r.falhas}`,
      `duplicatas: ${r.duplicatas}`,
      `itens: ${r.itens}`,
      `cenarios: ${r.cenarios}`,
      `cenarios_com_variacao: ${r.cenariosComVariacao}`,
      `cenarios_com_variacao_base: ${r.cenariosComVariacaoBase}`,
      `valor_total: ${D(r.valorTotal).toString(2)}`,
      `periodo_inicio: ${period ? yamlString(period.inicio) : "null"}`,
      `periodo_fim: ${period ? yamlString(period.fim) : "null"}`,
      "---", "");

    push(`# ${opts.titulo}`, "");

    push("## Como ler este relatorio", "",
      `Dicionario dos dados deste relatorio. O metodo de analise fica na skill \`${ANALYSIS_SKILL}\` (compativel com formato_versao ${REPORT_FORMAT_VERSION}): envie a skill antes deste arquivo.`, "",
      "- **Origem:** XMLs de NF-e/NFC-e e NFS-e analisados localmente pelo Leitor XML Fiscal. As conferencias sao matematicas e estruturais; **nao substituem** validacao por XSD, SEFAZ ou prefeitura.",
      "- **Cenario fiscal:** grupo de **itens** (nao de notas) com a mesma chave: documento, operacao, finalidade, CRT do emitente, UF origem/destino, idDest, indIEDest, indFinal, CFOP (ou codigo de servico), origem, CST/CSOSN do ICMS, modBCST (se houver ST), cBenef, CST de IPI/PIS/COFINS, CST do IBS/CBS, cClassTrib e retencao (NFS-e). Campos vazios nao se aplicam ao cenario.",
      "- **Valores observados** (aliquotas, reducao de BC, MVA, NCM) **nao** separam cenarios. Mais de uma aliquota ou reducao no mesmo cenario aparece como **variacao**: pode ser excecao legitima por NCM/UF ou erro de cadastro, e precisa de verificacao.",
      "- **MVA \"(inferida)\"** foi deduzida da propria base ST informada: e hipotese, nao conferencia independente.",
      "- **Composicao da base (evidencia):** por tributo (ICMS, IPI, PIS, COFINS), o leitor testa quais componentes do item (frete, seguro, outras despesas, desconto, IPI e, para PIS/COFINS, o ICMS) reproduzem a base informada no XML. Cada componente fica **incluido**, **nao inclui** (presente no item, mas fora da base), **misto** (incluido em uns itens e excluido em outros: variacao a investigar) ou **nao observado** (valor zero em todos os itens: sem evidencia, precisa ser definido). E evidencia do que foi praticado, **nao** a regra correta. Itens **ambiguos** (mais de uma combinacao reproduz a base) e **nao reproduzidos** nao contam como evidencia.",
      "- **Conferencia ST por item:** `success` reproduz o XML; `hypothesis` reproduz o imposto, mas a base depende de MVA inferida; `rounding` diferenca de arredondamento; `divergent` nao reproduz; `not-checked` faltam dados.",
      "- **\"Nao conferido\"** significa que o leitor nao tinha dados ou formula comprovada para conferir; **nao** e o mesmo que correto.",
      "- **Regras (`ruleId`)** sao identificadores estaveis das validacoes do leitor (ex.: `CBENEF.AUSENTE`, `TOTAL.VPROD`).",
      "- **Limitacoes conhecidas:** NFS-e Nacional ainda sem leitura de numero, emitente e codigo de servico (cTribNac); a tabela de cClassTrib nao e validada quanto a existencia; nao ha tabelas de aliquota interna por UF nem MVA por NCM, entao o leitor confere a coerencia interna da nota, nao se a tributacao escolhida esta correta.",
      opts.anonimizar ? "- **Anonimizacao:** emitentes (E1, E2...) e destinatarios (D1, D2...) foram substituidos por rotulos; documentos aparecem como `Doc n`. UFs, CFOP, CST e valores sao reais." : "- **Atencao:** este relatorio contem nomes, CNPJ/CPF e nomes de arquivo reais.",
      "");

    push("## Resumo do lote", "");
    push(mdTable(["Indicador", "Valor"], [
      ["Arquivos recebidos", r.arquivos],
      ["Documentos analisados", r.analisados],
      ["Falhas de leitura/analise", r.falhas],
      ["Duplicatas (mesma chave)", r.duplicatas],
      ["Itens analisados", r.itens],
      ["Cenarios fiscais", r.cenarios],
      ["Cenarios com variacao de aliquota/reducao", r.cenariosComVariacao],
      ["Cenarios com variacao de composicao de base", r.cenariosComVariacaoBase],
      ["Valor total dos documentos", brl(r.valorTotal)],
      ["Periodo de emissao", period ? `${period.inicio} a ${period.fim}` : "-"],
    ]));

    push("## Perfil do lote", "");
    push("### Emitentes", "");
    const issuers = new Map();
    analyzed.forEach((doc) => {
      const label = issuerOf(doc);
      const current = issuers.get(label) || { uf: doc.issuer.uf, crt: doc.issuer.crt, docs: 0, valor: D(0) };
      current.docs += 1;
      current.valor = current.valor.add(doc.vNF);
      issuers.set(label, current);
    });
    push(mdTable(["Emitente", "UF", "CRT", "Documentos", "Valor"], Array.from(issuers.entries()).sort((a, b) => b[1].docs - a[1].docs).map(([label, entry]) => [label, entry.uf, entry.crt, entry.docs, brl(entry.valor.toNumber())])));
    push("### Tipo de documento e operacao", "");
    push(mdTable(["Tipo", "Operacao", "Finalidade", "Documentos"], countBy(analyzed, (doc) => `${doc.documentType === "nfse" ? "NFS-e" : `NF-e ${doc.model}`}|${doc.operationType || "-"}|${doc.purpose || "-"}`).map(([key, count]) => [...key.split("|"), count])));
    push("### Fluxo por UF (origem -> destino)", "");
    push(mdTable(["UF origem", "UF destino", "Documentos"], countBy(analyzed, (doc) => `${doc.issuer.uf || "-"}|${doc.recipient.uf || "-"}`).map(([key, count]) => [...key.split("|"), count])));

    // Sinais calculados
    push("## Sinais para analise", "", "Fatos extraidos automaticamente; a interpretacao fica para a analise.", "");
    const signals = [];
    result.cenarios.filter((entry) => entry.variacao).forEach((entry) => signals.push(`**${entry.id}** tem variacao: ICMS ${pct(entry.aliquotasIcms)}${entry.reducoesIcms.length ? `, reducao ${pct(entry.reducoesIcms)}` : ""}${entry.aliquotasSt.length ? `, ST ${pct(entry.aliquotasSt)}` : ""} (CFOP ${entry.chave.cfop || "-"}, CST ${entry.chave.cstIcms || "-"}).`));
    result.cenarios.filter((entry) => entry.mvas.some((mva) => /inferida/.test(mva))).forEach((entry) => signals.push(`**${entry.id}** usa MVA inferida (${entry.mvas.join(" / ")}): a base ST nao foi conferida de forma independente.`));
    result.cenarios.forEach((entry) => BASE_TAXES.forEach((tax) => {
      const base = entry.bases[tax];
      if (!base) return;
      if (base.mistos.length) signals.push(`**${entry.id}** base de ${tax} mista: ${base.mistos.map((mix) => `${mix.rotulo} incluido em ${mix.incluido} e excluido em ${mix.excluido} item(ns)`).join("; ")}.`);
      if (base.naoReproduzidos) signals.push(`**${entry.id}** base de ${tax} nao reproduzida em ${base.naoReproduzidos} de ${base.itens} item(ns) por nenhuma combinacao de componentes.`);
    }));
    result.cenarios.filter((entry) => entry.conferenciaSt.divergent).forEach((entry) => signals.push(`**${entry.id}** tem ${entry.conferenciaSt.divergent} item(ns) com ICMS-ST divergente do recalculo.`));
    result.ocorrencias.filter((entry) => entry.severidade === "error").forEach((entry) => signals.push(`Erro recorrente \`${entry.ruleId}\` (${entry.titulo}) em ${entry.documentos} documento(s).`));
    const divergentTotals = countBy(analyzed.flatMap((doc) => doc.totalsDivergent || []), (label) => label);
    divergentTotals.forEach(([label, count]) => signals.push(`Total **${label}** divergente em ${count} documento(s).`));
    const notChecked = countBy(analyzed.flatMap((doc) => doc.totalsNotChecked || []), (label) => label);
    notChecked.forEach(([label, count]) => signals.push(`Total **${label}** nao conferido em ${count} documento(s) (falta dado ou formula comprovada).`));
    if (r.falhas) signals.push(`${r.falhas} arquivo(s) nao puderam ser analisados (ver Falhas).`);
    if (r.duplicatas) signals.push(`${r.duplicatas} arquivo(s) duplicados foram ignorados na soma.`);
    push(signals.length ? signals.map((signal) => `- ${signal}`).join("\n") + "\n" : "_Nenhum sinal automatico._\n");

    // Cenarios
    push("## Cenarios fiscais", "");
    const keyFields = SCENARIO_FIELDS.filter((field) => result.cenarios.some((entry) => entry.chave[field.key]));
    push("### Visao geral", "");
    push(mdTable(["Cenario", "Documento", "Operacao", "UF", "CFOP", "Origem/CST ICMS", "cBenef", "IBS/CBS", "Notas", "Itens", "Valor itens", "Aliq. ICMS", "Variacao"],
      result.cenarios.map((entry) => [
        entry.id, entry.chave.documento, entry.chave.operacao,
        entry.chave.ufOrigem || entry.chave.ufDestino ? `${entry.chave.ufOrigem || "?"}->${entry.chave.ufDestino || "?"}` : "-",
        entry.chave.cfop, [entry.chave.origem, entry.chave.cstIcms].filter(Boolean).join("/"),
        entry.chave.cBenef, [entry.chave.cstIbsCbs, entry.chave.cClassTrib].filter(Boolean).join(" / "),
        entry.documentos, entry.itens, brl(entry.somas.vProd), pct(entry.aliquotasIcms), entry.variacao ? "SIM" : "nao",
      ])));
    push("### Detalhe por cenario", "");
    result.cenarios.forEach((entry) => {
      push(`#### ${entry.id}${entry.variacao ? " (variacao)" : ""}`, "");
      push("**Chave fiscal**", "");
      push(keyFields.filter((field) => entry.chave[field.key]).map((field) => `- ${field.label}: \`${entry.chave[field.key]}\``).join("\n"), "");
      push("**Volume e valores**", "");
      push(`- Documentos: ${entry.documentos} | Itens: ${entry.itens}`);
      push(`- ${SUM_FIELDS.filter((field) => entry.somas[field.key]).map((field) => `${field.label}: ${brl(entry.somas[field.key])}`).join(" | ") || "Sem valores"}`, "");
      push("**Valores observados**", "");
      push(`- Aliquotas ICMS: ${pct(entry.aliquotasIcms)}`);
      if (entry.reducoesIcms.length) push(`- Reducoes de BC ICMS: ${pct(entry.reducoesIcms)}`);
      if (entry.aliquotasSt.length) push(`- Aliquotas ST: ${pct(entry.aliquotasSt)}`);
      if (entry.mvas.length) push(`- MVA: ${entry.mvas.join(" / ")}`);
      const st = Object.entries(entry.conferenciaSt);
      if (st.length) push(`- Conferencia ST (itens): ${st.map(([status, count]) => `${status}: ${count}`).join(", ")}`);
      const bases = BASE_TAXES.filter((tax) => entry.bases[tax]);
      if (bases.length) {
        push("", "**Composicao da base (evidencia)**", "");
        bases.forEach((tax) => {
          const base = entry.bases[tax];
          const details = [];
          if (base.naoObservados.length) details.push(`nao observado: ${base.naoObservados.join(", ")}`);
          push(`- ${tax}: ${baseLabel(base)}${details.length ? ` (${details.join("; ")})` : ""}`);
        });
        push("");
      }
      if (entry.ncms.length) push(`- NCMs (itens): ${entry.ncms.map((ncm) => `${ncm.ncm} (${ncm.itens})`).join(", ")}${entry.ncmsDistintos > entry.ncms.length ? ` e mais ${entry.ncmsDistintos - entry.ncms.length}` : ""}`);
      push(`- Exemplos: ${entry.exemplosRef.map((ref) => docRef(ref.documento)).join("; ") || "-"}`, "");
    });

    push("## Ocorrencias por regra", "");
    push(mdTable(["Severidade", "Regra", "Descricao", "Documentos", "Ocorrencias", "Exemplos"],
      result.ocorrencias.map((entry) => [SEVERITY_LABEL[entry.severidade] || entry.severidade, `\`${entry.ruleId}\``, entry.titulo, entry.documentos, entry.ocorrencias, entry.exemplosRef.map((ref) => docRef(ref.documento, ref.item)).join("; ")])));

    push("## Falhas e duplicatas", "");
    const failures = result.documentos.filter((doc) => doc.status !== "ok");
    push(mdTable(["Arquivo", "Situacao", "Motivo"], [
      ...failures.map((doc) => [opts.anonimizar ? `Doc ${doc.id + 1}` : doc.file, "Falha", doc.motivo]),
      ...result.duplicatas.map((dup, index) => [opts.anonimizar ? `Duplicata ${index + 1}` : dup.file, "Duplicata", opts.anonimizar ? "Mesma chave de acesso de outro arquivo do lote" : `Mesma chave de ${dup.primeiroArquivo}`]),
    ]));

    // Dados estruturados
    const data = {
      formato_versao: REPORT_FORMAT_VERSION,
      resumo: r,
      cenarios: result.cenarios.map((entry) => ({
        id: entry.id,
        chave: Object.fromEntries(SCENARIO_FIELDS.filter((field) => entry.chave[field.key]).map((field) => [field.key, entry.chave[field.key]])),
        documentos: entry.documentos,
        itens: entry.itens,
        somas: Object.fromEntries(Object.entries(entry.somas).filter(([, value]) => value)),
        aliquotasIcms: entry.aliquotasIcms,
        reducoesIcms: entry.reducoesIcms,
        aliquotasSt: entry.aliquotasSt,
        mvas: entry.mvas,
        conferenciaSt: entry.conferenciaSt,
        bases: entry.bases,
        variacaoBase: entry.variacaoBase,
        ncms: entry.ncms,
        variacao: entry.variacao,
      })),
      ocorrencias: result.ocorrencias.map((entry) => ({ ruleId: entry.ruleId, severidade: entry.severidade, titulo: entry.titulo, documentos: entry.documentos, ocorrencias: entry.ocorrencias })),
    };
    push("## Dados estruturados (JSON)", "", "Mesmo conteudo dos cenarios e ocorrencias, para processamento automatico.", "", "```json", JSON.stringify(data, null, 2), "```", "");

    return lines.join("\n");
  }

  return { SCENARIO_FIELDS, SUM_FIELDS, createBatch, analyzeBatch, scenariosCsv, occurrencesCsv, documentsCsv, batchMarkdown, localIsoString, baseLabel, BASE_TAXES, REPORT_FORMAT_VERSION, ANALYSIS_SKILL };
});
