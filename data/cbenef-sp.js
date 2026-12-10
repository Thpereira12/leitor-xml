/*
 * cBenef de Sao Paulo: CST que exigem codigo, codigos especiais e formato.
 * Arquivo de dados versionado: so contem a tabela. Consulta via FiscalData.
 */
(function (root, table) {
  if (typeof module === "object" && module.exports) module.exports = table;
  else root.FiscalData.register(table);
})(typeof globalThis !== "undefined" ? globalThis : this, {
  "id": "cbenef-sp",
  "titulo": "Codigo de beneficio fiscal (cBenef) x CST - Sao Paulo",
  "fonte": {
    "orgao": "SEFAZ-SP",
    "documento": "Tabela cBenef x CST e historico de versoes",
    "url": "https://portal.fazenda.sp.gov.br/servicos/nfe/Paginas/cBenef.aspx",
    "versao": "20260626"
  },
  "atualizadoEm": "2026-06-26",
  "chave": [
    "tipo",
    "cst",
    "codigo"
  ],
  "registros": [
    {
      "tipo": "cst-exige-cbenef",
      "cst": "20",
      "motivo": "reducao da base de calculo",
      "uf": "SP",
      "vigenciaInicio": null,
      "vigenciaFim": null
    },
    {
      "tipo": "cst-exige-cbenef",
      "cst": "30",
      "motivo": "isencao ou nao tributacao com substituicao tributaria",
      "uf": "SP",
      "vigenciaInicio": null,
      "vigenciaFim": null
    },
    {
      "tipo": "cst-exige-cbenef",
      "cst": "40",
      "motivo": "isencao",
      "uf": "SP",
      "vigenciaInicio": null,
      "vigenciaFim": null
    },
    {
      "tipo": "cst-exige-cbenef",
      "cst": "41",
      "motivo": "nao incidencia",
      "uf": "SP",
      "vigenciaInicio": null,
      "vigenciaFim": null
    },
    {
      "tipo": "cst-exige-cbenef",
      "cst": "50",
      "motivo": "suspensao",
      "uf": "SP",
      "vigenciaInicio": null,
      "vigenciaFim": null
    },
    {
      "tipo": "cst-exige-cbenef",
      "cst": "51",
      "motivo": "diferimento",
      "uf": "SP",
      "vigenciaInicio": null,
      "vigenciaFim": null
    },
    {
      "tipo": "cst-exige-cbenef",
      "cst": "70",
      "motivo": "reducao da base de calculo com substituicao tributaria",
      "uf": "SP",
      "vigenciaInicio": null,
      "vigenciaFim": null
    },
    {
      "tipo": "codigo-especial",
      "codigo": "SEM CBENEF",
      "uf": "SP",
      "vigenciaInicio": null,
      "vigenciaFim": "2026-06-30",
      "observacao": "Desativado a partir de 01/07/2026 (historico da versao 20260626)"
    },
    {
      "tipo": "formato",
      "padrao": "^SP\\d{6}$",
      "uf": "SP",
      "vigenciaInicio": null,
      "vigenciaFim": null,
      "observacao": "SP seguido de 6 digitos; confere formato, nao existencia do codigo"
    }
  ]
});
