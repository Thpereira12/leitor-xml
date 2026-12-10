// Dados ficticios no formato do modelo do leitor (xml-analyzer.js).
const NOTA = {
  numero: "201", serie: "1", modelo: "55", emissao: "25/11/2026 09:00", natureza: "Venda de producao",
  chave: "3526 1111 2223 3300 0181 5500 1000 0002 0110 0000 2010",
  operacao: "Saida", finalidade: "Normal", idDest: "1 · interna", protocolo: "135260000000001",
  emitente: { nome: "Industria Sintetica Ltda", doc: "11.222.333/0001-81", uf: "SP", crt: "3 · Regime normal" },
  destinatario: { nome: "Cliente Sintetico Ltda", doc: "44.555.666/0001-99", uf: "SP", ie: "Contribuinte" },
  totais: { vProd: 4930.00, vDesc: 50.00, vFrete: 180.00, vIPI: 190.00, vST: 125.92, vICMS: 842.04, vPIS: 65.49, vCOFINS: 301.58, vIBS: 3.89, vCBS: 38.86, vNF: 5375.92 },
  conferencias: [
    { rotulo: "vProd (itens com indTot=1)", status: "ok", informado: 4930.00, calculado: 4930.00 },
    { rotulo: "vNF", status: "ok", informado: 5375.92, calculado: 5375.92 },
    { rotulo: "vIPI", status: "ok", informado: 190.00, calculado: 190.00 },
    { rotulo: "vFrete", status: "ok", informado: 180.00, calculado: 180.00 },
  ],
};

// status por tributo: ok | warn | err | na (nao se aplica) | hyp (hipotese)
const ITENS = [
  { n: 1, cod: "BH-200", desc: "Bomba hidraulica 2cv", ncm: "84137080", cfop: "5101", cst: "00", vProd: 1000.00,
    trib: { ICMS: ["ok", "18%", 189.00], ST: ["na"], IPI: ["ok", "10%", 105.00], PIS: ["ok", "1,65%", 14.21], COFINS: ["ok", "7,6%", 65.44], IBSCBS: ["ok", "000", 9.50], cBenef: ["na"] },
    base: "Mercadoria - Desconto + Frete (IPI fora)", calc: [
      ["Base ICMS", "1.000,00 - 50,00 + 100,00", "1.050,00"], ["ICMS 18%", "1.050,00 x 18%", "189,00"], ["Base PIS/COFINS", "1.050,00 - 189,00 (ICMS excluido)", "861,00"]] },
  { n: 2, cod: "FT-090", desc: "Filtro de linha industrial", ncm: "84219900", cfop: "5101", cst: "00", vProd: 500.00,
    trib: { ICMS: ["ok", "18%", 99.00], ST: ["na"], IPI: ["ok", "10%", 55.00], PIS: ["ok", "1,65%", 7.44], COFINS: ["ok", "7,6%", 34.28], IBSCBS: ["ok", "000", 4.75], cBenef: ["na"] },
    base: "Mercadoria + Frete (IPI fora)", calc: [["Base ICMS", "500,00 + 50,00", "550,00"], ["ICMS 18%", "550,00 x 18%", "99,00"]] },
  { n: 3, cod: "PF-M8", desc: "Parafuso sextavado M8 (cx 500)", ncm: "73181500", cfop: "5101", cst: "20", vProd: 300.00,
    trib: { ICMS: ["ok", "18% · red. 40%", 35.64], ST: ["na"], IPI: ["na"], PIS: ["ok", "1,65%", 4.86], COFINS: ["ok", "7,6%", 22.37], IBSCBS: ["ok", "000", 3.30], cBenef: ["warn", "ausente"] },
    base: "(Mercadoria + Frete) x (1 - 40%)", calc: [["Base ICMS", "(300,00 + 30,00) x 60%", "198,00"], ["ICMS 18%", "198,00 x 18%", "35,64"]] },
  { n: 4, cod: "RF-350", desc: "Refrigerante lata 350ml (fardo)", ncm: "22021000", cfop: "5405", cst: "10", vProd: 1200.00,
    trib: { ICMS: ["ok", "18%", 216.00], ST: ["hyp", "MVA 40% inferida", 86.40], IPI: ["na"], PIS: ["ok", "1,65%", 16.24], COFINS: ["ok", "7,6%", 74.80], IBSCBS: ["ok", "000", 12.00], cBenef: ["ok", "SP000000"] },
    base: "Mercadoria", calc: [["Base ST", "1.200,00 x (1 + 40%)", "1.680,00"], ["ICMS presumido", "1.680,00 x 18%", "302,40"], ["ICMS-ST", "302,40 - 216,00", "86,40"]] },
  { n: 5, cod: "AG-500", desc: "Agua mineral 500ml (fardo)", ncm: "22011000", cfop: "5405", cst: "10", vProd: 480.00,
    trib: { ICMS: ["ok", "18%", 86.40], ST: ["ok", "Pauta", 39.52], IPI: ["na"], PIS: ["ok", "1,65%", 6.50], COFINS: ["ok", "7,6%", 29.91], IBSCBS: ["ok", "000", 4.80], cBenef: ["ok", "SP000000"] },
    base: "Mercadoria", calc: [["Base ST (pauta)", "declarada", "699,56"], ["ICMS-ST", "699,56 x 18% - 86,40", "39,52"]] },
  { n: 6, cod: "LV-112", desc: "Manual tecnico impresso", ncm: "49019900", cfop: "5102", cst: "40", vProd: 250.00,
    trib: { ICMS: ["na", "isento"], ST: ["na"], IPI: ["na"], PIS: ["ok", "0%", 0], COFINS: ["ok", "0%", 0], IBSCBS: ["ok", "400", 0], cBenef: ["err", "SEM CBENEF"] },
    base: "-", calc: [["cBenef", "SEM CBENEF emitido em 25/11/2026", "desativado desde 01/07/2026"]] },
  { n: 7, cod: "AC-44", desc: "Acoplamento elastico 44mm", ncm: "84833090", cfop: "5101", cst: "00", vProd: 600.00,
    trib: { ICMS: ["ok", "18%", 108.00], ST: ["na"], IPI: ["ok", "5%", 30.00], PIS: ["ok", "1,65%", 8.12], COFINS: ["ok", "7,6%", 37.39], IBSCBS: ["warn", "000", 6.00], cBenef: ["na"] },
    base: "Mercadoria", vprodAlerta: true, calc: [["qCom x vUnCom", "3 x 199,90", "599,70"], ["vProd informado", "", "600,00"], ["Diferenca", "", "0,30"]] },
  { n: 8, cod: "KT-01", desc: "Kit de vedacao", ncm: "40169300", cfop: "5101", cst: "00", vProd: 600.00,
    trib: { ICMS: ["ok", "18%", 108.00], ST: ["na"], IPI: ["ok", "0%", 0], PIS: ["ok", "1,65%", 8.12], COFINS: ["ok", "7,6%", 37.39], IBSCBS: ["ok", "200 · 200034", 2.40], cBenef: ["na"] },
    base: "Mercadoria", calc: [["Base ICMS", "600,00", "600,00"], ["ICMS 18%", "600,00 x 18%", "108,00"]] },
];

