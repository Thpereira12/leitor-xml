// ===================== Telas do lote (resultado real do batch-analyzer) =====================
const GRUPO_CFOP = { 1: "Entrada interna", 2: "Entrada interestadual", 3: "Entrada do exterior", 5: "Saida interna", 6: "Saida interestadual", 7: "Exportacao" };
const grupoDe = (c) => (c.chave.documento && /NFS/i.test(c.chave.documento) ? "Servico" : GRUPO_CFOP[String(c.chave.cfop || "").charAt(0)] || "Outros");
const valorCen = (c) => Number(c.somas.vProd || 0);
const temVarBase = (c) => !!c.variacaoBase;
const temVar = (c) => !!c.variacao;
const temSt = (c) => !!c.chave.modBCST || Object.keys(c.conferenciaSt || {}).length > 0;
const pct1 = (v) => `${String(v).replace(".", ",")}%`;
const docPorId = (id) => LOTE.resultado.documentos.find((d) => d.id === id);
const rotDoc = (d) => (d.number ? `${d.documentType === "nfse" ? "NFS-e" : "NF"} ${d.number}${d.series ? `/${d.series}` : ""}` : d.file);

function telaVaziaLote(el) {
  el.innerHTML = `
    <div class="titulo"><h1>Analise em lote</h1><p>Selecione varios XMLs ou uma pasta inteira. O leitor agrupa os itens em cenarios fiscais e mostra onde a configuracao varia.</p></div>
    <section class="bloco boas-vindas">
      <div class="boas-acoes">
        <button class="btn forte" data-arquivos>Escolher arquivos .xml</button>
        <button class="btn" data-pasta>Escolher uma pasta</button>
        ${ABAS.length > 1 ? `<button class="btn" data-abas>Usar as ${ABAS.length} notas abertas</button>` : ""}
      </div>
      <p class="apagado">Tudo roda neste navegador. Para pastas muito grandes ha a mesma analise pelo terminal: <code>node scripts/lote.js &lt;pasta&gt;</code>.</p>
      <div id="progressoLote" class="progresso" hidden><progress></progress><span></span></div>
    </section>`;
  el.querySelector("[data-arquivos]").onclick = () => $("loteArquivosInput").click();
  el.querySelector("[data-pasta]").onclick = () => $("entradaPastaInput").click();
  const abas = el.querySelector("[data-abas]");
  if (abas) abas.onclick = analisarAbasComoLote;
}

// ---------- Carga do lote ----------
let execLote = 0;
async function carregarLote(nome, arquivos) {
  const minha = ++execLote;
  const lista = [...arquivos].filter((f) => /\.xml$/i.test(f.name));
  if (!lista.length) { avisar("Nenhum arquivo .xml na selecao.", "erro"); return; }
  ir("lote", "geral");
  const caixa = $("progressoLote");
  const barra = caixa && caixa.querySelector("progress");
  if (caixa) { caixa.hidden = false; barra.max = lista.length; }
  const batch = BatchAnalyzer.createBatch();
  const textos = new Map();
  for (let i = 0; i < lista.length; i += 1) {
    const f = lista[i];
    const caminho = f.webkitRelativePath || f.name;
    try {
      const bytes = await f.arrayBuffer();
      const texto = decodificar(bytes);
      if (minha !== execLote) return;
      textos.set(caminho, { texto, bytes });
      batch.add(caminho, texto);
    } catch (erro) {
      batch.addFailure(caminho, `Nao foi possivel ler o arquivo: ${erro && erro.message ? erro.message : "erro de leitura"}.`);
    }
    if ((i + 1) % 25 === 0 || i === lista.length - 1) {
      if (caixa) { barra.value = i + 1; caixa.querySelector("span").textContent = `Analisando ${i + 1} de ${lista.length}...`; }
      await new Promise((r) => setTimeout(r, 0));
      if (minha !== execLote) return;
    }
  }
  definirLote(nome, batch.result(), textos);
}

function analisarAbasComoLote() {
  if (ABAS.length < 2) return;
  const textos = new Map(ABAS.map((a) => [a.arquivo, { texto: a.texto, bytes: a.bytes }]));
  const resultado = BatchAnalyzer.analyzeBatch(ABAS.map((a) => ({ name: a.arquivo, text: a.texto })));
  definirLote(`${ABAS.length} notas abertas`, resultado, textos);
}

