// ===================== Dados do lote (ficticios, formato do batch-analyzer) =====================
const LOTE = { nome: "Cliente Exemplo · nov/2026", notas: 240, itens: 1912, valor: 1843920.55, falhas: 2, duplicatas: 3, periodo: "01/11/2026 a 30/11/2026", emitentes: 1 };
const B = (inc = [], exc = [], mix = [], nob = []) => ({ inc, exc, mix, nob });
const CEN = [
  { id: "C001", grupo: "Venda interna", cfop: "5101", cst: "00", origem: "0", uf: "SP → SP", crt: "3", idDest: "1", indIEDest: "1", indFinal: "0", cBenef: "-", ipi: "50", pis: "01", ibs: "000 / 000001",
    notas: 162, itens: 988, valor: 812450.30, icms: 146241.05, aliq: ["18"], var: false,
    bases: { ICMS: B(["Frete", "- Desconto"], ["IPI"], [], ["Seguro"]), IPI: B(["Frete", "- Desconto"], [], [], ["Seguro"]), PIS: B(["Frete", "- Desconto", "- ICMS"], ["IPI"]), COFINS: B(["Frete", "- Desconto", "- ICMS"], ["IPI"]) },
    ncms: [["84137080", 312], ["84219900", 244], ["84833090", 190], ["40169300", 120]], ocorr: [["warn", "ITEM.VPROD_QCOM_VUNCOM", "vProd diverge de qCom x vUnCom", 11]] },
  { id: "C002", grupo: "Venda interna", cfop: "5101", cst: "00", origem: "0", uf: "SP → SP", crt: "3", idDest: "1", indIEDest: "9", indFinal: "1", cBenef: "-", ipi: "50", pis: "01", ibs: "000 / 000001",
    notas: 38, itens: 201, valor: 214330.10, icms: 38579.42, aliq: ["18"], var: false,
    bases: { ICMS: B(["Frete", "- Desconto"], [], [["IPI", 132, 69]], ["Seguro"]), IPI: B(["Frete"], [], [], ["Desconto", "Seguro"]), PIS: B(["Frete", "- ICMS"], ["IPI"]), COFINS: B(["Frete", "- ICMS"], ["IPI"]) },
    ncms: [["84137080", 98], ["84219900", 61], ["40169300", 42]], ocorr: [["warn", "BASE.MISTA", "IPI ora dentro, ora fora da base do ICMS", 22]] },
  { id: "C003", grupo: "Substituicao tributaria", cfop: "5405", cst: "10", origem: "0", uf: "SP → SP", crt: "3", idDest: "1", indIEDest: "1", indFinal: "0", modBCST: "4", cBenef: "SP000000", ipi: "-", pis: "04", ibs: "000 / 000001",
    notas: 44, itens: 310, valor: 286110.75, icms: 51499.93, aliq: ["18"], var: false, st: "MVA 40% inferida em 280 itens",
    bases: { ICMS: B([], [], [], ["Frete", "Desconto", "IPI"]) }, ncms: [["22021000", 210], ["22011000", 100]], ocorr: [["warn", "ST.MVA_INFERIDA", "MVA inferida (hipotese)", 280]] },
  { id: "C004", grupo: "Venda interna", cfop: "5101", cst: "20", origem: "0", uf: "SP → SP", crt: "3", idDest: "1", indIEDest: "1", indFinal: "0", cBenef: "-", ipi: "50", pis: "01", ibs: "000 / 000001",
    notas: 27, itens: 140, valor: 96220.00, icms: 10392.00, aliq: ["18"], red: ["40", "61,11"], var: true,
    bases: { ICMS: B(["Frete"], ["IPI"], [], ["Desconto"]), PIS: B(["Frete", "- ICMS"], ["IPI"]) }, ncms: [["73181500", 88], ["73182200", 52]], ocorr: [["warn", "CBENEF.AUSENTE", "cBenef ausente", 140]] },
  { id: "C005", grupo: "Interestadual", cfop: "6101", cst: "00", origem: "0", uf: "SP → MG", crt: "3", idDest: "2", indIEDest: "1", indFinal: "0", cBenef: "-", ipi: "50", pis: "01", ibs: "000 / 000001",
    notas: 21, itens: 133, valor: 188400.40, icms: 22608.05, aliq: ["12", "4"], var: true,
    bases: { ICMS: B(["Frete", "- Desconto"], ["IPI"]), IPI: B(["Frete", "- Desconto"]), PIS: B(["Frete", "- Desconto", "- ICMS"], ["IPI"]) }, ncms: [["84137080", 70], ["84833090", 63]], ocorr: [] },
  { id: "C006", grupo: "Interestadual", cfop: "6108", cst: "00", origem: "0", uf: "SP → RJ", crt: "3", idDest: "2", indIEDest: "9", indFinal: "1", cBenef: "-", ipi: "50", pis: "01", ibs: "000 / 000001",
    notas: 9, itens: 31, valor: 41290.00, icms: 4954.80, aliq: ["12"], var: false, difal: true,
    bases: { ICMS: B(["Frete", "IPI"], [], [], ["Desconto"]), PIS: B(["Frete", "- ICMS"], ["IPI"]) }, ncms: [["84137080", 31]], ocorr: [["warn", "DIFAL.NAO_CONFERIDO", "DIFAL lido, ainda nao conferido", 31]] },
  { id: "C007", grupo: "Venda interna", cfop: "5102", cst: "40", origem: "0", uf: "SP → SP", crt: "3", idDest: "1", indIEDest: "1", indFinal: "0", cBenef: "SEM CBENEF", ipi: "-", pis: "06", ibs: "400 / 400001",
    notas: 12, itens: 12, valor: 3000.00, icms: 0, aliq: ["0"], var: false, bases: {}, ncms: [["49019900", 12]], ocorr: [["err", "CBENEF.SEM_CBENEF_DESATIVADO", "SEM CBENEF desativado", 12]] },
  { id: "C008", grupo: "Devolucao", cfop: "1202", cst: "00", origem: "0", uf: "SP → SP", crt: "3", idDest: "1", indIEDest: "1", indFinal: "0", cBenef: "-", ipi: "50", pis: "98", ibs: "000 / 000001",
    notas: 6, itens: 18, valor: 9120.00, icms: 1641.60, aliq: ["18"], var: false, bases: { ICMS: B(["Frete"], ["IPI"]) }, ncms: [["84219900", 18]], ocorr: [] },
  { id: "C009", grupo: "Substituicao tributaria", cfop: "5405", cst: "60", origem: "0", uf: "SP → SP", crt: "3", idDest: "1", indIEDest: "1", indFinal: "0", cBenef: "-", ipi: "-", pis: "04", ibs: "000 / 000001",
    notas: 15, itens: 66, valor: 22880.00, icms: 0, aliq: [], var: false, bases: {}, ncms: [["22021000", 66]], ocorr: [] },
  { id: "C010", grupo: "Venda interna", cfop: "5101", cst: "00", origem: "1", uf: "SP → SP", crt: "3", idDest: "1", indIEDest: "1", indFinal: "0", cBenef: "-", ipi: "50", pis: "01", ibs: "200 / 200034",
    notas: 5, itens: 13, valor: 70119.00, icms: 12621.42, aliq: ["18"], var: false, bases: { ICMS: B(["Frete"], ["IPI"]), PIS: B(["Frete", "- ICMS"], ["IPI"]) }, ncms: [["85044090", 13]], ocorr: [["warn", "IBSCBS.CCLASSTRIB_FORMATO", "cClassTrib sem verificacao de existencia", 13]] },
];
const OCORR_LOTE = [
  { sev: "err", ruleId: "CBENEF.SEM_CBENEF_DESATIVADO", titulo: "SEM CBENEF desativado", notas: 12, ocorr: 12, cenarios: ["C007"] },
  { sev: "err", ruleId: "NFE.CHAVE_DV", titulo: "Digito da chave nao confere", notas: 2, ocorr: 2, cenarios: ["C001"] },
  { sev: "warn", ruleId: "ST.MVA_INFERIDA", titulo: "MVA inferida (hipotese)", notas: 44, ocorr: 280, cenarios: ["C003"] },
  { sev: "warn", ruleId: "CBENEF.AUSENTE", titulo: "cBenef ausente", notas: 27, ocorr: 140, cenarios: ["C004"] },
  { sev: "warn", ruleId: "BASE.MISTA", titulo: "Componente misto na base do ICMS", notas: 22, ocorr: 22, cenarios: ["C002"] },
  { sev: "warn", ruleId: "DIFAL.NAO_CONFERIDO", titulo: "DIFAL lido, ainda nao conferido", notas: 9, ocorr: 31, cenarios: ["C006"] },
  { sev: "warn", ruleId: "IBSCBS.CCLASSTRIB_FORMATO", titulo: "cClassTrib sem verificacao de existencia", notas: 5, ocorr: 13, cenarios: ["C010"] },
  { sev: "warn", ruleId: "ITEM.VPROD_QCOM_VUNCOM", titulo: "vProd diverge de qCom x vUnCom", notas: 9, ocorr: 11, cenarios: ["C001"] },
  { sev: "info", ruleId: "TOTAL.ISS_CALCULADO.NAO_CONFERIDO", titulo: "Nao conferido: ISS calculado", notas: 0, ocorr: 0, cenarios: [] },
];
const DOCS = Array.from({ length: 36 }, (_, i) => {
  const n = 1001 + i * 7;
  const status = i === 5 || i === 21 ? "falha" : i === 12 || i === 30 || i === 33 ? "duplicata" : "ok";
  const err = i % 11 === 3 ? 1 : 0;
  const warn = (i * 7) % 5 === 1 ? 2 : (i % 4 === 0 ? 1 : 0);
  return { arquivo: `NFe3526111122233300018155001${String(n).padStart(9, "0")}.xml`, numero: status === "falha" ? "-" : String(n), emissao: `${String(1 + (i % 28)).padStart(2, "0")}/11/2026`, destino: ["SP", "SP", "SP", "MG", "RJ", "SP"][i % 6], valor: status === "falha" ? 0 : 1800 + ((i * 7919) % 42000), itens: status === "falha" ? 0 : 2 + (i % 12), err, warn, status, motivo: status === "falha" ? "XML invalido: tag de fechamento ausente" : status === "duplicata" ? `Mesma chave de NF ${n - 7}` : "" };
});
const temVarBase = (c) => Object.values(c.bases).some((b) => b.mix.length);
const temErro = (c) => c.ocorr.some((o) => o[0] === "err");

