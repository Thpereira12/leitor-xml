// ===================== Entrada: abas de notas, colar, arquivos, pasta =====================
let contadorAbas = 0;
const PARECE_XML_FISCAL = /<(?:\w+:)?(NFe|nfeProc|Nfse|NFSe|CompNfse|ConsultarNfseResposta|DPS|GerarNfseResposta|nfseProc)\b/;

// Respeita o encoding declarado no XML (ISO-8859-1 e comum em NFS-e de prefeitura).
function decodificar(bytes) {
  const inicio = new TextDecoder("ascii").decode(new Uint8Array(bytes, 0, Math.min(200, bytes.byteLength)));
  const m = /encoding=["']([\w-]+)["']/i.exec(inicio);
  const enc = m ? m[1].toLowerCase() : "utf-8";
  try { return new TextDecoder(enc).decode(bytes); } catch (e) { return new TextDecoder("utf-8").decode(bytes); }
}

function situacaoAba(aba) {
  const o = aba.modelo.ocorrencias;
  if (o.some((x) => x.sev === "err")) return "err";
  if (o.some((x) => x.sev === "warn")) return "warn";
  return "ok";
}

function atualizarSelo() {
  // a extensao do navegador espera este texto sair de "Sem XML"
  const el = $("validationBadge");
  if (!M) { el.textContent = "Sem XML"; return; }
  const c = contagem();
  el.textContent = c.err ? `${c.err} erro(s)` : c.warn ? `${c.warn} alerta(s)` : "Validado";
}

// Analisa e abre em uma aba nova. Retorna true se abriu.
function abrirXml(texto, arquivo, bytes) {
  const t = String(texto || "").replace(/^﻿/, "");
  if (!t.trim()) { avisar("Cole ou escolha um XML primeiro.", "erro"); return false; }
  const r = XmlAnalyzer.analyzeXml(t);
  if (!r.ok) {
    $("validationBadge").textContent = "XML invalido";
    const msg = `${arquivo && arquivo !== "colado.xml" ? `${arquivo}: ` : ""}${r.message}${r.parserMessage && r.parserMessage !== "parsererror" ? ` (${r.parserMessage})` : ""}`;
    if ($("entradaVeu").classList.contains("aberta")) { $("entradaInfo").textContent = msg; $("entradaInfo").className = "erro"; }
    else avisar(msg, "erro");
    return false;
  }
  const modelo = Adaptador.modeloNota(r.analysis, arquivo || "colado.xml");
  const repetida = modelo.nota.chave && modelo.nota.chave.length > 8 && ABAS.find((a) => a.modelo.nota.chave === modelo.nota.chave);
  if (repetida) {
    fecharEntrada();
    trocarAba(repetida.id);
    avisar(`${nomeNota(modelo)} ja estava aberta.`);
    return true;
  }
  contadorAbas += 1;
  const aba = {
    id: `a${contadorAbas}`,
    arquivo: arquivo || "colado.xml",
    texto: t,
    bytes: bytes || null,
    analise: r.analysis,
    modelo,
    lote1: BatchAnalyzer.analyzeBatch([{ name: arquivo || "colado.xml", text: t }]),
  };
  ABAS.push(aba);
  fecharEntrada();
  // a caixa NAO e limpa aqui: a extensao confere se o texto continua nela
  // para saber que a analise pegou; ela e limpa ao abrir o painel de novo
  trocarAba(aba.id, true);
  return true;
}

function trocarAba(id, nova) {
  const aba = ABAS.find((a) => a.id === id);
  if (!aba) return;
  abaAtual = id;
  M = aba.modelo;
  filaAtiva = 0; filtroSev = null; selCel = null; abaTributo = null;
  [...renderizadas].filter((k) => k.startsWith("nota-")).forEach((k) => renderizadas.delete(k));
  atualizarSelo();
  ir("nota", ESTADO.modo === "nota" && !nova ? ESTADO.tela : "geral");
}

function fecharAba(id) {
  const i = ABAS.findIndex((a) => a.id === id);
  if (i < 0) return;
  ABAS.splice(i, 1);
  if (abaAtual !== id) { renderBarra(); return; }
  if (ABAS.length) { trocarAba(ABAS[Math.max(0, i - 1)].id); return; }
  abaAtual = null; M = null;
  [...renderizadas].filter((k) => k.startsWith("nota-")).forEach((k) => renderizadas.delete(k));
  atualizarSelo();
  ir("nota", "geral");
}

function renderAbas() {
  const el = $("abasDocs");
  el.hidden = ESTADO.modo !== "nota" || !ABAS.length;
  if (el.hidden) { el.innerHTML = ""; return; }
  el.innerHTML = ABAS.map((a) => {
    const m = a.modelo;
    return `<div class="aba-doc ${a.id === abaAtual ? "atual" : ""}" role="tab" aria-selected="${a.id === abaAtual}">
      <button class="aba-ir" data-id="${a.id}" title="${esc(a.arquivo)}"><span class="bola ${situacaoAba(a)}"></span>${esc(nomeNota(m))}<small>${esc(String(m.nota.destinatario.nome).split(" ")[0])}</small></button>
      <button class="aba-x" data-x="${a.id}" aria-label="Fechar ${esc(nomeNota(m))}">×</button>
    </div>`;
  }).join("") + `<button class="aba-nova" id="abaNova" title="Abrir outro XML (ou cole com Ctrl+V)">+ Novo XML</button>`;
  el.querySelectorAll(".aba-ir").forEach((b) => b.onclick = () => trocarAba(b.dataset.id));
  el.querySelectorAll(".aba-x").forEach((b) => b.onclick = () => fecharAba(b.dataset.x));
  $("abaNova").onclick = () => abrirEntrada("nota");
}

// ---------- Painel de entrada ----------
let modoEntrada = "colar";
let destinoEntrada = "nota";
function abrirEntrada(destino) {
  destinoEntrada = destino === "lote" ? "lote" : "nota";
  if (destinoEntrada === "lote") modoEntrada = "arquivo";
  $("entradaTitulo").textContent = destinoEntrada === "lote" ? "Adicionar XMLs ao lote" : "Abrir XML para analise";
  $("entradaAbas").hidden = destinoEntrada === "lote";
  $("entradaPastaRotulo").hidden = destinoEntrada !== "lote";
  $("entradaArquivoDica").textContent = destinoEntrada === "lote" ? "ou arraste aqui · todos entram no mesmo lote" : "ou arraste aqui · cada arquivo abre numa aba";
  $("xmlText").value = "";
  infoEntrada();
  $("entradaVeu").classList.add("aberta");
  renderEntrada();
  setTimeout(() => { if (modoEntrada === "colar") $("xmlText").focus(); }, 30);
}
function fecharEntrada() { $("entradaVeu").classList.remove("aberta"); }
function renderEntrada() {
  $("entradaAbas").querySelectorAll("button").forEach((b) => b.setAttribute("aria-selected", b.dataset.e === modoEntrada));
  $("entradaColar").hidden = modoEntrada !== "colar";
  $("entradaArquivo").hidden = modoEntrada !== "arquivo";
}
function infoEntrada() {
  const t = $("xmlText").value.trim();
  const ok = t.startsWith("<") && PARECE_XML_FISCAL.test(t);
  $("entradaInfo").textContent = !t ? "Cole o XML completo da NF-e ou NFS-e." : ok ? `XML reconhecido · ${t.length.toLocaleString("pt-BR")} caracteres` : "Isso nao parece um XML de NF-e ou NFS-e.";
  $("entradaInfo").className = !t ? "" : ok ? "ok" : "erro";
}
$("entradaAbas").querySelectorAll("button").forEach((b) => b.onclick = () => { modoEntrada = b.dataset.e; renderEntrada(); });
$("entradaFechar").onclick = fecharEntrada;
$("entradaVeu").onclick = (e) => { if (e.target.id === "entradaVeu") fecharEntrada(); };
$("xmlText").addEventListener("input", infoEntrada);
$("xmlText").addEventListener("change", infoEntrada);
// #analyzeBtn e #xmlText sao o contrato com a extensao: ela preenche o texto e clica aqui
$("analyzeBtn").onclick = () => abrirXml($("xmlText").value, "colado.xml");
$("xmlText").onkeydown = (e) => { if ((e.ctrlKey || e.metaKey) && e.key === "Enter") { e.preventDefault(); $("analyzeBtn").click(); } };

async function abrirArquivos(arquivos) {
  const xmls = [...arquivos].filter((f) => /\.xml$/i.test(f.name));
  if (!xmls.length) { avisar("Nenhum arquivo .xml na selecao.", "erro"); return; }
  if (destinoEntrada === "lote" || xmls.length > 10) {
    fecharEntrada();
    if (destinoEntrada !== "lote") avisar(`${xmls.length} arquivos: abrindo como lote.`);
    await carregarLote(xmls.length === 1 ? xmls[0].name : `${xmls.length} arquivos`, xmls);
    return;
  }
  for (const f of xmls) {
    const bytes = await f.arrayBuffer();
    abrirXml(decodificar(bytes), f.name, bytes);
  }
}
$("entradaArquivoInput").onchange = async (e) => { const fs = [...e.target.files]; e.target.value = ""; await abrirArquivos(fs); };
$("entradaPastaInput").onchange = async (e) => {
  const fs = [...e.target.files];
  e.target.value = "";
  fecharEntrada();
  const pasta = fs[0] && fs[0].webkitRelativePath ? fs[0].webkitRelativePath.split("/")[0] : "pasta";
  await carregarLote(pasta, fs);
};
// seletor de arquivos que vai direto para o lote (botao da tela vazia do lote)
const loteInput = document.createElement("input");
Object.assign(loteInput, { type: "file", multiple: true, accept: ".xml,text/xml,application/xml", id: "loteArquivosInput", hidden: true });
document.body.appendChild(loteInput);
loteInput.onchange = async (e) => { const fs = [...e.target.files]; e.target.value = ""; await carregarLote(fs.length === 1 ? fs[0].name : `${fs.length} arquivos`, fs); };

// Ctrl+V com um XML em qualquer lugar fora de campos abre como nova aba
document.addEventListener("paste", (e) => {
  if (["INPUT", "TEXTAREA"].includes(e.target.tagName)) return;
  const t = (e.clipboardData || window.clipboardData).getData("text");
  if (t && PARECE_XML_FISCAL.test(t)) { e.preventDefault(); abrirXml(t, "colado.xml"); }
});

// Arrastar arquivos para qualquer lugar da janela
let arrastando = 0;
window.addEventListener("dragenter", (e) => { if (e.dataTransfer && [...e.dataTransfer.types].includes("Files")) { arrastando += 1; document.body.classList.add("soltando"); } });
window.addEventListener("dragleave", () => { arrastando = Math.max(0, arrastando - 1); if (!arrastando) document.body.classList.remove("soltando"); });
window.addEventListener("dragover", (e) => { if (e.dataTransfer && [...e.dataTransfer.types].includes("Files")) e.preventDefault(); });
window.addEventListener("drop", async (e) => {
  if (!e.dataTransfer || !e.dataTransfer.files.length) return;
  e.preventDefault();
  arrastando = 0;
  document.body.classList.remove("soltando");
  if (!$("entradaVeu").classList.contains("aberta")) destinoEntrada = ESTADO.modo;
  await abrirArquivos(e.dataTransfer.files);
});

// ---------- Inicio ----------
function rotaDoHash() {
  const m = /^#(nota|lote)-(\w+)$/.exec(location.hash);
  if (m && MENU[m[1]].some((x) => x.t === m[2])) return [m[1], m[2]];
  return ["nota", "geral"];
}
window.addEventListener("hashchange", () => { const [modo, tela] = rotaDoHash(); if (modo !== ESTADO.modo || tela !== ESTADO.tela) ir(modo, tela); });
ir(...rotaDoHash());
