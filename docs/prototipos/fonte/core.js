// ===================== Utilitarios =====================
const $ = (id) => document.getElementById(id);
const brl = (v) => (v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const brl0 = (v) => (v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const num = (v) => (v || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const esc = (s) => String(s === undefined || s === null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const ROT_SEV = { err: "Erro", warn: "Alerta", info: "Info" };
const ROT_ST = { ok: "Confere", warn: "Atencao", err: "Bloqueio", hyp: "Hipotese", na: "Nao se aplica" };

const ICONES = {
  radar: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/><path d="M12 3v5"/>',
  grade: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  soma: '<path d="M18 5H6l6 7-6 7h12"/>',
  pct: '<path d="M19 5 5 19"/><circle cx="7" cy="7" r="2.5"/><circle cx="17" cy="17" r="2.5"/>',
  camadas: '<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>',
  navio: '<path d="M3 17c2 2 4 2 6 0s4-2 6 0 4 2 6 0"/><path d="M5 14 4 10h16l-1 4"/><path d="M8 10V6h8v4"/>',
  pessoas: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.5 3.3-5.5 6.5-5.5s5.7 2 6.5 5.5"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14.8c1.8.8 3 2.6 3.5 5.2"/>',
  codigo: '<path d="m8 8-4 4 4 4M16 8l4 4-4 4M14 5l-4 14"/>',
  doc: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h6"/>',
  mapa: '<path d="M4 6h10M4 12h16M4 18h7"/>',
  alerta: '<path d="M12 4 2.5 20h19z"/><path d="M12 10v4M12 17v.5"/>',
  docs: '<path d="M8 3h8l4 4v12H8z"/><path d="M4 7v14h12"/>',
  baixar: '<path d="M12 4v11M7 10l5 5 5-5M4 20h16"/>',
};
const icone = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONES[k]}</svg>`;

// ===================== Estado e rotas =====================
const ESTADO = { modo: "nota", tela: "geral" };
const OCORR_ATIVAS = () => OCORRENCIAS.filter((o) => o.sev !== "info");
const MENU = {
  nota: [
    { t: "geral", r: "Visao geral", i: "radar", badge: () => ({ n: OCORR_ATIVAS().length, alerta: true }) },
    { t: "matriz", r: "Itens × tributos", i: "grade", badge: () => ({ n: ITENS.length }) },
    { t: "totais", r: "Totais", i: "soma", badge: () => ({ n: "ok" }) },
    { t: "tributos", r: "Tributos", i: "pct" },
    { t: "st", r: "ST e MVA", i: "camadas", badge: () => ({ n: ITENS.filter((i) => i.trib.ST[0] !== "na").length }) },
    { t: "importacao", r: "Importacao", i: "navio", badge: () => ({ n: "-" }) },
    { t: "partes", r: "Partes", i: "pessoas" },
    { t: "xml", r: "XML", i: "codigo" },
    { t: "relatorio", r: "Relatorio", i: "doc" },
  ],
  lote: [
    { t: "geral", r: "Visao geral", i: "radar" },
    { t: "cenarios", r: "Cenarios", i: "mapa", badge: () => ({ n: CEN.length }) },
    { t: "ocorrencias", r: "Ocorrencias", i: "alerta", badge: () => ({ n: OCORR_LOTE.filter((o) => o.sev === "err").length, alerta: true }) },
    { t: "documentos", r: "Documentos", i: "docs", badge: () => ({ n: LOTE.notas }) },
    { t: "exportar", r: "Exportar", i: "baixar" },
  ],
};
const RENDER = {}; // preenchido por nota.js e lote.js
const renderizadas = new Set();

function renderMenu() {
  document.querySelectorAll(".modo button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.modo === ESTADO.modo));
  $("menuContexto").innerHTML = ESTADO.modo === "nota"
    ? `<small>Nota em analise</small><b>NF ${NOTA.numero}/${NOTA.serie} · ${NOTA.emitente.nome}</b>`
    : `<small>Lote em analise</small><b>${LOTE.nome}</b>`;
  $("menuLista").innerHTML = MENU[ESTADO.modo].map((m) => {
    const b = m.badge ? m.badge() : null;
    return `<li><button data-t="${m.t}" aria-current="${m.t === ESTADO.tela ? "page" : "false"}" title="${m.r}">${icone(m.i)}<span class="rotulo">${m.r}</span>${b && b.n !== 0 ? `<span class="badge ${b.alerta ? "alerta" : ""}">${b.n}</span>` : "<span></span>"}</button></li>`;
  }).join("");
  $("menuLista").querySelectorAll("button").forEach((b) => b.onclick = () => ir(ESTADO.modo, b.dataset.t));
  $("menuRodape").innerHTML = ESTADO.modo === "nota" ? "<b>Abrir XML</b>colar, arquivo ou Ctrl+V" : "<b>Adicionar XMLs</b>arraste arquivos ou uma pasta";
  $("menuRodape").onclick = ESTADO.modo === "nota" ? () => abrirEntrada() : null;
}

function renderBarra() {
  const item = MENU[ESTADO.modo].find((m) => m.t === ESTADO.tela);
  if (ESTADO.modo === "nota") {
    const c = { err: 0, warn: 0 };
    OCORRENCIAS.forEach((o) => { if (c[o.sev] !== undefined) c[o.sev]++; });
    $("trilha").innerHTML = `Nota <b>${NOTA.numero}/${NOTA.serie}</b> · ${item.r}`;
    $("seloBarra").innerHTML = c.err || c.warn
      ? [c.err ? `<span class="selo err">${c.err} bloqueio</span>` : "", c.warn ? `<span class="selo warn">${c.warn} atencao</span>` : ""].join(" ")
      : `<span class="selo ok">sem pendencias</span>`;
    $("acaoPrincipal").textContent = "Abrir XML";
  } else {
    $("trilha").innerHTML = `Lote <b>${LOTE.nome}</b> · ${item.r}`;
    $("seloBarra").innerHTML = `<span class="selo warn">${CEN.filter((c) => c.var || temVarBase(c)).length} cenarios com variacao</span>`;
    $("acaoPrincipal").textContent = "Gerar relatorio .md";
  }
  if (typeof renderAbas === "function") renderAbas();
  setTimeout(() => typeof medirMenu === "function" && medirMenu(), 0);
}

function ir(modo, tela, depois) {
  const mudouModo = modo !== ESTADO.modo;
  ESTADO.modo = modo;
  ESTADO.tela = tela;
  fecharInspetor();
  document.querySelectorAll(".tela").forEach((s) => s.classList.toggle("ativa", s.id === `t-${modo}-${tela}`));
  const chave = `${modo}-${tela}`;
  if (!renderizadas.has(chave) && RENDER[chave]) { RENDER[chave]($(`t-${chave}`)); renderizadas.add(chave); }
  renderMenu();
  renderBarra();
  if (mudouModo || !depois) window.scrollTo({ top: 0, behavior: "auto" });
  history.replaceState(null, "", `#${chave}`);
  if (depois) setTimeout(depois, 30);
}

document.querySelectorAll(".modo button").forEach((b) => b.onclick = () => ir(b.dataset.modo, "geral"));
$("acaoPrincipal").onclick = () => { if (ESTADO.modo === "lote") ir("lote", "exportar"); else abrirEntrada(); };

// ===================== Menu que some e volta =====================
let ultimoY = 0;
let acumulado = 0;   // deslocamento acumulado na mesma direcao
let travaAte = 0;    // ignora a rolagem causada pelo proprio recolhimento
let fixado = false;
function mudarMenu(recolher) {
  if (document.body.classList.contains("recolhido") === recolher) return;
  document.body.classList.toggle("recolhido", recolher);
  travaAte = Date.now() + 450; // duracao da transicao + folga
  acumulado = 0;
}
function aoRolar() {
  const y = window.scrollY;
  document.body.classList.toggle("rolou", y > 8);
  const delta = y - ultimoY;
  ultimoY = y;
  if (fixado) return;
  if (y < 60) { mudarMenu(false); return; }
  // ao recolher, a pagina muda de altura e o navegador corrige a rolagem:
  // essa correcao nao e o usuario rolando, entao e ignorada
  if (Date.now() < travaAte) return;
  acumulado = Math.sign(delta) === Math.sign(acumulado) ? acumulado + delta : delta;
  if (acumulado > 40 && y > 120) mudarMenu(true);
  else if (acumulado < -40) mudarMenu(false);
}
window.addEventListener("scroll", aoRolar, { passive: true });
// no celular o menu vira barra no topo: a barra de contexto fica logo abaixo dele
function medirMenu() { document.documentElement.style.setProperty("--nav-h", `${$("menu").offsetHeight}px`); }
window.addEventListener("resize", medirMenu);
setTimeout(medirMenu, 0);
// quando o usuario fechou o menu pelo botao, passar o mouse nao reabre
$("menu").addEventListener("mouseenter", () => { if (!fixado) document.body.classList.add("espiar"); });
$("menu").addEventListener("mouseleave", () => document.body.classList.remove("espiar"));
$("menu").addEventListener("focusin", () => document.body.classList.add("espiar"));
$("menu").addEventListener("focusout", (e) => { if (!$("menu").contains(e.relatedTarget)) document.body.classList.remove("espiar"); });
$("alfinete").onclick = () => {
  fixado = !fixado;
  $("alfinete").setAttribute("aria-pressed", fixado);
  $("alfinete").title = fixado ? "Liberar o menu para recolher na rolagem" : "Fixar o menu aberto";
  if (fixado) mudarMenu(false);
};

// ===================== Gaveta (detalhe do item) =====================
function abrirGaveta(titulo, sub, corpo) {
  $("gTitulo").textContent = titulo;
  $("gSub").innerHTML = sub;
  $("gCorpo").innerHTML = corpo;
  document.body.classList.add("gaveta-aberta");
  $("gaveta").setAttribute("aria-hidden", "false");
  $("fechaGaveta").focus({ preventScroll: true });
}
function fecharGaveta() {
  if (document.activeElement) document.activeElement.blur();
  document.body.classList.remove("gaveta-aberta");
  $("gaveta").setAttribute("aria-hidden", "true");
}
$("fechaGaveta").onclick = fecharGaveta;
$("veu").onclick = fecharGaveta;

// ===================== Inspetor (matriz) =====================
function fecharInspetor() {
  $("inspetor").classList.remove("aberto");
  if (typeof limparSelecaoMatriz === "function") limparSelecaoMatriz();
}
$("fechaInspetor").onclick = fecharInspetor;

// ===================== Busca rapida (Ctrl+K) =====================
function indiceBusca() {
  const telas = Object.entries(MENU).flatMap(([modo, itens]) => itens.map((m) => ({ tipo: modo === "nota" ? "Tela da nota" : "Tela do lote", titulo: m.r, sub: "", texto: `${m.r} ${modo}`, ir: () => ir(modo, m.t) })));
  const itens = ITENS.map((it) => ({ tipo: "Item", titulo: `${it.n}. ${it.desc}`, sub: `NCM ${it.ncm} · CFOP ${it.cfop}`, texto: `${it.n} ${it.desc} ${it.ncm} ${it.cfop} ${it.cod} cst ${it.cst}`, ir: () => ir("nota", "geral", () => abrirItem(it.n)) }));
  const regras = OCORRENCIAS.filter((o) => o.sev !== "info").map((o) => ({ tipo: "Ocorrencia", titulo: o.titulo, sub: o.ruleId, texto: `${o.ruleId} ${o.titulo}`, ir: () => ir("nota", "geral", () => o.item && abrirItem(o.item)) }));
  const cenarios = CEN.map((c) => ({ tipo: "Cenario", titulo: `${c.id} · ${c.grupo} · CFOP ${c.cfop} CST ${c.cst}`, sub: c.uf, texto: `${c.id} ${c.grupo} cfop ${c.cfop} cst ${c.cst} ${c.uf} ${c.cBenef} ${c.ncms.map((n) => n[0]).join(" ")}`, ir: () => ir("lote", "cenarios", () => abrirCenario(c.id)) }));
  const regrasLote = OCORR_LOTE.map((o) => ({ tipo: "Regra no lote", titulo: o.titulo, sub: `${o.ruleId} · ${o.notas} notas`, texto: `${o.ruleId} ${o.titulo}`, ir: () => ir("lote", "ocorrencias") }));
  return [...telas, ...itens, ...regras, ...cenarios, ...regrasLote];
}
let indice = [];
let selPaleta = 0;
let achados = [];
function buscar() {
  const q = $("paletaQ").value.trim().toLowerCase().split(/\s+/).filter(Boolean);
  achados = indice.filter((x) => q.every((t) => x.texto.toLowerCase().includes(t))).slice(0, 14);
  selPaleta = Math.min(selPaleta, Math.max(achados.length - 1, 0));
  $("paletaRes").innerHTML = achados.map((x, i) => `<li class="${i === selPaleta ? "sel" : ""}" data-i="${i}"><span class="tipo">${x.tipo}</span><span>${esc(x.titulo)}</span><small>${esc(x.sub)}</small></li>`).join("")
    || `<li><span></span><span>Nada encontrado. Tente um CFOP, CST, NCM, numero do item ou nome de regra.</span><small></small></li>`;
  $("paletaRes").querySelectorAll("li[data-i]").forEach((li) => li.onclick = () => escolher(+li.dataset.i));
}
function escolher(i) { const x = achados[i]; fecharPaleta(); if (x) x.ir(); }
function abrirPaleta() { indice = indiceBusca(); $("paletaVeu").classList.add("aberta"); $("paletaQ").value = ""; selPaleta = 0; buscar(); $("paletaQ").focus(); }
function fecharPaleta() { $("paletaVeu").classList.remove("aberta"); }
$("abrirPaleta").onclick = abrirPaleta;
$("paletaVeu").onclick = (e) => { if (e.target.id === "paletaVeu") fecharPaleta(); };
$("paletaQ").oninput = () => { selPaleta = 0; buscar(); };

// ===================== Teclado global =====================
const TECLADO = []; // telas registram seus atalhos: fn(evento) -> true se tratou
document.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); abrirPaleta(); return; }
  if ($("paletaVeu").classList.contains("aberta")) {
    if (e.key === "Escape") fecharPaleta();
    else if (e.key === "ArrowDown") { e.preventDefault(); selPaleta = Math.min(selPaleta + 1, achados.length - 1); buscar(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); selPaleta = Math.max(selPaleta - 1, 0); buscar(); }
    else if (e.key === "Enter") { e.preventDefault(); escolher(selPaleta); }
    return;
  }
  if (e.key === "Escape") {
    if ($("entradaVeu").classList.contains("aberta")) return fecharEntrada();
    if (document.body.classList.contains("gaveta-aberta")) return fecharGaveta();
    if ($("inspetor").classList.contains("aberto")) return fecharInspetor();
  }
  if (["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName)) return;
  if ((e.key === "[" ) && !e.ctrlKey) { alternarMenu(); return; }
  for (const fn of TECLADO) if (fn(e)) return;
});
