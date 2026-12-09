/*
 * CST do IBS e da CBS (3 digitos). cClassTrib nao e embutido: ver docs/melhorias/06.
 * Arquivo de dados versionado: so contem a tabela. Consulta via FiscalData.
 */
(function (root, table) {
  if (typeof module === "object" && module.exports) module.exports = table;
  else root.FiscalData.register(table);
})(typeof globalThis !== "undefined" ? globalThis : this, {
  "id": "ibs-cbs-cst",
  "titulo": "CST do IBS e da CBS",
  "fonte": {
    "orgao": "Encat / RFB",
    "documento": "NT 2025.002-RTC v1.51 - tabela de CST do IBS/CBS",
    "url": "https://www.nfe.fazenda.gov.br/portal/",
    "versao": "1.51"
  },
  "atualizadoEm": "2026-12-09",
  "chave": [
    "cst"
  ],
  "registros": [
    {
      "cst": "200",
      "rotulo": "Aliquota zero ou reduzida",
      "grupo": "gIBSCBS",
      "beneficio": true,
      "uf": null,
      "vigenciaInicio": null,
      "vigenciaFim": null
    },
    {
      "cst": "210",
      "rotulo": "Aliquota reduzida com redutor de base de calculo",
      "grupo": "gIBSCBS",
      "beneficio": true,
      "uf": null,
      "vigenciaInicio": null,
      "vigenciaFim": null
    },
    {
      "cst": "220",
      "rotulo": "Aliquota fixa",
      "grupo": "gIBSCBS",
      "beneficio": true,
      "uf": null,
      "vigenciaInicio": null,
      "vigenciaFim": null
    },
    {
      "cst": "221",
      "rotulo": "Aliquota fixa proporcional",
      "grupo": "gIBSCBS",
      "beneficio": true,
      "uf": null,
      "vigenciaInicio": null,
      "vigenciaFim": null
    },
    {
      "cst": "222",
      "rotulo": "Reducao de base de calculo",
      "grupo": "gIBSCBS",
      "beneficio": true,
      "uf": null,
      "vigenciaInicio": null,
      "vigenciaFim": null
    },
    {
      "cst": "400",
      "rotulo": "Isencao",
      "grupo": "gIBSCBS",
      "beneficio": true,
      "uf": null,
      "vigenciaInicio": null,
      "vigenciaFim": null
    },
    {
      "cst": "410",
      "rotulo": "Imunidade e nao incidencia",
      "grupo": "gIBSCBS",
      "beneficio": true,
      "uf": null,
      "vigenciaInicio": null,
      "vigenciaFim": null
    },
    {
      "cst": "510",
      "rotulo": "Diferimento",
      "grupo": "gIBSCBS",
      "beneficio": true,
      "uf": null,
      "vigenciaInicio": null,
      "vigenciaFim": null
    },
    {
      "cst": "515",
      "rotulo": "Diferimento com reducao de aliquota",
      "grupo": "gIBSCBS",
      "beneficio": true,
      "uf": null,
      "vigenciaInicio": null,
      "vigenciaFim": null
    },
    {
      "cst": "550",
      "rotulo": "Suspensao",
      "grupo": "gIBSCBS",
      "beneficio": true,
      "uf": null,
      "vigenciaInicio": null,
      "vigenciaFim": null
    },
    {
      "cst": "620",
      "rotulo": "Tributacao monofasica",
      "grupo": "gIBSCBSMono",
      "beneficio": false,
      "uf": null,
      "vigenciaInicio": null,
      "vigenciaFim": null
    },
    {
      "cst": "800",
      "rotulo": "Transferencia de credito",
      "grupo": "gTransfCred",
      "beneficio": false,
      "uf": null,
      "vigenciaInicio": null,
      "vigenciaFim": null
    },
    {
      "cst": "810",
      "rotulo": "Credito presumido de IBS na ZFM",
      "grupo": "gCredPresIBSZFM",
      "beneficio": true,
      "uf": null,
      "vigenciaInicio": null,
      "vigenciaFim": null
    },
    {
      "cst": "811",
      "rotulo": "Ajustes",
      "grupo": "gAjusteCompet",
      "beneficio": false,
      "uf": null,
      "vigenciaInicio": null,
      "vigenciaFim": null
    },
    {
      "cst": "820",
      "rotulo": "Tributacao em declaracao de regime especifico",
      "grupo": "gIBSCBS",
      "beneficio": true,
      "uf": null,
      "vigenciaInicio": null,
      "vigenciaFim": null
    },
    {
      "cst": "830",
      "rotulo": "Exclusao de base de calculo",
      "grupo": "gIBSCBS",
      "beneficio": true,
      "uf": null,
      "vigenciaInicio": null,
      "vigenciaFim": null
    },
    {
      "cst": "000",
      "rotulo": "Tributacao integral",
      "grupo": "gIBSCBS",
      "beneficio": false,
      "uf": null,
      "vigenciaInicio": null,
      "vigenciaFim": null
    },
    {
      "cst": "010",
      "rotulo": "Tributacao com aliquotas uniformes",
      "grupo": "gIBSCBS",
      "beneficio": false,
      "uf": null,
      "vigenciaInicio": null,
      "vigenciaFim": null
    },
    {
      "cst": "011",
      "rotulo": "Tributacao com aliquotas uniformes reduzidas",
      "grupo": "gIBSCBS",
      "beneficio": true,
      "uf": null,
      "vigenciaInicio": null,
      "vigenciaFim": null
    }
  ]
});
