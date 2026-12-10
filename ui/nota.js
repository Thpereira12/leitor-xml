// ===================== Telas da nota (dados reais da aba atual) =====================
const ORDEM_SEV = { err: 0, warn: 1, info: 2 };
const ROT_IDDEST = { 1: "interna", 2: "interestadual", 3: "com o exterior" };
const ROT_CRT = { 1: "Simples Nacional", 2: "Simples, excesso de sublimite", 3: "Regime normal", 4: "MEI" };
const ROT_IND_IE = { 1: "contribuinte", 2: "contribuinte isento", 9: "nao contribuinte" };
const ROT_FINAL = { 0: "nao e consumidor final", 1: "consumidor final" };
const ROT_PRES = { 0: "nao se aplica", 1: "presencial", 2: "internet", 3: "teleatendimento", 4: "entrega em domicilio", 5: "presencial fora do estabelecimento", 9: "outros" };
const comRotulo = (cod, mapa) => (cod ? `${cod}${mapa[cod] ? ` · ${mapa[cod]}` : ""}` : "-");
const abaCorrente = () => ABAS.find((a) => a.id === abaAtual);
const ehNfse = () => M && M.tipo === "nfse";
const nomeNota = (m) => `${m.tipo === "nfse" ? "NFS-e" : "NF"} ${m.nota.numero}${m.nota.serie ? `/${m.nota.serie}` : ""}`;

// Linha abaixo do nome: nome fantasia (se diferente), CNPJ/CPF e indicador
function formatarDoc(d) {
  const s = String(d || "").replace(/\D/g, "");
  if (s.length === 14) return s.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5");
  if (s.length === 11) return s.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4");
  return d || "";
}
function linhaParte(p, extra) {
  const partes = [p.fantasia && p.fantasia.toUpperCase() !== String(p.nome).toUpperCase() ? p.fantasia : "", formatarDoc(p.doc), extra].filter(Boolean);
  return partes.length ? `<span class="apagado parte-linha">${partes.map(esc).join(" · ")}</span>` : "";
}

// ---------- Pecas da composicao da base (evidencia do batch-analyzer) ----------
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
    + (b.red ? `<span class="peca red">${esc(b.red)}</span>` : "")
    + (b.naoReproduzidos ? `<span class="peca mix">${b.naoReproduzidos} de ${b.itens} itens sem base reproduzida</span>` : "");
}
const LEGENDA_PECAS = `<div class="leg-pecas"><span><span class="peca inc">incluido</span></span><span><span class="peca exc">nao inclui</span></span><span><span class="peca mix">misto</span> investigar</span><span><span class="peca nob">nao observado</span> definir na regra</span></div>`;

// ---------- Sem nota aberta ----------
function telaVaziaNota(el) {
  el.innerHTML = `
    <div class="titulo"><h1>Abra uma nota</h1><p>Cole o XML de uma NF-e ou NFS-e, ou escolha os arquivos. A analise roda neste navegador: o XML nao sai da sua maquina.</p></div>
    <section class="bloco boas-vindas">
      <textarea class="colar-inline" spellcheck="false" placeholder="Cole aqui o XML (Ctrl+V)"></textarea>
      <div class="boas-acoes">
        <button class="btn forte" data-analisar>Analisar</button>
        <button class="btn" data-arquivos>Escolher arquivos</button>
        <span>Varios arquivos abrem em abas. Para dezenas de notas, use o modo Lote.</span>
      </div>
    </section>`;
  const area = el.querySelector("textarea");
  el.querySelector("[data-analisar]").onclick = () => abrirXml(area.value, "colado.xml");
  el.querySelector("[data-arquivos]").onclick = () => $("entradaArquivoInput").click();
  area.onkeydown = (e) => { if ((e.ctrlKey || e.metaKey) && e.key === "Enter") abrirXml(area.value, "colado.xml"); };
}

// ---------- Visao geral ----------
let filtroSev = null;
let filaAtiva = 0;
function filaAtual() {
  return M.ocorrencias.filter((o) => (filtroSev ? o.sev === filtroSev : true)).sort((a, b) => ORDEM_SEV[a.sev] - ORDEM_SEV[b.sev]);
}
function piorDoItem(it) {
  return ["err", "warn", "hyp"].find((s) => Object.values(it.trib).some((t) => t[0] === s) || M.ocorrencias.some((o) => o.item === it.n && o.sev === s)) || "ok";
}
function itemPorN(n) { return M.itens.find((x) => x.n === String(n)); }

