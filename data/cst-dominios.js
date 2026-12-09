/*
 * Dominios locais de CST/CSOSN por tributo (ICMS, IPI, PIS, COFINS).
 * Arquivo de dados versionado: so contem a tabela. Consulta via FiscalData.
 */
(function (root, table) {
  if (typeof module === "object" && module.exports) module.exports = table;
  else root.FiscalData.register(table);
})(typeof globalThis !== "undefined" ? globalThis : this, {
  "id": "cst-dominios",
  "titulo": "Dominios de CST/CSOSN conhecidos localmente",
  "fonte": {
    "orgao": "Encat",
    "documento": "Manual de Orientacao do Contribuinte NF-e - tabelas de CST de ICMS, CSOSN, IPI, PIS e COFINS",
    "url": "https://www.nfe.fazenda.gov.br/portal/",
    "versao": "leiaute 4.00"
  },
  "atualizadoEm": "2026-12-09",
  "chave": [
    "tributo"
  ],
  "registros": [
    {
      "tributo": "ICMS",
      "codigos": [
        "00",
        "10",
        "20",
        "30",
        "40",
        "41",
        "50",
        "51",
        "60",
        "70",
        "90",
        "101",
        "102",
        "103",
        "201",
        "202",
        "203",
        "300",
        "400",
        "500",
        "900"
      ],
      "uf": null,
      "vigenciaInicio": null,
      "vigenciaFim": null
    },
    {
      "tributo": "IPI",
      "codigos": [
        "00",
        "01",
        "02",
        "03",
        "04",
        "05",
        "49",
        "50",
        "51",
        "52",
        "53",
        "54",
        "55",
        "99"
      ],
      "uf": null,
      "vigenciaInicio": null,
      "vigenciaFim": null
    },
    {
      "tributo": "PIS",
      "codigos": [
        "00",
        "01",
        "02",
        "03",
        "04",
        "05",
        "06",
        "07",
        "08",
        "09",
        "49",
        "50",
        "51",
        "52",
        "53",
        "54",
        "55",
        "56",
        "60",
        "61",
        "62",
        "63",
        "64",
        "65",
        "66",
        "67",
        "70",
        "71",
        "72",
        "73",
        "74",
        "75",
        "98",
        "99"
      ],
      "uf": null,
      "vigenciaInicio": null,
      "vigenciaFim": null
    },
    {
      "tributo": "COFINS",
      "codigos": [
        "00",
        "01",
        "02",
        "03",
        "04",
        "05",
        "06",
        "07",
        "08",
        "09",
        "49",
        "50",
        "51",
        "52",
        "53",
        "54",
        "55",
        "56",
        "60",
        "61",
        "62",
        "63",
        "64",
        "65",
        "66",
        "67",
        "70",
        "71",
        "72",
        "73",
        "74",
        "75",
        "98",
        "99"
      ],
      "uf": null,
      "vigenciaInicio": null,
      "vigenciaFim": null
    }
  ]
});