// ===================== Visao geral do lote =====================
RENDER["lote-geral"] = (el) => {
  const porGrupo = {};
  CEN.forEach((c) => { porGrupo[c.grupo] = (porGrupo[c.grupo] || 0) + c.valor; });
  const maxG = Math.max(...Object.values(porGrupo));
  const atencao = [
    ...CEN.filter(temErro).map((c) => ["err", `${c.id}: ${c.ocorr[0][2]}`, `${c.notas} notas · ${c.uf}`, c.id]),
    ...CEN.filter(temVarBase).map((c) => ["warn", `${c.id}: base do ICMS mista (IPI)`, "falta um campo na chave ou ha erro de cadastro", c.id]),
    ...CEN.filter((c) => c.var).map((c) => ["warn", `${c.id}: ${c.aliq.length > 1 ? `aliquotas ${c.aliq.join("% e ")}%` : `reducoes ${c.red.join("% e ")}%`} no mesmo cenario`, `CFOP ${c.cfop} · CST ${c.cst}`, c.id]),
    ...CEN.filter((c) => c.st).map((c) => ["warn", `${c.id}: ${c.st}`, "confirmar MVA na legislacao", c.id]),
  ];
  el.innerHTML = `
    <div class="titulo"><h1>Visao geral do lote</h1><p>${LOTE.periodo} · ${LOTE.emitentes} emitente</p></div>
    <div class="kpis">
      <div><small>Notas analisadas</small><b>${LOTE.notas}</b></div><div><small>Itens</small><b>${LOTE.itens.toLocaleString("pt-BR")}</b></div>
      <div><small>Valor total</small><b>${brl0(LOTE.valor)}</b></div><div><small>Cenarios</small><b>${CEN.length}</b></div>
      <div><small>Com variacao</small><b>${CEN.filter((c) => c.var || temVarBase(c)).length}</b></div><div><small>Falhas / duplicatas</small><b>${LOTE.falhas} / ${LOTE.duplicatas}</b></div>
    </div>
    <div class="duas" style="margin-top:20px">
      <section class="bloco"><header><h2>Por onde comecar</h2><p>do mais grave ao que so precisa de confirmacao</p></header>
        <div class="corpo"><ul class="comecar">${atencao.map(([s, t, sub, id]) => `<li><span class="sev ${s}">${ROT_SEV[s]}</span><span><b>${esc(t)}</b><br><span style="color:var(--apagado);font-size:13px">${esc(sub)}</span></span><button class="btn" data-c="${id}">Abrir</button></li>`).join("")}</ul></div>
      </section>
      <div class="pilha">
        <section class="bloco"><header><h2>Valor por tipo de operacao</h2></header>
          <div class="corpo">${Object.entries(porGrupo).sort((a, b) => b[1] - a[1]).map(([g, v]) => `<div class="barra-h"><span>${g}</span><span class="t"><i style="width:${v / maxG * 100}%"></i></span><span>${brl0(v)}</span></div>`).join("")}</div>
        </section>
        <section class="bloco"><header><h2>Regras mais frequentes</h2><p class="acao"><button class="btn" id="verOcorr">Ver todas</button></p></header>
          <div class="corpo"><table class="tab"><tbody>${OCORR_LOTE.filter((o) => o.sev !== "info").slice(0, 5).map((o) => `<tr><td><span class="sev ${o.sev}">${ROT_SEV[o.sev]}</span></td><td>${esc(o.titulo)}</td><td class="dir">${o.notas} notas</td></tr>`).join("")}</tbody></table></div>
        </section>
      </div>
    </div>`;
  el.querySelectorAll("[data-c]").forEach((b) => b.onclick = () => ir("lote", "cenarios", () => abrirCenario(b.dataset.c)));
  $("verOcorr").onclick = () => ir("lote", "ocorrencias");
};