RENDER["nota-geral"] = (el) => {
  const c = contagem();
  const n = M.nota;
  const t = n.totais;
  const itensEnvolvidos = new Set(ocorrAtivas().filter((o) => o.item).map((o) => o.item)).size;
  const confOk = n.conferencias.filter((x) => x.status === "ok").length;
  const confErr = n.conferencias.filter((x) => x.status === "err").length;
  el.innerHTML = `
    <div class="titulo"><h1>Visao geral</h1><p>O principal primeiro: situacao, pendencias e se os totais fecham.</p></div>
    <section class="bloco situacao ${c.err ? "err" : c.warn ? "warn" : "ok"}" aria-label="Situacao da nota">
      <div class="sit-topo">
        <span class="sit-marca" aria-hidden="true"></span>
        <div class="sit-texto"><b>${c.err ? `${c.err} ${c.err > 1 ? "bloqueios impedem" : "bloqueio impede"} a validacao da nota` : c.warn ? "Nota valida, com pontos de atencao" : "Nota sem pendencias"}</b>
          <span>${c.err || c.warn ? `${c.warn} ${c.warn === 1 ? "ponto" : "pontos"} de atencao · ${itensEnvolvidos} de ${M.itens.length} itens envolvidos` : `${M.itens.length} itens e ${confOk} conferencias de totais sem diferenca`}</span></div>
        <div class="regua" aria-label="Situacao por item">${M.itens.length <= 80 ? M.itens.map((it) => { const pior = piorDoItem(it); return `<button class="seg ${pior}" data-n="${esc(it.n)}" title="Item ${esc(it.n)} · ${esc(it.desc)} · ${ROT_ST[pior]}"><span>${esc(it.n)}</span></button>`; }).join("") : ""}</div>
      </div>
      <div class="fatos">
        <div><small>${ehNfse() ? "NFS-e" : "Nota"}</small><b>${esc(nomeNota(M))}</b></div>
        <div><small>Emissao</small><b>${esc(dataBr(n.emissao))}</b></div>
        <div><small>Valor da nota</small><b class="num">${brl(t.vNF)}</b></div>
        <div><small>Operacao</small><b>${n.emitente.uf ? `<span class="uf">${esc(n.emitente.uf)}</span> ` : ""}${esc((n.operacao || "-").toLowerCase())}${n.idDest ? ` ${esc(ROT_IDDEST[n.idDest] || "")}` : ""}${n.destinatario.uf ? ` <span class="uf">${esc(n.destinatario.uf)}</span>` : ""}</b></div>
        <div class="largo parte-fato"><small>${ehNfse() ? "Prestador" : "Emitente"}</small><b>${esc(n.emitente.nome)}</b>${linhaParte(n.emitente, n.emitente.crt ? `CRT ${n.emitente.crt}` : "")}</div>
        <div class="largo parte-fato"><small>${ehNfse() ? "Tomador" : "Destinatario"}</small><b>${esc(n.destinatario.nome)}</b>${linhaParte(n.destinatario, ROT_IND_IE[n.destinatario.ieIndicador] || "")}</div>
        <div class="chips inteiro" id="chipsSev"></div>
      </div>
    </section>
    <div class="duas" style="margin-top:20px">
      <section class="bloco" aria-label="Fila de atencao">
        <header><h2>O que precisa de voce</h2><p>Do mais grave ao informativo</p><p class="acao"><kbd>j</kbd> <kbd>k</kbd> navegar · <kbd>Enter</kbd> abrir</p></header>
        <ul class="fila" id="fila"></ul>
      </section>
      <div class="pilha">
        <section class="bloco" aria-label="Conciliacao">
          <header><h2>${ehNfse() ? "Conferencia dos valores" : "Da mercadoria ao total"}</h2><p class="acao"><button class="btn" data-ir="totais">Ver totais</button></p></header>
          <div class="corpo" id="cascataGeral"></div>
        </section>
        <section class="bloco" aria-label="Onde estao os problemas">
          <header><h2>Onde estao os problemas</h2><p>por tributo · clique para ver na matriz</p></header>
          <div class="corpo"><ul class="diag" id="diagGeral"></ul></div>
        </section>
      </div>
    </div>`;
  el.querySelector('[data-ir="totais"]').onclick = () => ir("nota", "totais");
  el.querySelectorAll(".regua .seg").forEach((sg) => sg.onclick = () => abrirItem(sg.dataset.n));
  renderChipsSev(confOk, confErr);
  renderFila();
  $("cascataGeral").innerHTML = cascata(false);
  renderDiag($("diagGeral"));
};

function renderChipsSev(confOk, confErr) {
  const c = contagem();
  const chips = [["err", `${c.err} bloqueio${c.err > 1 ? "s" : ""}`], ["warn", `${c.warn} atencao`]].filter(([k]) => c[k]);
  $("chipsSev").innerHTML = chips.map(([k, r]) => `<button class="selo ${k} chip-filtro ${filtroSev === k ? "ligado" : ""}" data-f="${k}">${r}</button>`).join("")
    + (confErr ? `<span class="selo err">${confErr} conferencia${confErr > 1 ? "s" : ""} de totais com diferenca</span>` : "")
    + (confOk ? `<span class="selo ok">${confOk} conferencias de totais ok</span>` : "");
  $("chipsSev").querySelectorAll("button").forEach((b) => b.onclick = () => { filtroSev = filtroSev === b.dataset.f ? null : b.dataset.f; filaAtiva = 0; renderChipsSev(confOk, confErr); renderFila(); });
}

function renderFila() {
  const lista = filaAtual();
  filaAtiva = Math.max(0, Math.min(filaAtiva, lista.length - 1));
  $("fila").innerHTML = lista.map((o, i) => {
    const it = o.item ? itemPorN(o.item) : null;
    return `<li class="${o.sev} ${i === filaAtiva ? "ativo" : ""}" data-i="${i}">
      <span class="faixa"></span>
      <div><strong>${esc(o.titulo)}</strong><div class="detalhe">${esc(o.detalhe)}</div>${o.acao ? `<div class="acao-sug">${esc(o.acao)}</div>` : ""}</div>
      <div class="alvo">${it ? `<b>Item ${esc(it.n)}</b>${esc(String(it.desc).slice(0, 24))}` : `<b>Nota</b>${ROT_SEV[o.sev]}`}<div><code>${esc(o.ruleId)}</code></div></div>
    </li>`;
  }).join("") || `<li class="vazio"><span></span><span>Nada nesta gravidade.</span></li>`;
  $("fila").querySelectorAll("li[data-i]").forEach((li) => li.onclick = () => { filaAtiva = +li.dataset.i; renderFila(); const o = filaAtual()[filaAtiva]; if (o.item) abrirItem(o.item); });
}

TECLADO.push((e) => {
  if (!M || ESTADO.modo !== "nota" || ESTADO.tela !== "geral" || document.body.classList.contains("gaveta-aberta")) return false;
  const lista = filaAtual();
  if (e.key === "j") { filaAtiva = Math.min(filaAtiva + 1, lista.length - 1); renderFila(); return true; }
  if (e.key === "k") { filaAtiva = Math.max(filaAtiva - 1, 0); renderFila(); return true; }
  if (e.key === "Enter" && e.target === document.body) { e.preventDefault(); const o = lista[filaAtiva]; if (o && o.item) abrirItem(o.item); return true; }
  return false;
});

