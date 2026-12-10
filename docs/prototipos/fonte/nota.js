// ===================== Telas da nota =====================
const COLS = [["ICMS", "ICMS"], ["ST", "ICMS ST"], ["IPI", "IPI"], ["PIS", "PIS"], ["COFINS", "COFINS"], ["IBSCBS", "IBS/CBS"], ["cBenef", "cBenef"]];
const ORDEM_SEV = { err: 0, warn: 1, info: 2 };
const NOTA_BASES = {
  ICMS: { inc: ["Frete", "- Desconto"], exc: ["IPI"], mix: [], nob: ["Seguro", "Outras despesas"], red: "item 3: reducao de 40%" },
  IPI: { inc: ["Frete", "- Desconto"], exc: [], mix: [], nob: ["Seguro", "Outras despesas"] },
  PIS: { inc: ["Frete", "- Desconto", "- ICMS"], exc: ["IPI"], mix: [], nob: ["Seguro", "Outras despesas"] },
  COFINS: { inc: ["Frete", "- Desconto", "- ICMS"], exc: ["IPI"], mix: [], nob: ["Seguro", "Outras despesas"] },
};

function pecasBase(b) {
  const p = (cls, r, extra = "") => {
    const neg = r.startsWith("- ");
    const nome = neg ? r.slice(2) : r;
    const sinal = cls === "inc" ? (neg ? "−" : "+") : cls === "mix" ? "±" : "";
    return `<span class="peca ${cls}">${sinal ? `<span class="sinal">${sinal}</span>` : ""}${esc(nome)}${extra}</span>`;
  };
  return `<span class="peca merc">Mercadoria</span>` + b.inc.map((r) => p("inc", r)).join("")
    + (b.mix || []).map(([r, i, e]) => p("mix", r, ` <span class="qt">${i} incluem · ${e} excluem</span>`)).join("")
    + b.exc.map((r) => p("exc", r)).join("") + (b.nob || []).map((r) => p("nob", r)).join("")
    + (b.red ? `<span class="peca red">${esc(b.red)}</span>` : "");
}
const LEGENDA_PECAS = `<div class="leg-pecas"><span><span class="peca inc">incluido</span></span><span><span class="peca exc">nao inclui</span></span><span><span class="peca mix">misto</span> investigar</span><span><span class="peca nob">nao observado</span> definir na regra</span></div>`;

// ---------- Visao geral (Triagem) ----------
let filtroSev = null;
let filaAtiva = 0;
function filaAtual() {
  return OCORRENCIAS.filter((o) => !filtroSev || o.sev === filtroSev).sort((a, b) => ORDEM_SEV[a.sev] - ORDEM_SEV[b.sev]);
}

RENDER["nota-geral"] = (el) => {
  const c = { err: 0, warn: 0, info: 0 };
  OCORRENCIAS.forEach((o) => c[o.sev]++);
  const t = NOTA.totais;
  el.innerHTML = `
    <div class="titulo"><h1>Visao geral</h1><p>O principal primeiro: veredito, pendencias e se os totais fecham.</p></div>
    <section class="bloco situacao ${c.err ? "err" : c.warn ? "warn" : "ok"}" aria-label="Situacao da nota">
      <div class="sit-topo">
        <span class="sit-marca" aria-hidden="true"></span>
        <div class="sit-texto"><b>${c.err ? `${c.err} bloqueio impede a validacao da nota` : c.warn ? "Nota valida, com pontos de atencao" : "Nota sem pendencias"}</b>
          <span>${c.err || c.warn ? `${c.warn} pontos de atencao · ${new Set(OCORRENCIAS.filter((o) => o.item && o.sev !== "info").map((o) => o.item)).size} de ${ITENS.length} itens envolvidos` : `${ITENS.length} itens e ${NOTA.conferencias.length} conferencias de totais sem diferenca`}</span></div>
        <div class="regua" aria-label="Situacao por item">${ITENS.map((it) => { const pior = ["err", "warn", "hyp"].find((s) => Object.values(it.trib).some((t) => t[0] === s) || OCORRENCIAS.some((o) => o.item === it.n && o.sev === s)) || "ok"; return `<button class="seg ${pior}" data-n="${it.n}" title="Item ${it.n} · ${esc(it.desc)} · ${ROT_ST[pior]}"><span>${it.n}</span></button>`; }).join("")}</div>
      </div>
      <div class="fatos">
        <div><small>Nota</small><b>NF ${NOTA.numero} / serie ${NOTA.serie}</b></div>
        <div><small>Emissao</small><b>${NOTA.emissao}</b></div>
        <div><small>Valor da nota</small><b class="num">${brl(t.vNF)}</b></div>
        <div><small>Operacao</small><b><span class="uf">SP</span> saida interna <span class="uf">SP</span></b></div>
        <div style="grid-column: span 2"><small>Emitente</small><b>${NOTA.emitente.nome}</b> <span style="color:var(--apagado)">CRT 3</span></div>
        <div style="grid-column: span 2"><small>Destinatario</small><b>${NOTA.destinatario.nome}</b> <span style="color:var(--apagado)">contribuinte</span></div>
        <div class="chips" style="grid-column: 1 / -1" id="chipsSev"></div>
      </div>
    </section>
    <div class="duas" style="margin-top:20px">
      <section class="bloco" aria-label="Fila de atencao">
        <header><h2>O que precisa de voce</h2><p>Do mais grave ao informativo</p><p class="acao"><kbd>j</kbd> <kbd>k</kbd> navegar · <kbd>Enter</kbd> abrir</p></header>
        <ul class="fila" id="fila"></ul>
      </section>
      <div class="pilha">
        <section class="bloco" aria-label="Conciliacao">
          <header><h2>Da mercadoria ao total</h2><p class="acao"><button class="btn" data-ir="totais">Ver totais</button></p></header>
          <div class="corpo" id="cascataGeral"></div>
        </section>
        <section class="bloco" aria-label="Onde estao os problemas">
          <header><h2>Onde estao os problemas</h2><p>por tributo · clique para ver na matriz</p></header>
          <div class="corpo"><ul class="diag" id="diagGeral"></ul></div>
        </section>
      </div>
    </div>`;
  el.querySelector('[data-ir="totais"]').onclick = () => ir("nota", "totais");
  el.querySelectorAll(".regua .seg").forEach((sg) => sg.onclick = () => abrirItem(+sg.dataset.n));
  renderChipsSev();
  renderFila();
  $("cascataGeral").innerHTML = cascata(false);
  renderDiag($("diagGeral"));
};

