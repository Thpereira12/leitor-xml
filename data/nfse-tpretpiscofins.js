/*
 * NFS-e Nacional: codigos de tpRetPisCofins (retencao de PIS/COFINS/CSLL).
 * Arquivo de dados versionado: so contem a tabela. Consulta via FiscalData.
 */
(function (root, table) {
  if (typeof module === "object" && module.exports) module.exports = table;
  else root.FiscalData.register(table);
})(typeof globalThis !== "undefined" ? globalThis : this, {
  "id": "nfse-tpretpiscofins",
  "titulo": "NFS-e Nacional - tpRetPisCofins",
  "fonte": {
    "orgao": "SE/CGNFS-e",
    "documento": "Leiaute da NFS-e Nacional e NT 007 (codigos 1 e 2 transitorios)",
    "url": "https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/documentacao-atual",
    "versao": "NT 007"
  },
  "atualizadoEm": "2026-12-09",
  "chave": [
    "codigo"
  ],
  "registros": [
    {
      "codigo": "0",
      "descricao": "PIS/COFINS/CSLL Nao Retidos",
      "exigeValorRetido": false,
      "transitorio": false,
      "uf": null,
      "vigenciaInicio": null,
      "vigenciaFim": null
    },
    {
      "codigo": "1",
      "descricao": "PIS/COFINS Retidos",
      "exigeValorRetido": true,
      "transitorio": true,
      "uf": null,
      "vigenciaInicio": null,
      "vigenciaFim": null
    },
    {
      "codigo": "2",
      "descricao": "PIS/COFINS Nao Retidos",
      "exigeValorRetido": false,
      "transitorio": true,
      "uf": null,
      "vigenciaInicio": null,
      "vigenciaFim": null
    },
    {
      "codigo": "3",
      "descricao": "PIS/COFINS/CSLL Retidos",
      "exigeValorRetido": true,
      "transitorio": false,
      "uf": null,
      "vigenciaInicio": null,
      "vigenciaFim": null
    },
    {
      "codigo": "4",
      "descricao": "PIS/COFINS Retidos, CSLL Nao Retido",
      "exigeValorRetido": true,
      "transitorio": false,
      "uf": null,
      "vigenciaInicio": null,
      "vigenciaFim": null
    },
    {
      "codigo": "5",
      "descricao": "PIS Retido, COFINS/CSLL Nao Retido",
      "exigeValorRetido": true,
      "transitorio": false,
      "uf": null,
      "vigenciaInicio": null,
      "vigenciaFim": null
    },
    {
      "codigo": "6",
      "descricao": "COFINS Retido, PIS/CSLL Nao Retido",
      "exigeValorRetido": true,
      "transitorio": false,
      "uf": null,
      "vigenciaInicio": null,
      "vigenciaFim": null
    },
    {
      "codigo": "7",
      "descricao": "PIS Nao Retido, COFINS/CSLL Retidos",
      "exigeValorRetido": true,
      "transitorio": false,
      "uf": null,
      "vigenciaInicio": null,
      "vigenciaFim": null
    },
    {
      "codigo": "8",
      "descricao": "PIS/COFINS Nao Retidos, CSLL Retido",
      "exigeValorRetido": true,
      "transitorio": false,
      "uf": null,
      "vigenciaInicio": null,
      "vigenciaFim": null
    },
    {
      "codigo": "9",
      "descricao": "COFINS Nao Retido, PIS/CSLL Retidos",
      "exigeValorRetido": true,
      "transitorio": false,
      "uf": null,
      "vigenciaInicio": null,
      "vigenciaFim": null
    }
  ]
});