// ===================== Cenarios =====================
let filtroCen = "todos";
let cenAtual = "C002";
RENDER["lote-cenarios"] = (el) => {
  el.innerHTML = `
    <div class="titulo"><h1>Cenarios fiscais</h1><p>Itens com a mesma chave fiscal. Aliquota, reducao, MVA e NCM nao separam cenarios: aparecem como variacao.</p></div>
    <div class="duas cenarios-grade">
      <section class="bloco"><header><h2>Mapa do lote</h2><p>barra = participacao no valor</p></header>
        <div class="filtros" id="filtrosCen" style="padding:0 18px 10px"></div><div id="mapaCen" style="padding:0 10px 12px"></div></section>
      <section class="bloco"><div class="corpo ficha" id="fichaCen" style="padding-top:16px"></div></section>
    </div>`;
  renderFiltrosCen();
  abrirCenario(cenAtual);
};
const FILTROS_CEN = [["todos", "Todos"], ["atencao", "Com variacao ou erro"], ["st", "Com ST"], ["inter", "Interestaduais"]];
function cenVisiveis() {
  return CEN.filter((c) => filtroCen === "todos" || (filtroCen === "atencao" && (c.var || temVarBase(c) || temErro(c))) || (filtroCen === "st" && ["10", "60", "70", "30"].includes(c.cst)) || (filtroCen === "inter" && c.cfop.startsWith("6")));
}
function renderFiltrosCen() {
  $("filtrosCen").innerHTML = FILTROS_CEN.map(([k, r]) => `<button data-f="${k}" aria-pressed="${filtroCen === k}">${r}</button>`).join("");
  $("filtrosCen").querySelectorAll("button").forEach((b) => b.onclick = () => { filtroCen = b.dataset.f; renderFiltrosCen(); renderMapaCen(); });
}
function renderMapaCen() {
  const max = Math.max(...CEN.map((c) => c.valor));
  const vis = cenVisiveis();
  const grupos = [...new Set(vis.map((c) => c.grupo))];
  $("mapaCen").innerHTML = grupos.map((g) => `<div class="grupo-cen"><h3>${g}</h3>${vis.filter((c) => c.grupo === g).map((c) => `
    <button class="cen" data-id="${c.id}" aria-pressed="${c.id === cenAtual}">
      <span class="id">${c.id}</span>
      <span class="rot">${temErro(c) ? '<i class="me"></i>' : ""}${c.var || temVarBase(c) ? '<i class="mv"></i>' : ""}CFOP <code>${c.cfop}</code> CST <code>${c.cst}</code> ${c.uf}${c.cBenef !== "-" ? ` <code>${c.cBenef}</code>` : ""}${c.indFinal === "1" ? " · consumidor final" : ""}</span>
      <span class="val">${brl0(c.valor)}<small>${c.notas} notas</small></span>
      <span class="barra"><i style="width:${Math.max(c.valor / max * 100, 1.5)}%"></i></span>
    </button>`).join("")}</div>`).join("") || `<div class="vazio">Nenhum cenario neste filtro.</div>`;
  $("mapaCen").querySelectorAll(".cen").forEach((b) => b.onclick = () => {
    abrirCenario(b.dataset.id);
    // em tela estreita a ficha fica abaixo do mapa: leva o analista ate ela
    if (window.matchMedia("(max-width: 1100px)").matches) $("fichaCen").scrollIntoView({ behavior: "smooth", block: "start" });
  });
}
function abrirCenario(id) {
  cenAtual = id;
  if (!$("mapaCen")) return;
  renderMapaCen();
  const c = CEN.find((x) => x.id === id);
  const chave = [["CFOP", c.cfop], ["Origem / CST", `${c.origem} / ${c.cst}`], ["UF", c.uf], ["CRT", c.crt], ["idDest", c.idDest], ["indIEDest", c.indIEDest], ["indFinal", c.indFinal], ["cBenef", c.cBenef], ["CST IPI", c.ipi], ["CST PIS/COFINS", c.pis], ["IBS/CBS", c.ibs], ["modBCST", c.modBCST || "-"]];
  const bases = Object.entries(c.bases);
  const maxN = Math.max(...c.ncms.map((n) => n[1]));
  $("fichaCen").innerHTML = `
    <div class="tit"><span class="idf">${c.id}</span><span class="grande">${c.grupo} · CFOP ${c.cfop}</span></div>
    <p style="margin:6px 0 0;color:var(--apagado)">${c.notas} notas e ${c.itens} itens com a mesma chave fiscal${c.var ? " · aliquota ou reducao variando" : ""}${temVarBase(c) ? " · composicao de base variando" : ""}</p>
    <div class="chaveg">${chave.map(([k, v]) => `<div><small>${k}</small><b>${esc(v)}</b></div>`).join("")}</div>
    <div class="numeros"><div><small>Valor dos itens</small><b>${brl(c.valor)}</b></div><div><small>ICMS</small><b>${brl(c.icms)}</b></div><div><small>Participacao no lote</small><b>${(c.valor / LOTE.valor * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%</b></div><div><small>Itens por nota</small><b>${(c.itens / c.notas).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}</b></div></div>
    <h4>Como a base foi montada nas notas <span>evidencia, nao regra</span></h4>
    ${bases.length ? `<div class="base">${bases.map(([t, b]) => `<span class="trib">${t}</span><div class="pecas">${pecasBase(b)}</div>`).join("")}</div>${LEGENDA_PECAS}` : `<p style="color:var(--apagado);margin:0">Sem base de ICMS, IPI, PIS ou COFINS a reproduzir neste cenario.</p>`}
    <h4>O que variou dentro do cenario</h4>
    <div class="obs">
      <div class="caixa"><small>Aliquotas de ICMS observadas</small><div class="aliq">${c.aliq.map((a) => `<span class="${c.aliq.length > 1 ? "var" : ""}">${a}%</span>`).join("") || "<span>-</span>"}${(c.red || []).map((r) => `<span class="var">red. ${r}%</span>`).join("")}</div>${c.st ? `<small style="margin-top:8px">ST</small><div>${c.st}</div>` : ""}${c.difal ? `<small style="margin-top:8px">DIFAL</small><div>Presente em todos os itens</div>` : ""}</div>
      <div class="caixa"><small>NCMs mais frequentes (itens)</small>${c.ncms.map(([n, q]) => `<div class="ncm"><code>${n}</code><i style="width:${q / maxN * 100}%"></i><span>${q}</span></div>`).join("")}</div>
    </div>
    <h4>Ocorrencias neste cenario</h4>
    ${c.ocorr.length ? `<table class="tab"><tbody>${c.ocorr.map(([s, r, t, n]) => `<tr><td><span class="sev ${s}">${ROT_SEV[s]}</span></td><td>${esc(t)} <code>${r}</code></td><td class="dir">${n} itens</td></tr>`).join("")}</tbody></table>` : `<p style="color:var(--apagado);margin:0">Nenhuma ocorrencia.</p>`}
    <h4>Notas de exemplo <span>abrem a analise da nota</span></h4>
    <div class="chips"><button class="chip" data-nota>NF 201/1</button><button class="chip" data-nota>NF 1101/1</button><button class="chip" data-nota>NF 1188/1</button></div>`;
  $("fichaCen").querySelectorAll("[data-nota]").forEach((b) => b.onclick = () => ir("nota", "geral"));
}

