/*
 * Aliquotas de IBS/CBS no periodo de transicao (LC 214/2025), por data de emissao.
 * Arquivo de dados versionado: so contem a tabela. Consulta via FiscalData.
 */
(function (root, table) {
  if (typeof module === "object" && module.exports) module.exports = table;
  else root.FiscalData.register(table);
})(typeof globalThis !== "undefined" ? globalThis : this, {
  "id": "ibs-cbs-aliquotas",
  "titulo": "Aliquotas de IBS e CBS na transicao da Reforma Tributaria",
  "fonte": {
    "orgao": "Presidencia da Republica",
    "documento": "Lei Complementar 214/2025, arts. 343 e 344; NT 2025.002-RTC (RV UB18-10, UB37-10, UB56-10)",
    "url": "https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp214.htm",
    "versao": "LC 214/2025"
  },
  "atualizadoEm": "2026-12-09",
  "chave": [],
  "registros": [
    {
      "vigenciaInicio": "2025-01-01",
      "vigenciaFim": "2026-12-31",
      "uf": null,
      "ibsUf": "0.1",
      "ibsMun": "0",
      "cbs": "0.9",
      "conhecida": true,
      "fundamento": "Art. 343 da LC 214/2025",
      "observacao": "2025 mantido como no motor original (aplica a regra de teste de 2026)"
    },
    {
      "vigenciaInicio": "2027-01-01",
      "vigenciaFim": "2028-12-31",
      "uf": null,
      "ibsUf": "0.05",
      "ibsMun": "0.05",
      "cbs": null,
      "conhecida": true,
      "fundamento": "Art. 344 da LC 214/2025"
    },
    {
      "vigenciaInicio": "2029-01-01",
      "vigenciaFim": null,
      "uf": null,
      "ibsUf": null,
      "ibsMun": null,
      "cbs": null,
      "conhecida": false,
      "fundamento": "Aliquota de referencia a publicar"
    }
  ]
});
