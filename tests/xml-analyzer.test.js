// Nucleo de analise (xml-analyzer.js) rodando no Node com @xmldom/xmldom.
// Os relatorios em fixtures/esperado foram conferidos contra a interface do
// navegador antes da extracao do nucleo; qualquer diferenca e regressao.
// Para atualizar de proposito: UPDATE_GOLDEN=1 npm test
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const analyzer = require("../xml-analyzer.js");

const dir = path.join(__dirname, "fixtures");
const read = (name) => fs.readFileSync(path.join(dir, name), "utf8");
const analyze = (name) => {
  const result = analyzer.analyzeXml(read(name));
  assert.equal(result.ok, true, result.message);
  return result.analysis;
};
const statusOf = (analysis, label) => analysis.totalChecks.find((check) => check.label === label).status;
const rules = (analysis) => analysis.validations.map((issue) => issue.ruleId);

for (const file of fs.readdirSync(dir).filter((name) => name.endsWith(".xml") && name !== "malformado.xml")) {
  test(`relatorio de referencia: ${file}`, () => {
    const golden = path.join(dir, "esperado", file.replace(".xml", ".relatorio.txt"));
    const report = analyze(file).report;
    if (process.env.UPDATE_GOLDEN) fs.writeFileSync(golden, report);
    const lf = (text) => text.replace(/\r\n/g, "\n");
    assert.equal(lf(report), lf(fs.readFileSync(golden, "utf8")));
  });

  test(`ocorrencias estruturadas: ${file}`, () => {
    for (const issue of analyze(file).validations) {
      assert.deepEqual(Object.keys(issue), ["ruleId", "severity", "title", "detail", "item", "xmlPath", "actual", "expected"]);
      assert.match(issue.ruleId, /^[A-Z]+\.[A-Z0-9_.]+$/);
      assert.ok(["error", "warn", "info"].includes(issue.severity), issue.severity);
    }
  });
}

test("entrada vazia e XML malformado nao geram analise", () => {
  assert.equal(analyzer.analyzeXml("   ").kind, "empty");
  const malformed = analyzer.analyzeXml(read("malformado.xml"));
  assert.equal(malformed.ok, false);
  assert.equal(malformed.kind, "malformed");
});

test("estrutura desconhecida e recusada com mensagem", () => {
  const result = analyzer.analyzeXml("<pedido><numero>1</numero></pedido>");
  assert.equal(result.kind, "unsupported");
  assert.match(result.message, /estrutura fiscal valida/);
});

test("NF-e: indTot=0 fora do vProd e ST por pauta conferida", () => {
  const analysis = analyze("nfe-pauta-indtot.xml");
  assert.equal(analysis.invoice.documentType, "nfe");
  assert.equal(analysis.items.length, 2);
  assert.equal(statusOf(analysis, "vProd"), "ok");
  assert.equal(statusOf(analysis, "vNF calculado"), "ok");
  const st = analysis.stItems[0].icmsST.analysis;
  assert.equal(st.mode.code, "5");
  assert.equal(st.status, "success");
});

test("NFS-e ABRASF com retencao: liquido e ISS nao conferidos", () => {
  const analysis = analyze("nfse-abrasf-retencao.xml");
  assert.equal(analysis.invoice.documentType, "nfse");
  assert.equal(statusOf(analysis, "Valor liquido NFS-e"), "not-checked");
  assert.equal(statusOf(analysis, "ISS calculado"), "not-checked");
  assert.ok(rules(analysis).includes("TOTAL.VALOR_LIQUIDO_NFS_E.NAO_CONFERIDO"));
});

test("NFS-e Nacional: ISS divergente vira ocorrencia com valores", () => {
  const analysis = analyze("nfse-nacional-iss-divergente.xml");
  assert.equal(statusOf(analysis, "ISS calculado"), "divergent");
  const issue = analysis.validations.find((entry) => entry.ruleId === "TOTAL.ISS_CALCULADO");
  assert.equal(issue.actual, 9);
  assert.equal(issue.expected, 2);
});

test("NF-e IBS/CBS 2027: ocorrencias de item apontam o item", () => {
  const analysis = analyze("nfe-ibs-cbs-2027.xml");
  const itemIssues = analysis.validations.filter((issue) => issue.ruleId.startsWith("CBENEF.AUSENTE") || issue.ruleId.startsWith("TRIB."));
  assert.ok(itemIssues.length > 0);
  for (const issue of itemIssues) assert.ok(issue.item, issue.ruleId);
});

test("data de emissao exibida como escrita no XML, independente do fuso", () => {
  assert.equal(analyzer.formatDate("2026-12-01T10:00:00-03:00"), "01/12/2026, 10:00:00");
  assert.equal(analyzer.formatDate("2026-12-01T10:00:00-04:00"), "01/12/2026, 10:00:00");
  assert.equal(analyzer.formatDate("2026-12-01"), "01/12/2026");
  assert.equal(analyzer.formatDate("-"), "-");
});
