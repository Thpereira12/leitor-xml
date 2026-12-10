// Analise em lote (batch-analyzer.js).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const BatchAnalyzer = require("../batch-analyzer.js");

const dir = path.join(__dirname, "fixtures");
const read = (name) => fs.readFileSync(path.join(dir, name), "utf8");
const fixtures = () => fs.readdirSync(dir).filter((name) => name.endsWith(".xml")).map((name) => ({ name, text: read(name) }));

test("resumo do lote conta analisados, falhas e duplicatas sem interromper", () => {
  const files = fixtures();
  files.push({ name: "copia.xml", text: read("nfe-pauta-indtot.xml") });
  const result = BatchAnalyzer.analyzeBatch(files);
  assert.equal(result.resumo.arquivos, 6);
  assert.equal(result.resumo.analisados, 4);
  assert.equal(result.resumo.falhas, 1);
  assert.equal(result.resumo.duplicatas, 1);
  assert.equal(result.duplicatas[0].primeiroArquivo, "nfe-pauta-indtot.xml");
  assert.equal(result.documentos.find((doc) => doc.file === "malformado.xml").tipoFalha, "malformed");
});

test("duplicata nao soma itens nem valores duas vezes", () => {
  const once = BatchAnalyzer.analyzeBatch([{ name: "a.xml", text: read("nfe-pauta-indtot.xml") }]);
  const twice = BatchAnalyzer.analyzeBatch([{ name: "a.xml", text: read("nfe-pauta-indtot.xml") }, { name: "b.xml", text: read("nfe-pauta-indtot.xml") }]);
  assert.deepEqual(twice.cenarios.map((entry) => [entry.itens, entry.somas.vProd]), once.cenarios.map((entry) => [entry.itens, entry.somas.vProd]));
  assert.equal(twice.resumo.valorTotal, once.resumo.valorTotal);
});

test("cenario e por item: mesma nota gera cenarios distintos por CST/cClassTrib", () => {
  const result = BatchAnalyzer.analyzeBatch([{ name: "ibs.xml", text: read("nfe-ibs-cbs-2027.xml") }]);
  const keys = result.cenarios.map((entry) => `${entry.chave.cstIcms}/${entry.chave.cstIbsCbs}/${entry.chave.cClassTrib}`);
  assert.deepEqual(keys.sort(), ["00/000/000001", "00/200/200034", "40/400/400001"]);
  const main = result.cenarios.find((entry) => entry.chave.cClassTrib === "000001");
  assert.equal(main.itens, 2);
  assert.equal(main.documentos, 1);
  assert.deepEqual(main.ncms.map((entry) => entry.ncm), ["22021000", "84219900"]);
});

test("ST entra na chave pela modalidade; aliquota fica como valor observado", () => {
  const result = BatchAnalyzer.analyzeBatch([{ name: "st.xml", text: read("nfe-pauta-indtot.xml") }]);
  const st = result.cenarios.find((entry) => entry.chave.cstIcms === "10");
  assert.equal(st.chave.modBCST, "5");
  assert.equal(st.chave.cfop, "5405");
  assert.deepEqual(st.aliquotasIcms, ["12"]);
  assert.deepEqual(st.aliquotasSt, ["18"]);
  assert.equal(st.somas.st, 19.5);
});

test("aliquotas diferentes no mesmo cenario marcam variacao em vez de separar", () => {
  const base = read("nfe-pauta-indtot.xml");
  const other = base
    .replace("35261200000000000000550010000001011000001010", "35261200000000000000550010000001021000001020")
    .replace("<nNF>101</nNF>", "<nNF>102</nNF>")
    .replace("<pICMS>18.00</pICMS><vICMS>5.40</vICMS>", "<pICMS>12.00</pICMS><vICMS>3.60</vICMS>");
  const result = BatchAnalyzer.analyzeBatch([{ name: "101.xml", text: base }, { name: "102.xml", text: other }]);
  const scenario = result.cenarios.find((entry) => entry.chave.cfop === "5102");
  assert.equal(scenario.documentos, 2);
  assert.deepEqual(scenario.aliquotasIcms, ["12", "18"]);
  assert.equal(scenario.variacao, true);
  assert.equal(result.resumo.cenariosComVariacao, 1);
});

test("ocorrencias agregadas por regra contam notas afetadas", () => {
  const result = BatchAnalyzer.analyzeBatch(fixtures());
  const dv = result.ocorrencias.find((entry) => entry.ruleId === "NFE.CHAVE_DV");
  assert.equal(dv.documentos, 2);
  assert.equal(dv.severidade, "error");
  assert.ok(!result.ocorrencias.some((entry) => entry.ruleId === "GERAL.VALIDACAO_LOCAL"));
  assert.equal(result.ocorrencias[0].severidade, "error");
  const item = result.ocorrencias.find((entry) => entry.ruleId === "CBENEF.AUSENTE");
  assert.doesNotMatch(item.titulo, /^Item/);
});

test("CSV no padrao Excel pt-BR: BOM, ponto e virgula, virgula decimal e aspas", () => {
  const result = BatchAnalyzer.analyzeBatch(fixtures());
  const csv = BatchAnalyzer.scenariosCsv(result);
  assert.ok(csv.startsWith("﻿Cenario;Documento;"));
  assert.match(csv, /\r\n/);
  assert.match(csv, /;1400,00;/);
  const occurrences = BatchAnalyzer.occurrencesCsv(result);
  assert.match(occurrences, /NFE\.CHAVE_DV;Erro;/);
  const docs = BatchAnalyzer.documentsCsv({ ...result, documentos: [{ file: 'a;"b".xml', status: "falha", motivo: "x" }], duplicatas: [] });
  assert.match(docs, /"a;""b"".xml";Falha/);
});

test("lote incremental produz o mesmo resultado que o lote de uma vez", () => {
  const files = fixtures();
  const batch = BatchAnalyzer.createBatch();
  files.forEach((file) => batch.add(file.name, file.text));
  assert.deepEqual(batch.result(), BatchAnalyzer.analyzeBatch(files));
});

test("falha de leitura do arquivo entra no lote com motivo proprio", () => {
  const batch = BatchAnalyzer.createBatch();
  batch.addFailure("bloqueado.xml", "Nao foi possivel ler o arquivo: permissao negada.");
  batch.add("nota.xml", read("nfe-pauta-indtot.xml"));
  const result = batch.result();
  assert.equal(result.resumo.falhas, 1);
  assert.equal(result.resumo.analisados, 1);
  const failure = result.documentos.find((doc) => doc.file === "bloqueado.xml");
  assert.equal(failure.tipoFalha, "read");
  assert.match(BatchAnalyzer.documentsCsv(result), /bloqueado\.xml;Falha;.*permissao negada/);
});