function definirLote(nome, resultado, textos) {
  LOTE = { nome, resultado, textos };
  cenAtual = resultado.cenarios[0] ? resultado.cenarios[0].id : null;
  filtroCen = "todos"; filtroOcLote = null; filtroDoc = "todos";
  [...renderizadas].filter((k) => k.startsWith("lote-")).forEach((k) => renderizadas.delete(k));
  ir("lote", "geral");
  avisar(`${resultado.resumo.analisados} notas analisadas em ${resultado.resumo.cenarios} cenarios.`);
}

function abrirDocDoLote(id) {
  const d = docPorId(id);
  if (!d || d.status !== "ok") return;
  const t = LOTE.textos.get(d.file);
  if (!t) { avisar("O texto desta nota nao esta disponivel nesta sessao.", "erro"); return; }
  abrirXml(t.texto, d.file, t.bytes);
}

// ===================== Visao geral do lote =====================
RENDER["lote-geral"] = (el) => {
  const R = LOTE.resultado;
  const r = R.resumo;
  const ok = R.documentos.filter((d) => d.status === "ok");
  const datas = ok.map((d) => String(d.issuedAt || "").slice(0, 10)).filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x)).sort();
  const emitentes = new Set(ok.map((d) => d.issuer.document || d.issuer.name)).size;
  const porGrupo = {};
  R.cenarios.forEach((c) => { const g = grupoDe(c); porGrupo[g] = (porGrupo[g] || 0) + valorCen(c); });
  const maxG = Math.max(1, ...Object.values(porGrupo));
  const rotCen = (c) => `${c.id} · CFOP ${c.chave.cfop || "-"}${c.chave.cstIcms ? ` CST ${c.chave.cstIcms}` : ""}`;
  const atencao = [
    ...R.ocorrencias.filter((o) => o.severidade === "error").map((o) => ["err", o.titulo, `${o.documentos} ${o.documentos > 1 ? "notas" : "nota"} · ${o.ruleId}`, () => ir("lote", "ocorrencias")]),
    ...R.cenarios.filter((c) => c.conferenciaSt && c.conferenciaSt.divergent).map((c) => ["err", `${rotCen(c)}: ICMS ST divergente em ${c.conferenciaSt.divergent} itens`, "o valor informado nao reproduz o recalculo", () => ir("lote", "cenarios", () => abrirCenario(c.id))]),
    ...R.cenarios.filter(temVarBase).map((c) => ["warn", `${rotCen(c)}: composicao de base variando`, "falta um campo na chave ou ha erro de cadastro", () => ir("lote", "cenarios", () => abrirCenario(c.id))]),
    ...R.cenarios.filter(temVar).map((c) => ["warn", `${rotCen(c)}: aliquota ou reducao variando`, `${c.aliquotasIcms.map(pct1).join(" / ") || "-"}${c.reducoesIcms.length ? ` · red. ${c.reducoesIcms.map(pct1).join(" / ")}` : ""}`, () => ir("lote", "cenarios", () => abrirCenario(c.id))]),
    ...R.cenarios.filter((c) => c.conferenciaSt && c.conferenciaSt.hypothesis).map((c) => ["warn", `${rotCen(c)}: MVA inferida em ${c.conferenciaSt.hypothesis} itens`, "confirmar a MVA na legislacao", () => ir("lote", "cenarios", () => abrirCenario(c.id))]),
  ];
  const fmtData = (x) => x.split("-").reverse().join("/");
  el.innerHTML = `
    <div class="titulo"><h1>Visao geral do lote</h1><p>${esc(LOTE.nome)}${datas.length ? ` · ${fmtData(datas[0])} a ${fmtData(datas[datas.length - 1])}` : ""} · ${emitentes} ${emitentes === 1 ? "emitente" : "emitentes"}</p></div>
    <div class="kpis">
      <div><small>Notas analisadas</small><b>${r.analisados}</b></div><div><small>Itens</small><b>${r.itens.toLocaleString("pt-BR")}</b></div>
      <div><small>Valor total</small><b>${brl0(r.valorTotal)}</b></div><div><small>Cenarios</small><b>${r.cenarios}</b></div>
      <div><small>Com variacao</small><b>${R.cenarios.filter((c) => temVar(c) || temVarBase(c)).length}</b></div><div><small>Falhas / duplicatas</small><b>${r.falhas} / ${r.duplicatas}</b></div>
    </div>
    <div class="duas" style="margin-top:20px">
      <section class="bloco"><header><h2>Por onde comecar</h2><p>do mais grave ao que so precisa de confirmacao</p></header>
        <div class="corpo"><ul class="comecar">${atencao.map(([s, t, sub], i) => `<li><span class="sev ${s}">${ROT_SEV[s]}</span><span><b>${esc(t)}</b><br><span class="apagado pequeno">${esc(sub)}</span></span><button class="btn" data-a="${i}">Abrir</button></li>`).join("") || `<li class="limpo"><span class="sev ok">Ok</span><span><b>Nenhum erro, variacao ou hipotese no lote</b></span><span></span></li>`}</ul></div>
      </section>
      <div class="pilha">
        <section class="bloco"><header><h2>Valor por tipo de operacao</h2><p>pelo primeiro digito do CFOP</p></header>
          <div class="corpo">${Object.entries(porGrupo).sort((a, b) => b[1] - a[1]).map(([g, v]) => `<div class="barra-h"><span>${g}</span><span class="t"><i style="width:${v / maxG * 100}%"></i></span><span>${brl0(v)}</span></div>`).join("") || `<p class="apagado">Sem itens analisados.</p>`}</div>
        </section>
        <section class="bloco"><header><h2>Regras mais frequentes</h2><p class="acao"><button class="btn" id="verOcorr">Ver todas</button></p></header>
          <div class="corpo"><table class="tab"><tbody>${R.ocorrencias.filter((o) => o.severidade !== "info").slice(0, 6).map((o) => `<tr><td><span class="sev ${SEV_LOTE[o.severidade]}">${ROT_SEV[SEV_LOTE[o.severidade]]}</span></td><td>${esc(o.titulo)}</td><td class="dir">${o.documentos} ${o.documentos > 1 ? "notas" : "nota"}</td></tr>`).join("") || `<tr><td class="apagado">Nenhum erro ou alerta.</td></tr>`}</tbody></table></div>
        </section>
      </div>
    </div>`;
  el.querySelectorAll("[data-a]").forEach((b) => b.onclick = () => atencao[+b.dataset.a][3]());
  $("verOcorr").onclick = () => ir("lote", "ocorrencias");
};
const SEV_LOTE = { error: "err", warn: "warn", info: "info" };