// Da mercadoria ao total: so os componentes que existem na nota.
function cascata(grande) {
  const t = M.nota.totais;
  const conf = M.nota.conferencias;
  if (ehNfse()) {
    return conf.map((c) => `<div class="degrau-conf"><span class="bola ${c.status}"></span><span>${esc(c.rotulo)}</span><span class="v">${c.status === "na" ? `<small>${esc(c.motivo || "nao conferido")}</small>` : `${brl(c.informado)}${c.status === "err" ? ` <small>calculado ${brl(c.calculado)}</small>` : ""}`}</span></div>`).join("");
  }
  const passos = [["Mercadoria", t.vProd, "base"], ["Desconto", -t.vDesc], ["ICMS desonerado", -t.vICMSDeson], ["Frete", t.vFrete], ["Seguro", t.vSeg], ["Outras", t.vOutro], ["IPI", t.vIPI], ["IPI devolvido", t.vIPIDevol], ["ICMS ST", t.vST], ["FCP ST", t.vFCPST], ["II", t.vII]]
    .filter(([, v, k]) => k === "base" || Math.abs(v || 0) > 0.001);
  let acum = 0;
  let maximo = 0;
  const desenho = passos.map(([r, v, k]) => {
    const ini = k === "base" ? 0 : v < 0 ? acum + v : acum;
    acum += v;
    maximo = Math.max(maximo, acum, ini + Math.abs(v));
    return { r, v, k: k || (v < 0 ? "menos" : "mais"), ini };
  });
  const max = Math.max(maximo, t.vNF) * 1.02 || 1;
  const linhas = desenho.map(({ r, v, k, ini }) => `<div class="degrau ${k}"><span>${r}</span><div class="trilho"><div class="b" style="left:${ini / max * 100}%;width:${Math.max(Math.abs(v) / max * 100, 0.7)}%"></div></div><span class="v">${v < 0 ? "− " : k === "base" ? "" : "+ "}${brl(Math.abs(v))}</span></div>`).join("");
  const cvnf = conf.find((c) => /vNF/i.test(c.rotulo));
  const fecha = cvnf ? cvnf.status : Math.abs(acum - t.vNF) < 0.011 ? "ok" : "err";
  const ok = conf.filter((c) => c.status === "ok").length;
  const msg = fecha === "ok" ? `A soma reproduz o vNF informado${grande ? "" : `; ${ok} conferencias sem diferenca`}.`
    : fecha === "err" ? `A soma nao reproduz o vNF: calculado ${brl(cvnf ? cvnf.calculado : acum)}, informado ${brl(t.vNF)}.`
      : "O vNF nao foi conferido nesta nota.";
  return linhas + `<div class="degrau total"><span>Total NF</span><div class="trilho"><div class="b" style="left:0;width:${t.vNF / max * 100}%"></div></div><span class="v">${brl(t.vNF)}</span></div>
    <div class="confere"><span class="bola ${fecha}"></span> ${msg}</div>`;
}

function renderDiag(el) {
  el.innerHTML = M.colunas.map(([k, r]) => {
    const c = { ok: 0, warn: 0, err: 0, hyp: 0, na: 0 };
    M.itens.forEach((it) => { c[it.trib[k][0]] += 1; });
    const tot = M.itens.length || 1;
    const prob = c.warn + c.err + c.hyp;
    const seg = (n, cor) => (n ? `<i style="width:${n / tot * 100}%;background:${cor}"></i>` : "");
    return `<li data-k="${k}"><span>${r}</span><span class="mini">${seg(c.err, "#c8473d")}${seg(c.warn + c.hyp, "#e3a33a")}${seg(c.ok, "#7fbf9c")}</span><span class="n">${prob || ""}</span></li>`;
  }).join("");
  el.querySelectorAll("li").forEach((li) => li.onclick = () => ir("nota", "matriz", () => { $("soProblema").checked = true; renderMatriz(); }));
}

// ---------- Gaveta do item ----------
function abrirItem(n) {
  const it = itemPorN(n);
  if (!it) return;
  const ocorr = M.ocorrencias.filter((o) => o.item === it.n);
  abrirGaveta(`Item ${it.n} · ${it.desc}`,
    `${it.cod ? `<code>${esc(it.cod)}</code> · ` : ""}${ehNfse() ? "Servico" : `NCM <code>${esc(it.ncm || "-")}</code>`} · ${ehNfse() ? "Codigo" : "CFOP"} <code>${esc(it.cfop || "-")}</code>${it.cst ? ` · CST <code>${esc(it.cst)}</code>` : ""} · ${brl(it.vProd)}`,
    `${ocorr.map((o) => `<div class="ocorr ${o.sev}"><b>${esc(o.titulo)}</b> <code>${esc(o.ruleId)}</code><p>${esc(o.detalhe)}</p>${o.acao ? `<p class="acao-sug">${esc(o.acao)}</p>` : ""}</div>`).join("") || `<div class="ocorr limpo">Nenhuma pendencia neste item.</div>`}
     <h4>Tributos do item</h4>
     <div class="grade-trib">${M.colunas.map(([k, r]) => { const t = it.trib[k]; return `<div><span class="bola ${t[0]}"></span><span>${r}</span><span>${esc(t[1] || "nao se aplica")}${t[2] ? ` · ${brl(t[2])}` : ""}</span></div>`; }).join("")}</div>
     <h4>Como o leitor chegou aqui</h4>
     ${it.calc.map(([a, b, c]) => `<div class="passo">${esc(a)}<b>${esc(c)}</b><span>${esc(b)}</span></div>`).join("") || `<p class="apagado">Sem calculo a reproduzir neste item.</p>`}
     ${it.base ? `<p class="apagado">Composicao da base do ICMS: ${esc(it.base)}</p>` : ""}
     <div class="linha-botoes">
       <button class="btn" id="gMatriz">Ver na matriz</button>
       <button class="btn" id="gXml">Ver no XML</button>
     </div>`);
  $("gMatriz").onclick = () => {
    fecharGaveta();
    const j = Math.max(0, M.colunas.findIndex(([k]) => ["err", "warn", "hyp"].includes(it.trib[k][0])));
    ir("nota", "matriz", () => selecionarCel(M.itens.indexOf(it), j));
  };
  $("gXml").onclick = () => { fecharGaveta(); ir("nota", "xml", () => focarLinhaItem(it.n)); };
}

// ---------- Itens x tributos ----------
let modoCel = "status";
let selCel = null;
function limparSelecaoMatriz() { if (!selCel) return; selCel = null; if ($("matriz")) renderMatriz(); }
// Total do XML com que a soma da coluna deve bater
function totalDaColuna(k) {
  const t = M.nota.totais;
  const ibs = M.ibsCbs && M.ibsCbs.totals;
  const mapa = { ICMS: ehNfse() ? null : t.vICMS, ST: t.vST, IPI: t.vIPI, PIS: t.vPIS, COFINS: t.vCOFINS, II: t.vII, ISS: ehNfse() ? t.vICMS : null, IBSCBS: ibs && ibs.present ? ibs.ibs + ibs.cbs : null, IS: ibs && ibs.isPresent ? ibs.is : null };
  return mapa[k] === undefined ? null : mapa[k];
}

