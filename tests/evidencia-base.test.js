// Passo 4a - evidencia de composicao da base de calculo por cenario.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const FiscalEngine = require("../fiscal-engine.js");
const BatchAnalyzer = require("../batch-analyzer.js");

const dir = path.join(__dirname, "fixtures", "composicao");
const read = (name) => fs.readFileSync(path.join(dir, name), "utf8");
const NOTA_A = "nfe-base-frete-desconto-ipi.xml"; // frete, desconto, IPI fora do ICMS, CST 20 com reducao
const NOTA_B = "nfe-base-com-ipi.xml"; // mesmo cenario, mas IPI dentro da base do ICMS

// Leitor minimo de CSV (";" e aspas duplas), so para os testes.
function parseCsv(text) {
  const rows = [[]];
  let field = "";
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') { field += '"'; index += 1; }
      else if (char === '"') quoted = false;
      else field += char;
    } else if (char === '"') quoted = true;
    else if (char === ";") { rows[rows.length - 1].push(field); field = ""; }
    else if (char === "\r" && text[index + 1] === "\n") { rows[rows.length - 1].push(field); field = ""; rows.push([]); index += 1; }
    else field += char;
  }
  return rows.filter((row) => row.length);
}

const values = { product: "1000", discount: "50", freight: "100", insurance: "0", other: "0", ipi: "105", icms: "189" };

test("motor: base do ICMS com frete e desconto, sem IPI", () => {
  const result = FiscalEngine.analyzeBaseComposition({ tax: "ICMS", values, base: "1050" });
  assert.equal(result.classification, "exact");
  assert.deepEqual(result.included, ["product", "discount", "freight"]);
  assert.deepEqual(result.excluded, ["ipi"]);
  assert.equal(result.formula, "Mercadoria - Desconto + Frete");
});

test("motor: reducao de BC entra como fator sobre a composicao", () => {
  const result = FiscalEngine.analyzeBaseComposition({ tax: "ICMS", values: { product: "300", freight: "30" }, base: "198", reduction: "40" });
  assert.equal(result.classification, "exact");
  assert.equal(result.formula, "(Mercadoria + Frete) x (1 - 40%)");
});

test("motor: PIS/COFINS reconhece a exclusao do ICMS da base", () => {
  const result = FiscalEngine.analyzeBaseComposition({ tax: "PIS", values, base: "861" });
  assert.equal(result.classification, "exact");
  assert.ok(result.included.includes("icms"));
  assert.equal(result.formula, "Mercadoria - Desconto + Frete - ICMS");
});

test("motor: base que nenhuma combinacao reproduz e divergente", () => {
  const result = FiscalEngine.analyzeBaseComposition({ tax: "ICMS", values, base: "777" });
  assert.equal(result.classification, "divergent");
});

test("motor: comportamento do ICMS-ST nao mudou com a generalizacao", () => {
  const st = FiscalEngine.calculateIcmsSt({
    product: "1000.00", discount: "0", freight: "100", insurance: "0", other: "0", ipi: "50",
    icmsBase: "1100.00", icmsRate: "12", icmsValue: "132.00", hasOwnIcmsValue: true,
    stBase: "1540.00", stRate: "18", stValue: "145.20", stReduction: "0", mva: "40", hasMva: true, stMode: "4",
  });
  assert.equal(st.status, "success");
  assert.deepEqual(st.ownBaseComposition.components.map((entry) => entry.key), ["product", "freight"]);
});

test("lote: uma nota so, componentes sem contradicao nao geram variacao", () => {
  const result = BatchAnalyzer.analyzeBatch([{ name: "a.xml", text: read(NOTA_A) }]);
  const normal = result.cenarios.find((entry) => entry.chave.cstIcms === "00");
  const icms = normal.bases.ICMS;
  assert.equal(icms.itens, 2);
  assert.equal(icms.formula, "Mercadoria - Desconto + Frete");
  assert.deepEqual(icms.naoInclui, ["IPI"]);
  assert.deepEqual(icms.naoObservados, ["Seguro", "Outras despesas"]);
  assert.equal(normal.variacaoBase, false);
  assert.equal(normal.bases.PIS.formula, "Mercadoria - Desconto + Frete - ICMS");
  assert.equal(normal.bases.IPI.formula, "Mercadoria - Desconto + Frete");
});