// ===================== Cenarios =====================
let filtroCen = "todos";
let cenAtual = null;
RENDER["lote-cenarios"] = (el) => {
  el.innerHTML = `
    <div class="titulo"><h1>Cenarios fiscais</h1><p>Itens com a mesma chave fiscal. Aliquota, reducao, MVA e NCM nao separam cenarios: aparecem como variacao.</p></div>
    <div class="duas cenarios-grade">
      <section class="bloco"><header><h2>Mapa do lote</h2><p>barra = participacao no valor</p></header>
        <div class="filtros" id="filtrosCen" style="padding:0 18px 10px"></div><div id="mapaCen" style="padding:0 10px 12px"></div></section>
      <section class="bloco"><div class="corpo ficha" id="fichaCen" style="padding-top:16px"></div></section>
    </div>`;
  renderFiltrosCen();
  abrirCenario(cenAtual || (LOTE.resultado.cenarios[0] && LOTE.resultado.cenarios[0].id));
};
const FILTROS_CEN = [["todos", "Todos"], ["atencao", "Com variacao"], ["st", "Com ST"], ["inter", "Interestaduais"]];
function cenVisiveis() {
  return LOTE.resultado.cenarios.filter((c) => filtroCen === "todos" || (filtroCen === "atencao" && (temVar(c) || temVarBase(c))) || (filtroCen === "st" && temSt(c)) || (filtroCen === "inter" && String(c.chave.cfop).charAt(0) === "6"));
}
function renderFiltrosCen() {
  $("filtrosCen").innerHTML = FILTROS_CEN.map(([k, r]) => `<button data-f="${k}" aria-pressed="${filtroCen === k}">${r}</button>`).join("");
  $("filtrosCen").querySelectorAll("button").forEach((b) => b.onclick = () => { filtroCen = b.dataset.f; renderFiltrosCen(); renderMapaCen(); });
}
function renderMapaCen() {
  const todos = LOTE.resultado.cenarios;
  const max = Math.max(1, ...todos.map(valorCen));
  const vis = cenVisiveis();
  const grupos = [...new Set(vis.map(grupoDe))];
  $("mapaCen").innerHTML = grupos.map((g) => `<div class="grupo-cen"><h3>${g}</h3>${vis.filter((c) => grupoDe(c) === g).map((c) => `
    <button class="cen" data-id="${c.id}" aria-pressed="${c.id === cenAtual}">
      <span class="id">${c.id}</span>
      <span class="rot">${c.conferenciaSt && c.conferenciaSt.divergent ? '<i class="me"></i>' : ""}${temVar(c) || temVarBase(c) ? '<i class="mv"></i>' : ""}CFOP <code>${esc(c.chave.cfop || "-")}</code>${c.chave.cstIcms ? ` CST <code>${esc(c.chave.cstIcms)}</code>` : ""} ${esc(c.chave.ufOrigem || "")}${c.chave.ufDestino ? ` → ${esc(c.chave.ufDestino)}` : ""}${c.chave.cBenef ? ` <code>${esc(c.chave.cBenef)}</code>` : ""}${c.chave.indFinal === "1" ? " · consumidor final" : ""}</span>
      <span class="val">${brl0(valorCen(c))}<small>${c.documentos} ${c.documentos > 1 ? "notas" : "nota"}</small></span>
      <span class="barra"><i style="width:${Math.max(valorCen(c) / max * 100, 1.5)}%"></i></span>
    </button>`).join("")}</div>`).join("") || `<div class="vazio">Nenhum cenario neste filtro.</div>`;
  $("mapaCen").querySelectorAll(".cen").forEach((b) => b.onclick = () => {
    abrirCenario(b.dataset.id);
    if (window.matchMedia("(max-width: 1100px)").matches) $("fichaCen").scrollIntoView({ behavior: "smooth", block: "start" });
  });
}
function abrirCenario(id) {
  cenAtual = id;
  if (!$("mapaCen") || !LOTE) return;
  renderMapaCen();
  const c = LOTE.resultado.cenarios.find((x) => x.id === id);
  if (!c) { $("fichaCen").innerHTML = `<div class="vazio">Nenhum cenario no lote.</div>`; return; }
  const ROT = Object.fromEntries(BatchAnalyzer.SCENARIO_FIELDS.map((f) => [f.key, f.label]));
  const chave = Object.entries(c.chave).filter(([, v]) => v !== "" && v !== null && v !== undefined);
  const bases = BatchAnalyzer.BASE_TAXES.filter((t) => c.bases && c.bases[t]);
  const maxN = Math.max(1, ...c.ncms.map((n) => n.itens));
  const total = LOTE.resultado.resumo.valorTotal || 1;
  const s = c.somas;
  const st = Object.entries(c.conferenciaSt || {});
  const ROT_CONF = { success: "confere", hypothesis: "MVA inferida", rounding: "arredondamento", divergent: "diverge", "unidentified-base": "base nao identificada", "not-checked": "nao conferido" };
  $("fichaCen").innerHTML = `
    <div class="tit"><span class="idf">${c.id}</span><span class="grande">${grupoDe(c)} · CFOP ${esc(c.chave.cfop || "-")}</span></div>
    <p class="apagado" style="margin:6px 0 0">${c.documentos} ${c.documentos > 1 ? "notas" : "nota"} e ${c.itens} itens com a mesma chave fiscal${temVar(c) ? " · aliquota ou reducao variando" : ""}${temVarBase(c) ? " · composicao de base variando" : ""}</p>
    <div class="chaveg">${chave.map(([k, v]) => `<div><small>${esc(ROT[k] || k)}</small><b>${esc(v)}</b></div>`).join("")}</div>
    <div class="numeros"><div><small>Valor dos itens</small><b>${brl(s.vProd)}</b></div><div><small>ICMS</small><b>${brl(s.icms)}</b></div>${s.st ? `<div><small>ICMS ST</small><b>${brl(s.st)}</b></div>` : ""}${s.ipi ? `<div><small>IPI</small><b>${brl(s.ipi)}</b></div>` : ""}${s.ibs || s.cbs ? `<div><small>IBS + CBS</small><b>${brl((s.ibs || 0) + (s.cbs || 0))}</b></div>` : ""}<div><small>Participacao no lote</small><b>${(valorCen(c) / total * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%</b></div></div>
    <h4>Como a base foi montada nas notas <span>evidencia, nao regra</span></h4>
    ${bases.length ? `<div class="base">${bases.map((t) => `<span class="trib">${t}</span><div class="pecas">${pecasBase(Adaptador.pecasDeBase(c.bases[t]))}</div>`).join("")}</div>${LEGENDA_PECAS}` : `<p class="apagado" style="margin:0">Sem base de ICMS, IPI, PIS ou COFINS a reproduzir neste cenario.</p>`}
    <h4>O que variou dentro do cenario</h4>
    <div class="obs">
      <div class="caixa"><small>Aliquotas de ICMS observadas</small><div class="aliq">${c.aliquotasIcms.map((a) => `<span class="${c.aliquotasIcms.length > 1 ? "var" : ""}">${pct1(a)}</span>`).join("") || "<span>-</span>"}${c.reducoesIcms.map((r) => `<span class="${c.reducoesIcms.length > 1 ? "var" : ""}">red. ${pct1(r)}</span>`).join("")}</div>
        ${c.aliquotasSt.length || c.mvas.length ? `<small style="margin-top:8px">ST</small><div class="aliq">${c.aliquotasSt.map((a) => `<span>${pct1(a)}</span>`).join("")}${c.mvas.map((m) => `<span>MVA ${pct1(m)}</span>`).join("")}</div>` : ""}
        ${st.length ? `<small style="margin-top:8px">Conferencia da ST</small><div>${st.map(([k, n]) => `${n} ${ROT_CONF[k] || k}`).join(" · ")}</div>` : ""}</div>
      <div class="caixa"><small>NCMs mais frequentes (itens)</small>${c.ncms.slice(0, 8).map((n) => `<div class="ncm"><code>${esc(n.ncm || "-")}</code><i style="width:${n.itens / maxN * 100}%"></i><span>${n.itens}</span></div>`).join("")}${c.ncmsDistintos > 8 ? `<small>+ ${c.ncmsDistintos - 8} NCMs</small>` : ""}</div>
    </div>
    <h4>Notas de exemplo <span>abrem a analise da nota</span></h4>
    <div class="chips">${c.exemplosRef.map((ref) => { const d = docPorId(ref.documento); return d ? `<button class="chip" data-doc="${d.id}" title="${esc(d.file)}">${esc(rotDoc(d))}</button>` : ""; }).join("")}</div>`;
  $("fichaCen").querySelectorAll("[data-doc]").forEach((b) => b.onclick = () => abrirDocDoLote(+b.dataset.doc));
}