function renderChipsSev() {
  const c = { err: 0, warn: 0 };
  OCORRENCIAS.forEach((o) => { if (c[o.sev] !== undefined) c[o.sev]++; });
  const chips = [["err", `${c.err} bloqueio`], ["warn", `${c.warn} atencao`]].filter(([k]) => c[k]);
  $("chipsSev").innerHTML = chips.map(([k, r]) => `<button class="selo ${k}" style="border:0;cursor:pointer;${filtroSev === k ? "box-shadow:inset 0 0 0 2px currentColor" : ""}" data-f="${k}">${r}</button>`).join("")
    + `<span class="selo ok">${NOTA.conferencias.length} conferencias de totais ok</span>`;
  $("chipsSev").querySelectorAll("button").forEach((b) => b.onclick = () => { filtroSev = filtroSev === b.dataset.f ? null : b.dataset.f; filaAtiva = 0; renderChipsSev(); renderFila(); });
}

function renderFila() {
  const lista = filaAtual();
  filaAtiva = Math.max(0, Math.min(filaAtiva, lista.length - 1));
  $("fila").innerHTML = lista.map((o, i) => {
    const it = o.item ? ITENS.find((x) => x.n === o.item) : null;
    return `<li class="${o.sev} ${i === filaAtiva ? "ativo" : ""}" data-i="${i}">
      <span class="faixa"></span>
      <div><strong>${esc(o.titulo)}</strong><div class="detalhe">${esc(o.detalhe)}</div>${o.acao ? `<div class="acao-sug">${esc(o.acao)}</div>` : ""}</div>
      <div class="alvo">${it ? `<b>Item ${it.n}</b>${esc(it.desc.slice(0, 24))}` : `<b>Nota</b>${ROT_SEV[o.sev]}`}<div><code>${o.ruleId}</code></div></div>
    </li>`;
  }).join("") || `<li class="vazio"><span></span><span>Nada nesta gravidade.</span></li>`;
  $("fila").querySelectorAll("li[data-i]").forEach((li) => li.onclick = () => { filaAtiva = +li.dataset.i; renderFila(); const o = filaAtual()[filaAtiva]; if (o.item) abrirItem(o.item); });
}

TECLADO.push((e) => {
  if (ESTADO.modo !== "nota" || ESTADO.tela !== "geral" || document.body.classList.contains("gaveta-aberta")) return false;
  const lista = filaAtual();
  if (e.key === "j") { filaAtiva = Math.min(filaAtiva + 1, lista.length - 1); renderFila(); return true; }
  if (e.key === "k") { filaAtiva = Math.max(filaAtiva - 1, 0); renderFila(); return true; }
  if (e.key === "Enter" && e.target === document.body) { e.preventDefault(); const o = lista[filaAtiva]; if (o && o.item) abrirItem(o.item); return true; }
  return false;
});

function cascata(grande) {
  const t = NOTA.totais;
  const passos = [["Mercadoria", t.vProd, "base"], ["Desconto", -t.vDesc, "menos"], ["Frete", t.vFrete, "mais"], ["IPI", t.vIPI, "mais"], ["ICMS ST", t.vST, "mais"]];
  const max = t.vNF * 1.02;
  let acum = 0;
  const linhas = passos.map(([r, v, k]) => {
    const ini = k === "base" ? 0 : v < 0 ? acum + v : acum;
    acum += v;
    return `<div class="degrau ${k}"><span>${r}</span><div class="trilho"><div class="b" style="left:${ini / max * 100}%;width:${Math.max(Math.abs(v) / max * 100, 0.7)}%"></div></div><span class="v">${v < 0 ? "− " : k === "base" ? "" : "+ "}${brl(Math.abs(v))}</span></div>`;
  }).join("");
  return linhas + `<div class="degrau total"><span>Total NF</span><div class="trilho"><div class="b" style="left:0;width:${t.vNF / max * 100}%"></div></div><span class="v">${brl(t.vNF)}</span></div>
    <div class="confere"><span class="bola ok"></span> A soma reproduz o vNF informado${grande ? "" : `; ${NOTA.conferencias.length} conferencias sem diferenca`}.</div>`;
}

function renderDiag(el) {
  el.innerHTML = COLS.map(([k, r], j) => {
    const c = { ok: 0, warn: 0, err: 0, hyp: 0, na: 0 };
    ITENS.forEach((it) => c[it.trib[k][0]]++);
    const tot = ITENS.length;
    const prob = c.warn + c.err + c.hyp;
    const seg = (n, cor) => n ? `<i style="width:${n / tot * 100}%;background:${cor}"></i>` : "";
    return `<li data-j="${j}"><span>${r}</span><span class="mini">${seg(c.err, "#c8473d")}${seg(c.warn + c.hyp, "#e3a33a")}${seg(c.ok, "#7fbf9c")}</span><span class="n">${prob || ""}</span></li>`;
  }).join("");
  el.querySelectorAll("li").forEach((li) => li.onclick = () => ir("nota", "matriz", () => { $("soProblema").checked = true; renderMatriz(); }));
}

