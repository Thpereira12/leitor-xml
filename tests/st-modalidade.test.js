// Melhoria 03 - ICMS-ST orientado por modBCST, com status separados de base e imposto.
const test = require("node:test");
const assert = require("node:assert/strict");
const engine = require("../fiscal-engine.js");

function calculate(overrides) {
  return engine.calculateIcmsSt({
    product: "100.00", discount: "0", freight: "0", insurance: "0", other: "0", ipi: "0",
    icmsBase: "100.00", icmsRate: "12", icmsValue: "12.00", hasOwnIcmsValue: true,
    stBase: "140.00", stRate: "18", stValue: "13.20", stReduction: "0", mva: "40", hasMva: true,
    stMode: "4",
    ...overrides,
  });
}

test("aceite 1: divergencia material no imposto prevalece sobre centavos na base", () => {
  const result = calculate({ stBase: "140.03", stValue: "50.00" });
  assert.equal(result.steps.base.status, "rounding");
  assert.equal(result.steps.value.status, "divergent");
  assert.equal(result.status, "divergent");
  assert.equal(result.differences.stBase.difference.raw, "-0.03");
  assert.equal(result.differences.stValue.difference.raw, "-36.79");
});

test("aceite 2: pauta (modBCST=5) confere so a aritmetica sobre a base declarada", () => {
  const result = calculate({ stMode: "5", stBase: "175.00", stValue: "19.50", hasMva: false, mva: "" });
  assert.equal(result.mvaApplies, false);
  assert.equal(result.mva, null);
  assert.equal(result.steps.base.status, "declared");
  assert.equal(result.steps.value.status, "exact");
  assert.equal(result.status, "success");
  assert.match(result.explanation, /Pauta/);
});

test("pauta ignora pMVAST mesmo quando presente no XML", () => {
  const result = calculate({ stMode: "5", stBase: "175.00", stValue: "19.50", hasMva: true, mva: "40" });
  assert.equal(result.mva, null);
  assert.equal(result.status, "success");
});

test("pauta com imposto errado continua divergente", () => {
  const result = calculate({ stMode: "5", stBase: "175.00", stValue: "25.00", hasMva: false, mva: "" });
  assert.equal(result.status, "divergent");
});

test("aceite 3a: modBCST=4 sem MVA vira hipotese, nao sucesso", () => {
  const result = calculate({ stBase: "175.00", stValue: "19.50", hasMva: false, mva: "" });
  assert.equal(result.mva.source, "inferred");
  assert.equal(Number(result.mva.raw), 75);
  assert.equal(result.mvaHypothesis, true);
  assert.equal(result.steps.base.status, "hypothesis");
  assert.equal(result.status, "hypothesis");
  assert.match(result.explanation, /hipotese/);
});

test("aceite 3b: modBCST=4 com MVA declarada e valores consistentes", () => {
  const result = calculate({});
  assert.equal(result.mva.source, "xml");
  assert.equal(result.steps.base.status, "exact");
  assert.equal(result.steps.value.status, "exact");
  assert.equal(result.status, "success");
});

test("sem pICMSST o imposto fica nao conferido", () => {
  const result = calculate({ stRate: "" });
  assert.equal(result.steps.value.status, "not-checked");
  assert.match(result.steps.value.reason, /pICMSST/);
  assert.equal(result.status, "not-checked");
});

test("modalidade ausente mantem o comportamento legado de reconstrucao", () => {
  const result = calculate({ stMode: "" });
  assert.equal(result.mode.known, false);
  assert.equal(result.mvaApplies, true);
  assert.equal(result.status, "success");
});