// ===================== Ocorrencias do lote =====================
let filtroOcLote = null;
RENDER["lote-ocorrencias"] = (el) => {
  el.innerHTML = `
    <div class="titulo"><h1>Ocorrencias por regra</h1><p>Cada regra uma vez, com quantas notas afeta e as notas de exemplo.</p></div>
    <section class="bloco"><div class="ferramentas" style="padding-top:14px"><div class="filtros" id="filtroOc"></div></div>
      <div class="rolavel" style="padding:0 8px 8px"><table class="tab" id="tabOc"></table></div></section>`;
  renderOcLote();
};
function renderOcLote() {
  $("filtroOc").innerHTML = [[null, "Todas"], ["error", "Erros"], ["warn", "Alertas"], ["info", "Informativas"]].map(([k, r]) => `<button data-f="${k}" aria-pressed="${filtroOcLote === k}">${r}</button>`).join("");
  $("filtroOc").querySelectorAll("button").forEach((b) => b.onclick = () => { filtroOcLote = b.dataset.f === "null" ? null : b.dataset.f; renderOcLote(); });
  const lista = LOTE.resultado.ocorrencias.filter((o) => !filtroOcLote || o.severidade === filtroOcLote);
  $("tabOc").innerHTML = `<thead><tr><th>Severidade</th><th>Regra</th><th>Descricao</th><th class="dir">Notas</th><th class="dir">Ocorrencias</th><th>O que fazer</th><th>Exemplos</th></tr></thead>
    <tbody>${lista.map((o) => { const s = SEV_LOTE[o.severidade]; return `<tr><td><span class="sev ${s}">${ROT_SEV[s]}</span></td><td><code>${esc(o.ruleId)}</code></td><td>${esc(o.titulo)}</td><td class="dir">${o.documentos}</td><td class="dir">${o.ocorrencias}</td><td class="apagado pequeno">${esc(Adaptador.acaoPara(o.ruleId))}</td><td>${o.exemplosRef.slice(0, 3).map((ref) => { const d = docPorId(ref.documento); return d ? `<button class="chip" data-doc="${d.id}" title="${esc(d.file)}">${esc(rotDoc(d))}${ref.item ? ` · item ${ref.item}` : ""}</button>` : ""; }).join(" ") || "-"}</td></tr>`; }).join("") || `<tr><td colspan="7" class="vazio">Nenhuma ocorrencia com esse filtro.</td></tr>`}</tbody>`;
  $("tabOc").querySelectorAll("[data-doc]").forEach((b) => b.onclick = () => abrirDocDoLote(+b.dataset.doc));
}

