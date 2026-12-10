#!/usr/bin/env node
/*
 * Analise em lote pelo terminal.
 *
 *   node scripts/lote.js <pasta-com-xmls> [pasta-de-saida] [--sem-anonimizar]
 *
 * Le todos os .xml da pasta (e subpastas), e grava na pasta de saida
 * (padrao: ./lote-saida) os mesmos CSVs da tela "Lote":
 *   cenarios-fiscais.csv, ocorrencias-por-regra.csv, documentos-do-lote.csv
 * e o relatorio para IA relatorio-lote.md (anonimizado, salvo --sem-anonimizar).
 */
const fs = require("node:fs");
const path = require("node:path");
const BatchAnalyzer = require("../batch-analyzer.js");

function listXml(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return listXml(full);
    return /\.xml$/i.test(entry.name) ? [full] : [];
  });
}

function main() {
  const args = process.argv.slice(2);
  const anonimizar = !args.includes("--sem-anonimizar");
  const [input, output = "lote-saida"] = args.filter((arg) => !arg.startsWith("--"));
  if (!input || !fs.existsSync(input) || !fs.statSync(input).isDirectory()) {
    console.error("Uso: node scripts/lote.js <pasta-com-xmls> [pasta-de-saida] [--sem-anonimizar]");
    process.exitCode = 1;
    return;
  }
  const files = listXml(input).sort();
  const batch = BatchAnalyzer.createBatch();
  files.forEach((file, index) => {
    batch.add(path.relative(input, file), fs.readFileSync(file, "utf8"));
    if ((index + 1) % 100 === 0) console.log(`${index + 1}/${files.length}...`);
  });
  const result = batch.result();
  fs.mkdirSync(output, { recursive: true });
  fs.writeFileSync(path.join(output, "cenarios-fiscais.csv"), BatchAnalyzer.scenariosCsv(result));
  fs.writeFileSync(path.join(output, "ocorrencias-por-regra.csv"), BatchAnalyzer.occurrencesCsv(result));
  fs.writeFileSync(path.join(output, "documentos-do-lote.csv"), BatchAnalyzer.documentsCsv(result));
  fs.writeFileSync(path.join(output, "relatorio-lote.md"), BatchAnalyzer.batchMarkdown(result, { anonimizar }));
  const r = result.resumo;
  console.log(`Arquivos: ${r.arquivos} | analisados: ${r.analisados} | falhas: ${r.falhas} | duplicatas: ${r.duplicatas}`);
  console.log(`Itens: ${r.itens} | cenarios: ${r.cenarios} (${r.cenariosComVariacao} com variacao de aliquota)`);
  console.log(`CSVs e relatorio-lote.md${anonimizar ? " (anonimizado)" : ""} gravados em ${path.resolve(output)}`);
}

main();