function abrirItem(n) {
  const it = ITENS.find((x) => x.n === n);
  const ocorr = OCORRENCIAS.filter((o) => o.item === n);
  const nomes = { IBSCBS: "IBS/CBS" };
  abrirGaveta(`Item ${it.n} · ${it.desc}`,
    `<code>${it.cod}</code> · NCM <code>${it.ncm}</code> · CFOP <code>${it.cfop}</code> · CST <code>${it.cst}</code> · ${brl(it.vProd)}`,
    `${ocorr.map((o) => `<div class="ocorr ${o.sev}"><b>${esc(o.titulo)}</b> <code>${o.ruleId}</code><p>${esc(o.detalhe)}</p>${o.acao ? `<p class="acao-sug">${esc(o.acao)}</p>` : ""}</div>`).join("") || `<div class="ocorr" style="background:var(--inc-f)">Nenhuma pendencia neste item.</div>`}
     <h4>Tributos do item</h4>
     <div class="grade-trib">${COLS.map(([k, r]) => { const t = it.trib[k]; return `<div><span class="bola ${t[0]}"></span><span>${nomes[k] || r}</span><span>${esc(t[1] || "nao se aplica")}${t[2] ? ` · ${brl(t[2])}` : ""}</span></div>`; }).join("")}</div>
     <h4>Como o leitor chegou aqui</h4>
     ${it.calc.map(([a, b, c]) => `<div class="passo">${esc(a)}<b>${esc(c)}</b><span>${esc(b)}</span></div>`).join("")}
     <p style="color:var(--apagado)">Composicao da base: ${esc(it.base)}</p>
     <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
       <button class="btn" id="gMatriz">Ver na matriz</button>
       <button class="btn" id="gXml">Ver no XML</button>
     </div>
     ${XML_TRECHO[n] ? `<h4>Trecho do XML</h4><pre class="xml-mini">${esc(XML_TRECHO[n]).replace("&lt;cBenef&gt;SEM CBENEF&lt;/cBenef&gt;", "<mark>&lt;cBenef&gt;SEM CBENEF&lt;/cBenef&gt;</mark>")}</pre>` : ""}`);
  $("gMatriz").onclick = () => { fecharGaveta(); ir("nota", "matriz", () => selecionarCel(ITENS.indexOf(it), Math.max(0, COLS.findIndex(([k]) => it.trib[k][0] === "err" || it.trib[k][0] === "warn" || it.trib[k][0] === "hyp")))); };
  $("gXml").onclick = () => { fecharGaveta(); ir("nota", "xml", () => focarLinhaItem(n)); };
}

// ---------- Itens x tributos (Raio-X) ----------
let modoCel = "status";
let selCel = null;
function limparSelecaoMatriz() { selCel = null; if ($("matriz")) renderMatriz(); }

RENDER["nota-matriz"] = (el) => {
  el.innerHTML = `
    <div class="titulo"><h1>Itens × tributos</h1><p>Cada celula e um tributo de um item. Clique para ver o calculo; setas andam pela matriz.</p></div>
    <section class="bloco">
      <div class="ferramentas" style="padding-top:14px">
        <div class="filtros" id="modosCel">
          <button data-m="status" aria-pressed="true">Situacao</button>
          <button data-m="valor" aria-pressed="false">Valor</button>
          <button data-m="aliquota" aria-pressed="false">Aliquota e codigo</button>
        </div>
        <label class="check"><input type="checkbox" id="soProblema" /> Destacar so o que tem problema</label>
        <input class="busca-local" id="buscaItens" placeholder="Filtrar por produto, NCM ou CFOP" style="margin-left:auto" />
      </div>
      <div class="rolavel" style="padding:0 14px"><table class="matriz" id="matriz"></table></div>
      <div class="legenda">
        <span><i style="background:var(--inc-f)"></i>confere</span><span><i style="background:var(--mix-f)"></i>atencao</span>
        <span><i style="background:repeating-linear-gradient(135deg,var(--mix-f) 0 4px,#fdf6e6 4px 8px)"></i>hipotese</span>
        <span><i style="background:var(--err-f)"></i>bloqueio</span><span><i style="background:radial-gradient(#d8ccbf 1px,transparent 1.3px) 0 0/5px 5px,#fbf8f4;border:1px solid var(--linha)"></i>nao se aplica</span>
      </div>
    </section>`;
  $("modosCel").querySelectorAll("button").forEach((b) => b.onclick = () => { modoCel = b.dataset.m; $("modosCel").querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b)); renderMatriz(); });
  $("soProblema").onchange = renderMatriz;
  $("buscaItens").oninput = renderMatriz;
  renderMatriz();
};

function conteudoCel(t) {
  const [st, txt, val] = t;
  if (st === "na") return txt ? `<small>${esc(txt)}</small>` : "";
  if (modoCel === "valor") return val !== undefined ? num(val) : `<small>${esc(txt)}</small>`;
  if (modoCel === "aliquota") return esc(txt || "-");
  return `${ROT_ST[st]}${txt && st !== "ok" ? `<small>${esc(txt)}</small>` : ""}`;
}

function renderMatriz() {
  if (!$("matriz")) return;
  const so = $("soProblema").checked;
  const q = $("buscaItens").value.trim().toLowerCase();
  const [sl, sc] = selCel || [-1, -1];
  const visiveis = ITENS.map((it, i) => [it, i]).filter(([it]) => !q || [it.desc, it.ncm, it.cfop, it.cod].join(" ").toLowerCase().includes(q));
  const head = `<thead><tr><th>Item</th>${COLS.map(([, r], j) => `<th class="col ${j === sc ? "mira" : ""}">${r}</th>`).join("")}</tr></thead>`;
  const body = visiveis.map(([it, i]) => `<tr class="${i === sl ? "mira" : ""}"><td class="prod"><b>${it.n}. ${esc(it.desc)}</b><span><code>${it.ncm}</code> · CFOP <code>${it.cfop}</code> · CST <code>${it.cst}</code> · ${brl(it.vProd)}</span></td>
    ${COLS.map(([k], j) => {
      const t = it.trib[k];
      const temOcorr = OCORRENCIAS.some((o) => o.item === it.n && o.tributo === k);
      const apagada = so && (t[0] === "ok" || t[0] === "na");
      return `<td><button class="cel ${t[0]} ${apagada ? "apagada" : ""}" data-i="${i}" data-j="${j}" aria-pressed="${i === sl && j === sc}" aria-label="Item ${it.n}, ${COLS[j][1]}: ${ROT_ST[t[0]]}">${temOcorr ? '<span class="ponto"></span>' : ""}${conteudoCel(t)}</button></td>`;
    }).join("")}</tr>`).join("");
  const somas = COLS.map(([k]) => ITENS.reduce((s, it) => s + (it.trib[k][2] || 0), 0));
  const foot = `<tfoot><tr><td class="prod">Soma dos itens</td>${COLS.map(([k], j) => k === "cBenef" ? "<td></td>" : `<td><b>${num(somas[j])}</b>bate com o total</td>`).join("")}</tr></tfoot>`;
  $("matriz").innerHTML = head + `<tbody>${body || `<tr><td colspan="8" class="vazio">Nenhum item com esse filtro.</td></tr>`}</tbody>` + foot;
  $("matriz").querySelectorAll(".cel").forEach((b) => b.onclick = () => selecionarCel(+b.dataset.i, +b.dataset.j));
}