RENDER["nota-matriz"] = (el) => {
  el.innerHTML = `
    <div class="titulo"><h1>Itens × tributos</h1><p>Cada celula e um tributo de um item. Clique para ver o calculo; setas andam pela matriz.</p></div>
    <section class="bloco">
      <div class="ferramentas" style="padding-top:14px">
        <div class="filtros" id="modosCel">
          <button data-m="status" aria-pressed="${modoCel === "status"}">Situacao</button>
          <button data-m="valor" aria-pressed="${modoCel === "valor"}">Valor</button>
          <button data-m="aliquota" aria-pressed="${modoCel === "aliquota"}">Aliquota e codigo</button>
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
  if (!$("matriz") || !M) return;
  const COLS = M.colunas;
  const so = $("soProblema").checked;
  const q = $("buscaItens").value.trim().toLowerCase();
  const [sl, sc] = selCel || [-1, -1];
  const visiveis = M.itens.map((it, i) => [it, i]).filter(([it]) => !q || [it.desc, it.ncm, it.cfop, it.cod].join(" ").toLowerCase().includes(q));
  const head = `<thead><tr><th>Item</th>${COLS.map(([, r], j) => `<th class="col ${j === sc ? "mira" : ""}">${r}</th>`).join("")}</tr></thead>`;
  const body = visiveis.map(([it, i]) => `<tr class="${i === sl ? "mira" : ""}"><td class="prod"><b>${esc(it.n)}. ${esc(it.desc)}</b><span>${ehNfse() ? "" : `<code>${esc(it.ncm || "-")}</code> · `}${ehNfse() ? "Codigo" : "CFOP"} <code>${esc(it.cfop || "-")}</code>${it.cst ? ` · CST <code>${esc(it.cst)}</code>` : ""} · ${brl(it.vProd)}</span></td>
    ${COLS.map(([k, r], j) => {
      const t = it.trib[k];
      const temOcorr = M.ocorrencias.some((o) => o.item === it.n && o.tributo === k && o.sev !== "info");
      const apagada = so && (t[0] === "ok" || t[0] === "na");
      return `<td><button class="cel ${t[0]} ${apagada ? "apagada" : ""}" data-i="${i}" data-j="${j}" aria-pressed="${i === sl && j === sc}" aria-label="Item ${esc(it.n)}, ${r}: ${ROT_ST[t[0]]}">${temOcorr ? '<span class="ponto"></span>' : ""}${conteudoCel(t)}</button></td>`;
    }).join("")}</tr>`).join("");
  const foot = `<tfoot><tr><td class="prod">Soma dos itens</td>${COLS.map(([k]) => {
    if (k === "cBenef") return "<td></td>";
    const soma = M.itens.reduce((s, it) => s + (it.trib[k][2] || 0), 0);
    const total = totalDaColuna(k);
    const nota = total === null ? "" : Math.abs(soma - total) < 0.011 ? "bate com o total" : `<span class="difere">total ${num(total)}</span>`;
    return `<td><b>${num(soma)}</b>${nota}</td>`;
  }).join("")}</tr></tfoot>`;
  $("matriz").innerHTML = head + `<tbody>${body || `<tr><td colspan="${COLS.length + 1}" class="vazio">Nenhum item com esse filtro.</td></tr>`}</tbody>` + foot;
  $("matriz").querySelectorAll(".cel").forEach((b) => b.onclick = () => selecionarCel(+b.dataset.i, +b.dataset.j));
}

function selecionarCel(i, j) {
  const COLS = M.colunas;
  selCel = [i, j];
  renderMatriz();
  const it = M.itens[i];
  const [k, r] = COLS[j];
  const t = it.trib[k];
  const ocorr = M.ocorrencias.filter((o) => o.item === it.n && (o.tributo === k || (k === "ICMS" && /^ITEM\./.test(o.ruleId))));
  $("iCel").innerHTML = `<h4>Celula</h4><h3>${r} · item ${esc(it.n)}</h3><p class="sub">${esc(it.desc)}</p>
    <div class="cel ${t[0]}" style="height:44px">${ROT_ST[t[0]]}${t[1] ? `<small>${esc(t[1])}</small>` : ""}</div>
    <div class="navcel"><button data-d="-1,0" aria-label="Item anterior">↑</button><button data-d="1,0" aria-label="Proximo item">↓</button><button data-d="0,-1" aria-label="Tributo anterior">←</button><button data-d="0,1" aria-label="Proximo tributo">→</button><button id="iGaveta">Item completo</button></div>`;
  const doTributo = it.calc.filter(([a]) => (k === "ICMS" && /ICMS \d|Base ICMS|qCom/.test(a)) || (k === "ST" && /ST|presumido/.test(a)) || (k === "ISS" && a === "ISS"));
  const passos = doTributo.length ? doTributo : [[r, t[1] || "-", t[2] !== undefined ? num(t[2]) : "-"]];
  $("iCalc").innerHTML = `<h4>Como o leitor chegou aqui</h4>${passos.map(([a, b, c]) => `<div class="passo">${esc(a)}<b>${esc(c)}</b><span>${esc(b)}</span></div>`).join("")}${k === "ICMS" && it.base ? `<p class="sub" style="margin-top:8px">Base no item: ${esc(it.base)}</p>` : ""}`;
  $("iOcorr").innerHTML = `<h4>O que fazer</h4>${ocorr.map((o) => `<div class="ocorr ${o.sev}"><b>${esc(o.titulo)}</b> <code>${esc(o.ruleId)}</code><p>${esc(o.detalhe)}</p>${o.acao ? `<p class="acao-sug">${esc(o.acao)}</p>` : ""}</div>`).join("") || `<p class="sub">Nenhuma pendencia nesta celula.</p>`}`;
  $("iCel").querySelectorAll("[data-d]").forEach((b) => b.onclick = () => moverCel(...b.dataset.d.split(",").map(Number)));
  $("iGaveta").onclick = () => abrirItem(it.n);
  $("inspetor").classList.add("aberto");
}

function moverCel(di, dj) {
  if (!selCel) return selecionarCel(0, 0);
  selecionarCel(Math.min(Math.max(selCel[0] + di, 0), M.itens.length - 1), Math.min(Math.max(selCel[1] + dj, 0), M.colunas.length - 1));
  const alvo = document.querySelector(`.cel[data-i="${selCel[0]}"][data-j="${selCel[1]}"]`);
  if (alvo) alvo.focus({ preventScroll: true });
}
TECLADO.push((e) => {
  if (!M || ESTADO.modo !== "nota" || ESTADO.tela !== "matriz") return false;
  const mapa = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
  if (mapa[e.key]) { e.preventDefault(); moverCel(...mapa[e.key]); return true; }
  return false;
});

// ---------- Totais ----------
RENDER["nota-totais"] = (el) => {
  const t = M.nota.totais;
  const conf = M.nota.conferencias;
  const ok = conf.filter((c) => c.status === "ok").length;
  const campos = ehNfse()
    ? [["vProd", "Valor dos servicos"], ["vBC", "Base do ISS"], ["vICMS", "ISS"], ["vNF", "Valor da nota"]]
    : [["vProd", "Produtos"], ["vDesc", "Desconto"], ["vFrete", "Frete"], ["vSeg", "Seguro"], ["vOutro", "Outras"], ["vBC", "Base ICMS"], ["vICMS", "ICMS"], ["vBCST", "Base ST"], ["vST", "ICMS ST"], ["vIPI", "IPI"], ["vPIS", "PIS"], ["vCOFINS", "COFINS"], ["vII", "II"], ["vNF", "Total da nota"]];
  const ibs = M.ibsCbs && M.ibsCbs.totals;
  const rotSit = { ok: ["ok", "Confere"], err: ["err", "Diverge"], na: ["info", "Nao conferido"] };
  el.innerHTML = `
    <div class="titulo"><h1>Totais</h1><p>Cada conferencia diz se confere, se diverge ou por que nao foi possivel conferir.</p></div>
    <div class="duas">
      <section class="bloco"><header><h2>Conferencias</h2><p>${ok} de ${conf.length} sem diferenca</p></header>
        <div class="corpo rolavel"><table class="tab"><thead><tr><th>Conferencia</th><th>Situacao</th><th class="dir">Informado</th><th class="dir">Calculado</th><th class="dir">Diferenca</th></tr></thead>
        <tbody>${conf.map((c) => { const [cls, rot] = rotSit[c.status]; return c.status === "na"
          ? `<tr><td>${esc(c.rotulo)}</td><td><span class="sev info">${rot}</span></td><td class="dir">${brl(c.informado)}</td><td colspan="2" class="apagado">${esc(c.motivo || "Dados insuficientes")}</td></tr>`
          : `<tr><td>${esc(c.rotulo)}</td><td><span class="sev ${cls}">${rot}</span></td><td class="dir">${brl(c.informado)}</td><td class="dir">${brl(c.calculado)}</td><td class="dir">${brl(c.diferenca)}</td></tr>`; }).join("")}</tbody></table>
        <p class="apagado nota-rodape">${ehNfse() ? "Na NFS-e o leitor confere servicos, valor liquido e ISS quando o layout traz os campos." : "vProd soma so os itens com indTot=1. Diferencas ate R$ 0,01 sao aceitas."}</p></div>
      </section>
      <section class="bloco"><header><h2>${ehNfse() ? "Conferencia dos valores" : "Da mercadoria ao total"}</h2></header><div class="corpo">${cascata(true)}</div></section>
    </div>
    <section class="bloco" style="margin-top:20px"><header><h2>${ehNfse() ? "Valores da NFS-e" : "Grupo ICMSTot"}</h2><p>como esta no XML</p></header>
      <div class="corpo"><div class="kpis kpis-auto">${campos.map(([k, r]) => `<div><small>${r}${ehNfse() ? "" : ` <code>${k}</code>`}</small><b>${num(t[k])}</b></div>`).join("")}
      ${ibs && ibs.present ? `<div><small>IBS</small><b>${num(ibs.ibs)}</b></div><div><small>CBS</small><b>${num(ibs.cbs)}</b></div>${ibs.hasNFTot ? `<div><small>Total com IBS/CBS <code>vNFTot</code></small><b>${num(ibs.nfTot)}</b></div>` : ""}` : ""}</div></div>
    </section>`;
};

// ---------- Tributos ----------
let abaTributo = null;
function abasDeTributo() {
  const nomes = [];
  (M.impostos || []).forEach((t) => { const n = t.tax === "IBS" || t.tax === "CBS" ? "IBS/CBS" : t.tax; if (!nomes.includes(n)) nomes.push(n); });
  if (M.ibsCbs && M.ibsCbs.present && !nomes.includes("IBS/CBS")) nomes.push("IBS/CBS");
  const ordem = ["ICMS", "ICMSST", "IPI", "PIS", "COFINS", "ISS", "II", "IS", "IBS/CBS"];
  return nomes.sort((a, b) => (ordem.indexOf(a) + 99) % 99 - (ordem.indexOf(b) + 99) % 99);
}
RENDER["nota-tributos"] = (el) => {
  const abas = abasDeTributo();
  if (!abas.includes(abaTributo)) abaTributo = abas[0];
  if (!abas.length) {
    el.innerHTML = `<div class="titulo"><h1>Tributos</h1></div><section class="bloco"><div class="vazio"><b>Nenhum grupo de tributo lido nesta nota</b>Confira a aba XML: os grupos de imposto dos itens nao foram encontrados.</div></section>`;
    return;
  }
  el.innerHTML = `
    <div class="titulo"><h1>Tributos</h1><p>Por tributo: valores por CST, como a base foi montada nesta nota e o regime do IBS/CBS.</p></div>
    <section class="bloco">
      <div class="abas" role="tablist" id="abasTrib">${abas.map((a) => `<button role="tab" aria-selected="${a === abaTributo}" data-a="${a}">${a}</button>`).join("")}</div>
      <div class="corpo" id="corpoTrib" style="padding-top:16px"></div>
    </section>`;
  $("abasTrib").querySelectorAll("button").forEach((b) => b.onclick = () => { abaTributo = b.dataset.a; $("abasTrib").querySelectorAll("button").forEach((x) => x.setAttribute("aria-selected", x === b)); renderAbaTributo(); });
  renderAbaTributo();
};

function evidenciaBase(tributo) {
  const aba = abaCorrente();
  const cen = aba && aba.lote1 ? aba.lote1.cenarios.filter((c) => c.bases && c.bases[tributo]) : [];
  if (!cen.length) return `<p class="apagado">Sem base de ${tributo} a reproduzir nesta nota.</p>`;
  return `<div class="base">${cen.map((c) => `<span class="trib" title="${esc(c.id)}">${esc(c.id)} · CFOP ${esc(c.chave.cfop || "-")}${c.chave.cstIcms ? ` · CST ${esc(c.chave.cstIcms)}` : ""}</span><div class="pecas">${pecasBase(Adaptador.pecasDeBase(c.bases[tributo]))}</div>`).join("")}</div>${LEGENDA_PECAS}`;
}

function renderAbaTributo() {
  const nome = abaTributo;
  if (nome === "IBS/CBS") {
    const g = M.ibsCbs || {};
    const t = g.totals || {};
    const linhas = (g.summary || []).map((s) => `<tr><td><code>${esc(s.cst)}</code></td><td><code>${esc(s.cClassTrib || "-")}</code></td><td>${esc(s.label || "")}</td><td class="dir">${s.itemCount}</td><td class="dir">${brl(s.base)}</td><td class="dir">${brl(s.ibs)}</td><td class="dir">${brl(s.cbs)}</td></tr>`).join("");
    $("corpoTrib").innerHTML = `
      <div class="regime"><div><small>IBS UF</small><b>${brl(t.ibsUf)}</b></div><div><small>IBS municipal</small><b>${brl(t.ibsMun)}</b></div><div><small>CBS</small><b>${brl(t.cbs)}</b></div><div><small>Total IBS + CBS</small><b>${brl((t.ibs || 0) + (t.cbs || 0))}</b></div>${t.isPresent ? `<div><small>Imposto Seletivo</small><b>${brl(t.is)}</b></div>` : ""}</div>
      <div class="rolavel"><table class="tab"><thead><tr><th>CST</th><th>cClassTrib</th><th>Tratamento</th><th class="dir">Itens</th><th class="dir">Base</th><th class="dir">IBS</th><th class="dir">CBS</th></tr></thead><tbody>${linhas || `<tr><td colspan="7" class="vazio">Sem grupos IBS/CBS nos itens.</td></tr>`}</tbody></table></div>
      <p class="apagado nota-rodape">cClassTrib e validado por formato e coerencia com o CST; a existencia na tabela oficial nao e verificada localmente.</p>`;
    return;
  }
  const linhas = (M.impostos || []).filter((t) => t.tax === nome);
  const tabela = `<div class="rolavel"><table class="tab"><thead><tr><th>CST/CSOSN</th><th>Aliquotas</th><th class="dir">Itens</th><th class="dir">Base</th><th class="dir">Valor</th></tr></thead><tbody>${linhas.map((g) => `<tr><td><code>${esc(g.cst)}</code>${g.missingCst ? ' <span class="sev warn">sem CST</span>' : ""}</td><td>${esc(g.rateLabel || "-")}</td><td class="dir">${g.itemCount}</td><td class="dir">${brl(g.base)}</td><td class="dir">${brl(g.value)}</td></tr>`).join("")}</tbody></table></div>`;
  const temBase = ["ICMS", "IPI", "PIS", "COFINS"].includes(nome);
  $("corpoTrib").innerHTML = `
    ${temBase ? `<h4 class="sub-h">Como a base foi montada nesta nota <span>evidencia, nao regra</span></h4>${evidenciaBase(nome)}` : ""}
    <h4 class="sub-h">Valores por codigo</h4>${tabela}`;
}

// ---------- ST e MVA ----------
const ROT_PASSO = { exact: ["ok", "Confere"], rounding: ["warn", "Arredondamento"], divergent: ["err", "Diverge"], hypothesis: ["hyp", "Hipotese"], declared: ["na", "Declarada"], "not-checked": ["warn", "Nao conferido"] };
const ROT_ST_STATUS = { success: ["ok", "Confere"], hypothesis: ["warn", "Hipotese"], rounding: ["warn", "Arredondamento"], divergent: ["err", "Diverge"], "unidentified-base": ["warn", "Base nao identificada"], "not-checked": ["warn", "Nao conferido"] };
RENDER["nota-st"] = (el) => {
  if (!M.st.length) { el.innerHTML = `<div class="titulo"><h1>ST e MVA</h1></div><section class="bloco"><div class="vazio"><b>Esta nota nao tem substituicao tributaria</b>Quando houver ICMS ST, cada item aparece aqui com a modalidade, a base e o imposto conferidos separadamente.</div></section>`; return; }
  el.innerHTML = `
    <div class="titulo"><h1>ST e MVA</h1><p>${M.st.length} ${M.st.length > 1 ? "itens" : "item"} com substituicao tributaria. Base e imposto sao conferidos separadamente.</p></div>
    <div class="cartoes-st">${M.st.map((s) => {
      const a = s.st.analysis || {};
      const [cls, rot] = ROT_ST_STATUS[a.status] || ["warn", "Nao conferido"];
      const pb = (a.steps && a.steps.base) || {};
      const pv = (a.steps && a.steps.value) || {};
      const [cb, rb] = ROT_PASSO[pb.status] || ["warn", "Nao conferido"];
      const [cv, rv] = ROT_PASSO[pv.status] || ["warn", "Nao conferido"];
      const sevDe = (c) => (c === "hyp" ? "warn" : c === "na" ? "info" : c);
      return `
      <section class="bloco"><header><h2>Item ${esc(s.n)} · ${esc(s.desc)}</h2><p class="acao"><span class="sev ${cls}">${rot}</span></p></header>
        <div class="corpo">
          <div class="chips"><span class="chip">modBCST <b>${esc(a.mode ? `${a.mode.code} · ${a.mode.label}` : s.st.mode || "-")}</b></span><span class="chip">NCM <code>${esc(s.ncm || "-")}</code></span><span class="chip">CFOP <code>${esc(s.cfop || "-")}</code></span>${s.st.mvaRawUsed ? `<span class="chip">MVA <b>${esc(String(s.st.mvaRawUsed).replace(".", ","))}%</b>${s.st.mvaStatus === "inferred" ? " inferida" : ""}</span>` : ""}</div>
          <div class="passos-st">
            <div><span class="bola ${cb}"></span><span><b>Base ST</b><small>${esc(pb.reason || `Base ${brl(s.st.base)}`)}</small></span><span class="sev ${sevDe(cb)}">${rb}</span></div>
            <div><span class="bola ${cv}"></span><span><b>Valor do ICMS ST</b><small>${esc(pv.reason || `Informado ${brl(s.st.value)}`)}</small></span><span class="sev ${sevDe(cv)}">${rv}</span></div>
          </div>
          ${s.passos.filter(([r]) => /ST|presumido/.test(r)).map(([r, b, c]) => `<div class="passo">${esc(r)}<b>${esc(c)}</b><span>${esc(b)}</span></div>`).join("")}
          ${a.explanation ? `<p class="apagado nota-rodape">${esc(a.explanation)}</p>` : ""}
        </div>
      </section>`; }).join("")}</div>`;
};

// ---------- Importacao ----------
RENDER["nota-importacao"] = (el) => {
  if (!M.importacao.length) {
    el.innerHTML = `<div class="titulo"><h1>Importacao</h1></div><section class="bloco"><div class="vazio"><b>Esta nota nao tem declaracao de importacao</b>Quando houver DI e adicoes, aqui aparecem os numeros, o fabricante e o II de cada item.</div></section>`;
    return;
  }
  const cII = M.nota.conferencias.find((c) => /vII/.test(c.rotulo));
  el.innerHTML = `
    <div class="titulo"><h1>Importacao</h1><p>${M.importacao.length} ${M.importacao.length > 1 ? "registros" : "registro"} de DI/DUIMP.${cII ? ` Soma do II ${cII.status === "ok" ? "confere" : cII.status === "err" ? "diverge" : "nao conferida"} com o vII da nota.` : ""}</p></div>
    <section class="bloco"><div class="corpo rolavel"><table class="tab"><thead><tr><th>Item</th><th>DI / DUIMP</th><th>Adicoes</th><th>Fabricante</th><th>Exportador / desembaraco</th><th class="dir">Base II</th><th class="dir">II</th></tr></thead>
      <tbody>${M.importacao.map((d) => `<tr class="clicavel" data-n="${esc(d.item)}"><td>${esc(d.item)}</td><td><code>${esc(d.di)}</code></td><td>${esc(d.addition)}</td><td>${esc(d.manufacturer)}</td><td>${esc(d.country)}</td><td class="dir">${d.ii ? brl(d.ii.base) : "-"}</td><td class="dir">${d.ii ? brl(d.ii.value) : "-"}</td></tr>`).join("")}</tbody></table></div></section>`;
  el.querySelectorAll("tr[data-n]").forEach((tr) => tr.onclick = () => abrirItem(tr.dataset.n));
};

// ---------- Partes ----------
RENDER["nota-partes"] = (el) => {
  const n = M.nota;
  const parte = (titulo, p, linhas) => `<section class="bloco"><header><h2>${titulo}</h2></header><div class="corpo">
    <div class="parte-nome">${esc(p.nome)}</div><div class="apagado parte-doc">${p.fantasia && p.fantasia.toUpperCase() !== String(p.nome).toUpperCase() ? `${esc(p.fantasia)} · ` : ""}<code>${esc(formatarDoc(p.doc) || "sem documento")}</code></div>
    <div class="chaveg duas-col">${linhas.map(([k, v]) => `<div><small>${k}</small><b>${esc(v || "-")}</b></div>`).join("")}</div></div></section>`;
  el.innerHTML = `
    <div class="titulo"><h1>Partes</h1><p>Quem emitiu, quem recebeu e os indicadores que mudam a tributacao.</p></div>
    <div class="duas iguais">
      ${parte(ehNfse() ? "Prestador" : "Emitente", n.emitente, ehNfse() ? [["Inscricao municipal", n.emitente.ie], ["UF", n.emitente.uf]] : [["UF", n.emitente.uf], ["CRT", comRotulo(n.emitente.crt, ROT_CRT)], ["IE", n.emitente.ie]])}
      ${parte(ehNfse() ? "Tomador" : "Destinatario", n.destinatario, ehNfse() ? [["UF", n.destinatario.uf]] : [["UF", n.destinatario.uf], ["indIEDest", comRotulo(n.destinatario.ieIndicador, ROT_IND_IE)], ["IE", n.destinatario.ie]])}
    </div>
    <section class="bloco" style="margin-top:20px"><header><h2>Leitura da operacao</h2></header><div class="corpo">
      <div class="chips">
        <span class="chip">Operacao <b>${esc(n.operacao || "-")}</b></span>
        ${n.finalidade ? `<span class="chip">Finalidade <b>${esc(n.finalidade)}</b></span>` : ""}
        ${n.idDest ? `<span class="chip">idDest <b>${esc(comRotulo(n.idDest, ROT_IDDEST))}</b></span>` : ""}
        ${n.indFinal ? `<span class="chip">indFinal <b>${esc(comRotulo(n.indFinal, ROT_FINAL))}</b></span>` : ""}
        ${n.indPres ? `<span class="chip">indPres <b>${esc(comRotulo(n.indPres, ROT_PRES))}</b></span>` : ""}
        ${n.natureza ? `<span class="chip">Natureza <b>${esc(n.natureza)}</b></span>` : ""}
      </div>
      <div class="chaveg">
        <div><small>Modelo</small><b>${esc(n.modelo || "-")}</b></div>
        <div><small>${ehNfse() ? "Codigo / chave" : "Chave de acesso"}</small><b class="quebra"><code>${esc(n.chave || "-")}</code></b></div>
        <div><small>Autorizacao</small><b>${esc(n.autorizacao || "-")}</b></div>
        ${n.schema ? `<div><small>Versao do schema</small><b>${esc(n.schema)}</b></div>` : ""}
      </div>
    </div></section>`;
};

// ---------- XML ----------
function realce(txt) {
  return esc(txt).replace(/(&lt;\/?)([\w:.-]+)((?:\s[\w:.-]+="[^"]*")*)(\s*\/?&gt;)/g, (m, a, tag, attrs, b) =>
    `<span class="tg">${a}${tag}</span>${attrs.replace(/([\w:.-]+)="([^"]*)"/g, '<span class="at">$1</span>="<span class="tx">$2</span>"')}<span class="tg">${b}</span>`)
    .replace(/(&gt;)([^&<]+)(&lt;)/g, '$1<span class="tx">$2</span>$3');
}