// ===================== Ocorrencias do lote =====================
let filtroOcLote = null;
RENDER["lote-ocorrencias"] = (el) => {
  el.innerHTML = `
    <div class="titulo"><h1>Ocorrencias por regra</h1><p>Cada regra uma vez, com quantas notas afeta e em quais cenarios aparece.</p></div>
    <section class="bloco"><div class="ferramentas" style="padding-top:14px"><div class="filtros" id="filtroOc"></div></div>
      <div class="rolavel" style="padding:0 8px 8px"><table class="tab" id="tabOc"></table></div></section>`;
  renderOcLote();
};
function renderOcLote() {
  $("filtroOc").innerHTML = [[null, "Todas"], ["err", "Erros"], ["warn", "Alertas"], ["info", "Informativas"]].map(([k, r]) => `<button data-f="${k}" aria-pressed="${filtroOcLote === k}">${r}</button>`).join("");
  $("filtroOc").querySelectorAll("button").forEach((b) => b.onclick = () => { filtroOcLote = b.dataset.f === "null" ? null : b.dataset.f; renderOcLote(); });
  const lista = OCORR_LOTE.filter((o) => !filtroOcLote || o.sev === filtroOcLote);
  $("tabOc").innerHTML = `<thead><tr><th>Severidade</th><th>Regra</th><th>Descricao</th><th class="dir">Notas</th><th class="dir">Ocorrencias</th><th>Cenarios</th></tr></thead>
    <tbody>${lista.map((o) => `<tr><td><span class="sev ${o.sev}">${ROT_SEV[o.sev]}</span></td><td><code>${o.ruleId}</code></td><td>${esc(o.titulo)}</td><td class="dir">${o.notas}</td><td class="dir">${o.ocorr}</td><td>${o.cenarios.map((c) => `<button class="chip" data-c="${c}">${c}</button>`).join(" ") || "-"}</td></tr>`).join("")}</tbody>`;
  $("tabOc").querySelectorAll("[data-c]").forEach((b) => b.onclick = () => ir("lote", "cenarios", () => abrirCenario(b.dataset.c)));
}

