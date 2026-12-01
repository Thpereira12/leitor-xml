const assert = require("node:assert/strict");
const engine = require("../fiscal-engine.js");

const tests = [];
function test(name, run) { tests.push({ name, run }); }

// ---------------------------------------------------------------------------
// parseFiscalDate
// ---------------------------------------------------------------------------

test("dhEmi com fuso e lido como instante informado", () => {
  const parsed = engine.parseFiscalDate("2026-03-15T10:30:00-03:00");
  assert.equal(parsed.toISOString(), "2026-03-15T13:30:00.000Z");
});

test("dEmi somente data e ancorado em horario de Brasilia, nao em UTC", () => {
  // new Date("2026-07-01") seria interpretado como UTC pela especificacao,
  // o que jogaria a nota para 30/06 as 21h em Brasilia e inverteria a vigencia.
  const parsed = engine.parseFiscalDate("2026-07-01");
  assert.equal(parsed.toISOString(), "2026-07-01T03:00:00.000Z");
});

test("data bissexta valida e aceita", () => {
  const parsed = engine.parseFiscalDate("2028-02-29");
  assert.equal(parsed.toISOString(), "2028-02-29T03:00:00.000Z");
});

test("data ausente, vazia ou fora do formato devolve null", () => {
  assert.equal(engine.parseFiscalDate("-"), null);
  assert.equal(engine.parseFiscalDate(""), null);
  assert.equal(engine.parseFiscalDate("   "), null);
  assert.equal(engine.parseFiscalDate(null), null);
  assert.equal(engine.parseFiscalDate(undefined), null);
  assert.equal(engine.parseFiscalDate("31/03/2026"), null);
});

test("data que nao existe no calendario devolve null", () => {
  // o V8 aceita 2026-02-30 e rola para 02/03, o que daria vigencia errada
  // em silencio e varia conforme o motor; o parse valida o calendario.
  assert.equal(engine.parseFiscalDate("2026-02-30T00:00:00-03:00"), null);
  assert.equal(engine.parseFiscalDate("2026-02-29"), null);
  assert.equal(engine.parseFiscalDate("2026-13-01"), null);
  assert.equal(engine.parseFiscalDate("2026-01-32"), null);
});

// ---------------------------------------------------------------------------
// isSemCbenefDeactivatedAt
// ---------------------------------------------------------------------------

test("nota emitida antes de 01/07/2026 nao acusa SEM CBENEF desativado", () => {
  assert.equal(engine.isSemCbenefDeactivatedAt("2026-03-15T10:30:00-03:00"), false);
  assert.equal(engine.isSemCbenefDeactivatedAt("2026-06-30T23:59:59-03:00"), false);
  assert.equal(engine.isSemCbenefDeactivatedAt("2026-06-30"), false);
});

test("nota emitida em 01/07/2026 ou depois acusa SEM CBENEF desativado", () => {
  assert.equal(engine.isSemCbenefDeactivatedAt("2026-07-01T00:00:00-03:00"), true);
  assert.equal(engine.isSemCbenefDeactivatedAt("2026-07-01T08:00:00-03:00"), true);
  assert.equal(engine.isSemCbenefDeactivatedAt("2026-07-01"), true);
  assert.equal(engine.isSemCbenefDeactivatedAt("2026-11-20T14:00:00-03:00"), true);
});

test("fuso do emitente nao desloca a fronteira de vigencia", () => {
  // mesmo instante, lados opostos do corte, emitente em fuso -04 (AM/AC)
  assert.equal(engine.isSemCbenefDeactivatedAt("2026-07-01T00:30:00-04:00"), true);
  assert.equal(engine.isSemCbenefDeactivatedAt("2026-06-30T20:30:00-04:00"), false);
});

test("data de emissao indeterminada nunca acusa a regra", () => {
  assert.equal(engine.isSemCbenefDeactivatedAt("-"), false);
  assert.equal(engine.isSemCbenefDeactivatedAt(""), false);
  assert.equal(engine.isSemCbenefDeactivatedAt(null), false);
  assert.equal(engine.isSemCbenefDeactivatedAt("31/03/2026"), false);
});

test("aceita objeto Date ja parseado", () => {
  assert.equal(engine.isSemCbenefDeactivatedAt(new Date("2026-03-15T10:30:00-03:00")), false);
  assert.equal(engine.isSemCbenefDeactivatedAt(new Date("2026-08-10T10:30:00-03:00")), true);
});

// ---------------------------------------------------------------------------
// Regressao: o veredito nao pode depender do relogio da maquina
// ---------------------------------------------------------------------------

test("veredito independe da data corrente do sistema", () => {
  const nota = "2026-03-15T10:30:00-03:00";
  const antes = engine.isSemCbenefDeactivatedAt(nota);

  const RealDate = Date;
  class FakeDate extends RealDate {
    constructor(...args) {
      if (args.length === 0) return new RealDate("2030-01-01T00:00:00-03:00");
      return new RealDate(...args);
    }
    static now() { return new RealDate("2030-01-01T00:00:00-03:00").getTime(); }
  }

  globalThis.Date = FakeDate;
  try {
    assert.equal(engine.isSemCbenefDeactivatedAt(nota), antes);
    assert.equal(engine.isSemCbenefDeactivatedAt(nota), false);
  } finally {
    globalThis.Date = RealDate;
  }
});

test("a data de corte exportada e 01/07/2026 em horario de Brasilia", () => {
  assert.equal(engine.SP_CBENEF_DEACTIVATION_DATE.toISOString(), "2026-07-01T03:00:00.000Z");
});

let failures = 0;
for (const entry of tests) {
  try { entry.run(); console.log(`OK  ${entry.name}`); }
  catch (error) { failures += 1; console.error(`ERRO ${entry.name}\n${error.stack}`); }
}
if (failures) process.exitCode = 1;
else console.log(`\n${tests.length} testes aprovados.`);
