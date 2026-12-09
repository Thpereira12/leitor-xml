// Melhoria 02 - conferencia de totais da NF-e (indTot) e da NFS-e (sem OK automatico).
const test = require("node:test");
const assert = require("node:assert/strict");
const engine = require("../fiscal-engine.js");

const items = [
  { index: "1", indTot: "1", vProd: 100 },
  { index: "2", indTot: "0", vProd: 30 },
];

test("aceite 1a: vProd soma apenas itens com indTot=1", () => {
  const check = engine.checkProductTotal(100, items);
  assert.equal(check.status, "ok");
  assert.equal(check.expected, 100);
  assert.match(check.reason, /1 item\(ns\) com indTot=0/);
});

test("aceite 1b: vProd de 120 aponta R$ 20 de divergencia", () => {
  const check = engine.checkProductTotal(120, items);
  assert.equal(check.status, "divergent");
  assert.equal(check.diff, 20);
});

test("indTot ausente ou invalido deixa vProd nao conferido", () => {
  const check = engine.checkProductTotal(130, [{ index: "1", indTot: "1", vProd: 100 }, { index: "2", indTot: "", vProd: 30 }]);
  assert.equal(check.status, "not-checked");
  assert.match(check.reason, /item\(ns\) 2/);
  const invalid = engine.checkProductTotal(130, [{ index: "7", indTot: "9", vProd: 130 }]);
  assert.equal(invalid.status, "not-checked");
});

function nfse(overrides) {
  return engine.checkNfseTotals({
    layout: "nacional", services: 100, discounts: 0, net: 100, hasNet: true, retentions: 0,
    issBase: 100, issRate: "2", hasIssRate: true, iss: 2, hasIss: true,
    ...overrides,
  });
}
const byLabel = (checks, label) => checks.find((check) => check.label === label);

test("aceite 2: liquido com retencao nao recebe OK automatico", () => {
  const net = byLabel(nfse({ net: 10, retentions: 1 }), "Valor liquido NFS-e");
  assert.equal(net.status, "not-checked");
  assert.equal(net.ok, false);
  assert.match(net.reason, /retencoes/);
});

test("liquido sem retencao e conferido e acusa divergencia", () => {
  assert.equal(byLabel(nfse({ net: 100 }), "Valor liquido NFS-e").status, "ok");
  const net = byLabel(nfse({ net: 10 }), "Valor liquido NFS-e");
  assert.equal(net.status, "divergent");
  assert.equal(net.diff, -90);
});

test("aceite 3a: ISS nacional usa a aliquota declarada, nao a inferida", () => {
  const iss = byLabel(nfse({ iss: 9 }), "ISS calculado");
  assert.equal(iss.expected, 2);
  assert.equal(iss.status, "divergent");
  assert.equal(iss.diff, 7);
});

test("aceite 3b: sem aliquota o ISS fica nao conferido", () => {
  const iss = byLabel(nfse({ issRate: "", hasIssRate: false, iss: 9 }), "ISS calculado");
  assert.equal(iss.status, "not-checked");
  assert.match(iss.reason, /pAliqAplic/);
});

test("aceite 3c: aliquota zero declarada e diferente de ausente", () => {
  const iss = byLabel(nfse({ issRate: "0", hasIssRate: true, iss: 0 }), "ISS calculado");
  assert.equal(iss.status, "ok");
  assert.equal(iss.expected, 0);
});

test("leiaute municipal nao tem formula de ISS comprovada", () => {
  const iss = byLabel(nfse({ layout: "municipal", iss: 9 }), "ISS calculado");
  assert.equal(iss.status, "not-checked");
});
