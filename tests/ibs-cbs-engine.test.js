const assert = require("node:assert/strict");
const engine = require("../ibs-cbs-engine.js");

const tests = [];
function test(name, run) { tests.push({ name, run }); }

function component(overrides) {
  return { rate: "0", redRate: "0", effRate: "0", hasEffectiveRate: false, dif: "0", devTrib: "0", value: "0", ...overrides };
}

function item(index, group, extras) {
  return {
    index,
    productValue: 0,
    itemTotal: 0,
    is: { present: false, value: 0 },
    ibsCbs: {
      present: true,
      cst: "000",
      cClassTrib: "000001",
      base: 0,
      ibs: 0,
      ibsUf: { present: true, rateNumber: 0, redRateNumber: 0, effectiveRateNumber: 0, value: 0 },
      ibsMun: { present: true, rateNumber: 0, redRateNumber: 0, effectiveRateNumber: 0, value: 0 },
      cbs: { present: true, rateNumber: 0, redRateNumber: 0, effectiveRateNumber: 0, value: 0 },
      effIbsTotalRate: 0,
      effCbsRate: 0,
      tribRegular: { present: false, ibsUf: 0, ibsMun: 0, cbs: 0 },
      mono: { present: false },
      credPres: { present: false, value: 0 },
      analysis: null,
      ...group,
    },
    ...extras,
  };
}

// ---------------------------------------------------------------------------
// Aliquotas por ano de emissao (RV UB18-10, UB37-10, UB56-10)
// ---------------------------------------------------------------------------

test("2026 segue o art. 343: IBS so na UF e CBS de 0,9%", () => {
  const rules = engine.rateRulesForYear(2026);
  assert.equal(rules.ibsUf, "0.1");
  assert.equal(rules.ibsMun, "0");
  assert.equal(rules.cbs, "0.9");
  assert.equal(rules.known, true);
});

test("2027 e 2028 seguem o art. 344, com CBS na aliquota de referencia", () => {
  const rules = engine.rateRulesForYear(2027);
  assert.equal(rules.ibsUf, "0.05");
  assert.equal(rules.ibsMun, "0.05");
  assert.equal(rules.cbs, null, "a aliquota de referencia da CBS nao e fixada pela NT");
});

test("a partir de 2029 o motor nao afirma percentual", () => {
  const rules = engine.rateRulesForYear(2030);
  assert.equal(rules.known, false);
  assert.equal(rules.ibsUf, null);
});

// ---------------------------------------------------------------------------
// Memoria de calculo do item
// ---------------------------------------------------------------------------

test("tributacao integral e reproduzida a partir da base e das aliquotas", () => {
  const result = engine.analyzeItem({
    base: "1000.00",
    ibsUf: component({ rate: "0.0500", value: "0.50" }),
    ibsMun: component({ rate: "0.0500", value: "0.50" }),
    cbs: component({ rate: "8.8000", value: "88.00" }),
    ibs: "1.00",
  });
  assert.equal(result.status, "success");
  assert.equal(result.computed.cbs.toString(2), "88.00");
  assert.equal(result.computed.ibs.toString(2), "1.00");
});

test("gRed: a aliquota efetiva sai de pNominal x (1 - pRedAliq/100)", () => {
  const result = engine.analyzeItem({
    base: "500.00",
    ibsUf: component({ rate: "0.0500", redRate: "60.0000", effRate: "0.0200", hasEffectiveRate: true, value: "0.10" }),
    ibsMun: component({ rate: "0.0500", redRate: "60.0000", effRate: "0.0200", hasEffectiveRate: true, value: "0.10" }),
    cbs: component({ rate: "8.8000", redRate: "60.0000", effRate: "3.5200", hasEffectiveRate: true, value: "17.60" }),
    ibs: "0.20",
  });
  assert.equal(result.status, "success");
  const rateLine = result.lines.find((line) => line.label === "CBS: aliquota efetiva");
  assert.equal(rateLine.expected, "3.5200");
});

test("compra governamental aplica o pRedutor sobre a aliquota efetiva", () => {
  const result = engine.analyzeItem({
    base: "1000.00",
    govReducer: "50.00",
    ibsUf: component({ rate: "0.0500", effRate: "0.0250", hasEffectiveRate: true, value: "0.25" }),
    ibsMun: component({ rate: "0.0500", effRate: "0.0250", hasEffectiveRate: true, value: "0.25" }),
    cbs: component({ rate: "8.8000", effRate: "4.4000", hasEffectiveRate: true, value: "44.00" }),
    ibs: "0.50",
  });
  assert.equal(result.status, "success");
  assert.equal(result.lines.find((line) => line.label === "IBS UF: aliquota efetiva").expected, "0.0250");
});

test("diferimento e devolucao de tributos sao deduzidos do valor apurado", () => {
  const result = engine.analyzeItem({
    base: "1000.00",
    ibsUf: component({ rate: "10.0000", dif: "40.00", devTrib: "10.00", value: "50.00" }),
    ibsMun: component({ value: "0" }),
    cbs: component({ value: "0" }),
    ibs: "50.00",
  });
  assert.equal(result.status, "success");
  assert.equal(result.computed.ibsUf.toString(2), "50.00");
});