RENDER["nota-xml"] = (el) => {
  const L = M.linhasXml;
  const marcas = L.map((l, i) => ({ ...l, i })).filter((l) => l.sev);
  el.innerHTML = `
    <div class="titulo"><h1>XML</h1><p>Indentado para leitura. As marcas na margem apontam as linhas com ocorrencia.</p></div>
    <div class="barra-acoes">
      <button class="btn forte" id="xmlCopiar">Copiar XML</button>
      <button class="btn" id="xmlBaixar">Baixar original</button>
      <button class="btn" id="xmlBaixarFormatado">Baixar indentado</button>
      <span>O original usa os bytes do arquivo, para nao invalidar a assinatura.</span>
    </div>
    <div class="xml-visor">
      <div class="codigo" id="codigo">${L.map((l, i) => `<div class="l ${l.sev || ""}" id="lx-${i}"><span class="nr">${i + 1}</span><span class="mk"></span><span>${realce(l.txt)}</span></div>`).join("")}</div>
      <div class="pilha">
        <section class="bloco"><header><h2>Linhas com ocorrencia</h2><p>${marcas.length || "nenhuma"}</p></header>
          <ul class="marcas">${marcas.map((m) => `<li data-l="${m.i}"><span><span class="sev ${m.sev}">${ROT_SEV[m.sev]}</span> ${esc(m.titulo || m.regra)}</span><small>linha ${m.i + 1}${m.item ? ` · item ${esc(m.item)}` : ""}</small></li>`).join("")}</ul>
        </section>
      </div>
    </div>`;
  el.querySelectorAll(".marcas li").forEach((li) => li.onclick = () => focarLinha(+li.dataset.l));
  const aba = abaCorrente();
  $("xmlCopiar").onclick = () => copiar(aba.texto, "XML copiado.");
  $("xmlBaixar").onclick = () => baixar(aba.arquivo.replace(/^.*[\\/]/, "") || "nota.xml", aba.bytes || aba.texto, "application/xml");
  $("xmlBaixarFormatado").onclick = () => baixar(XmlAnalyzer.buildXmlFilename ? XmlAnalyzer.buildXmlFilename(aba.analise) : "nota-indentada.xml", M.xml, "application/xml;charset=utf-8");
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
  const L = M.linhasXml;
  let i = L.findIndex((l) => l.item === String(n) && l.sev);
  if (i < 0) i = L.findIndex((l) => new RegExp(`<(?:\\w+:)?det[^>]*nItem="${n}"`).test(l.txt));
  if (i >= 0) focarLinha(i);
}