// ===================== Documentos =====================
let filtroDoc = "todos";
RENDER["lote-documentos"] = (el) => {
  el.innerHTML = `
    <div class="titulo"><h1>Documentos</h1><p>${LOTE.notas} notas analisadas, ${LOTE.falhas} falhas e ${LOTE.duplicatas} duplicatas ignoradas na soma.</p></div>
    <section class="bloco"><div class="ferramentas" style="padding-top:14px"><div class="filtros" id="filtroDoc"></div><input class="busca-local" id="buscaDoc" placeholder="Numero, arquivo ou UF" style="margin-left:auto" /></div>
      <div class="rolavel" style="padding:0 8px 8px"><table class="tab" id="tabDoc"></table></div>
      <p style="margin:0 18px 16px;color:var(--apagado);font-size:13px">Mostrando uma amostra de 36 documentos neste prototipo.</p></section>`;
  $("buscaDoc").oninput = renderDocs;
  renderDocs();
};
function renderDocs() {
  $("filtroDoc").innerHTML = [["todos", "Todos"], ["pendencia", "Com pendencia"], ["falha", "Falhas"], ["duplicata", "Duplicatas"]].map(([k, r]) => `<button data-f="${k}" aria-pressed="${filtroDoc === k}">${r}</button>`).join("");
  $("filtroDoc").querySelectorAll("button").forEach((b) => b.onclick = () => { filtroDoc = b.dataset.f; renderDocs(); });
  const q = $("buscaDoc").value.trim().toLowerCase();
  const lista = DOCS.filter((d) => (filtroDoc === "todos" || (filtroDoc === "pendencia" && d.status === "ok" && (d.err || d.warn)) || d.status === filtroDoc) && (!q || [d.numero, d.arquivo, d.destino].join(" ").toLowerCase().includes(q)));
  $("tabDoc").innerHTML = `<thead><tr><th>Situacao</th><th>Nota</th><th>Emissao</th><th>Destino</th><th class="dir">Itens</th><th class="dir">Valor</th><th>Pendencias</th><th>Arquivo</th></tr></thead>
    <tbody>${lista.map((d) => `<tr class="clicavel" data-ok="${d.status === "ok"}"><td>${d.status === "ok" ? `<span class="sev ok">Analisada</span>` : d.status === "falha" ? `<span class="sev err">Falha</span>` : `<span class="sev info">Duplicata</span>`}</td>
      <td>${d.numero === "-" ? "-" : `NF ${d.numero}/1`}</td><td>${d.emissao}</td><td><span class="uf">${d.destino}</span></td><td class="dir">${d.itens || "-"}</td><td class="dir">${d.valor ? brl(d.valor) : "-"}</td>
      <td>${d.status !== "ok" ? `<span style="color:var(--apagado)">${esc(d.motivo)}</span>` : `${d.err ? `<span class="sev err">${d.err} erro</span> ` : ""}${d.warn ? `<span class="sev warn">${d.warn} alerta</span>` : ""}${!d.err && !d.warn ? `<span style="color:var(--apagado)">-</span>` : ""}`}</td>
      <td style="color:var(--apagado);font-size:12.5px;max-width:240px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(d.arquivo)}</td></tr>`).join("") || `<tr><td colspan="8" class="vazio">Nenhum documento com esse filtro.</td></tr>`}</tbody>`;
  $("tabDoc").querySelectorAll("tr[data-ok='true']").forEach((tr) => tr.onclick = () => ir("nota", "geral"));
}