test("diferenca de centavos e tratada como arredondamento, nao como erro", () => {
  const result = engine.analyzeItem({
    base: "1000.00",
    ibsUf: component({ rate: "0.0500", value: "0.50" }),
    ibsMun: component({ rate: "0.0500", value: "0.50" }),
    cbs: component({ rate: "8.8000", value: "88.03" }),
    ibs: "1.00",
  });
  assert.equal(result.status, "rounding");
});

test("divergencia real nao ganha justificativa de arredondamento", () => {
  const result = engine.analyzeItem({
    base: "1000.00",
    ibsUf: component({ rate: "0.0500", value: "0.50" }),
    ibsMun: component({ rate: "0.0500", value: "0.50" }),
    cbs: component({ rate: "8.8000", value: "10.00" }),
    ibs: "1.00",
  });
  assert.equal(result.status, "divergent");
  assert.match(result.explanation, /nao reproduz/);
});

test("credito presumido com deducao entra no vIBS (RV UB54a-10)", () => {
  const result = engine.analyzeItem({
    base: "1000.00",
    ibsUf: component({ rate: "0.0500", value: "0.50" }),
    ibsMun: component({ rate: "0.0500", value: "0.50" }),
    cbs: component({ value: "0" }),
    ibs: "0.70",
    credPres: "0.30",
    deduzCredPres: true,
  });
  assert.equal(result.status, "success");
  assert.equal(result.computed.ibs.toString(2), "0.70");
});

// ---------------------------------------------------------------------------
// Agrupamento e tributacao regular
// ---------------------------------------------------------------------------

test("agrupa por CST e cClassTrib somando base, IBS e CBS", () => {
  const summary = engine.summarize([
    item("1", { base: 1000, ibs: 1, cbs: { present: true, rateNumber: 8.8, redRateNumber: 0, effectiveRateNumber: 8.8, value: 88 }, effIbsTotalRate: 0.1, effCbsRate: 8.8 }),
    item("2", { base: 440, ibs: 0.44, cbs: { present: true, rateNumber: 8.8, redRateNumber: 0, effectiveRateNumber: 8.8, value: 38.72 }, effIbsTotalRate: 0.1, effCbsRate: 8.8 }),
  ]);
  assert.equal(summary.length, 1);
  assert.equal(summary[0].base, 1440);
  assert.equal(summary[0].cbs, 126.72);
  assert.equal(summary[0].itemCount, 2);
});

test("gTribRegular informa quanto seria devido sem o beneficio", () => {
  const summary = engine.summarize([
    item("1", {
      cst: "400",
      cClassTrib: "400001",
      base: 200,
      ibs: 0,
      cbs: { present: true, rateNumber: 0, redRateNumber: 0, effectiveRateNumber: 0, value: 0 },
      tribRegular: { present: true, ibsUf: 0.1, ibsMun: 0.1, cbs: 17.6 },
    }),
  ]);
  assert.equal(summary[0].regularTotal, 17.8);
  assert.equal(summary[0].waived, 17.8);
});

test("sem gTribRegular, a tributacao regular e recomposta por pRedAliq", () => {
  const regular = engine.regularValuesOf({
    base: 500,
    ibsUf: { rateNumber: 0.05, redRateNumber: 60 },
    ibsMun: { rateNumber: 0.05, redRateNumber: 60 },
    cbs: { rateNumber: 8.8, redRateNumber: 60 },
    tribRegular: { present: false },
  });
  assert.equal(regular.source, "pRedAliq");
  assert.equal(regular.cbs, 44);
  assert.equal(regular.ibs, 0.5);
});

test("item sem reducao nem gTribRegular nao inventa comparativo", () => {
  const regular = engine.regularValuesOf({
    base: 1000,
    ibsUf: { rateNumber: 0.05, redRateNumber: 0 },
    ibsMun: { rateNumber: 0.05, redRateNumber: 0 },
    cbs: { rateNumber: 8.8, redRateNumber: 0 },
    tribRegular: { present: false },
  });
  assert.equal(regular, null);
});

// ---------------------------------------------------------------------------
// Conferencias de totais (grupo W03)
// ---------------------------------------------------------------------------

test("totais conferem contra a soma dos itens", () => {
  const items = [
    item("1", { base: 1000, ibs: 1, ibsUf: { present: true, rateNumber: 0.05, redRateNumber: 0, effectiveRateNumber: 0.05, value: 0.5 }, ibsMun: { present: true, rateNumber: 0.05, redRateNumber: 0, effectiveRateNumber: 0.05, value: 0.5 }, cbs: { present: true, rateNumber: 8.8, redRateNumber: 0, effectiveRateNumber: 8.8, value: 88 } }, { itemTotal: 1089 }),
  ];
  const totals = { present: true, base: 1000, ibsUf: 0.5, ibsMun: 0.5, ibs: 1, cbs: 88, isPresent: false, is: 0, hasNFTot: true, nfTot: 1089 };
  const checks = engine.buildChecks(totals, items);
  assert.equal(checks.every((check) => check.ok), true);
  assert.equal(checks.find((check) => check.rule === "W60-10").expected, 1089);
});