function selecionarCel(i, j) {
  selCel = [i, j];
  renderMatriz();
  const it = ITENS[i];
  const [k, r] = COLS[j];
  const t = it.trib[k];
  const ocorr = OCORRENCIAS.filter((o) => o.item === it.n && (o.tributo === k || (k === "ICMS" && it.vprodAlerta && o.ruleId === "ITEM.VPROD_QCOM_VUNCOM")));
  $("iCel").innerHTML = `<h4>Celula</h4><h3>${r} · item ${it.n}</h3><p class="sub">${esc(it.desc)}</p>
    <div class="cel ${t[0]}" style="height:44px">${ROT_ST[t[0]]}${t[1] ? `<small>${esc(t[1])}</small>` : ""}</div>
    <div class="navcel"><button data-d="-1,0" aria-label="Item anterior">↑</button><button data-d="1,0" aria-label="Proximo item">↓</button><button data-d="0,-1" aria-label="Tributo anterior">←</button><button data-d="0,1" aria-label="Proximo tributo">→</button><button id="iGaveta">Item completo</button></div>`;
  const passos = ["ICMS", "ST", "cBenef"].includes(k) || (k === "PIS" && it.calc.length > 2) ? it.calc : [[r, t[1] || "-", t[2] !== undefined ? num(t[2]) : "-"]];
  $("iCalc").innerHTML = `<h4>Como o leitor chegou aqui</h4>${passos.map(([a, b, c]) => `<div class="passo">${esc(a)}<b>${esc(c)}</b><span>${esc(b)}</span></div>`).join("")}<p class="sub" style="margin-top:8px">Base no item: ${esc(it.base)}</p>`;
  $("iOcorr").innerHTML = `<h4>O que fazer</h4>${ocorr.map((o) => `<div class="ocorr ${o.sev}"><b>${esc(o.titulo)}</b> <code>${o.ruleId}</code><p>${esc(o.detalhe)}</p><p class="acao-sug">${esc(o.acao)}</p></div>`).join("") || `<p class="sub">Nenhuma pendencia nesta celula.</p>`}`;
  $("iCel").querySelectorAll("[data-d]").forEach((b) => b.onclick = () => moverCel(...b.dataset.d.split(",").map(Number)));
  $("iGaveta").onclick = () => abrirItem(it.n);
  $("inspetor").classList.add("aberto");
}

function moverCel(di, dj) {
  if (!selCel) return selecionarCel(0, 0);
  selecionarCel(Math.min(Math.max(selCel[0] + di, 0), ITENS.length - 1), Math.min(Math.max(selCel[1] + dj, 0), COLS.length - 1));
  const alvo = document.querySelector(`.cel[data-i="${selCel[0]}"][data-j="${selCel[1]}"]`);
  if (alvo) alvo.focus({ preventScroll: true });
}
TECLADO.push((e) => {
  if (ESTADO.modo !== "nota" || ESTADO.tela !== "matriz") return false;
  const mapa = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
  if (mapa[e.key]) { e.preventDefault(); moverCel(...mapa[e.key]); return true; }
  return false;
});

// ---------- Totais ----------
RENDER["nota-totais"] = (el) => {
  const t = NOTA.totais;
  const campos = [["vProd", "Valor dos produtos"], ["vDesc", "Desconto"], ["vFrete", "Frete"], ["vIPI", "IPI"], ["vST", "ICMS ST"], ["vICMS", "ICMS"], ["vPIS", "PIS"], ["vCOFINS", "COFINS"], ["vIBS", "IBS"], ["vCBS", "CBS"], ["vNF", "Total da nota"]];
  const extra = [{ rotulo: "Valor liquido / ISS", status: "na", motivo: "So se aplica a NFS-e" }];
  el.innerHTML = `
    <div class="titulo"><h1>Totais</h1><p>Cada conferencia diz se confere, se diverge ou por que nao foi possivel conferir.</p></div>
    <div class="duas">
      <section class="bloco"><header><h2>Conferencias</h2><p>${NOTA.conferencias.length} de ${NOTA.conferencias.length} sem diferenca</p></header>
        <div class="corpo"><table class="tab"><thead><tr><th>Conferencia</th><th>Situacao</th><th class="dir">Informado</th><th class="dir">Calculado</th><th class="dir">Diferenca</th></tr></thead>
        <tbody>${NOTA.conferencias.map((c) => `<tr><td>${esc(c.rotulo)}</td><td><span class="sev ok">Confere</span></td><td class="dir">${brl(c.informado)}</td><td class="dir">${brl(c.calculado)}</td><td class="dir">${brl(c.informado - c.calculado)}</td></tr>`).join("")}
        ${extra.map((c) => `<tr><td>${c.rotulo}</td><td><span class="sev info">Nao se aplica</span></td><td colspan="3" style="color:var(--apagado)">${c.motivo}</td></tr>`).join("")}</tbody></table>
        <p style="color:var(--apagado);font-size:13px;margin:10px 0 0">vProd soma so os itens com indTot=1 (regra W07-10). Diferencas ate R$ 0,01 sao aceitas.</p></div>
      </section>
      <section class="bloco"><header><h2>Da mercadoria ao total</h2></header><div class="corpo">${cascata(true)}</div></section>
    </div>
    <section class="bloco" style="margin-top:20px"><header><h2>Grupo ICMSTot</h2><p>como esta no XML</p></header>
      <div class="corpo"><div class="kpis" style="grid-template-columns:repeat(6,minmax(0,1fr))">${campos.map(([k, r]) => `<div><small>${r} <code>${k}</code></small><b>${num(t[k])}</b></div>`).join("")}</div></div>
    </section>`;
};

