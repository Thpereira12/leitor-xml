/*
 * Camada de dados versionados do Leitor XML.
 *
 * Regras que dependem de data, UF ou versao de tabela ficam em data/*.js, cada
 * uma com fonte e vigencia, e sao consultadas aqui. O codigo das regras nao
 * carrega mais datas nem dominios fixos.
 *
 * Esquema de uma tabela:
 *   {
 *     id, titulo,
 *     fonte: { orgao, documento, url, versao },
 *     atualizadoEm: "AAAA-MM-DD",
 *     chave: ["campo", ...],        // campos que identificam o registro (opcional)
 *     registros: [ { vigenciaInicio, vigenciaFim, uf, ...campos } ]
 *   }
 *
 * Vigencias sao datas civis "AAAA-MM-DD", inclusivas nas duas pontas; null
 * significa sem limite. A data de referencia e sempre a data de emissao do
 * documento, como escrita no XML, nunca a data de hoje.
 *
 * Os arquivos de dados sao .js (e nao .json) porque o index.html pode ser
 * aberto direto do disco, onde o navegador bloqueia a leitura de .json.
 */
(function (root, factory) {
  const isNode = typeof module === "object" && module.exports;
  const api = factory();
  if (isNode) {
    module.exports = api;
    api.DATA_FILES.forEach((file) => api.register(require(`./data/${file}`)));
  } else {
    root.FiscalData = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  // Ordem de carga. O index.html precisa listar os mesmos arquivos (ha teste).
  const DATA_FILES = [
    "cbenef-sp.js",
    "ibs-cbs-aliquotas.js",
    "ibs-cbs-cst.js",
    "cst-dominios.js",
    "nfse-tpretpiscofins.js",
  ];

  const BRASILIA_OFFSET_MINUTES = -180;
  const tables = new Map();

  function register(table) {
    if (!table || !table.id) throw new Error("Tabela sem id");
    tables.set(table.id, table);
    return table;
  }

  function tabela(id) {
    const table = tables.get(id);
    if (!table) throw new Error(`Tabela de dados nao carregada: ${id}`);
    return table;
  }

  function isValidCivilDate(text) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(text || ""));
    if (!match) return false;
    const probe = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
    return probe.getUTCFullYear() === Number(match[1]) && probe.getUTCMonth() === Number(match[2]) - 1 && probe.getUTCDate() === Number(match[3]);
  }

  // Data civil "AAAA-MM-DD" da emissao. Texto: usa a data escrita (o fuso do
  // emitente nao desloca a fronteira). Date: converte para o horario de
  // Brasilia (sem horario de verao desde 2019). Invalida: null.
  function civilDate(value) {
    if (value instanceof Date) {
      if (Number.isNaN(value.getTime())) return null;
      return new Date(value.getTime() + BRASILIA_OFFSET_MINUTES * 60000).toISOString().slice(0, 10);
    }
    const text = String(value === null || value === undefined ? "" : value).trim().slice(0, 10);
    return isValidCivilDate(text) ? text : null;
  }

  function isActive(record, date) {
    if (record.vigenciaInicio && date < record.vigenciaInicio) return false;
    if (record.vigenciaFim && date > record.vigenciaFim) return false;
    return true;
  }

  function matchesFilters(record, filters) {
    return Object.keys(filters).every((key) => {
      const expected = filters[key];
      if (expected === undefined) return true;
      // uf null no registro vale para todas as UFs
      if (key === "uf" && (record.uf === null || record.uf === undefined)) return true;
      return record[key] === expected;
    });
  }

  // Registros que atendem aos filtros e estao vigentes na data.
  // options: { data } (obrigatorio para registros com vigencia), demais campos = filtros.
  // Retorna { registros, data, fonte, tabela, verificado }. Sem data valida,
  // registros com vigencia limitada nao sao avaliados e verificado = false.
  function consultar(id, options) {
    const table = tabela(id);
    const { data, ...filters } = options || {};
    const date = data === undefined ? undefined : civilDate(data);
    const candidates = table.registros.filter((record) => matchesFilters(record, filters));
    const limited = candidates.some((record) => record.vigenciaInicio || record.vigenciaFim);
    if (date === null && limited) {
      return { registros: candidates.filter((record) => !record.vigenciaInicio && !record.vigenciaFim), data: null, fonte: table.fonte, tabela: table.id, verificado: false };
    }
    const registros = date ? candidates.filter((record) => isActive(record, date)) : candidates;
    return { registros, data: date || null, fonte: table.fonte, tabela: table.id, verificado: true };
  }

  // Primeiro registro vigente (ou null) com os metadados da consulta.
  function vigente(id, options) {
    const result = consultar(id, options);
    return { ...result, registro: result.registros[0] || null };
  }

  // Validacao estrutural de uma tabela; devolve lista de problemas (vazia = ok).
  function validarTabela(table) {
    const problems = [];
    const where = (index) => `${table.id || "?"}#${index}`;
    if (!table.id) problems.push("tabela sem id");
    if (!table.titulo) problems.push(`${table.id}: sem titulo`);
    const fonte = table.fonte || {};
    ["orgao", "documento"].forEach((field) => { if (!fonte[field]) problems.push(`${table.id}: fonte.${field} ausente`); });
    if (!isValidCivilDate(table.atualizadoEm)) problems.push(`${table.id}: atualizadoEm invalido`);
    if (!Array.isArray(table.registros) || !table.registros.length) problems.push(`${table.id}: sem registros`);
    (table.registros || []).forEach((record, index) => {
      ["vigenciaInicio", "vigenciaFim"].forEach((field) => {
        if (record[field] !== null && record[field] !== undefined && !isValidCivilDate(record[field])) problems.push(`${where(index)}: ${field} invalida`);
      });
      if (record.vigenciaInicio && record.vigenciaFim && record.vigenciaFim < record.vigenciaInicio) problems.push(`${where(index)}: vigenciaFim antes de vigenciaInicio`);
    });
    // Sobreposicao de vigencia para a mesma chave (inclui uf)
    const keyFields = [...(table.chave || []), "uf"];
    const groups = new Map();
    (table.registros || []).forEach((record, index) => {
      const key = keyFields.map((field) => String(record[field] === undefined ? "" : record[field])).join("|");
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push({ record, index });
    });
    groups.forEach((entries, key) => {
      for (let a = 0; a < entries.length; a += 1) {
        for (let b = a + 1; b < entries.length; b += 1) {
          const first = entries[a].record;
          const second = entries[b].record;
          const startA = first.vigenciaInicio || "0000-01-01";
          const endA = first.vigenciaFim || "9999-12-31";
          const startB = second.vigenciaInicio || "0000-01-01";
          const endB = second.vigenciaFim || "9999-12-31";
          if (startA <= endB && startB <= endA) problems.push(`${table.id}: vigencias sobrepostas para a chave [${key}] (registros ${entries[a].index} e ${entries[b].index})`);
        }
      }
    });
    return problems;
  }

  function todas() {
    return Array.from(tables.values());
  }

  return { DATA_FILES, register, tabela, consultar, vigente, civilDate, validarTabela, todas };
});