test("total divergente aponta a regra de validacao correspondente", () => {
  const items = [item("1", { base: 1000, ibs: 1, ibsUf: { present: true, rateNumber: 0, redRateNumber: 0, effectiveRateNumber: 0, value: 0.5 }, ibsMun: { present: true, rateNumber: 0, redRateNumber: 0, effectiveRateNumber: 0, value: 0.5 }, cbs: { present: true, rateNumber: 0, redRateNumber: 0, effectiveRateNumber: 0, value: 88 } })];
  const totals = { present: true, base: 1000, ibsUf: 0.5, ibsMun: 0.5, ibs: 1.6, cbs: 88, isPresent: false, is: 0, hasNFTot: false, nfTot: 0 };
  const checks = engine.buildChecks(totals, items);
  const broken = checks.filter((check) => !check.ok);
  assert.equal(broken.length, 1);
  assert.equal(broken[0].rule, "W47-10");
  assert.equal(broken[0].diff, 0.6);
});

// ---------------------------------------------------------------------------
// Ocorrencias
// ---------------------------------------------------------------------------

function validateWith(items, totals, checks, invoice) {
  return engine.validate({
    invoice: { year: 2027, creditPurpose: "", ...invoice },
    items,
    totals: { present: true, isPresent: false, hasNFTot: false, ...totals },
    checks: checks || [],
  });
}

test("cClassTrib que nao repete o CST vira alerta", () => {
  const issues = validateWith([item("1", { cst: "200", cClassTrib: "410003", base: 100 })], {});
  assert.ok(issues.some((issue) => issue.severity === "warn" && /cClassTrib incoerente/.test(issue.title)));
});

test("cClassTrib fora do formato de 6 digitos vira alerta", () => {
  const issues = validateWith([item("1", { cClassTrib: "1" })], {});
  assert.ok(issues.some((issue) => /formato invalido/.test(issue.title)));
});

test("CST fora da tabela nao e tratado como inexistente, so como nao catalogado", () => {
  const issues = validateWith([item("1", { cst: "999", cClassTrib: "999001" })], {});
  const issue = issues.find((entry) => /nao catalogado/.test(entry.title));
  assert.equal(issue.severity, "warn");
});

test("aliquota fora da vigencia do ano de emissao vira alerta", () => {
  const issues = validateWith([
    item("1", { base: 1000, ibsUf: { present: true, rateNumber: 0.1, redRateNumber: 0, effectiveRateNumber: 0.1, value: 1 } }),
  ], {}, [], { year: 2027 });
  assert.ok(issues.some((issue) => /fora da vigencia/.test(issue.title)));
});

test("gTribRegular dispensa a conferencia de aliquota (excecao das proprias RV)", () => {
  const issues = validateWith([
    item("1", { base: 1000, ibsUf: { present: true, rateNumber: 0.1, redRateNumber: 0, effectiveRateNumber: 0.1, value: 1 }, tribRegular: { present: true, ibsUf: 1, ibsMun: 0, cbs: 0 } }),
  ], {}, [], { year: 2027 });
  assert.equal(issues.some((issue) => /fora da vigencia/.test(issue.title)), false);
});

test("itens com IBSCBS sem o grupo de totais sao rejeicao", () => {
  const issues = validateWith([item("1", { base: 100 })], { present: false });
  const issue = issues.find((entry) => /Total de IBS e CBS nao informado/.test(entry.title));
  assert.equal(issue.severity, "error");
});

test("ISTot sem item com IS e rejeicao", () => {
  const issues = validateWith([item("1", { base: 100 })], { isPresent: true, is: 10 });
  assert.ok(issues.some((issue) => issue.severity === "error" && /IS informado indevidamente/.test(issue.title)));
});

test("base do IBS/CBS precisa incluir o Imposto Seletivo", () => {
  const items = [item("1", { base: 400 }, { productValue: 400, is: { present: true, value: 40, base: 400, rate: 10, cst: "000", cClassTrib: "000001" } })];
  const issues = validateWith(items, { isPresent: true, is: 40 });
  assert.ok(issues.some((issue) => /nao inclui o IS/.test(issue.title)));
});

test("XML sem IBS/CBS em ano ja exigido gera apenas informativo", () => {
  const issues = validateWith([], { present: false }, [], { year: 2027 });
  assert.equal(issues.length, 1);
  assert.equal(issues[0].severity, "info");
});

let failures = 0;
for (const entry of tests) {
  try { entry.run(); console.log(`OK  ${entry.name}`); }
  catch (error) { failures += 1; console.error(`ERRO ${entry.name}\n${error.stack}`); }
}
if (failures) process.exitCode = 1;
else console.log(`\n${tests.length} testes aprovados.`);