// ===================== Exportar =====================
RENDER["lote-exportar"] = (el) => {
  el.innerHTML = `
    <div class="titulo"><h1>Exportar</h1><p>Para planilha, para a IA de analise fiscal ou para guardar junto do projeto.</p></div>
    <div class="exportar">
      <section class="bloco destaque"><h2>Relatorio .md para IA</h2>
        <p>Dados do lote, dicionario dos campos, sinais calculados e JSON estruturado (formato 2). Envie para a IA junto com a skill de analise.</p>
        <label><input type="checkbox" checked /> Anonimizar nomes, CNPJ/CPF e arquivos</label>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:auto"><button class="btn forte">Gerar relatorio .md</button><button class="btn" style="background:transparent;color:#fff;border-color:#6b5545">Baixar skill de analise (v1.1.0)</button></div>
      </section>
      <section class="bloco"><h2>Cenarios (CSV)</h2><p>Uma linha por cenario, com chave, valores, aliquotas, evidencia de base e variacao. Abre direto no Excel.</p><button class="btn">Exportar cenarios</button></section>
      <section class="bloco"><h2>Ocorrencias (CSV)</h2><p>Uma linha por regra, com notas afetadas e exemplos.</p><button class="btn">Exportar ocorrencias</button></section>
      <section class="bloco"><h2>Documentos (CSV)</h2><p>Todas as notas do lote, com falhas e duplicatas marcadas.</p><button class="btn">Exportar documentos</button></section>
      <section class="bloco"><h2>Pelo terminal</h2><p>Mesma saida, para pastas grandes: <code>node scripts/lote.js &lt;pasta&gt;</code></p></section>
    </div>`;
};