// ---------- Tributos ----------
let abaTributo = "ICMS";
RENDER["nota-tributos"] = (el) => {
  el.innerHTML = `
    <div class="titulo"><h1>Tributos</h1><p>Por tributo: como a base foi montada nesta nota, valores por CST e o regime do IBS/CBS.</p></div>
    <section class="bloco">
      <div class="abas" role="tablist" id="abasTrib">${["ICMS", "IPI", "PIS", "COFINS", "IBS/CBS"].map((a) => `<button role="tab" aria-selected="${a === abaTributo}" data-a="${a}">${a}</button>`).join("")}</div>
      <div class="corpo" id="corpoTrib" style="padding-top:16px"></div>
    </section>`;
  $("abasTrib").querySelectorAll("button").forEach((b) => b.onclick = () => { abaTributo = b.dataset.a; $("abasTrib").querySelectorAll("button").forEach((x) => x.setAttribute("aria-selected", x === b)); renderAbaTributo(); });
  renderAbaTributo();
};

function renderAbaTributo() {
  const chave = abaTributo === "IBS/CBS" ? "IBSCBS" : abaTributo;
  const grupos = new Map();
  ITENS.forEach((it) => {
    const t = it.trib[chave];
    if (t[0] === "na") return;
    const cod = chave === "ICMS" || chave === "IBSCBS" ? (chave === "ICMS" ? it.cst : String(t[1]).split(" ")[0]) : chave === "IPI" ? "50" : chave === "PIS" || chave === "COFINS" ? (t[1] === "0%" ? "06" : "01") : "-";
    const g = grupos.get(cod) || { cod, itens: 0, valor: 0, aliq: new Set() };
    g.itens += 1; g.valor += t[2] || 0; g.aliq.add(String(t[1]).split(" ·")[0]);
    grupos.set(cod, g);
  });
  const tabela = `<table class="tab"><thead><tr><th>${chave === "IBSCBS" ? "CST" : "CST/CSOSN"}</th><th>Aliquotas</th><th class="dir">Itens</th><th class="dir">Valor</th></tr></thead><tbody>${[...grupos.values()].map((g) => `<tr><td><code>${g.cod}</code></td><td>${[...g.aliq].join(" / ")}</td><td class="dir">${g.itens}</td><td class="dir">${brl(g.valor)}</td></tr>`).join("")}</tbody></table>`;
  if (chave === "IBSCBS") {
    $("corpoTrib").innerHTML = `
      <p style="margin:0;color:var(--apagado)">Emitida em 2026: periodo de teste da Reforma (art. 343 da LC 214/2025).</p>
      <div class="regime"><div><small>IBS UF</small><b>0,1%</b></div><div><small>IBS municipal</small><b>0%</b></div><div><small>CBS</small><b>0,9%</b></div><div><small>Total IBS + CBS na nota</small><b>${brl(NOTA.totais.vIBS + NOTA.totais.vCBS)}</b></div></div>
      ${tabela}
      <p style="color:var(--apagado);font-size:13px">cClassTrib e validado por formato e coerencia com o CST; a existencia na tabela oficial nao e verificada localmente.</p>`;
    return;
  }
  const base = NOTA_BASES[chave];
  $("corpoTrib").innerHTML = `
    <h4 style="margin:0 0 10px">Como a base foi montada nesta nota <span style="color:var(--apagado);font-weight:400">evidencia, nao regra</span></h4>
    <div class="base"><span class="trib">${chave}</span><div class="pecas">${pecasBase(base)}</div></div>
    ${LEGENDA_PECAS}
    <h4 style="margin:22px 0 8px">Valores por codigo</h4>${tabela}`;
}

// ---------- ST e MVA ----------
RENDER["nota-st"] = (el) => {
  const st = ITENS.filter((it) => it.trib.ST[0] !== "na" && it.n in { 4: 1, 5: 1 } && NOTA.numero === "201");
  if (!st.length) { el.innerHTML = `<div class="titulo"><h1>ST e MVA</h1></div><section class="bloco"><div class="vazio"><b>Esta nota nao tem substituicao tributaria</b>Quando houver ICMS ST, cada item aparece aqui com a modalidade, a base e o imposto conferidos separadamente.</div></section>`; return; }
  const det = {
    4: { modo: "4 · Margem de Valor Agregado", status: ["hyp", "Hipotese"], base: ["hyp", "Hipotese", "MVA de 40% inferida da propria base ST"], valor: ["ok", "Confere", "302,40 − 216,00 = 86,40"] },
    5: { modo: "5 · Pauta", status: ["ok", "Confere"], base: ["na", "Declarada", "Base de pauta declarada no XML; MVA nao se aplica"], valor: ["ok", "Confere", "699,56 × 18% − 86,40 = 39,52"] },
  };
  el.innerHTML = `
    <div class="titulo"><h1>ST e MVA</h1><p>${st.length} itens com substituicao tributaria. Base e imposto sao conferidos separadamente.</p></div>
    <div class="cartoes-st">${st.map((it) => { const d = det[it.n]; return `
      <section class="bloco"><header><h2>Item ${it.n} · ${esc(it.desc)}</h2><p class="acao"><span class="sev ${d.status[0] === "hyp" ? "warn" : "ok"}">${d.status[1]}</span></p></header>
        <div class="corpo">
          <div class="chips"><span class="chip">modBCST <b>${d.modo}</b></span><span class="chip">NCM <code>${it.ncm}</code></span><span class="chip">CFOP <code>${it.cfop}</code></span></div>
          <div class="passos-st">
            <div><span class="bola ${d.base[0]}"></span><span><b>Base ST</b><small>${d.base[2]}</small></span><span class="sev ${d.base[0] === "hyp" ? "warn" : d.base[0] === "na" ? "info" : "ok"}">${d.base[1]}</span></div>
            <div><span class="bola ${d.valor[0]}"></span><span><b>Valor do ICMS ST</b><small>${d.valor[2]}</small></span><span class="sev ok">${d.valor[1]}</span></div>
          </div>
          ${it.calc.map(([a, b, c]) => `<div class="passo">${esc(a)}<b>${esc(c)}</b><span>${esc(b)}</span></div>`).join("")}
          ${it.n === 4 ? `<div class="ocorr warn" style="margin-top:10px"><b>Confirme a MVA</b><p>O imposto confere, mas a base so foi reconstruida a partir dela mesma. Confira a MVA do NCM ${it.ncm} na legislacao de SP.</p></div>` : ""}
        </div>
      </section>`; }).join("")}</div>`;
};

