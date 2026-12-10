// Camada de dados versionados (fiscal-data.js + data/*.js).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const FiscalData = require("../fiscal-data.js");
const FiscalEngine = require("../fiscal-engine.js");
const IbsCbsEngine = require("../ibs-cbs-engine.js");
const analyzer = require("../xml-analyzer.js");

const root = path.join(__dirname, "..");

test("todas as tabelas carregadas passam na validacao de integridade", () => {
  const tables = FiscalData.todas();
  assert.equal(tables.length, FiscalData.DATA_FILES.length);
  for (const table of tables) assert.deepEqual(FiscalData.validarTabela(table), [], table.id);
});

test("toda tabela cita orgao, documento e URL https da fonte", () => {
  for (const table of FiscalData.todas()) {
    assert.ok(table.fonte.orgao && table.fonte.documento, table.id);
    assert.match(table.fonte.url, /^https:\/\//, table.id);
  }
});

const NUCLEO = ["fiscal-data.js", ...FiscalData.DATA_FILES.map((file) => `data/${file}`), "fiscal-engine.js", "ibs-cbs-engine.js", "xml-analyzer.js", "batch-analyzer.js"];
const scriptsDe = (arquivo) => [...fs.readFileSync(path.join(root, arquivo), "utf8").matchAll(/<script src="([^"]+)"><\/script>/g)].map((match) => match[1]);

test("index.html carrega fiscal-data, as tabelas na ordem, os motores e so depois a interface", () => {
  assert.deepEqual(scriptsDe("index.html"), [...NUCLEO, "ui/adaptador.js", "ui/core.js", "ui/nota.js", "ui/lote.js", "ui/entrada.js"]);
});

test("classico.html (interface anterior) carrega o mesmo nucleo", () => {
  assert.deepEqual(scriptsDe("classico.html"), [...NUCLEO, "app.js", "batch-ui.js"]);
});

test("validacao acusa vigencias sobrepostas e datas invalidas", () => {
  const problems = FiscalData.validarTabela({
    id: "teste", titulo: "Teste", atualizadoEm: "2026-01-01",
    fonte: { orgao: "X", documento: "Y" }, chave: ["codigo"],
    registros: [
      { codigo: "A", uf: null, vigenciaInicio: "2026-01-01", vigenciaFim: "2026-06-30" },
      { codigo: "A", uf: null, vigenciaInicio: "2026-06-30", vigenciaFim: null },
      { codigo: "B", uf: null, vigenciaInicio: "2026-02-30", vigenciaFim: null },
    ],
  });
  assert.ok(problems.some((problem) => /sobrepostas/.test(problem)));
  assert.ok(problems.some((problem) => /vigenciaInicio invalida/.test(problem)));
});

test("vigencia e inclusiva nas duas pontas e usa a data civil da emissao", () => {
  const filter = { tipo: "codigo-especial", codigo: "SEM CBENEF" };
  assert.ok(FiscalData.vigente("cbenef-sp", { data: "2026-06-30", ...filter }).registro);
  assert.equal(FiscalData.vigente("cbenef-sp", { data: "2026-07-01", ...filter }).registro, null);
  // o fuso do emitente nao desloca a fronteira
  assert.ok(FiscalData.vigente("cbenef-sp", { data: "2026-06-30T23:30:00-04:00", ...filter }).registro);
  assert.equal(FiscalEngine.isSemCbenefDeactivatedAt("2026-06-30T23:30:00-04:00"), false);
});

test("sem data valida a consulta de regra com vigencia nao e verificada", () => {
  const result = FiscalData.vigente("cbenef-sp", { data: "31/03/2026", tipo: "codigo-especial", codigo: "SEM CBENEF" });
  assert.equal(result.verificado, false);
  assert.equal(result.registro, null);
});

test("data de corte do SEM CBENEF exportada continua 01/07/2026 em Brasilia", () => {
  assert.equal(FiscalEngine.SP_CBENEF_DEACTIVATION_DATE.toISOString(), "2026-07-01T03:00:00.000Z");
});

test("aliquotas de IBS/CBS por ano vem da tabela sem mudar o resultado", () => {
  assert.equal(IbsCbsEngine.rateRulesForYear(2024), null);
  assert.deepEqual(IbsCbsEngine.rateRulesForYear(2026), { year: 2026, ibsUf: "0.1", ibsMun: "0", cbs: "0.9", source: "Art. 343 da LC 214/2025", known: true });
  assert.equal(IbsCbsEngine.rateRulesForYear(2028).ibsMun, "0.05");
  assert.equal(IbsCbsEngine.rateRulesForYear(2029).known, false);
  assert.equal(IbsCbsEngine.rateRulesForYear("x"), null);
});

test("CST do IBS/CBS vem da tabela", () => {
  assert.equal(Object.keys(IbsCbsEngine.CST_TABLE).length, 19);
  assert.equal(IbsCbsEngine.cstInfo("620").group, "gIBSCBSMono");
});

function analyzeWith(replacements) {
  let xml = fs.readFileSync(path.join(__dirname, "fixtures", "nfe-pauta-indtot.xml"), "utf8");
  for (const [from, to] of replacements) xml = xml.replace(from, to);
  const result = analyzer.analyzeXml(xml);
  assert.equal(result.ok, true, result.message);
  return result.analysis.validations.map((issue) => issue.ruleId);
}

test("ponta a ponta: SEM CBENEF aceito em 30/06/2026 e rejeitado em 01/07/2026", () => {
  const before = analyzeWith([["<cBenef>SP000000</cBenef>", "<cBenef>SEM CBENEF</cBenef>"], ["2026-12-01T10:00:00-03:00", "2026-06-30T10:00:00-03:00"]]);
  const after = analyzeWith([["<cBenef>SP000000</cBenef>", "<cBenef>SEM CBENEF</cBenef>"], ["2026-12-01T10:00:00-03:00", "2026-07-01T10:00:00-03:00"]]);
  assert.ok(!before.includes("CBENEF.SEM_CBENEF_DESATIVADO"));
  assert.ok(after.includes("CBENEF.SEM_CBENEF_DESATIVADO"));
});

test("ponta a ponta: formato do cBenef de SP vem da tabela", () => {
  assert.ok(analyzeWith([["<cBenef>SP000000</cBenef>", "<cBenef>SP12</cBenef>"]]).includes("CBENEF.FORMATO_SP"));
  assert.ok(!analyzeWith([]).includes("CBENEF.FORMATO_SP"));
});

test("o botao de baixar a skill aponta para o arquivo da skill no repositorio", () => {
  const core = fs.readFileSync(path.join(root, "ui/core.js"), "utf8");
  const caminho = /const SKILL_CAMINHO = "([^"]+)"/.exec(core)[1];
  assert.ok(fs.existsSync(path.join(root, caminho)), caminho);
});