// ===================== Documentos =====================
let filtroDoc = "todos";
RENDER["lote-documentos"] = (el) => {
  const r = LOTE.resultado.resumo;
  el.innerHTML = `
    <div class="titulo"><h1>Documentos</h1><p>${r.analisados} notas analisadas, ${r.falhas} ${r.falhas === 1 ? "falha" : "falhas"} e ${r.duplicatas} ${r.duplicatas === 1 ? "duplicata ignorada" : "duplicatas ignoradas"} na soma. Clique numa nota para abrir a analise.</p></div>
    <section class="bloco"><div class="ferramentas" style="padding-top:14px"><div class="filtros" id="filtroDoc"></div><input class="busca-local" id="buscaDoc" placeholder="Numero, arquivo, participante ou UF" style="margin-left:auto" /></div>
      <div class="rolavel" style="padding:0 8px 8px"><table class="tab" id="tabDoc"></table></div>
      <p class="apagado pequeno" id="docLimite" style="margin:0 18px 16px"></p></section>`;
  $("buscaDoc").oninput = renderDocs;
  renderDocs();
};
function linhasDocs() {
  const R = LOTE.resultado;
  return [...R.documentos, ...R.duplicatas.map((d) => ({ status: "duplicata", file: d.file, motivo: `Mesma chave de ${d.primeiroArquivo}` }))];
}
function renderDocs() {
  $("filtroDoc").innerHTML = [["todos", "Todos"], ["pendencia", "Com pendencia"], ["falha", "Falhas"], ["duplicata", "Duplicatas"]].map(([k, r]) => `<button data-f="${k}" aria-pressed="${filtroDoc === k}">${r}</button>`).join("");
  $("filtroDoc").querySelectorAll("button").forEach((b) => b.onclick = () => { filtroDoc = b.dataset.f; renderDocs(); });
  const q = $("buscaDoc").value.trim().toLowerCase();
  const todos = linhasDocs().filter((d) => (filtroDoc === "todos" || (filtroDoc === "pendencia" && d.status === "ok" && (d.errors || d.warnings)) || d.status === filtroDoc)
    && (!q || [d.number, d.file, d.issuer && d.issuer.name, d.recipient && d.recipient.name, d.recipient && d.recipient.uf].join(" ").toLowerCase().includes(q)));
  const LIMITE = 500;
  const lista = todos.slice(0, LIMITE);
  $("docLimite").textContent = todos.length > LIMITE ? `Mostrando ${LIMITE} de ${todos.length}. Use a busca para achar uma nota, ou exporte o CSV de documentos.` : "";
  $("tabDoc").innerHTML = `<thead><tr><th>Situacao</th><th>Nota</th><th>Emissao</th><th>Destino</th><th class="dir">Itens</th><th class="dir">Valor</th><th>Pendencias</th><th>Arquivo</th></tr></thead>
    <tbody>${lista.map((d) => `<tr class="${d.status === "ok" ? "clicavel" : ""}" ${d.status === "ok" ? `data-doc="${d.id}"` : ""}><td>${d.status === "ok" ? `<span class="sev ok">Analisada</span>` : d.status === "falha" ? `<span class="sev err">Falha</span>` : `<span class="sev info">Duplicata</span>`}</td>
      <td>${d.status === "ok" ? esc(rotDoc(d)) : "-"}</td><td>${d.issuedAt ? esc(dataBr(d.issuedAt).slice(0, 10)) : "-"}</td><td>${d.recipient && d.recipient.uf ? `<span class="uf">${esc(d.recipient.uf)}</span>` : "-"}</td><td class="dir">${d.itemCount || "-"}</td><td class="dir">${d.vNF ? brl(d.vNF) : "-"}</td>
      <td>${d.status !== "ok" ? `<span class="apagado">${esc(d.motivo)}</span>` : `${d.errors ? `<span class="sev err">${d.errors} erro${d.errors > 1 ? "s" : ""}</span> ` : ""}${d.warnings ? `<span class="sev warn">${d.warnings} alerta${d.warnings > 1 ? "s" : ""}</span>` : ""}${!d.errors && !d.warnings ? `<span class="apagado">-</span>` : ""}`}</td>
      <td class="arquivo-cel" title="${esc(d.file)}">${esc(d.file)}</td></tr>`).join("") || `<tr><td colspan="8" class="vazio">Nenhum documento com esse filtro.</td></tr>`}</tbody>`;
  $("tabDoc").querySelectorAll("tr[data-doc]").forEach((tr) => tr.onclick = () => abrirDocDoLote(+tr.dataset.doc));
}