// ---------- Importacao ----------
RENDER["nota-importacao"] = (el) => {
  el.innerHTML = `
    <div class="titulo"><h1>Importacao</h1></div>
    <section class="bloco"><div class="vazio"><b>Esta nota nao tem declaracao de importacao</b>Quando houver DI e adicoes, aqui aparecem os numeros, o valor aduaneiro e a conferencia do II com o total da nota.</div></section>`;
};

// ---------- Partes ----------
RENDER["nota-partes"] = (el) => {
  const parte = (titulo, p, linhas) => `<section class="bloco"><header><h2>${titulo}</h2></header><div class="corpo">
    <div style="font-size:18px;font-weight:700">${esc(p.nome)}</div><div style="color:var(--apagado);margin-bottom:12px"><code>${p.doc}</code></div>
    <div class="chaveg" style="grid-template-columns:repeat(2,minmax(0,1fr))">${linhas.map(([k, v]) => `<div><small>${k}</small><b>${esc(v)}</b></div>`).join("")}</div></div></section>`;
  el.innerHTML = `
    <div class="titulo"><h1>Partes</h1><p>Quem emitiu, quem recebeu e o que isso muda na tributacao.</p></div>
    <div class="duas iguais">
      ${parte("Emitente", NOTA.emitente, [["UF", NOTA.emitente.uf], ["CRT", NOTA.emitente.crt], ["IE", "111.111.111.111"], ["Municipio", "Sao Paulo"]])}
      ${parte("Destinatario", NOTA.destinatario, [["UF", NOTA.destinatario.uf], ["indIEDest", "1 · contribuinte"], ["IE", "222.222.222.222"], ["indFinal", "0 · nao e consumidor final"]])}
    </div>
    <section class="bloco" style="margin-top:20px"><header><h2>Leitura da operacao</h2></header><div class="corpo">
      <div class="chips"><span class="chip">idDest <b>1 · interna</b></span><span class="chip">tpNF <b>1 · saida</b></span><span class="chip">finNFe <b>1 · normal</b></span><span class="chip">indPres <b>1 · presencial</b></span></div>
      <p style="color:var(--apagado);margin:12px 0 0">Operacao interna entre contribuintes de SP: sem DIFAL; IPI fora da base do ICMS e coerente com destinatario contribuinte.</p>
    </div></section>`;
};

// ---------- XML ----------
let LINHAS_XML = [];
function gerarLinhasXml() {
  const L = [];
  const add = (nivel, txt, marca) => L.push({ txt: "  ".repeat(nivel) + txt, ...marca });
  add(0, '<nfeProc versao="4.00" xmlns="http://www.portalfiscal.inf.br/nfe">');
  add(1, "<NFe>");
  add(2, '<infNFe Id="NFe35261111222333000181550010000002011000002010" versao="4.00">');
  add(3, "<ide>"); add(4, "<nNF>201</nNF>"); add(4, "<serie>1</serie>"); add(4, "<dhEmi>2026-11-25T09:00:00-03:00</dhEmi>"); add(4, "<tpNF>1</tpNF>"); add(4, "<idDest>1</idDest>"); add(3, "</ide>");
  add(3, "<emit>"); add(4, "<CNPJ>11222333000181</CNPJ>"); add(4, "<xNome>Industria Sintetica Ltda</xNome>"); add(4, "<CRT>3</CRT>"); add(3, "</emit>");
  add(3, "<dest>"); add(4, "<CNPJ>44555666000199</CNPJ>"); add(4, "<xNome>Cliente Sintetico Ltda</xNome>"); add(4, "<indIEDest>1</indIEDest>"); add(3, "</dest>");
  ITENS.forEach((it) => {
    add(3, `<det nItem="${it.n}">`, { item: it.n });
    add(4, "<prod>", it.n === 3 ? { sev: "warn", regra: "CBENEF.AUSENTE", item: 3 } : { item: it.n });
    add(5, `<cProd>${it.cod}</cProd>`); add(5, `<xProd>${it.desc}</xProd>`); add(5, `<NCM>${it.ncm}</NCM>`);
    if (it.trib.cBenef[1] && it.trib.cBenef[0] !== "warn") add(5, `<cBenef>${it.trib.cBenef[1]}</cBenef>`, it.n === 6 ? { sev: "err", regra: "CBENEF.SEM_CBENEF_DESATIVADO", item: 6 } : {});
    add(5, `<CFOP>${it.cfop}</CFOP>`);
    if (it.n === 7) { add(5, "<qCom>3.0000</qCom>"); add(5, "<vUnCom>199.9000</vUnCom>"); }
    add(5, `<vProd>${it.vProd.toFixed(2)}</vProd>`, it.n === 7 ? { sev: "warn", regra: "ITEM.VPROD_QCOM_VUNCOM", item: 7 } : {});
    add(4, "</prod>");
    add(4, "<imposto>");
    add(5, `<ICMS><ICMS${it.cst}><CST>${it.cst}</CST>${it.trib.ICMS[2] ? `<vICMS>${it.trib.ICMS[2].toFixed(2)}</vICMS>` : ""}</ICMS${it.cst}></ICMS>`);
    if (it.n === 4) add(5, "<vBCST>1680.00</vBCST><pICMSST>18.00</pICMSST><vICMSST>86.40</vICMSST>", { sev: "warn", regra: "ST.MVA_INFERIDA", item: 4 });
    if (it.n === 7) add(5, "<IBSCBS><CST>000</CST><cClassTrib>000001</cClassTrib></IBSCBS>", { sev: "warn", regra: "IBSCBS.CCLASSTRIB_FORMATO", item: 7 });
    add(4, "</imposto>");
    add(3, "</det>");
  });
  add(3, "<total><ICMSTot>"); add(4, `<vProd>${NOTA.totais.vProd.toFixed(2)}</vProd>`); add(4, `<vNF>${NOTA.totais.vNF.toFixed(2)}</vNF>`); add(3, "</ICMSTot></total>");
  add(2, "</infNFe>"); add(1, "</NFe>"); add(0, "</nfeProc>");
  return L;
}

