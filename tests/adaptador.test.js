// Adaptador da interface nova (ui/adaptador.js): analise real -> modelo das telas.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

global.FiscalEngine = require("../fiscal-engine.js");
const XmlAnalyzer = require("../xml-analyzer.js");
const BatchAnalyzer = require("../batch-analyzer.js");
const Adaptador = require("../ui/adaptador.js");

const fixture = (nome) => fs.readFileSync(path.join(__dirname, "fixtures", nome), "utf8");
const modelo = (nome) => Adaptador.modeloNota(XmlAnalyzer.analyzeXml(fixture(nome)).analysis, nome);

test("colunas da matriz seguem os tributos presentes na nota", () => {
  assert.deepEqual(modelo("nfe-pauta-indtot.xml").colunas.map(([k]) => k), ["ICMS", "ST", "cBenef"]);
  assert.deepEqual(modelo("nfe-ibs-cbs-2027.xml").colunas.map(([k]) => k), ["ICMS", "IS", "IBSCBS", "cBenef"]);
  assert.deepEqual(modelo("nfse-abrasf-retencao.xml").colunas.map(([k]) => k), ["ISS"]);
  assert.deepEqual(modelo("composicao/nfe-base-frete-desconto-ipi.xml").colunas.map(([k]) => k), ["ICMS", "IPI", "PIS", "COFINS", "cBenef"]);
});

test("item e celula: numero do item como texto, ST conferida e base explicada", () => {
  const m = modelo("nfe-pauta-indtot.xml");
  const item = m.itens[0];
  assert.equal(item.n, "1");
  assert.deepEqual(item.trib.ST, ["ok", "mod. 5", 19.5]);
  assert.ok(item.calc.some(([rotulo]) => rotulo === "ICMS ST"));
  const base = modelo("composicao/nfe-base-frete-desconto-ipi.xml").itens[0].base;
  assert.equal(base, "Mercadoria - Desconto + Frete (fora: IPI)");
});

test("ocorrencias com gravidade, tributo, item e acao sugerida", () => {
  const m = modelo("nfe-ibs-cbs-2027.xml");
  const cbenef = m.ocorrencias.find((o) => o.ruleId === "CBENEF.AUSENTE");
  assert.equal(cbenef.sev, "warn");
  assert.equal(cbenef.item, "4");
  assert.equal(cbenef.tributo, "cBenef");
  assert.match(cbenef.acao, /cBenef/);
  assert.equal(m.itens.find((it) => it.n === "4").trib.cBenef[0], "warn");
  // erros primeiro
  assert.equal(m.ocorrencias[0].sev, "err");
});

test("linhas do XML marcadas no bloco do item certo", () => {
  const m = modelo("nfe-ibs-cbs-2027.xml");
  const marcada = m.linhasXml.find((l) => l.regra === "CBENEF.AUSENTE");
  assert.ok(marcada, "linha marcada");
  assert.equal(marcada.item, "4");
  const det = m.linhasXml.findIndex((l) => /<det[^>]*nItem="4"/.test(l.txt));
  assert.ok(m.linhasXml.indexOf(marcada) > det);
});

test("pecas da base vem do resumo do lote", () => {
  const lote = BatchAnalyzer.analyzeBatch([{ name: "a.xml", text: fixture("composicao/nfe-base-frete-desconto-ipi.xml") }]);
  const cen = lote.cenarios.find((c) => c.bases && c.bases.ICMS);
  const p = Adaptador.pecasDeBase(cen.bases.ICMS);
  assert.ok(p.inc.includes("Frete"));
  assert.ok(p.exc.includes("IPI"));
});

test("regra sem entrada na tabela fica sem sugestao (nunca palpite)", () => {
  assert.equal(Adaptador.acaoPara("REGRA.INEXISTENTE"), "");
  assert.match(Adaptador.acaoPara("TOTAL.VNF"), /soma/);
  assert.equal(Adaptador.acaoPara("TOTAL.ISS_CALCULADO.NAO_CONFERIDO"), "");
});