// ===================== Exportar =====================
let anonimizarLote = true;
RENDER["lote-exportar"] = (el) => {
  el.innerHTML = `
    <div class="titulo"><h1>Exportar</h1><p>Para planilha, para a IA de analise fiscal ou para guardar junto do projeto.</p></div>
    <div class="exportar">
      <section class="bloco destaque"><h2>Relatorio .md para IA</h2>
        <p>Dados do lote, dicionario dos campos, sinais calculados e JSON estruturado (formato ${BatchAnalyzer.REPORT_FORMAT_VERSION}). Envie para a IA junto com a skill de analise.</p>
        <label><input type="checkbox" id="anonLote" ${anonimizarLote ? "checked" : ""} /> Anonimizar nomes, CNPJ/CPF e arquivos</label>
        <div class="linha-botoes" style="margin-top:auto"><button class="btn forte" id="expMd">Baixar relatorio .md</button><button class="btn vazado" id="expMdCopiar">Copiar</button><a class="btn vazado" href="${SKILL_URL}" target="_blank" rel="noopener">Abrir a skill de analise</a></div>
      </section>
      <section class="bloco"><h2>Cenarios (CSV)</h2><p>Uma linha por cenario, com chave, valores, aliquotas, evidencia de base e variacao. Abre direto no Excel.</p><button class="btn" id="expCen">Exportar cenarios</button></section>
      <section class="bloco"><h2>Ocorrencias (CSV)</h2><p>Uma linha por regra, com notas afetadas e exemplos.</p><button class="btn" id="expOc">Exportar ocorrencias</button></section>
      <section class="bloco"><h2>Documentos (CSV)</h2><p>Todas as notas do lote, com falhas e duplicatas marcadas.</p><button class="btn" id="expDoc">Exportar documentos</button></section>
      <section class="bloco"><h2>Pelo terminal</h2><p>Mesma saida, para pastas grandes: <code>node scripts/lote.js &lt;pasta&gt;</code></p></section>
    </div>`;
  const R = LOTE.resultado;
  const csv = "text/csv;charset=utf-8";
  $("anonLote").onchange = (e) => { anonimizarLote = e.target.checked; };
  $("expMd").onclick = () => { baixar(nomeArquivoMd("relatorio-lote"), BatchAnalyzer.batchMarkdown(R, { anonimizar: anonimizarLote }), "text/markdown;charset=utf-8"); avisar("Relatorio baixado."); };
  $("expMdCopiar").onclick = () => copiar(BatchAnalyzer.batchMarkdown(R, { anonimizar: anonimizarLote }), "Relatorio copiado.");
  $("expCen").onclick = () => baixar("cenarios-fiscais.csv", BatchAnalyzer.scenariosCsv(R), csv);
  $("expOc").onclick = () => baixar("ocorrencias-por-regra.csv", BatchAnalyzer.occurrencesCsv(R), csv);
  $("expDoc").onclick = () => baixar("documentos-do-lote.csv", BatchAnalyzer.documentsCsv(R), csv);
};