function realce(txt) {
  return esc(txt).replace(/(&lt;\/?)([\w:]+)((?:\s[\w:]+="[^"]*")*)(\/?&gt;)/g, (m, a, tag, attrs, b) =>
    `<span class="tg">${a}${tag}</span>${attrs.replace(/([\w:]+)="([^"]*)"/g, '<span class="at">$1</span>="<span class="tx">$2</span>"')}<span class="tg">${b}</span>`)
    .replace(/(&gt;)([^&<]+)(&lt;)/g, '$1<span class="tx">$2</span>$3');
}

RENDER["nota-xml"] = (el) => {
  LINHAS_XML = gerarLinhasXml();
  const marcas = LINHAS_XML.map((l, i) => ({ ...l, i })).filter((l) => l.sev);
  el.innerHTML = `
    <div class="titulo"><h1>XML</h1><p>Indentado para leitura. As marcas na margem apontam as linhas com ocorrencia.</p></div>
    <div class="barra-acoes">
      <button class="btn forte" id="xmlCopiar">Copiar XML</button>
      <button class="btn" id="xmlBaixar">Baixar original</button>
      <span>O download usa os bytes originais do arquivo, para nao invalidar a assinatura.</span>
    </div>
    <div class="xml-visor">
      <div class="codigo" id="codigo">${LINHAS_XML.map((l, i) => `<div class="l ${l.sev || ""}" id="lx-${i}"><span class="nr">${i + 1}</span><span class="mk"></span><span>${realce(l.txt)}</span></div>`).join("")}</div>
      <div class="pilha">
        <section class="bloco"><header><h2>Linhas com ocorrencia</h2><p>${marcas.length || "nenhuma"}</p></header>
          <ul class="marcas" style="padding:0 8px 10px">${marcas.map((m) => { const o = OCORRENCIAS.find((x) => x.ruleId === m.regra); return `<li data-l="${m.i}"><span><span class="sev ${m.sev}">${ROT_SEV[m.sev]}</span> ${esc(o ? o.titulo : m.regra)}</span><small>linha ${m.i + 1} · item ${m.item}</small></li>`; }).join("")}</ul>
        </section>
      </div>
    </div>`;
  el.querySelectorAll(".marcas li").forEach((li) => li.onclick = () => focarLinha(+li.dataset.l));
  $("xmlCopiar").onclick = () => confirmar($("xmlCopiar"), "Copiado");
};

function focarLinha(i) {
  document.querySelectorAll(".codigo .l.foco").forEach((x) => x.classList.remove("foco"));
  const linha = $(`lx-${i}`);
  if (!linha) return;
  linha.classList.add("foco");
  const box = $("codigo");
  box.scrollTo({ top: linha.offsetTop - box.clientHeight / 3, behavior: "smooth" });
}
function focarLinhaItem(n) {
  const i = LINHAS_XML.findIndex((l) => l.item === n && l.sev) >= 0 ? LINHAS_XML.findIndex((l) => l.item === n && l.sev) : LINHAS_XML.findIndex((l) => l.item === n);
  focarLinha(i);
}

// ---------- Relatorio (mesmo formato do lote) ----------
// A nota vira um "lote de 1 documento": mesmo formato .md, mesma skill de analise.
let anonimizarNota = true;

function relatorioNotaMd(anon) {
  const t = NOTA.totais;
  const emit = anon ? "E1" : `E1 - ${NOTA.emitente.nome} (${NOTA.emitente.doc})`;
  const dest = anon ? "D1" : `D1 - ${NOTA.destinatario.nome} (${NOTA.destinatario.doc})`;
  const ref = anon ? `NF ${NOTA.numero}/${NOTA.serie} [Doc 1]` : `NF ${NOTA.numero}/${NOTA.serie} (${ABAS.find((a) => a.id === abaAtual).arquivo})`;
  // cenarios = itens agrupados pela chave fiscal
  const grupos = new Map();
  ITENS.forEach((it) => {
    const k = `${it.cfop}|${it.cst}|${it.trib.IBSCBS[1] || "-"}|${it.trib.cBenef[1] && it.trib.cBenef[0] !== "warn" ? it.trib.cBenef[1] : "-"}`;
    const g = grupos.get(k) || { cfop: it.cfop, cst: it.cst, ibs: it.trib.IBSCBS[1] || "-", cbenef: k.split("|")[3], itens: 0, valor: 0, aliq: new Set(), ncm: new Set(), base: new Set() };
    g.itens += 1; g.valor += it.vProd; g.ncm.add(it.ncm); g.base.add(it.base);
    if (it.trib.ICMS[0] !== "na") g.aliq.add(String(it.trib.ICMS[1]).split(" ·")[0]);
    grupos.set(k, g);
  });
  const cen = [...grupos.values()].map((g, i) => ({ id: `C${String(i + 1).padStart(3, "0")}`, ...g }));
  const ativos = OCORRENCIAS.filter((o) => o.sev !== "info");
  const rot = { err: "Erro", warn: "Alerta", info: "Info" };
  const L = [];
  L.push("---", "tipo: relatorio-lote-leitor-xml", "formato_versao: 2", `gerado_em: "2026-12-09T22:56:00-03:00"`, "origem: nota-avulsa",
    "skill_analise: analise-fiscal-lote-leitor-xml", `anonimizado: ${anon}`, "arquivos: 1", "documentos_analisados: 1", "falhas: 0", "duplicatas: 0",
    `itens: ${ITENS.length}`, `cenarios: ${cen.length}`, `valor_total: ${t.vNF.toFixed(2)}`, "---", "");
  L.push(`# Relatorio de analise - ${ref}`, "");
  L.push("## Como ler este relatorio", "", "Dicionario dos dados. Nota avulsa no mesmo formato do relatorio de lote (um lote de 1 documento): o metodo de analise fica na skill `analise-fiscal-lote-leitor-xml`, compativel com formato_versao 2.", "",
    "- **Cenario fiscal:** itens com a mesma chave (CFOP, CST, cBenef, CST IBS/CBS...). Aliquotas e NCM aparecem como valores observados.",
    "- **\"Nao conferido\"** nao e o mesmo que correto. **MVA inferida** e hipotese.", anon ? "- **Anonimizacao:** emitente E1, destinatario D1, documento `Doc 1`. UFs, CFOP, CST e valores sao reais." : "- **Atencao:** contem nomes, CNPJ/CPF e nome de arquivo reais.", "");
  L.push("## Resumo", "", "| Indicador | Valor |", "| --- | --- |", `| Documento | ${ref} |`, `| Emissao | ${NOTA.emissao} |`, `| Emitente | ${emit} · ${NOTA.emitente.uf} · CRT 3 |`, `| Destinatario | ${dest} · ${NOTA.destinatario.uf} |`, `| Itens | ${ITENS.length} |`, `| Valor da nota | ${brl(t.vNF)} |`, `| Conferencias de totais | ${NOTA.conferencias.length} ok |`, "");
  L.push("## Sinais para analise", "", ativos.length ? ativos.map((o) => `- ${rot[o.sev]} \`${o.ruleId}\`${o.item ? ` no item ${o.item}` : ""}: ${o.detalhe}`).join("\n") : "_Nenhum sinal automatico._", "");
  L.push("## Cenarios fiscais", "", "| Cenario | CFOP | CST ICMS | cBenef | IBS/CBS | Itens | Valor itens | Aliq. ICMS |", "| --- | --- | --- | --- | --- | --- | --- | --- |",
    ...cen.map((c) => `| ${c.id} | ${c.cfop} | ${c.cst} | ${c.cbenef} | ${c.ibs} | ${c.itens} | ${brl(c.valor)} | ${[...c.aliq].join(" / ") || "-"} |`), "");
  L.push("### Detalhe por cenario", "", ...cen.flatMap((c) => [`#### ${c.id}`, "", `- Chave: CFOP \`${c.cfop}\`, CST \`${c.cst}\`, cBenef \`${c.cbenef}\`, IBS/CBS \`${c.ibs}\``, `- NCMs: ${[...c.ncm].join(", ")}`, `- Composicao da base (evidencia): ${[...c.base].join(" | ")}`, ""]));
  L.push("## Ocorrencias por regra", "", "| Severidade | Regra | Descricao | Item |", "| --- | --- | --- | --- |", ...OCORRENCIAS.map((o) => `| ${rot[o.sev]} | \`${o.ruleId}\` | ${o.titulo} | ${o.item || "-"} |`), "");
  L.push("## Dados estruturados (JSON)", "", "```json", JSON.stringify({ formato_versao: "2", origem: "nota-avulsa", cenarios: cen.map((c) => ({ id: c.id, chave: { cfop: c.cfop, cstIcms: c.cst, cBenef: c.cbenef, ibsCbs: c.ibs }, itens: c.itens, valor: c.valor, aliquotasIcms: [...c.aliq], ncms: [...c.ncm] })), ocorrencias: OCORRENCIAS.map((o) => ({ ruleId: o.ruleId, severidade: o.sev, item: o.item })) }, null, 2), "```");
  return L.join("\n");
}

RENDER["nota-relatorio"] = (el) => {
  el.innerHTML = `
    <div class="titulo"><h1>Relatorio</h1><p>Mesmo formato do relatorio de lote: a nota entra como um lote de 1 documento, e a mesma skill analisa os dois.</p></div>
    <div class="exportar" style="grid-template-columns:minmax(0,2fr) minmax(0,1fr)">
      <section class="bloco destaque" style="grid-column:auto"><h2>Relatorio .md para IA</h2>
        <p>Dados da nota, dicionario dos campos, sinais, cenarios por item e JSON estruturado (formato 2). Envie para a IA junto com a skill de analise.</p>
        <label><input type="checkbox" id="anonNota" ${anonimizarNota ? "checked" : ""} /> Anonimizar nomes, CNPJ/CPF e arquivo</label>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:auto">
          <button class="btn forte" id="relBaixar">Gerar relatorio .md</button>
          <button class="btn" id="relCopiar" style="background:transparent;color:#fff;border-color:#6b5545">Copiar</button>
          <button class="btn" style="background:transparent;color:#fff;border-color:#6b5545">Baixar skill de analise (v1.1.0)</button>
        </div>
      </section>
      <section class="bloco"><h2>Comparar com outras notas</h2><p>Abriu varias notas em abas? Leve todas para o modo Lote e gere um relatorio unico com os cenarios agrupados.</p><button class="btn" id="relLote">Analisar as ${ABAS.length} abas como lote</button></section>
    </div>
    <h2 style="font-size:15px;margin:22px 0 10px">Previa do relatorio</h2>
    <div class="relatorio" id="relPrevia"></div>`;
  const atualizar = () => { $("relPrevia").textContent = relatorioNotaMd(anonimizarNota); };
  $("anonNota").onchange = (e) => { anonimizarNota = e.target.checked; atualizar(); };
  $("relCopiar").onclick = () => confirmar($("relCopiar"), "Copiado");
  $("relBaixar").onclick = () => confirmar($("relBaixar"), "Baixado");
  $("relLote").onclick = () => ir("lote", "geral");
  atualizar();
};

// confirma a acao no proprio botao, sem alert
function confirmar(botao, texto) {
  const original = botao.textContent;
  botao.textContent = `${texto} ✓`;
  setTimeout(() => { botao.textContent = original; }, 1400);
}
