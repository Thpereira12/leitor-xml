/*
 * Nucleo de analise do Leitor XML (sem interface).
 * Le o XML, monta o modelo da nota, roda conferencias e validacoes e gera o
 * relatorio. Roda no navegador (DOMParser nativo) e no Node (@xmldom/xmldom),
 * o que permite testes automatizados e analise em lote.
 */
(function (root, factory) {
  const isNode = typeof module === "object" && module.exports;
  const fiscal = isNode ? require("./fiscal-engine.js") : root.FiscalEngine;
  const ibsCbs = isNode ? require("./ibs-cbs-engine.js") : root.IbsCbsEngine;
  const data = isNode ? require("./fiscal-data.js") : root.FiscalData;
  const xmlApi = typeof root.DOMParser === "function"
    ? { DOMParser: root.DOMParser, XMLSerializer: root.XMLSerializer }
    : require("@xmldom/xmldom");
  const api = factory(fiscal, ibsCbs, xmlApi, data);
  if (isNode) module.exports = api;
  else root.XmlAnalyzer = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function (FiscalEngine, IbsCbsEngine, xmlApi, FiscalData) {
  "use strict";


  const money = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
  const number = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 4 });

  const totalKeys = ["vProd", "vNF", "vBC", "vICMS", "vBCST", "vST", "vIPI", "vPIS", "vCOFINS", "vFrete", "vSeg", "vDesc", "vOutro", "vII", "vICMSDeson", "vFCPST", "vIPIDevol"];
  const icmsSTBaseModes = {
    0: "Preco tabelado ou maximo sugerido",
    1: "Lista negativa",
    2: "Lista positiva",
    3: "Lista neutra",
    4: "Margem de Valor Agregado",
    5: "Pauta",
    6: "Valor da operacao",
  };
  const textTags = ["natOp", "xNome", "xFant", "xLgr", "xCpl", "xEnder", "xBairro", "xMun", "xPais", "xProd", "uCom", "uTrib", "esp", "infAdProd", "infCpl", "xContato", "email", "Discriminacao", "RazaoSocial", "NomeFantasia", "Endereco", "Bairro"];
  const generalTextPattern = /^[A-Za-z0-9\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u00FF .,;:/()\-+'"_%@&$\u00BA\u00AA]*$/;
  // Tabelas versionadas (data/*.js). Sem vigencia por enquanto: carregadas uma vez.
  const knownTaxCodes = Object.fromEntries(FiscalData.tabela("cst-dominios").registros.map((entry) => [entry.tributo, entry.codigos]));
  const nfseRetentionTable = FiscalData.tabela("nfse-tpretpiscofins").registros;
  const nfsePisCofinsRetentionCodes = Object.fromEntries(nfseRetentionTable.map((entry) => [entry.codigo, entry.descricao]));
  const nfsePisCofinsRetentionWithValue = new Set(nfseRetentionTable.filter((entry) => entry.exigeValorRetido).map((entry) => entry.codigo));
  const nfsePisCofinsTransitionalCodes = nfseRetentionTable.filter((entry) => entry.transitorio).map((entry) => entry.codigo);
  const spCBenefVersion = FiscalData.tabela("cbenef-sp").fonte.versao;

  // CST que exige cBenef em SP, na data de emissao (null = nao exige).
  function cBenefRequirement(cst, issuedAt) {
    const result = FiscalData.vigente("cbenef-sp", { data: issuedAt, tipo: "cst-exige-cbenef", cst: String(cst || "").trim(), uf: "SP" });
    return result.registro ? result.registro.motivo : null;
  }

  function spCBenefPattern(issuedAt) {
    const result = FiscalData.vigente("cbenef-sp", { data: issuedAt, tipo: "formato", uf: "SP" });
    return result.registro ? new RegExp(result.registro.padrao) : null;
  }

  function buildAnalysis(doc, rawXml, formattedXml, rawIssues) {
    const documentType = detectDocumentType(doc);
    if (documentType === "nfse") return buildNfseAnalysis(doc, rawXml, formattedXml, rawIssues);
    return buildNfeAnalysis(doc, rawXml, formattedXml, rawIssues, documentType);
  }

  function detectDocumentType(doc) {
    if (first(doc, "NFe") && first(first(doc, "NFe"), "infNFe")) return "nfe";
    if (["Nfse", "NFSe", "NfseProc", "CompNfse", "InfNfse", "infNFSe", "ListaNfse", "DeclaracaoPrestacaoServico", "InfDeclaracaoPrestacaoServico", "DPS", "infDPS"].some((tag) => first(doc, tag))) return "nfse";
    return "unknown";
  }

  function buildNfeAnalysis(doc, rawXml, formattedXml, rawIssues, documentType) {
    const nfe = first(doc, "NFe");
    const infNFe = first(nfe, "infNFe");
    const ide = child(infNFe, "ide");
    const emit = child(infNFe, "emit");
    const dest = child(infNFe, "dest");
    const icmsTot = first(infNFe, "ICMSTot");
    if (!nfe || !infNFe || !ide || !icmsTot) {
      throw new Error("Nao encontrei uma estrutura fiscal valida. Confira se o XML contem NFe/infNFe/ICMSTot ou NFS-e com Nfse/InfNfse/Servico/InfDeclaracaoPrestacaoServico.");
    }

    const totals = readTotals(icmsTot);
    const items = all(infNFe, "det").map(readItem);
    const invoice = readInvoice(doc, infNFe, ide);
    invoice.documentType = documentType;
    invoice.schemaVersion = infNFe.getAttribute("versao") || nfe.getAttribute("versao") || "-";
    const parties = { issuer: readParty(emit), recipient: readParty(dest) };
    const taxSummary = summarizeTaxes(items);
    const imports = items.flatMap((item) => item.imports);
    const stItems = items.filter((item) => item.icmsST.hasST);
    const totalChecks = buildTotalChecks(totals, items);
    const ibsCbs = buildIbsCbsAnalysis(invoice, items, readIbsCbsTotals(first(infNFe, "total")));
    const validations = validateAnalysis({ doc, rawXml, rawIssues, invoice, parties, totals, items, totalChecks, ibsCbs });
    const report = buildReport({ invoice, parties, totals, items, taxSummary, imports, stItems, validations, totalChecks, ibsCbs });

    return { doc, formattedXml, invoice, parties, totals, items, taxSummary, imports, stItems, totalChecks, ibsCbs, validations, report };
  }

  function buildNfseAnalysis(doc, rawXml, formattedXml, rawIssues) {
    const nfse = first(doc, "Nfse") || first(doc, "CompNfse") || doc.documentElement;
    const infNfse = first(doc, "InfNfse") || nfse;
    const servico = first(doc, "Servico") || first(doc, "Valores") || infNfse;
    const totals = readNfseTotals(doc);
    const items = readNfseItems(doc, totals);
    const invoice = readNfseInvoice(doc, infNfse, servico);
    const parties = {
      issuer: readNfseParty(doc, ["PrestadorServico", "Prestador", "PrestadorNfse"]),
      recipient: readNfseParty(doc, ["TomadorServico", "Tomador", "TomadorNfse"]),
    };
    const taxSummary = summarizeTaxes(items);
    const imports = [];
    const stItems = [];
    const totalChecks = buildNfseTotalChecks(totals);
    const ibsCbs = buildNfseIbsCbsAnalysis(doc, invoice, items);
    const validations = validateAnalysis({ doc, rawXml, rawIssues, invoice, parties, totals, items, totalChecks, ibsCbs });
    const report = buildReport({ invoice, parties, totals, items, taxSummary, imports, stItems, validations, totalChecks, ibsCbs });

    return { doc, formattedXml, invoice, parties, totals, items, taxSummary, imports, stItems, totalChecks, ibsCbs, validations, report };
  }

  /**
   * NFS-e nacional (NT SE/CGNFS-e n. 005). O emitente declara CST, cClassTrib e
   * percentuais na DPS; os valores sao calculados pela Sefin Nacional e voltam
   * em NFSe/infNFSe/IBSCBS. O leitor normaliza os dois lados no mesmo formato da
   * NF-e para reaproveitar a aba, a memoria de calculo e o relatorio.
   */
  function buildNfseIbsCbsAnalysis(doc, invoice, items) {
    const declared = first(doc, "IBSCBS");
    const calculated = findNfseCalculatedIbsCbs(doc);
    if (!declared && !calculated) return { present: false, totals: emptyIbsCbsTotals(), summary: [], checks: [], items: [], isItems: [], rates: IbsCbsEngine.rateRulesForYear(invoice.year), allItems: [], waived: 0, source: "nfse" };

    const trib = declared ? first(declared, "gIBSCBS") : null;
    const values = calculated ? first(calculated, "valores") : null;
    const totalsNode = calculated ? first(calculated, "totCIBS") : null;
    const ibsTot = totalsNode ? first(totalsNode, "gIBS") : null;
    const cbsTot = totalsNode ? first(totalsNode, "gCBS") : null;
    const ufNode = values ? first(values, "uf") : null;
    const munNode = values ? first(values, "mun") : null;
    const fedNode = values ? first(values, "fed") : null;
    const deferral = trib ? first(trib, "gDif") : null;

    const base = values ? valueOf(values, "vBC") : 0;
    const component = (node, nominalName, redName, effectiveName, value, deferralRate) => ({
      present: Boolean(node),
      rateNumber: node ? valueOf(node, nominalName) : 0,
      rateRaw: node ? textOf(node, nominalName) || "0" : "0",
      redRateNumber: node ? valueOf(node, redName) : 0,
      redRateRaw: node ? textOf(node, redName) || "0" : "0",
      effectiveRateNumber: node ? valueOf(node, effectiveName) : 0,
      effectiveRateRaw: node ? textOf(node, effectiveName) || "0" : "0",
      hasEffectiveRate: Boolean(node && textOf(node, effectiveName)),
      difRate: deferralRate,
      dif: 0,
      difRaw: "0",
      devTrib: 0,
      devTribRaw: "0",
      value,
      valueRaw: String(value),
    });

    const ibsUfValue = ibsTot ? valueOf(first(ibsTot, "gIBSUFTot") || ibsTot, "vIBSUF") : 0;
    const ibsMunValue = ibsTot ? valueOf(first(ibsTot, "gIBSMunTot") || ibsTot, "vIBSMun") : 0;
    const cbsValue = cbsTot ? valueOf(cbsTot, "vCBS") : 0;

    const group = {
      ...emptyIbsCbs(),
      present: true,
      cst: trib ? textOf(trib, "CST") : "",
      cClassTrib: trib ? textOf(trib, "cClassTrib") : "",
      base,
      baseRaw: values ? textOf(values, "vBC") || "0" : "0",
      ibsUf: component(ufNode, "pIBSUF", "pRedAliqUF", "pAliqEfetUF", ibsUfValue, deferral ? valueOf(deferral, "pDifUF") : 0),
      ibsMun: component(munNode, "pIBSMun", "pRedAliqMun", "pAliqEfetMun", ibsMunValue, deferral ? valueOf(deferral, "pDifMun") : 0),
      cbs: component(fedNode, "pCBS", "pRedAliqCBS", "pAliqEfetCBS", cbsValue, deferral ? valueOf(deferral, "pDifCBS") : 0),
      ibs: ibsTot ? valueOf(ibsTot, "vIBSTot") : round2(ibsUfValue + ibsMunValue),
      tribRegular: readNfseTribRegular(trib, totalsNode),
      credPres: readNfseCredPres(ibsTot, cbsTot),
    };
    group.effIbsTotalRate = round4(group.ibsUf.effectiveRateNumber + group.ibsMun.effectiveRateNumber);
    group.effCbsRate = group.cbs.effectiveRateNumber;
    group.analysis = IbsCbsEngine.analyzeItem({
      base: group.baseRaw,
      ibsUf: toEngineComponent(group.ibsUf),
      ibsMun: toEngineComponent(group.ibsMun),
      cbs: toEngineComponent(group.cbs),
      ibs: String(group.ibs),
    });

    const syntheticItem = {
      index: items.length ? items[0].index : "1",
      description: items.length ? items[0].description : "Servico prestado",
      ncm: "-",
      cfop: "-",
      productValue: base,
      itemTotal: totalsNode ? valueOf(totalsNode, "vTotNF") : 0,
      hasItemTotal: Boolean(totalsNode && textOf(totalsNode, "vTotNF")),
      is: { present: false, value: 0 },
      ibsCbs: group,
    };

    const totals = {
      ...emptyIbsCbsTotals(),
      present: Boolean(calculated),
      base,
      ibsUf: ibsUfValue,
      ibsMun: ibsMunValue,
      ibs: group.ibs,
      cbs: cbsValue,
      dif: ibsTot ? round2(valueOf(first(ibsTot, "gIBSUFTot") || ibsTot, "vDifUF") + valueOf(first(ibsTot, "gIBSMunTot") || ibsTot, "vDifMun") + (cbsTot ? valueOf(cbsTot, "vDifCBS") : 0)) : 0,
      credPres: group.credPres.value,
      hasNFTot: Boolean(totalsNode && textOf(totalsNode, "vTotNF")),
      nfTot: totalsNode ? valueOf(totalsNode, "vTotNF") : 0,
    };

    return {
      present: true,
      source: "nfse",
      totals,
      summary: IbsCbsEngine.summarize([syntheticItem]),
      checks: IbsCbsEngine.buildChecks(totals, [syntheticItem]),
      rates: IbsCbsEngine.rateRulesForYear(invoice.year),
      items: [syntheticItem],
      allItems: [syntheticItem],
      isItems: [],
      waived: 0,
    };
  }

  function findNfseCalculatedIbsCbs(doc) {
    // Na DPS o grupo IBSCBS e declaratorio; o calculado fica no IBSCBS que tem
    // o grupo totCIBS, fora dos limites da DPS.
    return all(doc, "IBSCBS").find((node) => first(node, "totCIBS")) || null;
  }

  function readNfseTribRegular(trib, totalsNode) {
    const declaredRegular = trib ? first(trib, "gTribRegular") : null;
    const calculatedRegular = totalsNode ? first(totalsNode, "gTribRegular") : null;
    if (!declaredRegular && !calculatedRegular) return { present: false, ibsUf: 0, ibsMun: 0, cbs: 0 };
    return {
      present: true,
      cst: declaredRegular ? textOf(declaredRegular, "CSTReg") : "",
      cClassTrib: declaredRegular ? textOf(declaredRegular, "cClassTribReg") : "",
      rateIbsUf: calculatedRegular ? valueOf(calculatedRegular, "pAliqEfeRegIBSUF") : 0,
      ibsUf: calculatedRegular ? valueOf(calculatedRegular, "vTribRegIBSUF") : 0,
      rateIbsMun: calculatedRegular ? valueOf(calculatedRegular, "pAliqEfeRegIBSMun") : 0,
      ibsMun: calculatedRegular ? valueOf(calculatedRegular, "vTribRegIBSMun") : 0,
      rateCbs: calculatedRegular ? valueOf(calculatedRegular, "pAliqEfeRegCBS") : 0,
      cbs: calculatedRegular ? valueOf(calculatedRegular, "vTribRegCBS") : 0,
    };
  }

  function readNfseCredPres(ibsTot, cbsTot) {
    const ibs = ibsTot ? first(ibsTot, "gIBSCredPres") : null;
    const cbs = cbsTot ? first(cbsTot, "gCBSCredPres") : null;
    if (!ibs && !cbs) return { present: false, value: 0, condSus: 0, zfm: { present: false } };
    const ibsValue = ibs ? valueOf(ibs, "vCredPresIBS") : 0;
    const cbsValue = cbs ? valueOf(cbs, "vCredPresCBS") : 0;
    return {
      present: true,
      base: 0,
      code: "-",
      ibsRate: ibs ? valueOf(ibs, "pCredPresIBS") : 0,
      ibsValue,
      cbsRate: cbs ? valueOf(cbs, "pCredPresCBS") : 0,
      cbsValue,
      value: round2(ibsValue + cbsValue),
      condSus: 0,
      zfm: { present: false },
    };
  }

  function emptyIbsCbsTotals() {
    return { present: false, base: 0, ibsUf: 0, ibsMun: 0, ibs: 0, cbs: 0, dif: 0, devTrib: 0, credPres: 0, credPresCondSus: 0, mono: 0, monoPresent: false, estornoCred: 0, isPresent: false, is: 0, hasNFTot: false, nfTot: 0 };
  }

  function readInvoice(doc, infNFe, ide) {
    const prot = first(doc, "infProt");
    const accessKey = (infNFe.getAttribute("Id") || "").replace(/^NFe/, "");
    return {
      number: childText(ide, "nNF") || "-",
      series: childText(ide, "serie") || "-",
      key: accessKey || childText(prot, "chNFe") || "-",
      model: childText(ide, "mod") || "-",
      issuedAt: childText(ide, "dhEmi") || childText(ide, "dEmi") || "-",
      nature: childText(ide, "natOp") || "-",
      operationType: mapOperationType(childText(ide, "tpNF")),
      purpose: mapPurpose(childText(ide, "finNFe")),
      tpNF: childText(ide, "tpNF") || "-",
      finNFe: childText(ide, "finNFe") || "-",
      idDest: childText(ide, "idDest") || "-",
      protocol: childText(prot, "nProt") || "-",
      authorization: childText(prot, "xMotivo") || "Sem protocolo no XML",
      statusCode: childText(prot, "cStat") || "-",
      year: issueYear(childText(ide, "dhEmi") || childText(ide, "dEmi")),
      municipioIcms: childText(ide, "cMunFG") || "-",
      municipioIbs: childText(ide, "cMunFGIBS") || "-",
      indFinal: childText(ide, "indFinal") || "-",
      indPres: childText(ide, "indPres") || "-",
      indIntermed: childText(ide, "indIntermed") || "-",
      operationPlace: childText(ide, "cIndOp") || "-",
      debitPurpose: childText(ide, "tpNFDebito") || "",
      creditPurpose: childText(ide, "tpNFCredito") || "",
      governmentPurchase: readGovernmentPurchase(ide),
      advancePayments: all(child(ide, "gPagAntecipado") || ide, "refNFe").map((node) => (node.textContent || "").trim()).filter(Boolean),
    };
  }

  function issueYear(value) {
    const parsed = FiscalEngine.parseFiscalDate(value);
    if (!parsed) return 0;
    // O ano fiscal segue o horario de Brasilia, nao o UTC: uma emissao as 22h de
    // 31/12 seria lida como o ano seguinte se usassemos getUTCFullYear.
    return Number(new Date(parsed.getTime() - 3 * 60 * 60 * 1000).getUTCFullYear());
  }

  function readGovernmentPurchase(ide) {
    const group = child(ide, "gCompraGov");
    if (!group) return { present: false, reducer: 0, reducerRaw: "0" };
    return {
      present: true,
      entityType: childText(group, "tpEnteGov") || "-",
      reducer: valueOf(group, "pRedutor"),
      reducerRaw: textOf(group, "pRedutor") || "0",
      operationType: childText(group, "tpOperGov") || "-",
      references: all(group, "refDFeAnt").map((node) => (node.textContent || "").trim()).filter(Boolean),
    };
  }

  function readNfseInvoice(doc, infNfse, servico) {
    const codigoVerificacao = firstText(doc, ["CodigoVerificacao", "CodigoVerificacaoNfse", "Protocolo"]);
    const rootId = doc.documentElement.getAttribute("Id") || infNfse.getAttribute("Id") || "";
    const schemaVersion = infNfse.getAttribute("versao") || doc.documentElement.getAttribute("versao") || extractSchemaVersion(doc.documentElement.namespaceURI) || "-";
    return {
      documentType: "nfse",
      schemaVersion,
      number: firstText(doc, ["Numero", "NumeroNfse", "NumeroNota"]) || "-",
      series: firstText(doc, ["Serie", "SerieRps"]) || "-",
      key: codigoVerificacao || rootId || firstText(doc, ["ChaveAcesso", "ChaveNFe", "Numero"]) || "-",
      model: "NFS-e",
      issuedAt: firstText(doc, ["DataEmissao", "DataEmissaoNfse", "Competencia"]) || "-",
      nature: firstText(servico, ["Discriminacao", "DescricaoServico", "CodigoTributacaoMunicipio", "ItemListaServico"]) || "Prestacao de servico",
      operationType: "Servico",
      purpose: "-",
      protocol: codigoVerificacao || rootId || "-",
      authorization: codigoVerificacao ? `Codigo de verificacao ${codigoVerificacao}` : rootId ? `Declaracao identificada por ${rootId}` : "Sem codigo de verificacao no XML",
      statusCode: firstText(doc, ["CodigoStatus", "Status"]) || "-",
    };
  }

  function readParty(node) {
    return {
      document: childText(node, "CNPJ") || childText(node, "CPF") || childText(node, "idEstrangeiro") || "-",
      name: childText(node, "xNome") || "-",
      tradeName: childText(node, "xFant"),
      ie: childText(node, "IE") || "-",
      crt: childText(node, "CRT") || "-",
      ieIndicator: childText(node, "indIEDest") || "-",
      uf: firstText(node, ["UF"]) || "-",
    };
  }

  function readNfseParty(doc, possibleTags) {
    const node = possibleTags.map((tag) => first(doc, tag)).find(Boolean);
    return {
      document: firstText(node, ["Cnpj", "CNPJ", "Cpf", "CPF", "CpfCnpj", "IdentificacaoTomador"]) || "-",
      name: firstText(node, ["RazaoSocial", "NomeFantasia", "Nome", "xNome"]) || "-",
      ie: firstText(node, ["InscricaoMunicipal", "InscricaoEstadual", "IE"]) || "-",
      crt: "-",
      ieIndicator: "-",
      uf: firstText(node, ["Uf", "UF"]) || "-",
    };
  }

  function readTotals(icmsTot) {
    return totalKeys.reduce((acc, key) => {
      acc[key] = valueOf(icmsTot, key);
      return acc;
    }, {});
  }

  function readNfseTotals(doc) {
    const totals = totalKeys.reduce((acc, key) => {
      acc[key] = 0;
      return acc;
    }, {});
    const layout = first(doc, "infNFSe") || first(doc, "infDPS") ? "nacional" : "municipal";
    const serviceValue = firstValue(doc, ["ValorServicos", "ValorServico", "ValorTotalServicos", "vServ"]);
    const base = firstValue(doc, ["BaseCalculo", "BaseCalculoIss", "ValorBaseCalculo", "vBC"]);
    const discount = sumValues(doc, ["DescontoIncondicionado", "DescontoCondicionado", "vDescIncond", "vDescCond"]);
    const issTags = ["ValorIss", "ValorISS", "ValorIssRetido", "vISSQN"];
    const iss = firstValue(doc, issTags);
    const netTags = ["ValorLiquidoNfse", "ValorLiquido", "ValorTotal", "vLiq"];
    const issRateRaw = layout === "nacional" ? firstText(doc, ["pAliqAplic", "pAliq"]) : firstText(doc, ["Aliquota", "AliquotaIss"]);
    const retentions = sumValues(doc, ["OutrasRetencoes", "ValorInss", "ValorIr", "ValorCsll", "ValorPis", "ValorCofins", "ValorIssRetido", "vTotalRet", "vRetCP", "vRetIRRF", "vRetCSLL"]);
    totals.nfseMeta = {
      layout,
      hasNet: firstText(doc, netTags) !== "",
      hasIss: firstText(doc, issTags) !== "",
      issRateRaw,
      hasIssRate: issRateRaw !== "",
      retentions,
    };
    totals.vProd = serviceValue;
    totals.vNF = firstValue(doc, netTags) || serviceValue;
    totals.vBC = base || serviceValue;
    totals.vDesc = discount;
    totals.vICMS = iss;
    totals.vPIS = firstValue(doc, ["ValorPis", "ValorPIS"]);
    totals.vCOFINS = firstValue(doc, ["ValorCofins", "ValorCOFINS"]);
    totals.vOutro = sumValues(doc, ["OutrasRetencoes", "ValorInss", "ValorIr", "ValorCsll"]);
    return totals;
  }

  function readItem(det, index) {
    const prod = child(det, "prod");
    const imposto = child(det, "imposto");
    const itemNumber = det.getAttribute("nItem") || String(index + 1);
    const icms = readIcms(imposto);
    const ipi = readTaxGroup(imposto, "IPI", ["IPITrib", "IPINT"], "vIPI", "pIPI");
    const pis = readTaxGroup(imposto, "PIS", ["PISAliq", "PISQtde", "PISNT", "PISOutr"], "vPIS", "pPIS");
    const cofins = readTaxGroup(imposto, "COFINS", ["COFINSAliq", "COFINSQtde", "COFINSNT", "COFINSOutr"], "vCOFINS", "pCOFINS");
    const ii = readII(imposto);
    const imports = readImports(prod, ii, itemNumber);
    const is = readImpostoSeletivo(imposto);
    const ibsCbs = readIbsCbs(imposto);
    const taxes = [icms, ipi, pis, cofins, ii].filter(Boolean);
    if (is.present) taxes.push(is.asTax);
    if (ibsCbs.present) taxes.push(...ibsCbs.asTaxes);
    const vProd = valueOf(prod, "vProd");
    const qCom = valueOf(prod, "qCom");
    const vUnCom = valueOf(prod, "vUnCom");
    const discount = valueOf(prod, "vDesc");
    const freight = valueOf(prod, "vFrete");
    const insurance = valueOf(prod, "vSeg");
    const other = valueOf(prod, "vOutro");
    const expectedProduct = Dec(textOf(prod, "qCom") || 0).mul(textOf(prod, "vUnCom") || 0).round(2).toNumber();
    const issues = [];
    if (exceedsTolerance(expectedProduct, vProd)) {
      issues.push({ ruleId: "ITEM.VPROD_QCOM_VUNCOM", title: `vProd diverge de qCom x vUnCom (${formatMoney(expectedProduct)})`, actual: vProd, expected: expectedProduct });
    }
    if (!icms) issues.push({ ruleId: "ITEM.ICMS_AUSENTE", title: "ICMS nao identificado" });
    if (!textOf(prod, "NCM")) issues.push({ ruleId: "ITEM.NCM_AUSENTE", title: "NCM ausente" });
    if (!textOf(prod, "CFOP")) issues.push({ ruleId: "ITEM.CFOP_AUSENTE", title: "CFOP ausente" });
    const icmsST = buildIcmsST(icms, {
      product: textOf(prod, "vProd") || "0",
      discount: textOf(prod, "vDesc") || "0",
      freight: textOf(prod, "vFrete") || "0",
      insurance: textOf(prod, "vSeg") || "0",
      other: textOf(prod, "vOutro") || "0",
      ipi: ipi ? ipi.valueRaw : "0",
    });
    if (icmsST.hasST && icmsST.mvaStatus === "unavailable") {
      issues.push({ ruleId: "ST.MVA_NAO_INFERIDA", title: "MVA nao pode ser inferida: faltam dados para recompor a base da operacao" });
    }

    return {
      index: itemNumber,
      code: textOf(prod, "cProd") || "-",
      description: textOf(prod, "xProd") || "Produto sem descricao",
      ncm: textOf(prod, "NCM") || "-",
      cest: textOf(prod, "CEST") || "-",
      cBenef: normalizeCBenef(textOf(prod, "cBenef")),
      cfop: textOf(prod, "CFOP") || "-",
      quantity: qCom,
      unit: textOf(prod, "uCom") || "-",
      unitValue: vUnCom,
      indTot: textOf(prod, "indTot") || "-",
      total: vProd,
      discount,
      freight,
      insurance,
      other,
      taxes,
      icms,
      icmsST,
      ipi,
      pis,
      cofins,
      ii,
      is,
      ibsCbs,
      productValue: vProd,
      itemTotal: textOf(det, "vItem") === "" ? round2(vProd + is.value + ibsCbs.ibs + ibsCbs.cbs.value) : valueOf(det, "vItem"),
      hasItemTotal: textOf(det, "vItem") !== "",
      imports,
      issues,
      searchText: "",
    };
  }

  // ---------------------------------------------------------------------------
  // Reforma Tributaria do Consumo: grupos UB (item) da NT 2025.002-RTC.
  // A leitura e por localName, entao tolera prefixo e namespace, e tolera as
  // duas redacoes do grupo monofasico que convivem na mesma NT.
  // ---------------------------------------------------------------------------

  function readImpostoSeletivo(imposto) {
    const group = first(imposto, "IS");
    if (!group) return { present: false, value: 0, base: 0, rate: 0 };
    const value = valueOf(group, "vIS");
    const base = valueOf(group, "vBCIS");
    const rate = valueOf(group, "pIS");
    return {
      present: true,
      cst: textOf(group, "CSTIS"),
      cClassTrib: textOf(group, "cClassTribIS"),
      base,
      baseRaw: textOf(group, "vBCIS") || "0",
      rate,
      rateRaw: textOf(group, "pIS") || "0",
      specificRate: valueOf(group, "adRemIS"),
      unit: textOf(group, "uTrib") || "-",
      quantity: valueOf(group, "qTrib"),
      value,
      valueRaw: textOf(group, "vIS") || "0",
      asTax: {
        tax: "IS",
        group: "IS",
        cst: textOf(group, "CSTIS") || "-",
        cstRaw: textOf(group, "CSTIS"),
        cstSource: "tag",
        missingCst: !textOf(group, "CSTIS"),
        requiresCst: true,
        base,
        baseRaw: textOf(group, "vBCIS") || "0",
        rate,
        rateRaw: textOf(group, "pIS") || "0",
        value,
        valueRaw: textOf(group, "vIS") || "0",
      },
    };
  }

  function readIbsCbs(imposto) {
    const group = first(imposto, "IBSCBS");
    const empty = emptyIbsCbs();
    if (!group) return empty;
    const core = first(group, "gIBSCBS");
    const mono = readIbsCbsMono(first(group, "gIBSCBSMono"));
    const ibsUf = readIbsCbsComponent(core && first(core, "gIBSUF"), "pIBSUF", "vIBSUF");
    const ibsMun = readIbsCbsComponent(core && first(core, "gIBSMun"), "pIBSMun", "vIBSMun");
    const cbs = readIbsCbsComponent(core && first(core, "gCBS"), "pCBS", "vCBS");
    const ibs = core && textOf(core, "vIBS") !== "" ? valueOf(core, "vIBS") : round2(ibsUf.value + ibsMun.value);
    const credPres = readCredPres(group);

    return {
      present: true,
      cst: textOf(group, "CST"),
      cClassTrib: textOf(group, "cClassTrib"),
      donation: textOf(group, "indDoacao"),
      base: core ? valueOf(core, "vBC") : 0,
      baseRaw: core ? textOf(core, "vBC") || "0" : "0",
      ibsUf,
      ibsMun,
      cbs,
      ibs,
      ibsRaw: core ? textOf(core, "vIBS") || "0" : "0",
      effIbsTotalRate: round4(ibsUf.effectiveRateNumber + ibsMun.effectiveRateNumber),
      effCbsRate: cbs.effectiveRateNumber,
      tribRegular: readTribRegular(core),
      compraGov: readCompraGov(core),
      alcZfm: readAlcZfm(core && first(core, "gCBS")),
      mono,
      credPres,
      transfCred: readPairGroup(group, "gTransfCred"),
      ajusteCompet: readPairGroup(group, "gAjusteCompet"),
      estornoCred: readEstornoCred(group),
      analysis: null,
      asTaxes: [
        {
          tax: "IBS",
          group: mono.present ? "gIBSCBSMono" : "gIBSCBS",
          cst: textOf(group, "CST") || "-",
          cstRaw: textOf(group, "CST"),
          cstSource: "tag",
          missingCst: !textOf(group, "CST"),
          requiresCst: true,
          base: core ? valueOf(core, "vBC") : 0,
          baseRaw: core ? textOf(core, "vBC") || "0" : "0",
          rate: round4(ibsUf.effectiveRateNumber + ibsMun.effectiveRateNumber),
          rateRaw: String(round4(ibsUf.effectiveRateNumber + ibsMun.effectiveRateNumber)),
          value: mono.present ? mono.ibsTotal : ibs,
          valueRaw: core ? textOf(core, "vIBS") || "0" : "0",
        },
        {
          tax: "CBS",
          group: mono.present ? "gIBSCBSMono" : "gCBS",
          cst: textOf(group, "CST") || "-",
          cstRaw: textOf(group, "CST"),
          cstSource: "tag",
          missingCst: !textOf(group, "CST"),
          requiresCst: true,
          base: core ? valueOf(core, "vBC") : 0,
          baseRaw: core ? textOf(core, "vBC") || "0" : "0",
          rate: cbs.effectiveRateNumber,
          rateRaw: cbs.effectiveRateRaw,
          value: mono.present ? mono.cbsTotal : cbs.value,
          valueRaw: cbs.valueRaw,
        },
      ],
    };
  }

  function emptyIbsCbs() {
    const blank = { present: false, rateNumber: 0, rateRaw: "0", redRateNumber: 0, effectiveRateNumber: 0, effectiveRateRaw: "0", hasEffectiveRate: false, dif: 0, devTrib: 0, value: 0, valueRaw: "0" };
    return {
      present: false,
      cst: "",
      cClassTrib: "",
      base: 0,
      ibs: 0,
      ibsUf: blank,
      ibsMun: blank,
      cbs: { ...blank },
      effIbsTotalRate: 0,
      effCbsRate: 0,
      tribRegular: { present: false },
      compraGov: { present: false },
      mono: { present: false, ibsTotal: 0, cbsTotal: 0 },
      credPres: { present: false, value: 0, condSus: 0 },
      analysis: null,
      asTaxes: [],
    };
  }

  function readIbsCbsComponent(node, rateName, valueName) {
    if (!node) {
      return { present: false, rateNumber: 0, rateRaw: "0", redRateNumber: 0, redRateRaw: "0", effectiveRateNumber: 0, effectiveRateRaw: "0", hasEffectiveRate: false, dif: 0, difRaw: "0", devTrib: 0, devTribRaw: "0", value: 0, valueRaw: "0" };
    }
    const reduction = first(node, "gRed");
    const deferral = first(node, "gDif");
    const refund = first(node, "gDevTrib");
    const rateRaw = textOf(node, rateName) || "0";
    const effectiveRaw = reduction ? textOf(reduction, "pAliqEfet") || "0" : "";
    return {
      present: true,
      rateNumber: parseCurrency(rateRaw),
      rateRaw,
      redRateNumber: reduction ? valueOf(reduction, "pRedAliq") : 0,
      redRateRaw: reduction ? textOf(reduction, "pRedAliq") || "0" : "0",
      effectiveRateNumber: effectiveRaw ? parseCurrency(effectiveRaw) : parseCurrency(rateRaw),
      effectiveRateRaw: effectiveRaw || rateRaw,
      hasEffectiveRate: Boolean(effectiveRaw),
      difRate: deferral ? valueOf(deferral, "pDif") : 0,
      dif: deferral ? valueOf(deferral, "vDif") : 0,
      difRaw: deferral ? textOf(deferral, "vDif") || "0" : "0",
      devTribRate: refund ? valueOf(refund, "pDevTrib") : 0,
      devTrib: refund ? valueOf(refund, "vDevTrib") : 0,
      devTribRaw: refund ? textOf(refund, "vDevTrib") || "0" : "0",
      value: valueOf(node, valueName),
      valueRaw: textOf(node, valueName) || "0",
    };
  }

  function readTribRegular(core) {
    const node = core && first(core, "gTribRegular");
    if (!node) return { present: false, ibsUf: 0, ibsMun: 0, cbs: 0 };
    return {
      present: true,
      cst: textOf(node, "CSTReg"),
      cClassTrib: textOf(node, "cClassTribReg"),
      rateIbsUf: valueOf(node, "pAliqEfetRegIBSUF"),
      ibsUf: valueOf(node, "vTribRegIBSUF"),
      rateIbsMun: valueOf(node, "pAliqEfetRegIBSMun"),
      ibsMun: valueOf(node, "vTribRegIBSMun"),
      rateCbs: valueOf(node, "pAliqEfetRegCBS"),
      cbs: valueOf(node, "vTribRegCBS"),
    };
  }

  function readCompraGov(core) {
    const node = core && first(core, "gTribCompraGov");
    if (!node) return { present: false };
    return {
      present: true,
      rateIbsUf: valueOf(node, "pAliqIBSUF"),
      ibsUf: valueOf(node, "vTribIBSUF"),
      rateIbsMun: valueOf(node, "pAliqIBSMun"),
      ibsMun: valueOf(node, "vTribIBSMun"),
      rateCbs: valueOf(node, "pAliqCBS"),
      cbs: valueOf(node, "vTribCBS"),
    };
  }

  function readAlcZfm(cbsNode) {
    const node = cbsNode && first(cbsNode, "gALCZFMCBS");
    if (!node) return { present: false };
    return {
      present: true,
      type: textOf(node, "tpALCZFMCBS") || "-",
      process: textOf(node, "nProcSuframa") || "-",
      rate: valueOf(node, "pAliqEfetRegCBS"),
      value: valueOf(node, "vTribRegCBS"),
    };
  }

  /**
   * Monofasia (CST 620). A NT 2025.002 v1.51 traz duas redacoes do grupo: uma
   * com adRemIBS/adRemCBS direto sob gIBSCBSMono e outra com os subgrupos
   * gIBSMonoAdRem/gIBSMonoAdValorem. O leitor soma o que encontrar nas duas.
   */
  function readIbsCbsMono(node) {
    if (!node) return { present: false, ibsTotal: 0, cbsTotal: 0, entries: [] };
    const entries = [];
    const collect = (groupName, label) => {
      all(node, groupName).forEach((group) => {
        entries.push({
          group: label,
          quantity: valueOf(group, "qBCMono") || valueOf(group, "qBCMonoReten") || valueOf(group, "vBCMono") || valueOf(group, "vBCMonoReten"),
          ibsRate: valueOf(group, "adRemIBS") || valueOf(group, "adRemIBSReten") || valueOf(group, "adRemIBSRet") || valueOf(group, "pAliqMonoUF"),
          cbsRate: valueOf(group, "adRemCBS") || valueOf(group, "adRemCBSReten") || valueOf(group, "adRemCBSRet") || valueOf(group, "pAliqMonoCBS"),
          ibs: sumValues(group, ["vIBSMono", "vIBSMonoReten", "vIBSMonoRet", "vIBSMonoDif", "vIBSDiferenca"]),
          cbs: sumValues(group, ["vCBSMono", "vCBSMonoReten", "vCBSMonoRet", "vCBSMonoDif", "vCBSDiferenca"]),
        });
      });
    };
    collect("gMonoPadrao", "Monofasia padrao");
    collect("gMonoReten", "Sujeita a retencao");
    collect("gMonoRet", "Retida anteriormente");
    collect("gMonoDif", "Diferimento monofasico");
    collect("gpBioDiferenca", "Diferenca de biocombustivel");

    const declaredIbs = textOf(node, "vTotIBSMonoItem");
    const declaredCbs = textOf(node, "vTotCBSMonoItem");
    return {
      present: true,
      entries,
      ibsTotal: declaredIbs !== "" ? parseCurrency(declaredIbs) : round2(entries.reduce((total, entry) => total + entry.ibs, 0)),
      cbsTotal: declaredCbs !== "" ? parseCurrency(declaredCbs) : round2(entries.reduce((total, entry) => total + entry.cbs, 0)),
      declared: declaredIbs !== "" || declaredCbs !== "",
    };
  }

  function readCredPres(group) {
    const node = first(group, "gCredPresOper");
    const zfm = first(group, "gCredPresIBSZFM");
    if (!node && !zfm) return { present: false, value: 0, condSus: 0, zfm: { present: false } };
    const ibs = node && first(node, "gIBSCredPres");
    const cbs = node && first(node, "gCBSCredPres");
    const valueOfGroup = (target) => (target ? valueOf(target, "vCredPres") : 0);
    const condSusOf = (target) => (target ? valueOf(target, "vCredPresCondSus") : 0);
    return {
      present: true,
      base: node ? valueOf(node, "vBCCredPres") : 0,
      code: node ? textOf(node, "cCredPres") || "-" : "-",
      ibsRate: ibs ? valueOf(ibs, "pCredPres") : 0,
      ibsValue: valueOfGroup(ibs),
      cbsRate: cbs ? valueOf(cbs, "pCredPres") : 0,
      cbsValue: valueOfGroup(cbs),
      value: round2(valueOfGroup(ibs) + valueOfGroup(cbs)),
      condSus: round2(condSusOf(ibs) + condSusOf(cbs)),
      zfm: zfm
        ? {
            present: true,
            period: textOf(zfm, "competApur") || "-",
            type: textOf(zfm, "tpCredPresIBSZFM") || "-",
            value: valueOf(zfm, "vCredPresIBSZFM"),
          }
        : { present: false },
    };
  }

  function readPairGroup(group, name) {
    const node = first(group, name);
    if (!node) return { present: false, ibs: 0, cbs: 0 };
    return { present: true, period: textOf(node, "competApur") || "", ibs: valueOf(node, "vIBS"), cbs: valueOf(node, "vCBS") };
  }

  function readEstornoCred(group) {
    const node = first(group, "gEstornoCred");
    if (!node) return { present: false, ibs: 0, cbs: 0 };
    return { present: true, ibs: valueOf(node, "vIBSEstCred"), cbs: valueOf(node, "vCBSEstCred") };
  }

  function readIbsCbsTotals(total) {
    const group = total && first(total, "IBSCBSTot");
    const isGroup = total && first(total, "ISTot");
    const nfTotRaw = total ? textOf(total, "vNFTot") : "";
    const ibs = group && first(group, "gIBS");
    const ibsUf = ibs && first(ibs, "gIBSUF");
    const ibsMun = ibs && first(ibs, "gIBSMun");
    const cbs = group && first(group, "gCBS");
    const mono = group && first(group, "gMono");
    const estorno = group && first(group, "gEstornoCred");
    const monoTotal = mono ? sumValues(mono, ["vIBSMono", "vCBSMono", "vIBSMonoReten", "vCBSMonoReten", "vIBSMonoRet", "vCBSMonoRet"]) : 0;
    return {
      present: Boolean(group),
      base: group ? valueOf(group, "vBCIBSCBS") : 0,
      ibsUf: ibsUf ? valueOf(ibsUf, "vIBSUF") : 0,
      ibsMun: ibsMun ? valueOf(ibsMun, "vIBSMun") : 0,
      ibs: ibs ? valueOf(ibs, "vIBS") : 0,
      cbs: cbs ? valueOf(cbs, "vCBS") : 0,
      dif: round2((ibsUf ? valueOf(ibsUf, "vDif") : 0) + (ibsMun ? valueOf(ibsMun, "vDif") : 0) + (cbs ? valueOf(cbs, "vDif") : 0)),
      devTrib: round2((ibsUf ? valueOf(ibsUf, "vDevTrib") : 0) + (ibsMun ? valueOf(ibsMun, "vDevTrib") : 0) + (cbs ? valueOf(cbs, "vDevTrib") : 0)),
      credPres: round2((ibs ? valueOf(ibs, "vCredPres") : 0) + (cbs ? valueOf(cbs, "vCredPres") : 0)),
      credPresCondSus: round2((ibs ? valueOf(ibs, "vCredPresCondSus") : 0) + (cbs ? valueOf(cbs, "vCredPresCondSus") : 0)),
      mono: round2(monoTotal),
      monoPresent: Boolean(mono),
      estornoCred: estorno ? round2(valueOf(estorno, "vIBSEstCred") + valueOf(estorno, "vCBSEstCred")) : 0,
      isPresent: Boolean(isGroup),
      is: isGroup ? valueOf(isGroup, "vIS") : 0,
      hasNFTot: nfTotRaw !== "",
      nfTot: total ? valueOf(total, "vNFTot") : 0,
    };
  }

  /**
   * Monta o bloco de analise da aba IBS/CBS: memoria de calculo por item,
   * agrupamento por CST, conferencias dos totais e ocorrencias.
   */
  function buildIbsCbsAnalysis(invoice, items, totals) {
    const reducer = invoice.governmentPurchase && invoice.governmentPurchase.present ? invoice.governmentPurchase.reducerRaw : "0";
    items.forEach((item) => {
      if (!item.ibsCbs.present || item.ibsCbs.mono.present) return;
      item.ibsCbs.analysis = IbsCbsEngine.analyzeItem({
        base: item.ibsCbs.baseRaw,
        govReducer: reducer,
        ibsUf: toEngineComponent(item.ibsCbs.ibsUf),
        ibsMun: toEngineComponent(item.ibsCbs.ibsMun),
        cbs: toEngineComponent(item.ibsCbs.cbs),
        ibs: item.ibsCbs.ibsRaw !== "0" ? item.ibsCbs.ibsRaw : String(item.ibsCbs.ibs),
        credPres: String(item.ibsCbs.credPres.value || 0),
        deduzCredPres: false,
      });
    });
    const summary = IbsCbsEngine.summarize(items);
    const checks = IbsCbsEngine.buildChecks(totals, items);
    const rates = IbsCbsEngine.rateRulesForYear(invoice.year);
    const withGroup = items.filter((item) => item.ibsCbs.present);
    return {
      present: Boolean(withGroup.length || totals.present || totals.isPresent),
      totals,
      summary,
      checks,
      rates,
      items: withGroup,
      allItems: items,
      isItems: items.filter((item) => item.is.present),
      waived: round2(summary.reduce((total, entry) => total + entry.waived, 0)),
    };
  }

  function toEngineComponent(component) {
    return {
      rate: component.rateRaw,
      redRate: component.redRateRaw || "0",
      effRate: component.effectiveRateRaw,
      hasEffectiveRate: component.hasEffectiveRate,
      dif: component.difRaw || "0",
      devTrib: component.devTribRaw || "0",
      value: component.valueRaw,
    };
  }

  function readIcms(imposto) {
    const wrapper = first(imposto, "ICMS");
    if (!wrapper) return null;
    const group = elementChildren(wrapper).find((node) => node.localName && node.localName.startsWith("ICMS"));
    if (!group) return null;
    const code = readTaxCode(group, ["CST", "CSOSN"], group.localName.replace("ICMS", ""));
    const mvaRaw = textOf(group, "pMVAST");
    const ownValueRaw = textOf(group, "vICMS");
    return {
      tax: "ICMS",
      group: group.localName,
      cst: code.value,
      cstRaw: code.raw,
      cstSource: code.source,
      missingCst: code.missing,
      requiresCst: true,
      origin: textOf(group, "orig") || "-",
      base: valueOf(group, "vBC"),
      baseRaw: textOf(group, "vBC") || "0",
      rate: valueOf(group, "pICMS"),
      rateRaw: textOf(group, "pICMS") || "0",
      value: valueOf(group, "vICMS"),
      valueRaw: ownValueRaw || "0",
      hasValue: ownValueRaw !== "",
      reduction: valueOf(group, "pRedBC"),
      deson: valueOf(group, "vICMSDeson"),
      difal: valueOf(group, "vICMSUFDest"),
      fcp: valueOf(group, "vFCP"),
      st: {
        mode: textOf(group, "modBCST"),
        base: valueOf(group, "vBCST"),
        baseRaw: textOf(group, "vBCST") || "0",
        rate: valueOf(group, "pICMSST"),
        rateRaw: textOf(group, "pICMSST") || "0",
        value: valueOf(group, "vICMSST"),
        valueRaw: textOf(group, "vICMSST") || "0",
        mvaRaw: mvaRaw || "0",
        mva: parseCurrency(mvaRaw),
        hasMva: mvaRaw !== "",
        reduction: valueOf(group, "pRedBCST"),
        reductionRaw: textOf(group, "pRedBCST") || "0",
        fcpBase: valueOf(group, "vBCFCPST"),
        fcpRate: valueOf(group, "pFCPST"),
        fcpValue: valueOf(group, "vFCPST"),
      },
    };
  }

  function readTaxGroup(imposto, taxName, groupNames, valueName, rateName) {
    const wrapper = first(imposto, taxName);
    if (!wrapper) return null;
    const group = groupNames.map((name) => first(wrapper, name)).find(Boolean) || wrapper;
    const code = readTaxCode(group, ["CST"], "");
    return {
      tax: taxName,
      group: group.localName,
      cst: code.value,
      cstRaw: code.raw,
      cstSource: code.source,
      missingCst: code.missing,
      requiresCst: true,
      base: valueOf(group, "vBC"),
      baseRaw: textOf(group, "vBC") || "0",
      rate: valueOf(group, rateName),
      rateRaw: textOf(group, rateName) || "0",
      value: valueOf(group, valueName),
      valueRaw: textOf(group, valueName) || "0",
    };
  }

  function readII(imposto) {
    const group = first(imposto, "II");
    if (!group) return null;
    return {
      tax: "II",
      group: "II",
      cst: "Importacao",
      cstRaw: "Importacao",
      cstSource: "grupo",
      missingCst: false,
      requiresCst: false,
      base: valueOf(group, "vBC"),
      rate: 0,
      value: valueOf(group, "vII"),
      customs: valueOf(group, "vDespAdu"),
      iof: valueOf(group, "vIOF"),
    };
  }

  function readNfseItems(doc, totals) {
    const servico = first(doc, "Servico") || first(doc, "Valores") || doc.documentElement;
    const description = firstText(servico, ["Discriminacao", "DescricaoServico", "Descricao"]) || "Servico";
    const code = firstText(servico, ["ItemListaServico", "CodigoServico", "CodigoTributacaoMunicipio"]) || "-";
    const ibsCbs = first(doc, "IBSCBS");
    const ibsCbsValues = first(ibsCbs, "valores") || ibsCbs;
    const ibsCbsClass = first(ibsCbs, "gIBSCBS") || ibsCbs;
    const issRate = normalizeRate(firstValue(servico, ["Aliquota", "AliquotaIss", "pISS"])) || inferRate(totals.vICMS, totals.vProd || totals.vBC);
    const ibsCbsTax = createClassifiedServiceTax(
      "IBS/CBS",
      firstValue(ibsCbsValues, ["vBC"]),
      normalizeRate(firstValue(ibsCbsValues, ["pRedutor"])),
      firstValue(ibsCbsValues, ["vIBS", "vCBS", "vIBSCBS"]),
      firstText(ibsCbsClass, ["CST"]) || "-",
      firstText(ibsCbsClass, ["cClassTrib"]) || "-"
    );
    const taxes = [
      createServiceTax("ISS", totals.vBC, issRate, totals.vICMS),
      createServiceTax("PIS", totals.vBC, normalizeRate(firstValue(servico, ["AliquotaPis", "AliquotaPIS"])), totals.vPIS),
      createServiceTax("COFINS", totals.vBC, normalizeRate(firstValue(servico, ["AliquotaCofins", "AliquotaCOFINS"])), totals.vCOFINS),
      createServiceTax("INSS", totals.vBC, normalizeRate(firstValue(servico, ["AliquotaInss", "AliquotaINSS"])), firstValue(servico, ["ValorInss", "ValorINSS"])),
      createServiceTax("IR", totals.vBC, normalizeRate(firstValue(servico, ["AliquotaIr", "AliquotaIR"])), firstValue(servico, ["ValorIr", "ValorIR"])),
      createServiceTax("CSLL", totals.vBC, normalizeRate(firstValue(servico, ["AliquotaCsll", "AliquotaCSLL"])), firstValue(servico, ["ValorCsll", "ValorCSLL"])),
      ibsCbsTax,
    ].filter((tax) => tax.value || tax.rate || tax.tax === "ISS" || tax.cst !== "N/A");

    return [{
      index: "1",
      code,
      description,
      ncm: "Servico",
      cest: "-",
      cfop: code,
      quantity: 1,
      unit: "SERV",
      unitValue: totals.vProd,
      total: totals.vProd,
      discount: totals.vDesc,
      freight: 0,
      insurance: 0,
      other: 0,
      taxes,
      icms: ibsCbsTax.cst !== "N/A" ? { cst: ibsCbsTax.cst, missingCst: false, origin: "-", base: ibsCbsTax.base, rate: ibsCbsTax.rate, value: ibsCbsTax.value } : null,
      icmsST: { hasST: false },
      ipi: null,
      pis: taxes.find((tax) => tax.tax === "PIS") || null,
      cofins: taxes.find((tax) => tax.tax === "COFINS") || null,
      ii: null,
      imports: [],
      issues: [],
      searchText: "",
    }];
  }

  function createServiceTax(tax, base, rate, value) {
    return {
      tax,
      group: "NFS-e",
      cst: "N/A",
      cstRaw: "N/A",
      cstSource: "nao aplicavel",
      missingCst: false,
      requiresCst: false,
      base,
      rate,
      value,
    };
  }

  function createClassifiedServiceTax(tax, base, rate, value, cst, classCode) {
    const hasClassification = cst && cst !== "-";
    return {
      tax,
      group: classCode && classCode !== "-" ? `NFS-e ${classCode}` : "NFS-e",
      cst: hasClassification ? cst : "N/A",
      cstRaw: hasClassification ? cst : "N/A",
      cstSource: hasClassification ? "CST" : "nao aplicavel",
      missingCst: false,
      requiresCst: false,
      base,
      rate,
      value,
    };
  }

  function readImports(prod, ii, itemIndex) {
    const diNodes = all(prod, "DI");
    if (!diNodes.length && (!ii || !ii.value)) return [];
    if (!diNodes.length) {
      return [{ item: itemIndex, di: "-", addition: "-", manufacturer: "-", country: "-", ii }];
    }
    return diNodes.map((di) => {
      const additions = all(di, "adi").map((adi) => ({
        addition: textOf(adi, "nAdicao") || "-",
        manufacturer: textOf(adi, "cFabricante") || "-",
      }));
      return {
        item: itemIndex,
        di: textOf(di, "nDI") || textOf(di, "nDUIMP") || "-",
        addition: additions.map((entry) => entry.addition).join(", ") || "-",
        manufacturer: additions.map((entry) => entry.manufacturer).join(", ") || "-",
        country: textOf(di, "cExportador") || textOf(di, "xLocDesemb") || "-",
        ii,
      };
    });
  }

  function buildIcmsST(icms, itemValues) {
    if (!icms || (!icms.st.base && !icms.st.value && !icms.st.fcpValue)) {
      return { hasST: false };
    }
    const mode = String(icms.st.mode || "");
    const analysis = FiscalEngine.calculateIcmsSt({
      ...itemValues,
      icmsBase: icms.baseRaw,
      icmsRate: icms.rateRaw,
      icmsValue: icms.valueRaw,
      hasOwnIcmsValue: icms.hasValue,
      stBase: icms.st.baseRaw,
      stRate: icms.st.rateRaw,
      stValue: icms.st.valueRaw,
      stReduction: icms.st.reductionRaw,
      mva: icms.st.mvaRaw,
      hasMva: icms.st.hasMva,
      stMode: mode,
    });
    return {
      hasST: true,
      ...icms.st,
      mode,
      modeLabel: icmsSTBaseModes[mode] || "Modalidade nao informada",
      operationBase: analysis.calculatedValues.baseBeforeMva.value,
      baseBeforeReduction: analysis.calculatedValues.baseAfterMva.value,
      mvaUsed: analysis.mva ? analysis.mva.value : null,
      mvaRawUsed: analysis.mva ? analysis.mva.raw : null,
      mvaStatus: !analysis.mvaApplies ? "not-applicable" : analysis.mva ? (analysis.mva.source === "xml" ? "informed" : "inferred") : "unavailable",
      inferred: Boolean(analysis.mva && analysis.mva.source === "inferred"),
      expectedBase: analysis.calculatedValues.stBase.value,
      baseDifference: analysis.differences.stBase.difference.value,
      memory: analysis.explanation,
      analysis,
    };
  }

  function summarizeTaxes(items) {
    const map = new Map();
    items.flatMap((item) => item.taxes).forEach((tax) => {
      const key = `${tax.tax}|${tax.cst}`;
      const current = map.get(key) || { tax: tax.tax, cst: tax.cst, base: 0, value: 0, itemCount: 0, rates: [], missingCst: false, requiresCst: tax.requiresCst !== false };
      current.base += tax.base || 0;
      current.value += tax.value || 0;
      current.itemCount += 1;
      current.missingCst = current.missingCst || Boolean(tax.missingCst);
      if (Number.isFinite(tax.rate)) addUniqueRate(current.rates, tax.rate);
      map.set(key, current);
    });
    return Array.from(map.values()).map((tax) => ({ ...tax, rateLabel: formatRateList(tax.rates) })).sort((a, b) => a.tax.localeCompare(b.tax) || String(a.cst).localeCompare(String(b.cst)));
  }

  function buildTotalChecks(totals, items) {
    const checks = [
      FiscalEngine.checkProductTotal(totals.vProd, items.map((item) => ({ index: item.index, indTot: item.indTot === "-" ? "" : item.indTot, vProd: item.total }))),
      compareTotal("vFrete", totals.vFrete, sum(items, "freight")),
      compareTotal("vDesc", totals.vDesc, sum(items, "discount")),
      compareTotal("vIPI", totals.vIPI, sumNested(items, "ipi", "value")),
      compareTotal("vII", totals.vII, sumNested(items, "ii", "value")),
    ];
    // vNF = vProd - vDesc - vICMSDeson + vST + vFCPST + vFrete + vSeg + vOutro + vII + vIPI + vIPIDevol
    const expected = ["vST", "vFCPST", "vFrete", "vSeg", "vOutro", "vII", "vIPI", "vIPIDevol"]
      .reduce((total, key) => total.add(totals[key] || 0), Dec(totals.vProd || 0).sub(totals.vDesc || 0).sub(totals.vICMSDeson || 0))
      .round(2).toNumber();
    checks.push(FiscalEngine.totalCheck("vNF calculado", totals.vNF, expected));
    return checks;
  }

  function buildNfseTotalChecks(totals) {
    const meta = totals.nfseMeta || {};
    return [
      compareTotal("Valor servicos", totals.vProd, totals.vBC || totals.vProd),
      ...FiscalEngine.checkNfseTotals({
        layout: meta.layout,
        services: totals.vProd,
        discounts: totals.vDesc,
        net: totals.vNF,
        hasNet: meta.hasNet,
        retentions: meta.retentions,
        issBase: totals.vBC,
        issRate: meta.issRateRaw,
        hasIssRate: meta.hasIssRate,
        iss: totals.vICMS,
        hasIss: meta.hasIss,
      }),
    ];
  }

  function validateAnalysis(context) {
    const { doc, rawXml, rawIssues, invoice, parties, totals, items, totalChecks, ibsCbs } = context;
    const issues = [...baseValidationNotice(), ...rawIssues];
    validateSchemaHints(issues, doc, invoice);
    if (invoice.documentType === "nfse") {
      if (invoice.number === "-") addIssue(issues, "warn", "Numero da NFS-e ausente", "Nao encontrei Numero/NumeroNfse no XML de servico.", { ruleId: "NFSE.NUMERO_AUSENTE" });
      if (!first(doc, "Servico")) addIssue(issues, "warn", "Grupo de servico ausente", "Nao encontrei a tag Servico; a leitura tributaria da NFS-e pode ficar incompleta.", { ruleId: "NFSE.SERVICO_AUSENTE" });
      if (!totals.vProd && !totals.vNF) addIssue(issues, "warn", "Valores da NFS-e ausentes", "Nao encontrei ValorServicos, ValorLiquidoNfse ou equivalentes.", { ruleId: "NFSE.VALORES_AUSENTES" });
      validateNfsePisCofins(issues, doc);
    } else {
      if (!first(doc, "NFe")) addIssue(issues, "error", "Estrutura NFe ausente", "Nao encontrei a tag NFe no XML.", { ruleId: "NFE.ESTRUTURA_AUSENTE" });
      if (!invoice.key || invoice.key === "-" || !/^\d{44}$/.test(invoice.key)) addIssue(issues, "error", "Chave de acesso invalida", "A chave deve ter 44 digitos.", { ruleId: "NFE.CHAVE_INVALIDA" });
      if (invoice.key && /^\d{44}$/.test(invoice.key)) {
        const digit = calculateAccessKeyDigit(invoice.key.slice(0, 43));
        if (digit !== Number(invoice.key.slice(-1))) addIssue(issues, "error", "Digito da chave nao confere", `Digito calculado ${digit}, informado ${invoice.key.slice(-1)}.`, { ruleId: "NFE.CHAVE_DV" });
      }
      if (!["55", "65"].includes(invoice.model)) addIssue(issues, "warn", "Modelo fiscal nao esperado", `Modelo encontrado: ${invoice.model}.`, { ruleId: "NFE.MODELO" });
      validateCBenef(issues, doc, invoice, parties, items);
    }
    if (parties.issuer.document === "-") addIssue(issues, "error", "Documento do emitente ausente", "CNPJ/CPF do emitente nao encontrado.", { ruleId: "DOC.EMITENTE_AUSENTE" });
    if (parties.recipient.document === "-") addIssue(issues, "warn", "Documento do destinatario ausente", "CNPJ/CPF/idEstrangeiro do destinatario nao encontrado.", { ruleId: "DOC.DESTINATARIO_AUSENTE" });
    totalChecks.filter((check) => check.status === "divergent").forEach((check) => addIssue(issues, "warn", `Divergencia em ${check.label}`, `Informado ${formatMoney(check.actual)}; calculado ${formatMoney(check.expected)}; diferenca ${formatMoney(check.diff)}.${check.reason ? ` ${check.reason}.` : ""}`, { ruleId: `TOTAL.${check.label.toUpperCase().replace(/[^A-Z0-9]+/g, "_")}`, actual: check.actual, expected: check.expected }));
    totalChecks.filter((check) => check.status === "not-checked").forEach((check) => addIssue(issues, "info", `Nao conferido: ${check.label}`, check.reason, { ruleId: `TOTAL.${check.label.toUpperCase().replace(/[^A-Z0-9]+/g, "_")}.NAO_CONFERIDO` }));
    validateTaxClassifications(issues, items);
    validateProductFiscalFields(issues, invoice, items);
    if (ibsCbs) {
      IbsCbsEngine.validate({ invoice, items: ibsCbs.allItems || [], totals: ibsCbs.totals, checks: ibsCbs.checks }).forEach((issue) => issues.push(normalizeIssue({ ruleId: `IBSCBS.${slugRule(issue.title)}`, ...issue })));
    }
    items.forEach((item) => item.issues.forEach((issue) => addIssue(issues, issue.severity || "warn", `Item ${item.index}: ${issue.title}`, item.description, { ruleId: issue.ruleId, item: item.index, actual: issue.actual, expected: issue.expected })));
    validateTextFields(issues, doc);
    if (rawXml.includes("<nfeProc") && invoice.protocol === "-") addIssue(issues, "warn", "Protocolo nao identificado", "O XML parece autorizado, mas nao encontrei nProt.", { ruleId: "NFE.PROTOCOLO_AUSENTE" });
    return issues;
  }

  function validateSchemaHints(issues, doc, invoice) {
    const root = doc.documentElement ? doc.documentElement.localName : "-";
    if (invoice.documentType === "nfse") {
      addIssue(issues, "info", "Schema NFS-e detectado", `Raiz ${root}; versao ${invoice.schemaVersion || "-"}. A NFS-e varia por municipio/provedor, entao os campos equivalentes sao mapeados por nomes conhecidos.`, { ruleId: "SCHEMA.NFSE_DETECTADO" });
      if (root === "InfDeclaracaoPrestacaoServico") addIssue(issues, "info", "Declaracao de prestacao de servico", "Layout de declaracao/RPS identificado. Pode nao conter numero final da NFS-e ou codigo de verificacao quando ainda nao estiver autorizado pelo provedor.", { ruleId: "SCHEMA.NFSE_DPS" });
      if (/giss\.com\.br/i.test(doc.documentElement.namespaceURI || "")) addIssue(issues, "info", "Namespace GISS identificado", doc.documentElement.namespaceURI, { ruleId: "SCHEMA.NFSE_GISS" });
      return;
    }
    addIssue(issues, "info", "Schema NF-e detectado", `Raiz ${root}; versao ${invoice.schemaVersion || "-"}. A leitura local confere estrutura, chave, totais e grupos tributarios principais.`, { ruleId: "SCHEMA.NFE_DETECTADO" });
    if (!invoice.schemaVersion || invoice.schemaVersion === "-") addIssue(issues, "warn", "Versao do schema ausente", "Nao encontrei o atributo versao em infNFe/NFe.", { ruleId: "SCHEMA.VERSAO_AUSENTE" });
  }

  function validateCBenef(issues, doc, invoice, parties, items) {
    const issuerUf = getIssuerUf(doc, parties, invoice);
    const isSaoPaulo = issuerUf === "SP";
    const hasAnyBenefit = items.some((item) => item.cBenef && item.cBenef !== "-");
    const referenceDate = FiscalEngine.parseFiscalDate(invoice.issuedAt);

    if (isSaoPaulo || hasAnyBenefit) {
      addIssue(issues, "info", "Tabela cBenef SP", `Validacao local baseada na tabela SEFAZ-SP CST x cBenef versao ${spCBenefVersion}.`, { ruleId: "CBENEF.SP_TABELA" });
    }

    if (!referenceDate && hasAnyBenefit) {
      addIssue(issues, "info", "Vigencia de cBenef nao verificada", "Nao foi possivel ler a data de emissao do documento, portanto as regras de cBenef com vigencia por data nao foram aplicadas.", { ruleId: "CBENEF.VIGENCIA_NAO_VERIFICADA" });
    }

    items.forEach((item) => {
      const icms = item.icms;
      if (!icms) return;
      const cst = String(icms.cst || "").trim();
      const cBenef = normalizeCBenef(item.cBenef);
      const requiredReason = cBenefRequirement(cst, invoice.issuedAt);
      const requiresBenefit = Boolean(requiredReason);
      const benefitIndicators = Boolean(icms.deson || icms.reduction || (icms.st && icms.st.reduction));
      const requiresAttention = requiresBenefit || (["90", "900"].includes(cst) && benefitIndicators);

      if (isSaoPaulo && requiresAttention && !cBenef) {
        const reason = requiredReason || "CST com valores de reducao, desoneracao ou outro beneficio fiscal";
        addIssue(issues, "warn", `Item ${item.index}: cBenef ausente`, `CST ${cst} indica ${reason}. Para emitente de SP, confira o preenchimento do codigo de beneficio fiscal no item ${item.description}.`, { ruleId: "CBENEF.AUSENTE", item: item.index });
      }

      if (!cBenef) return;

      if (cst === "00") {
        addIssue(issues, "warn", `Item ${item.index}: cBenef em CST 00`, "A SEFAZ-SP orienta que cBenef nao seja utilizado em saidas tributadas CST 00 para credito outorgado; confira a regra de escrituracao aplicavel.", { ruleId: "CBENEF.CST00", item: item.index });
      }

      if (normalizeCBenef(cBenef) === "SEM CBENEF" && FiscalEngine.isSemCbenefDeactivatedAt(invoice.issuedAt)) {
        addIssue(issues, "error", `Item ${item.index}: SEM CBENEF desativado`, `A SEFAZ-SP indicou desativacao do codigo SEM CBENEF a partir de 01/07/2026, e o documento foi emitido em ${formatDate(invoice.issuedAt)}.`, { ruleId: "CBENEF.SEM_CBENEF_DESATIVADO", item: item.index });
      }

      if (isSaoPaulo && normalizeCBenef(cBenef) !== "SEM CBENEF" && !isValidSpCBenef(cBenef, invoice.issuedAt)) {
        addIssue(issues, "warn", `Item ${item.index}: cBenef fora do padrao SP`, `Codigo informado: ${cBenef}. Para SP, o padrao esperado e SP seguido de 6 digitos, ou codigo especial vigente na tabela.`, { ruleId: "CBENEF.FORMATO_SP", item: item.index });
      }
    });
  }

  function getIssuerUf(doc, parties, invoice) {
    const partyUf = parties && parties.issuer && parties.issuer.uf && parties.issuer.uf !== "-" ? parties.issuer.uf : "";
    if (partyUf) return partyUf;
    if (invoice.key && /^\d{44}$/.test(invoice.key) && invoice.key.slice(0, 2) === "35") return "SP";
    const emit = first(doc, "emit");
    return firstText(emit, ["UF"]) || "";
  }

  function normalizeCBenef(value) {
    const normalized = String(value || "").trim().toUpperCase();
    return normalized === "-" ? "" : normalized;
  }

  // issuedAt: data de emissao como escrita no XML (dhEmi/dEmi).
  function isValidSpCBenef(value, issuedAt) {
    const code = normalizeCBenef(value);
    if (!code) return true;
    if (code === "SEM CBENEF") return !FiscalEngine.isSemCbenefDeactivatedAt(issuedAt);
    const pattern = spCBenefPattern(issuedAt);
    return pattern ? pattern.test(code) : true;
  }

  function validateProductFiscalFields(issues, invoice, items) {
    items.forEach((item) => {
      if (item.ncm && item.ncm !== "-" && !/^\d{8}$/.test(item.ncm)) {
        addIssue(issues, "warn", `Item ${item.index}: NCM invalido`, `NCM ${item.ncm} deve possuir 8 digitos numericos.`, { ruleId: "ITEM.NCM_FORMATO", item: item.index });
      }
      if (item.cfop && item.cfop !== "-" && !/^\d{4}$/.test(item.cfop)) {
        addIssue(issues, "warn", `Item ${item.index}: CFOP invalido`, `CFOP ${item.cfop} deve possuir 4 digitos numericos.`, { ruleId: "ITEM.CFOP_FORMATO", item: item.index });
      }
      if (/^\d{4}$/.test(item.cfop || "")) {
        const firstDigit = item.cfop.charAt(0);
        if (invoice.operationType === "Entrada" && !["1", "2", "3"].includes(firstDigit)) {
          addIssue(issues, "warn", `Item ${item.index}: CFOP incompativel com entrada`, `Operacao marcada como entrada, mas CFOP ${item.cfop} nao inicia por 1, 2 ou 3.`, { ruleId: "ITEM.CFOP_ENTRADA", item: item.index });
        }
        if (invoice.operationType === "Saida" && !["5", "6", "7"].includes(firstDigit)) {
          addIssue(issues, "warn", `Item ${item.index}: CFOP incompativel com saida`, `Operacao marcada como saida, mas CFOP ${item.cfop} nao inicia por 5, 6 ou 7.`, { ruleId: "ITEM.CFOP_SAIDA", item: item.index });
        }
      }
      if (requiresCest(item) && (!item.cest || item.cest === "-")) {
        addIssue(issues, "warn", `Item ${item.index}: CEST ausente`, "O item possui ICMS ST ou CST/CSOSN usualmente associado a ST. Confira a obrigatoriedade de CEST para o NCM/produto.", { ruleId: "ITEM.CEST_AUSENTE", item: item.index });
      }
    });
  }

  function requiresCest(item) {
    const cst = item.icms ? String(item.icms.cst || "") : "";
    return Boolean(item.icmsST.hasST || ["10", "30", "60", "70", "201", "202", "203", "500"].includes(cst));
  }

  function validateNfsePisCofins(issues, doc) {
    const groups = all(doc, "piscofins");
    const hasIbsCbs = Boolean(first(doc, "IBSCBS"));
    if (!groups.length) {
      const retained = firstValue(doc, ["vRetCSLL"]);
      if (retained > 0) addIssue(issues, "error", "Retencao federal sem grupo piscofins", "Foi informado vRetCSLL, mas nao encontrei o grupo tribFed/piscofins com tpRetPisCofins.", { ruleId: "NFSE.RET_SEM_PISCOFINS" });
      return;
    }

    groups.forEach((group, index) => {
      const context = groups.length > 1 ? `grupo piscofins ${index + 1}` : "grupo piscofins";
      const cst = firstText(group, ["CST"]);
      const retentionCode = firstText(group, ["tpRetPisCofins"]);
      const retainedValue = firstValue(parentElementOf(group) || doc, ["vRetCSLL"]);
      const pisValue = firstValue(group, ["vPis", "vPIS"]);
      const cofinsValue = firstValue(group, ["vCofins", "vCOFINS"]);
      const pisBase = firstValue(group, ["vBCPisCofins"]);
      const pisRate = normalizeRate(firstValue(group, ["pAliqPis"]));
      const cofinsRate = normalizeRate(firstValue(group, ["pAliqCofins"]));

      if (!cst) {
        addIssue(issues, "error", "CST de PIS/COFINS ausente", `O ${context} possui informacoes de PIS/COFINS, mas nao trouxe a tag CST. No layout nacional, CST e obrigatorio quando o grupo piscofins e informado.`, { ruleId: "NFSE.PISCOFINS_CST_AUSENTE" });
      } else if (!knownTaxCodes.PIS.includes(cst)) {
        addIssue(issues, "warn", "CST de PIS/COFINS incomum", `CST ${cst} no ${context}. Confira o dominio aceito para PIS/COFINS.`, { ruleId: "NFSE.PISCOFINS_CST_INCOMUM" });
      }

      if (!retentionCode) {
        if (retainedValue > 0) addIssue(issues, "error", "tpRetPisCofins ausente", `Existe vRetCSLL ${formatMoney(retainedValue)}, mas o ${context} nao informou tpRetPisCofins.`, { ruleId: "NFSE.TPRET_AUSENTE" });
      } else if (!Object.prototype.hasOwnProperty.call(nfsePisCofinsRetentionCodes, retentionCode)) {
        addIssue(issues, "error", "tpRetPisCofins invalido", `Valor informado: ${retentionCode}. O dominio atual aceita os codigos 0 a 9.`, { ruleId: "NFSE.TPRET_INVALIDO" });
      } else {
        addIssue(issues, "info", "tpRetPisCofins identificado", `${retentionCode} - ${nfsePisCofinsRetentionCodes[retentionCode]}.`, { ruleId: "NFSE.TPRET_IDENTIFICADO" });
      }

      if (hasIbsCbs && nfsePisCofinsTransitionalCodes.includes(retentionCode)) {
        addIssue(issues, "warn", "tpRetPisCofins transitorio com IBSCBS", "Os codigos 1 e 2 foram mantidos temporariamente, mas a NT 007 informa que serao suprimidos quando IBSCBS se tornar obrigatorio.", { ruleId: "NFSE.TPRET_TRANSITORIO" });
      }

      if (retentionCode === "0" && retainedValue > 0) {
        addIssue(issues, "error", "Retencao inconsistente com tpRetPisCofins", `tpRetPisCofins 0 indica PIS/COFINS/CSLL nao retidos, mas vRetCSLL esta em ${formatMoney(retainedValue)}.`, { ruleId: "NFSE.TPRET_INCONSISTENTE" });
      }

      if (nfsePisCofinsRetentionWithValue.has(retentionCode) && retainedValue <= 0) {
        addIssue(issues, "warn", "Retencao sem vRetCSLL", `${retentionCode} - ${nfsePisCofinsRetentionCodes[retentionCode]}, mas vRetCSLL nao foi encontrado ou esta zerado.`, { ruleId: "NFSE.RET_SEM_CSLL" });
      }

      if (pisBase > 0 && pisRate > 0 && pisValue > 0) validateFederalTaxMath(issues, "PIS", pisBase, pisRate, pisValue, context);
      if (pisBase > 0 && cofinsRate > 0 && cofinsValue > 0) validateFederalTaxMath(issues, "COFINS", pisBase, cofinsRate, cofinsValue, context);
    });
  }

  function validateFederalTaxMath(issues, taxName, base, rate, actual, context) {
    const expected = Dec(base || 0).mul(rate || 0).div(100).round(2).toNumber();
    if (exceedsTolerance(actual, expected)) {
      addIssue(issues, "warn", `${taxName} com calculo divergente`, `${context}: base ${formatMoney(base)} x aliquota ${number.format(rate)}% = ${formatMoney(expected)}, informado ${formatMoney(actual)}.`, { ruleId: "TRIB.FEDERAL_CALCULO", actual, expected });
    }
  }

  function validateTaxClassifications(issues, items) {
    items.forEach((item) => {
      item.taxes.forEach((tax) => {
        if (tax.requiresCst && tax.missingCst) {
          addIssue(issues, "warn", `Item ${item.index}: ${tax.tax} sem CST/CSOSN`, `Grupo ${tax.group} nao informou CST/CSOSN ou trouxe a tag em branco. Produto/servico: ${item.description}.`, { ruleId: "TRIB.CST_AUSENTE", item: item.index });
        }
        if (tax.requiresCst && tax.cst !== "-" && knownTaxCodes[tax.tax] && !knownTaxCodes[tax.tax].includes(String(tax.cst))) {
          addIssue(issues, "warn", `Item ${item.index}: ${tax.tax} com CST/CSOSN incomum`, `Codigo ${tax.cst} no grupo ${tax.group}. Confira o schema e a regra tributaria aplicavel.`, { ruleId: "TRIB.CST_INCOMUM", item: item.index });
        }
        if ((tax.base || tax.value) && !tax.rate && tax.tax !== "II") {
          addIssue(issues, "info", `Item ${item.index}: ${tax.tax} sem aliquota`, `Ha base ou valor para ${tax.tax}, mas a aliquota nao foi encontrada no grupo ${tax.group}.`, { ruleId: "TRIB.ALIQUOTA_AUSENTE", item: item.index });
        }
      });
    });
  }

  function validateRawXmlText(xmlText) {
    const issues = [];
    const invalidChars = unique(Array.from(xmlText).filter((char) => {
      const code = char.codePointAt(0);
      return !(code === 0x09 || code === 0x0a || code === 0x0d || (code >= 0x20 && code <= 0xd7ff) || (code >= 0xe000 && code <= 0xfffd) || (code >= 0x10000 && code <= 0x10ffff));
    }));
    if (invalidChars.length) addIssue(issues, "error", "Caracter invalido para XML", `Encontrado: ${summarizeCharacters(invalidChars)}.`, { ruleId: "XML.CARACTER_INVALIDO" });
    const unescapedAmpersands = xmlText.match(/&(?!amp;|lt;|gt;|quot;|apos;|#\d+;|#x[0-9a-fA-F]+;)/g);
    if (unescapedAmpersands) addIssue(issues, "error", "E comercial nao escapado", `Encontrado ${unescapedAmpersands.length} caractere(s) & sem entidade XML.`, { ruleId: "XML.ENTIDADE_NAO_ESCAPADA" });
    return issues;
  }

  function validateTextFields(issues, doc) {
    const seen = new Set();
    textTags.forEach((tag) => {
      all(doc, tag).forEach((node) => {
        const value = (node.textContent || "").trim();
        if (!value) return;
        const path = buildNodePath(node);
        const key = `${tag}|${value}`;
        if (seen.has(key)) return;
        seen.add(key);
        const encoding = unique(Array.from(value.matchAll(/(\u00C3.|\u00C2.|\u00E2.|\uFFFD)/g), (match) => match[0]));
        if (encoding.length) addIssue(issues, "warn", `Possivel codificacao corrompida em ${path}`, `Sequencias suspeitas: ${encoding.join(", ")}.`, { ruleId: "TEXTO.CODIFICACAO", xmlPath: path });
        const badChars = unique(Array.from(value).filter((char) => !/[\r\n\t]/.test(char) && !generalTextPattern.test(char)));
        if (badChars.length) addIssue(issues, "warn", `Caracter fora do perfil em ${path}`, `Encontrado ${summarizeCharacters(badChars)} no valor "${truncate(value, 80)}".`, { ruleId: "TEXTO.CARACTER_PERFIL", xmlPath: path });
        if (/^\s|\s$|\s{2,}|[\r\n\t]/.test(node.textContent || "")) addIssue(issues, "info", `Espacamento suspeito em ${path}`, `Confira espacos duplicados ou quebras no valor "${truncate(value.replace(/\s+/g, " "), 80)}".`, { ruleId: "TEXTO.ESPACAMENTO", xmlPath: path });
      });
    });
  }

  function formatPercentPrecise(value) {
    const parsed = Number(value || 0);
    return `${new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 6 }).format(parsed)}%`;
  }

  function buildReport(data) {
    const { invoice, parties, totals, items, taxSummary, imports, stItems, validations, totalChecks, ibsCbs } = data;
    const counts = countSeverities(validations);
    return [
      `RELATORIO DE ANALISE FISCAL`,
      ``,
      `Documento: ${invoice.documentType === "nfse" ? "NFS-e" : "NF-e"} | Numero: ${invoice.number} | Serie: ${invoice.series} | Modelo: ${invoice.model}`,
      `Chave: ${invoice.key}`,
      `Emissao: ${formatDate(invoice.issuedAt)}`,
      `Natureza: ${invoice.nature}`,
      `Operacao: ${invoice.operationType} | Finalidade: ${invoice.purpose}`,
      `Protocolo: ${invoice.protocol} | Status: ${invoice.authorization}`,
      ``,
      `Emitente: ${parties.issuer.name} | ${parties.issuer.document} | IE ${parties.issuer.ie}`,
      `Destinatario: ${parties.recipient.name} | ${parties.recipient.document} | IE ${parties.recipient.ie}`,
      ``,
      `Totais: vProd ${formatMoney(totals.vProd)} | vNF ${formatMoney(totals.vNF)} | vICMS ${formatMoney(totals.vICMS)} | vST ${formatMoney(totals.vST)} | vIPI ${formatMoney(totals.vIPI)}`,
      `Itens: ${items.length} | ICMS ST: ${stItems.length} | Importacao: ${imports.length}`,
      `Validacoes: ${counts.error} erro(s), ${counts.warn} alerta(s), ${counts.info} informativo(s)`,
      ``,
      `Conferencias:`,
      ...totalChecks.map((check) => check.status === "not-checked"
        ? `- ${check.label}: NAO CONFERIDO | informado ${formatMoney(check.actual)} | motivo: ${check.reason}`
        : `- ${check.label}: ${check.ok ? "OK" : "DIVERGENCIA"} | informado ${formatMoney(check.actual)} | calculado ${formatMoney(check.expected)} | dif ${formatMoney(check.diff)}${check.reason ? ` | ${check.reason}` : ""}`),
      ``,
      `Impostos:`,
      ...taxSummary.map((tax) => `- ${tax.tax} CST ${tax.cst}: aliquota ${tax.rateLabel} | base ${formatMoney(tax.base)} | valor ${formatMoney(tax.value)} | itens ${tax.itemCount}`),
      ...buildIbsCbsReport(invoice, totals, ibsCbs),
      ``,
      `Alertas principais:`,
      ...validations.filter((issue) => issue.severity !== "info").slice(0, 20).map((issue) => `- [${issue.severity.toUpperCase()}] ${issue.title}: ${issue.detail}`),
    ].join("\n");
  }

  function buildIbsCbsReport(invoice, totals, ibsCbs) {
    if (!ibsCbs || !ibsCbs.present) return [];
    const data = ibsCbs.totals;
    const sample = ibsCbs.items.length ? ibsCbs.items[0].ibsCbs : null;
    const lines = [
      ``,
      `IBS / CBS / IS:`,
      `- Regime: emissao ${formatDate(invoice.issuedAt)}${sample ? ` | pIBSUF ${formatPercentPrecise(sample.ibsUf.rateRaw)} | pIBSMun ${formatPercentPrecise(sample.ibsMun.rateRaw)} | pCBS ${formatPercentPrecise(sample.cbs.rateRaw)}` : ""}`,
    ];
    if (invoice.documentType !== "nfse") {
      lines.push(`- Municipio de consumo (cMunFGIBS): ${invoice.municipioIbs} | cIndOp: ${invoice.operationPlace} | indFinal: ${invoice.indFinal} | indPres: ${invoice.indPres}`);
      if (invoice.governmentPurchase && invoice.governmentPurchase.present) {
        lines.push(`- Compra governamental: ente ${invoice.governmentPurchase.entityType} | pRedutor ${formatPercentPrecise(invoice.governmentPurchase.reducerRaw)}`);
      }
    }
    lines.push(
      `- Base IBS/CBS (vBCIBSCBS): ${formatMoney(data.base)}`,
      `- IBS UF: ${formatMoney(data.ibsUf)} | IBS Mun: ${formatMoney(data.ibsMun)} | IBS total: ${formatMoney(data.ibs)}`,
      `- CBS: ${formatMoney(data.cbs)} | Imposto Seletivo: ${formatMoney(data.is)}`,
      `- Diferimento: ${formatMoney(data.dif)} | Devolucao de tributos: ${formatMoney(data.devTrib)}`,
      `- Credito presumido: ${formatMoney(data.credPres)} | Em condicao suspensiva: ${formatMoney(data.credPresCondSus)}`
    );
    if (data.monoPresent) lines.push(`- Monofasia (IBS + CBS): ${formatMoney(data.mono)}`);
    if (data.hasNFTot) lines.push(`- Total do DF-e com IBS/CBS/IS (vNFTot): ${formatMoney(data.nfTot)}`);
    if (invoice.documentType !== "nfse") lines.push(`- Total do sistema anterior (ICMSTot/vNF): ${formatMoney(totals.vNF)}`);

    if (ibsCbs.checks.length) {
      lines.push(``, `Conferencias IBS/CBS:`);
      ibsCbs.checks.forEach((check) => {
        lines.push(`- ${check.label} (RV ${check.rule}): ${check.ok ? "OK" : "DIVERGENCIA"} | informado ${formatMoney(check.actual)} | calculado ${formatMoney(check.expected)} | dif ${formatMoney(check.diff)}`);
      });
    }

    if (ibsCbs.summary.length) {
      lines.push(``, `IBS/CBS por CST:`);
      ibsCbs.summary.forEach((entry) => {
        lines.push(`- CST ${entry.cst} / ${entry.cClassTrib} (${entry.label}): base ${formatMoney(entry.base)} | IBS ${formatMoney(entry.ibs)} | CBS ${formatMoney(entry.cbs)} | ${entry.itemCount} item(ns)`);
        if (entry.hasRegular) {
          lines.push(`    tributacao regular: IBS ${formatMoney(entry.regularIbs)} | CBS ${formatMoney(entry.regularCbs)} | valor reduzido ${formatMoney(entry.waived)}`);
        }
      });
    }

    if (ibsCbs.isItems.length) {
      lines.push(``, `Imposto Seletivo por item:`);
      ibsCbs.isItems.forEach((item) => {
        lines.push(`- Item ${item.index}: CSTIS ${item.is.cst || "-"} / ${item.is.cClassTrib || "-"} | base ${formatMoney(item.is.base)} | pIS ${formatPercentPrecise(item.is.rateRaw)} | vIS ${formatMoney(item.is.value)}`);
      });
    }
    return lines;
  }

  function compareTotal(label, actual, expected) {
    return FiscalEngine.totalCheck(label, actual, expected);
  }

  function formatRate(rate) {
    return Number.isFinite(rate) ? `${number.format(rate)}%` : "-";
  }

  function formatRateList(rates) {
    const values = rates.filter((rate) => Number.isFinite(rate));
    if (!values.length) return "-";
    return values.map(formatRate).join(" / ");
  }

  function addUniqueRate(rates, rate) {
    const normalized = Number(rate) || 0;
    if (!rates.some((current) => Math.abs(current - normalized) < 0.0001)) rates.push(normalized);
  }

  function detail(label, value) {
    return `<article><span>${escapeHtml(label)}</span><strong>${escapeHtml(value || "-")}</strong></article>`;
  }

  function countSeverities(issues) {
    return issues.reduce((acc, issue) => {
      acc[issue.severity] = (acc[issue.severity] || 0) + 1;
      return acc;
    }, { error: 0, warn: 0, info: 0 });
  }

  function baseValidationNotice() {
    return [normalizeIssue({ ruleId: "GERAL.VALIDACAO_LOCAL", severity: "info", title: "Validacao local", detail: "Esta analise nao substitui a validacao oficial por XSD, ambiente autorizador da SEFAZ ou prefeitura/provedor da NFS-e." })];
  }

  // Ocorrencia estruturada. Campos fixos para permitir agregacao em lote,
  // navegacao ate o item/tag e exportacao:
  //   ruleId, severity, title, detail, item, xmlPath, actual, expected
  function normalizeIssue(issue) {
    return {
      ruleId: issue.ruleId || `GERAL.${slugRule(issue.title)}`,
      severity: issue.severity,
      title: issue.title,
      detail: issue.detail || "",
      item: issue.item === undefined ? null : issue.item,
      xmlPath: issue.xmlPath || null,
      actual: issue.actual === undefined ? null : issue.actual,
      expected: issue.expected === undefined ? null : issue.expected,
    };
  }

  function addIssue(issues, severity, title, detail, meta) {
    issues.push(normalizeIssue({ ...(meta || {}), severity, title, detail }));
  }

  function slugRule(text) {
    return String(text || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/[^A-Z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 60);
  }

  function first(root, localName) {
    if (!root) return null;
    return Array.from(root.getElementsByTagNameNS("*", localName))[0] || root.getElementsByTagName(localName)[0] || null;
  }

  function all(root, localName) {
    if (!root) return [];
    const ns = Array.from(root.getElementsByTagNameNS("*", localName));
    return ns.length ? ns : Array.from(root.getElementsByTagName(localName));
  }

  function child(root, localName) {
    if (!root) return null;
    return elementChildren(root).find((node) => node.localName === localName) || null;
  }

  function childText(root, localName) {
    const node = child(root, localName);
    return node ? node.textContent.trim() : "";
  }

  function firstText(root, localNames) {
    const node = localNames.map((localName) => first(root, localName)).find(Boolean);
    return node ? node.textContent.trim() : "";
  }

  function textOf(root, localName) {
    const node = first(root, localName);
    return node ? node.textContent.trim() : "";
  }

  function valueOf(root, localName) {
    return parseCurrency(textOf(root, localName));
  }

  function firstValue(root, localNames) {
    return parseCurrency(firstText(root, localNames));
  }

  // Aritmetica unica (D6): somas e arredondamentos passam pelo Decimal do
  // fiscal-engine; o modelo continua expondo numbers para a interface.
  const Dec = FiscalEngine.Decimal.from;

  function sumValues(root, localNames) {
    return localNames.reduce((total, localName) => total.add(firstText(root, [localName]) || 0), Dec(0)).round(2).toNumber();
  }

  function readTaxCode(root, localNames, fallback) {
    const codeNode = localNames.map((localName) => child(root, localName)).find(Boolean) || localNames.map((localName) => first(root, localName)).find(Boolean);
    const raw = codeNode ? (codeNode.textContent || "").trim() : "";
    const fallbackValue = String(fallback || "").trim();
    return {
      raw,
      value: raw || fallbackValue || "-",
      source: raw ? codeNode.localName : fallbackValue ? "grupo" : codeNode ? "tag vazia" : "ausente",
      missing: !raw,
    };
  }

  function parseCurrency(value) {
    if (!value) return 0;
    const normalized = String(value).trim().includes(",") ? String(value).trim().replace(/\./g, "").replace(",", ".") : String(value).trim();
    const parsed = Number(normalized);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  function normalizeRate(value) {
    const rate = Number(value) || 0;
    return rate > 0 && rate <= 1 ? round2(rate * 100) : rate;
  }

  function inferRate(value, base) {
    return value > 0 && base > 0 ? round2((value / base) * 100) : 0;
  }

  function extractSchemaVersion(namespaceUri) {
    const match = String(namespaceUri || "").match(/v(\d+)_(\d+)/i);
    return match ? `${Number(match[1])}.${match[2]}` : "";
  }

  function sum(items, key) {
    return items.reduce((total, item) => total.add(item[key] || 0), Dec(0)).round(2).toNumber();
  }

  function sumNested(items, objectKey, valueKey) {
    return items.reduce((total, item) => total.add((item[objectKey] && item[objectKey][valueKey]) || 0), Dec(0)).round(2).toNumber();
  }

  function round2(value) {
    return Dec(value || 0).round(2).toNumber();
  }

  function round4(value) {
    return Dec(value || 0).round(4).toNumber();
  }

  // |a - b| acima da tolerancia monetaria (R$ 0,01), em decimal exato.
  function exceedsTolerance(a, b, tolerance) {
    return Dec(a || 0).sub(b || 0).abs().compare(tolerance || "0.01") > 0;
  }

  function unique(values, mapper) {
    return Array.from(new Set(mapper ? values.map(mapper) : values));
  }

  function calculateAccessKeyDigit(base43) {
    const weights = [2, 3, 4, 5, 6, 7, 8, 9];
    const sum = base43.split("").reverse().reduce((total, digit, index) => total + Number(digit) * weights[index % weights.length], 0);
    const remainder = sum % 11;
    return remainder === 0 || remainder === 1 ? 0 : 11 - remainder;
  }

  function mapOperationType(value) {
    return value === "0" ? "Entrada" : value === "1" ? "Saida" : "-";
  }

  function mapPurpose(value) {
    return { 1: "Normal", 2: "Complementar", 3: "Ajuste", 4: "Devolucao" }[value] || "-";
  }

  // Exibe a data/hora como escrita no documento (data civil da emissao), sem
  // converter para o fuso de quem abre o arquivo. Aceita "AAAA-MM-DD" e
  // "AAAA-MM-DDThh:mm[:ss][offset]"; outros formatos voltam como vieram.
  function formatDate(value) {
    if (!value || value === "-") return "-";
    const text = String(value).trim();
    const match = text.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?/);
    if (!match) return text;
    const date = `${match[3]}/${match[2]}/${match[1]}`;
    return match[4] === undefined ? date : `${date}, ${match[4]}:${match[5]}:${match[6] || "00"}`;
  }

  function formatMoney(value) {
    return money.format(Number(value) || 0);
  }

  function summarizeCharacters(characters) {
    return characters.map((char) => `${/\s/.test(char) ? "espaco/controle" : char} (U+${char.codePointAt(0).toString(16).toUpperCase().padStart(4, "0")})`).join(", ");
  }

  function buildNodePath(node) {
    const names = [];
    let current = node;
    while (current && current.nodeType === 1) {
      names.unshift(current.localName || current.nodeName);
      if (names.length >= 4) break;
      current = parentElementOf(current);
    }
    return names.join("/");
  }

  function truncate(value, maxLength) {
    return value.length > maxLength ? `${value.slice(0, maxLength - 3)}...` : value;
  }

  function escapeHtml(value) {
    return String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");
  }

  function formatXml(doc) {
    const serialized = new xmlApi.XMLSerializer().serializeToString(doc);
    const compact = serialized.replace(/>\s+</g, "><").trim();
    const tokens = compact.replace(/(>)(<)(\/*)/g, "$1\n$2$3").split("\n");
    let depth = 0;
    return tokens.map((token) => {
      const line = token.trim();
      if (!line) return "";
      if (/^<\//.test(line)) depth = Math.max(depth - 1, 0);
      const formatted = `${"  ".repeat(depth)}${line}`;
      if (/^<[^!?/][^>]*[^/]?>$/.test(line) && !/<\/[^>]+>$/.test(line)) depth += 1;
      return formatted;
    }).filter(Boolean).join("\n");
  }

  function buildXmlFilename(analysis) {
    const key = String(analysis.invoice.key || "").replace(/\D/g, "");
    if (key.length === 44) return `${key}.xml`;
    const number = sanitizeFilenamePart(analysis.invoice.number || "NF");
    const series = sanitizeFilenamePart(analysis.invoice.series || "SERIE");
    return `${number}-${series}.xml`;
  }

  function sanitizeFilenamePart(value) {
    return String(value || "").replace(/[^A-Za-z0-9_-]/g, "") || "XML";
  }

  // Navegacao portavel: o xmldom nao implementa children/parentElement.
  function elementChildren(node) {
    return node ? Array.from(node.childNodes || []).filter((entry) => entry.nodeType === 1) : [];
  }

  function parentElementOf(node) {
    const parent = node ? node.parentNode : null;
    return parent && parent.nodeType === 1 ? parent : null;
  }

  // ---------------------------------------------------------------------
  // Entrada publica
  // ---------------------------------------------------------------------

  // Faz o parse e devolve { doc } ou { error }. Normaliza o erro entre o
  // navegador (insere <parsererror>) e o xmldom (lanca excecao / onError).
  function parseXml(xmlText) {
    let fatal = "";
    let doc = null;
    try {
      const parser = new xmlApi.DOMParser({ onError: (level, message) => { if (level !== "warning") fatal = fatal || String(message); } });
      doc = parser.parseFromString(xmlText, "application/xml");
    } catch (error) {
      fatal = fatal || error.message;
    }
    if (!fatal && (!doc || !doc.documentElement || doc.getElementsByTagName("parsererror").length)) fatal = "parsererror";
    return fatal ? { doc: null, error: fatal } : { doc, error: null };
  }

  // Analisa um XML completo. Retorno:
  //   { ok: true, analysis }                         analise concluida
  //   { ok: false, kind: "empty" | "malformed" | "unsupported", message, rawIssues }
  function analyzeXml(xmlText) {
    const text = String(xmlText || "");
    if (!text.trim()) return { ok: false, kind: "empty", message: "Informe um XML para analisar.", rawIssues: [] };
    const rawIssues = validateRawXmlText(text);
    const parsed = parseXml(text);
    if (parsed.error) return { ok: false, kind: "malformed", message: "XML invalido. Verifique tags, entidades e caracteres especiais.", rawIssues, parserMessage: parsed.error };
    try {
      const formattedXml = formatXml(parsed.doc);
      return { ok: true, analysis: buildAnalysis(parsed.doc, text, formattedXml, rawIssues) };
    } catch (error) {
      return { ok: false, kind: "unsupported", message: error.message, rawIssues };
    }
  }

  return {
    analyzeXml,
    parseXml,
    normalizeIssue,
    baseValidationNotice,
    buildAnalysis,
    buildXmlFilename,
    countSeverities,
    detail,
    detectDocumentType,
    escapeHtml,
    formatDate,
    formatMoney,
    formatPercentPrecise,
    formatRate,
    formatRateList,
    formatXml,
    number,
    round2,
    totalKeys,
    unique,
    validateRawXmlText,
  };
});