// ---------- Relatorio (mesmo formato do lote) ----------
// A nota entra como um lote de 1 documento: mesmo .md, mesma skill de analise.
let anonimizarNota = true;
const SKILL_URL = "https://github.com/Thpereira12/leitor-xml/blob/main/.claude/skills/analise-fiscal-lote-leitor-xml/SKILL.md";
function relatorioNotaMd(anon) {
  const aba = abaCorrente();
  const md = BatchAnalyzer.batchMarkdown(aba.lote1, { anonimizar: anon, titulo: "Relatorio de analise de nota - Leitor XML Fiscal" });
  // marca a origem no front matter, sem mudar o formato
  return md.replace(/^(formato_versao: .*)$/m, "$1\norigem: nota-avulsa");
}
const nomeArquivoMd = (prefixo) => `${prefixo}-${BatchAnalyzer.localIsoString().slice(0, 16).replace(/[-:T]/g, "")}.md`;

RENDER["nota-relatorio"] = (el) => {
  el.innerHTML = `
    <div class="titulo"><h1>Relatorio</h1><p>Mesmo formato do relatorio de lote: a nota entra como um lote de 1 documento, e a mesma skill analisa os dois.</p></div>
    <div class="exportar exportar-nota">
      <section class="bloco destaque"><h2>Relatorio .md para IA</h2>
        <p>Dados da nota, dicionario dos campos, sinais, cenarios por item e JSON estruturado (formato ${BatchAnalyzer.REPORT_FORMAT_VERSION}). Envie para a IA junto com a skill de analise.</p>
        <label><input type="checkbox" id="anonNota" ${anonimizarNota ? "checked" : ""} /> Anonimizar nomes, CNPJ/CPF e arquivo</label>
        <div class="linha-botoes" style="margin-top:auto">
          <button class="btn forte" id="relBaixar">Baixar relatorio .md</button>
          <button class="btn vazado" id="relCopiar">Copiar</button>
          <a class="btn vazado" href="${SKILL_URL}" target="_blank" rel="noopener">Abrir a skill de analise</a>
        </div>
      </section>
      <section class="bloco"><h2>Comparar com outras notas</h2><p>Abriu varias notas em abas? Leve todas para o modo Lote e gere um relatorio unico com os cenarios agrupados.</p>
        ${ABAS.length < 2 ? `<p class="apagado pequeno">Abra mais uma nota em outra aba para comparar.</p>` : `<button class="btn" id="relLote">Analisar as ${ABAS.length} abas como lote</button>`}
        <h2 style="margin-top:10px">Relatorio simples</h2><p>O texto corrido da interface classica, para colar em um chamado.</p>
        <div class="linha-botoes"><button class="btn" id="relSimplesCopiar">Copiar</button><button class="btn" id="relSimplesBaixar">Baixar .txt</button></div>
      </section>
    </div>
    <h2 class="sub-h">Previa do relatorio</h2>
    <div class="relatorio" id="relPrevia"></div>`;
  const atualizar = () => { $("relPrevia").textContent = relatorioNotaMd(anonimizarNota); };
  $("anonNota").onchange = (e) => { anonimizarNota = e.target.checked; atualizar(); };
  $("relCopiar").onclick = () => copiar(relatorioNotaMd(anonimizarNota), "Relatorio copiado.");
  $("relBaixar").onclick = () => { baixar(nomeArquivoMd("relatorio-nota"), relatorioNotaMd(anonimizarNota), "text/markdown;charset=utf-8"); avisar("Relatorio baixado."); };
  if ($("relLote")) $("relLote").onclick = () => analisarAbasComoLote();
  $("relSimplesCopiar").onclick = () => copiar(M.relatorioTexto, "Relatorio copiado.");
  $("relSimplesBaixar").onclick = () => baixar("relatorio-xml-fiscal.txt", M.relatorioTexto);
  atualizar();
};
