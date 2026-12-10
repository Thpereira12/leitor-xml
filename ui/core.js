// ===================== Utilitarios =====================
const $ = (id) => document.getElementById(id);
const brl = (v) => Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const brl0 = (v) => Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const num = (v) => Number(v || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const esc = (s) => String(s === undefined || s === null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const dataBr = (v) => (window.XmlAnalyzer && XmlAnalyzer.formatDate ? XmlAnalyzer.formatDate(v) : v || "-");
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

// ===================== Estado =====================
// Notas abertas em abas: { id, arquivo, texto, modelo (Adaptador.modeloNota), lote1 (batch de 1 nota) }
const ABAS = [];
let abaAtual = null;
let M = null; // modelo da aba atual
// Lote: resultado do batch-analyzer + textos (para abrir uma nota do lote em aba)
let LOTE = null; // { nome, resultado, textos: Map(arquivo -> texto) }
const ESTADO = { modo: "nota", tela: "geral" };
const ocorrAtivas = () => (M ? M.ocorrencias.filter((o) => o.sev !== "info") : []);

const MENU = {
  nota: [
    { t: "geral", r: "Visao geral", i: "radar", badge: () => ({ n: ocorrAtivas().length, alerta: true }) },
    { t: "matriz", r: "Itens × tributos", i: "grade", badge: () => ({ n: M ? M.itens.length : 0 }) },
    { t: "totais", r: "Totais", i: "soma", badge: () => (M ? { n: M.nota.conferencias.some((c) => c.status === "err") ? "dif." : "ok", alerta: M.nota.conferencias.some((c) => c.status === "err") } : null) },
    { t: "tributos", r: "Tributos", i: "pct" },
    { t: "st", r: "ST e MVA", i: "camadas", badge: () => ({ n: M ? M.st.length : 0 }) },
    { t: "importacao", r: "Importacao", i: "navio", badge: () => ({ n: M ? M.importacao.length : 0 }) },
    { t: "partes", r: "Partes", i: "pessoas" },
    { t: "xml", r: "XML", i: "codigo" },
    { t: "relatorio", r: "Relatorio", i: "doc" },
  ],
  lote: [
    { t: "geral", r: "Visao geral", i: "radar" },
    { t: "cenarios", r: "Cenarios", i: "mapa", badge: () => ({ n: LOTE ? LOTE.resultado.cenarios.length : 0 }) },
    { t: "ocorrencias", r: "Ocorrencias", i: "alerta", badge: () => ({ n: LOTE ? LOTE.resultado.ocorrencias.filter((o) => o.severidade === "error").length : 0, alerta: true }) },
    { t: "documentos", r: "Documentos", i: "docs", badge: () => ({ n: LOTE ? LOTE.resultado.resumo.arquivos : 0 }) },
    { t: "exportar", r: "Exportar", i: "baixar" },
  ],
};
const RENDER = {};
const renderizadas = new Set();
const sujas = () => [...renderizadas].forEach((k) => renderizadas.delete(k));

function renderMenu() {
  document.querySelectorAll(".modo button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.modo === ESTADO.modo));
  $("menuContexto").innerHTML = ESTADO.modo === "nota"
    ? (M ? `<small>Nota em analise</small><b title="${esc(M.nota.emitente.nome)}">${M.tipo === "nfse" ? "NFS-e" : "NF"} ${esc(M.nota.numero)}${M.nota.serie ? `/${esc(M.nota.serie)}` : ""} · ${esc(M.nota.emitente.nome)}</b>` : `<small>Nenhuma nota aberta</small><b>Cole ou abra um XML</b>`)
    : (LOTE ? `<small>Lote em analise</small><b>${esc(LOTE.nome)}</b>` : `<small>Nenhum lote</small><b>Selecione varios XMLs</b>`);
  $("menuLista").innerHTML = MENU[ESTADO.modo].map((m) => {
    const b = m.badge ? m.badge() : null;
    return `<li><button data-t="${m.t}" aria-current="${m.t === ESTADO.tela ? "page" : "false"}" title="${m.r}">${icone(m.i)}<span class="rotulo">${m.r}</span>${b && b.n !== 0 ? `<span class="badge ${b.alerta ? "alerta" : ""}">${b.n}</span>` : "<span></span>"}</button></li>`;
  }).join("");
  $("menuLista").querySelectorAll("button").forEach((b) => b.onclick = () => ir(ESTADO.modo, b.dataset.t));
  $("menuRodape").innerHTML = ESTADO.modo === "nota" ? "<b>Abrir XML</b>colar, arquivo ou Ctrl+V" : "<b>Adicionar XMLs</b>arquivos ou uma pasta";
}

function contagem() {
  const c = { err: 0, warn: 0 };
  ocorrAtivas().forEach((o) => { c[o.sev] += 1; });
  return c;
}

function renderBarra() {
  const item = MENU[ESTADO.modo].find((m) => m.t === ESTADO.tela);
  if (ESTADO.modo === "nota") {
    if (M) {
      const c = contagem();
      $("trilha").innerHTML = `${M.tipo === "nfse" ? "NFS-e" : "Nota"} <b>${esc(M.nota.numero)}${M.nota.serie ? `/${esc(M.nota.serie)}` : ""}</b> · ${item.r}`;
      $("seloBarra").innerHTML = c.err || c.warn
        ? [c.err ? `<span class="selo err">${c.err} bloqueio${c.err > 1 ? "s" : ""}</span>` : "", c.warn ? `<span class="selo warn">${c.warn} atencao</span>` : ""].join(" ")
        : `<span class="selo ok">sem pendencias</span>`;
    } else {
      $("trilha").innerHTML = `Nota · ${item.r}`;
      $("seloBarra").innerHTML = "";
    }
    $("acaoPrincipal").textContent = "Abrir XML";
  } else {
    $("trilha").innerHTML = LOTE ? `Lote <b>${esc(LOTE.nome)}</b> · ${item.r}` : `Lote · ${item.r}`;
    const r = LOTE && LOTE.resultado.resumo;
    $("seloBarra").innerHTML = r ? `<span class="selo ${r.cenariosComVariacao + r.cenariosComVariacaoBase ? "warn" : "ok"}">${r.cenarios} cenarios · ${r.cenariosComVariacao + r.cenariosComVariacaoBase} com variacao</span>` : "";
    $("acaoPrincipal").textContent = LOTE ? "Gerar relatorio .md" : "Adicionar XMLs";
  }
  renderAbas();
  setTimeout(medirMenu, 0);
}

function ir(modo, tela, depois) {
  const mudouModo = modo !== ESTADO.modo;
  ESTADO.modo = modo;
  ESTADO.tela = tela;
  fecharInspetor();
  document.querySelectorAll(".tela").forEach((s) => s.classList.toggle("ativa", s.id === `t-${modo}-${tela}`));
  const chave = `${modo}-${tela}`;
  if (!renderizadas.has(chave) && RENDER[chave]) {
    const vazio = modo === "nota" ? !M : !LOTE;
    if (vazio) (modo === "nota" ? telaVaziaNota : telaVaziaLote)($(`t-${chave}`));
    else RENDER[chave]($(`t-${chave}`));
    renderizadas.add(chave);
  }
  renderMenu();
  renderBarra();
  if (mudouModo || !depois) window.scrollTo({ top: 0, behavior: "auto" });
  history.replaceState(null, "", `#${chave}`);
  if (depois) setTimeout(depois, 30);
}

document.querySelectorAll(".modo button").forEach((b) => b.onclick = () => ir(b.dataset.modo, "geral"));
$("acaoPrincipal").onclick = () => {
  if (ESTADO.modo === "nota") return abrirEntrada("nota");
  if (LOTE) return ir("lote", "exportar");
  abrirEntrada("lote");
};
$("menuRodape").onclick = () => abrirEntrada(ESTADO.modo);
$("menuRodape").onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); abrirEntrada(ESTADO.modo); } };