test("lote: componente incluido em um item e excluido em outros vira misto", () => {
  const result = BatchAnalyzer.analyzeBatch([{ name: "a.xml", text: read(NOTA_A) }, { name: "b.xml", text: read(NOTA_B) }]);
  const normal = result.cenarios.find((entry) => entry.chave.cstIcms === "00");
  assert.equal(normal.itens, 3);
  assert.deepEqual(normal.bases.ICMS.mistos, [{ rotulo: "IPI", incluido: 1, excluido: 2 }]);
  assert.equal(normal.variacaoBase, true);
  assert.equal(result.resumo.cenariosComVariacaoBase, 1);
  assert.equal(BatchAnalyzer.baseLabel(normal.bases.ICMS), "Mercadoria - Desconto + Frete; misto: IPI (1 inclui, 2 excluem) [3 itens]");
});

test("lote: reducao de BC do cenario aparece na evidencia do ICMS", () => {
  const result = BatchAnalyzer.analyzeBatch([{ name: "a.xml", text: read(NOTA_A) }]);
  const reduced = result.cenarios.find((entry) => entry.chave.cstIcms === "20");
  assert.equal(BatchAnalyzer.baseLabel(reduced.bases.ICMS), "(Mercadoria + Frete) com reducao de BC 40% [1 item]");
});

test("lote: item com base nao reproduzida nao conta como evidencia", () => {
  const broken = read(NOTA_A).replace("<vBC>1050.00</vBC><pICMS>18.00</pICMS>", "<vBC>777.00</vBC><pICMS>18.00</pICMS>");
  const result = BatchAnalyzer.analyzeBatch([{ name: "x.xml", text: broken }]);
  const icms = result.cenarios.find((entry) => entry.chave.cstIcms === "00").bases.ICMS;
  assert.equal(icms.naoReproduzidos, 1);
  assert.equal(icms.reproduzidos, 1);
  assert.match(BatchAnalyzer.baseLabel(icms), /1 nao reproduzido/);
});

test("CSV traz a evidencia de base por tributo e a marca de variacao", () => {
  const csv = BatchAnalyzer.scenariosCsv(BatchAnalyzer.analyzeBatch([{ name: "a.xml", text: read(NOTA_A) }, { name: "b.xml", text: read(NOTA_B) }]));
  const [columns, row] = parseCsv(csv.replace(/^\uFEFF/, ""));
  ["Base ICMS (evidencia)", "Base IPI (evidencia)", "Base PIS (evidencia)", "Base COFINS (evidencia)", "Variacao de base"].forEach((name) => assert.ok(columns.includes(name), name));
  assert.match(row[columns.indexOf("Base ICMS (evidencia)")], /misto: IPI/);
  assert.equal(row[columns.indexOf("Variacao de base")], "Sim");
});

test("relatorio .md (formato 2) explica e mostra a composicao da base", () => {
  const result = BatchAnalyzer.analyzeBatch([{ name: "a.xml", text: read(NOTA_A) }, { name: "b.xml", text: read(NOTA_B) }]);
  const md = BatchAnalyzer.batchMarkdown(result, { geradoEm: "x" });
  assert.match(md, /^formato_versao: 2$/m);
  assert.match(md, /^cenarios_com_variacao_base: 1$/m);
  assert.match(md, /\*\*Composicao da base \(evidencia\):\*\*/);
  assert.match(md, /\*\*Composicao da base \(evidencia\)\*\*\n\n- ICMS: Mercadoria - Desconto \+ Frete; misto: IPI/);
  assert.match(md, /nao observado: Seguro, Outras despesas/);
  assert.match(md, /base de ICMS mista: IPI incluido em 1 e excluido em 2 item\(ns\)/);
  const json = JSON.parse(md.match(/```json\n([\s\S]*?)\n```/)[1]);
  const scenario = json.cenarios.find((entry) => entry.chave.cstIcms === "00");
  assert.equal(scenario.variacaoBase, true);
  assert.equal(scenario.bases.PIS.formula, "Mercadoria - Desconto + Frete - ICMS");
});