// Ocorrencias estruturadas, como o leitor emite (ruleId, severity, item...)
const OCORRENCIAS = [
  { ruleId: "CBENEF.SEM_CBENEF_DESATIVADO", sev: "err", titulo: "SEM CBENEF desativado", item: 6, tributo: "cBenef",
    detalhe: "A SEFAZ-SP desativou o codigo SEM CBENEF a partir de 01/07/2026, e a nota foi emitida em 25/11/2026.", acao: "Informar o cBenef da tabela SP para CST 40 no cadastro do produto." },
  { ruleId: "ITEM.VPROD_QCOM_VUNCOM", sev: "warn", titulo: "vProd diverge de qCom x vUnCom", item: 7, tributo: "ICMS",
    detalhe: "3 x 199,90 = 599,70; informado 600,00 (diferenca de 0,30).", acao: "Conferir arredondamento do preco unitario na emissao." },
  { ruleId: "CBENEF.AUSENTE", sev: "warn", titulo: "cBenef ausente", item: 3, tributo: "cBenef",
    detalhe: "CST 20 indica reducao da base de calculo. Para emitente de SP, o codigo de beneficio e esperado.", acao: "Cadastrar o cBenef correspondente a reducao de 40%." },
  { ruleId: "ST.MVA_INFERIDA", sev: "warn", titulo: "MVA inferida (hipotese)", item: 4, tributo: "ST",
    detalhe: "A MVA de 40% foi deduzida da propria base ST; o imposto confere, mas a base nao foi conferida de forma independente.", acao: "Confirmar a MVA do NCM 22021000 na legislacao de SP." },
  { ruleId: "IBSCBS.CCLASSTRIB_FORMATO", sev: "warn", titulo: "cClassTrib sem verificacao de existencia", item: 7, tributo: "IBSCBS",
    detalhe: "Formato valido; a existencia na tabela oficial nao e verificada localmente.", acao: "Conferir na tabela vigente de cClassTrib." },
  { ruleId: "SCHEMA.NFE_DETECTADO", sev: "info", titulo: "Schema NF-e 4.00 detectado", item: null, tributo: null, detalhe: "Leitura local de estrutura, chave, totais e grupos tributarios.", acao: "" },
  { ruleId: "CBENEF.SP_TABELA", sev: "info", titulo: "Tabela cBenef SP versao 20260626", item: null, tributo: null, detalhe: "Validacao local baseada na tabela SEFAZ-SP.", acao: "" },
];

const XML_TRECHO = {
  6: `<det nItem="6">
  <prod>
    <cProd>LV-112</cProd>
    <xProd>Manual tecnico impresso</xProd>
    <NCM>49019900</NCM>
    <cBenef>SEM CBENEF</cBenef>
    <CFOP>5102</CFOP>
  </prod>
  <imposto><ICMS><ICMS40><CST>40</CST></ICMS40></ICMS></imposto>
</det>`,
};