// ===================== Menu que some e volta =====================
let ultimoY = 0;
let acumulado = 0;
let travaAte = 0;
let fixado = false;
function mudarMenu(recolher) {
  if (document.body.classList.contains("recolhido") === recolher) return;
  document.body.classList.toggle("recolhido", recolher);
  travaAte = Date.now() + 450;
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
function medirMenu() { document.documentElement.style.setProperty("--nav-h", `${$("menu").offsetHeight}px`); }
window.addEventListener("resize", medirMenu);
$("menu").addEventListener("mouseenter", () => { if (!fixado) document.body.classList.add("espiar"); });
$("menu").addEventListener("mouseleave", () => document.body.classList.remove("espiar"));
$("menu").addEventListener("focusin", () => { if (!fixado) document.body.classList.add("espiar"); });
$("menu").addEventListener("focusout", (e) => { if (!$("menu").contains(e.relatedTarget)) document.body.classList.remove("espiar"); });
$("alfinete").onclick = () => {
  fixado = !fixado;
  $("alfinete").setAttribute("aria-pressed", fixado);
  $("alfinete").title = fixado ? "Liberar o menu para recolher na rolagem" : "Fixar o menu aberto";
  if (fixado) mudarMenu(false);
};
function alternarMenu() {
  const recolher = !document.body.classList.contains("recolhido");
  fixado = recolher; // fechado a mao fica fechado ate abrir de novo
  $("alfinete").setAttribute("aria-pressed", "false");
  mudarMenu(recolher);
  document.body.classList.remove("espiar");
  $("botaoMenu").setAttribute("aria-expanded", String(!recolher));
  $("fecharMenu").setAttribute("aria-expanded", String(!recolher));
}
$("botaoMenu").onclick = alternarMenu;
$("fecharMenu").onclick = alternarMenu;

// ===================== Gaveta e inspetor =====================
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
function fecharInspetor() {
  $("inspetor").classList.remove("aberto");
  if (typeof limparSelecaoMatriz === "function") limparSelecaoMatriz();
}
$("fechaInspetor").onclick = fecharInspetor;

// ===================== Aviso curto (copiado, erro...) =====================
let avisoTimer = null;
function avisar(texto, tipo) {
  const el = $("aviso");
  el.textContent = texto;
  el.className = `aviso visivel ${tipo || ""}`;
  clearTimeout(avisoTimer);
  avisoTimer = setTimeout(() => { el.className = "aviso"; }, tipo === "erro" ? 6000 : 2200);
}
function baixar(nome, conteudo, tipo) {
  const blob = new Blob([conteudo], { type: tipo || "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = nome;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
async function copiar(texto, mensagem) {
  try { await navigator.clipboard.writeText(texto); avisar(mensagem || "Copiado."); }
  catch (e) { avisar("Nao foi possivel copiar: o navegador bloqueou o acesso a area de transferencia.", "erro"); }
}

// ===================== Skill de analise =====================
// O arquivo vem do proprio site (mesma pasta do repositorio publicada pela
// Vercel), entao a skill baixada e sempre a da versao no ar.
const SKILL_CAMINHO = ".claude/skills/analise-fiscal-lote-leitor-xml/SKILL.md";
async function baixarSkill() {
  try {
    const resposta = await fetch(SKILL_CAMINHO, { cache: "no-cache" });
    if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`);
    const texto = await resposta.text();
    const versao = (/^versao:\s*(\S+)/m.exec(texto) || [])[1];
    baixar("SKILL.md", texto, "text/markdown;charset=utf-8");
    avisar(`Skill de analise${versao ? ` v${versao}` : ""} baixada como SKILL.md.`);
  } catch (erro) {
    // aberto direto do disco (file://) o navegador bloqueia o fetch: baixa pelo link
    const a = document.createElement("a");
    a.href = SKILL_CAMINHO; a.download = "SKILL.md";
    document.body.appendChild(a); a.click(); a.remove();
  }
}
document.addEventListener("click", (e) => { if (e.target.closest("[data-baixar-skill]")) baixarSkill(); });

// ===================== Busca rapida (Ctrl+K) =====================
function indiceBusca() {
  const telas = Object.entries(MENU).flatMap(([modo, itens]) => itens.map((m) => ({ tipo: modo === "nota" ? "Tela da nota" : "Tela do lote", titulo: m.r, sub: "", texto: `${m.r} ${modo}`, ir: () => ir(modo, m.t) })));
  const abas = ABAS.map((a) => ({ tipo: "Nota aberta", titulo: `NF ${a.modelo.nota.numero}/${a.modelo.nota.serie}`, sub: a.modelo.nota.destinatario.nome, texto: `nota nf ${a.modelo.nota.numero} ${a.modelo.nota.destinatario.nome} ${a.modelo.nota.emitente.nome}`, ir: () => trocarAba(a.id) }));
  const itens = M ? M.itens.map((it) => ({ tipo: "Item", titulo: `${it.n}. ${it.desc}`, sub: `NCM ${it.ncm} · CFOP ${it.cfop}`, texto: `${it.n} ${it.desc} ${it.ncm} ${it.cfop} ${it.cod} cst ${it.cst}`, ir: () => ir("nota", "geral", () => abrirItem(it.n)) })) : [];
  const regras = M ? ocorrAtivas().map((o) => ({ tipo: "Ocorrencia", titulo: o.titulo, sub: o.ruleId, texto: `${o.ruleId} ${o.titulo}`, ir: () => ir("nota", "geral", () => o.item && abrirItem(o.item)) })) : [];
  const cenarios = LOTE ? LOTE.resultado.cenarios.map((c) => ({ tipo: "Cenario", titulo: `${c.id} · CFOP ${c.chave.cfop || "-"} · CST ${c.chave.cstIcms || "-"}`, sub: `${c.chave.ufOrigem || ""} → ${c.chave.ufDestino || ""}`, texto: `${c.id} ${Object.values(c.chave).join(" ")} ${c.ncms.map((n) => n.ncm).join(" ")}`, ir: () => ir("lote", "cenarios", () => abrirCenario(c.id)) })) : [];
  const regrasLote = LOTE ? LOTE.resultado.ocorrencias.map((o) => ({ tipo: "Regra no lote", titulo: o.titulo, sub: `${o.ruleId} · ${o.documentos} notas`, texto: `${o.ruleId} ${o.titulo}`, ir: () => ir("lote", "ocorrencias") })) : [];
  return [...abas, ...itens, ...regras, ...cenarios, ...regrasLote, ...telas];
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
const TECLADO = [];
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
  for (const fn of TECLADO) if (fn(e)) return;
});
