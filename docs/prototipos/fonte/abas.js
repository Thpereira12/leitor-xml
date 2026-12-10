// ===================== Varias notas abertas em abas =====================
// Cada aba guarda o seu proprio conjunto (nota, itens, ocorrencias, trecho XML).
// Trocar de aba troca os dados e redesenha as telas da nota.
const NOTA_LIMPA = () => ({
  nota: {
    numero: "202", serie: "1", modelo: "55", emissao: "26/11/2026 14:10", natureza: "Venda de mercadoria",
    chave: "3526 1111 2223 3300 0181 5500 1000 0002 0210 0000 2020",
    operacao: "Saida", finalidade: "Normal", idDest: "1 · interna", protocolo: "135260000000002",
    emitente: { nome: "Industria Sintetica Ltda", doc: "11.222.333/0001-81", uf: "SP", crt: "3 · Regime normal" },
    destinatario: { nome: "Distribuidora Modelo SA", doc: "77.888.999/0001-10", uf: "SP", ie: "Contribuinte" },
    totais: { vProd: 1850.00, vDesc: 0, vFrete: 60.00, vIPI: 95.50, vST: 0, vICMS: 343.80, vPIS: 25.85, vCOFINS: 119.06, vIBS: 1.91, vCBS: 17.19, vNF: 2005.50 },
    conferencias: [
      { rotulo: "vProd (itens com indTot=1)", status: "ok", informado: 1850.00, calculado: 1850.00 },
      { rotulo: "vNF", status: "ok", informado: 2005.50, calculado: 2005.50 },
      { rotulo: "vIPI", status: "ok", informado: 95.50, calculado: 95.50 },
      { rotulo: "vFrete", status: "ok", informado: 60.00, calculado: 60.00 },
    ],
  },
  itens: [
    { n: 1, cod: "BH-200", desc: "Bomba hidraulica 2cv", ncm: "84137080", cfop: "5101", cst: "00", vProd: 1000.00,
      trib: { ICMS: ["ok", "18%", 185.40], ST: ["na"], IPI: ["ok", "5%", 51.50], PIS: ["ok", "1,65%", 13.94], COFINS: ["ok", "7,6%", 64.20], IBSCBS: ["ok", "000", 10.30], cBenef: ["na"] },
      base: "Mercadoria + Frete (IPI fora)", calc: [["Base ICMS", "1.000,00 + 30,00", "1.030,00"], ["ICMS 18%", "1.030,00 x 18%", "185,40"]] },
    { n: 2, cod: "FT-090", desc: "Filtro de linha industrial", ncm: "84219900", cfop: "5101", cst: "00", vProd: 600.00,
      trib: { ICMS: ["ok", "18%", 111.60], ST: ["na"], IPI: ["ok", "7%", 44.00], PIS: ["ok", "1,65%", 8.40], COFINS: ["ok", "7,6%", 38.67], IBSCBS: ["ok", "000", 6.20], cBenef: ["na"] },
      base: "Mercadoria + Frete (IPI fora)", calc: [["Base ICMS", "600,00 + 20,00", "620,00"], ["ICMS 18%", "620,00 x 18%", "111,60"]] },
    { n: 3, cod: "KT-01", desc: "Kit de vedacao", ncm: "40169300", cfop: "5101", cst: "00", vProd: 250.00,
      trib: { ICMS: ["ok", "18%", 46.80], ST: ["na"], IPI: ["ok", "0%", 0], PIS: ["ok", "1,65%", 3.51], COFINS: ["ok", "7,6%", 16.19], IBSCBS: ["ok", "000", 2.60], cBenef: ["na"] },
      base: "Mercadoria + Frete", calc: [["Base ICMS", "250,00 + 10,00", "260,00"], ["ICMS 18%", "260,00 x 18%", "46,80"]] },
  ],
  ocorr: [
    { ruleId: "SCHEMA.NFE_DETECTADO", sev: "info", titulo: "Schema NF-e 4.00 detectado", item: null, tributo: null, detalhe: "Leitura local de estrutura, chave, totais e grupos tributarios.", acao: "" },
  ],
  xml: {},
});

const ABAS = [
  { id: "a1", nota: NOTA, itens: ITENS, ocorr: OCORRENCIAS, xml: XML_TRECHO, arquivo: "NFe...0002011000002010.xml" },
  { id: "a2", ...NOTA_LIMPA(), arquivo: "NFe...0002021000002020.xml" },
];
let abaAtual = "a1";
let contadorAbas = 2;

function situacaoAba(aba) {
  if (aba.ocorr.some((o) => o.sev === "err")) return "err";
  if (aba.ocorr.some((o) => o.sev === "warn")) return "warn";
  return "ok";
}

function trocarAba(id) {
  const aba = ABAS.find((a) => a.id === id);
  if (!aba) return;
  abaAtual = id;
  NOTA = aba.nota; ITENS = aba.itens; OCORRENCIAS = aba.ocorr; XML_TRECHO = aba.xml;
  filaAtiva = 0; filtroSev = null; selCel = null;
  [...renderizadas].filter((k) => k.startsWith("nota-")).forEach((k) => renderizadas.delete(k));
  ir("nota", ESTADO.modo === "nota" ? ESTADO.tela : "geral");
}

function fecharAba(id) {
  if (ABAS.length === 1) return abrirEntrada();
  const i = ABAS.findIndex((a) => a.id === id);
  ABAS.splice(i, 1);
  if (abaAtual === id) trocarAba(ABAS[Math.max(0, i - 1)].id);
  else renderBarra();
}

function renderAbas() {
  const el = $("abasDocs");
  el.hidden = ESTADO.modo !== "nota";
  if (el.hidden) return;
  el.innerHTML = ABAS.map((a) => `<div class="aba-doc ${a.id === abaAtual ? "atual" : ""}" role="tab" aria-selected="${a.id === abaAtual}">
      <button class="aba-ir" data-id="${a.id}" title="${esc(a.arquivo)}"><span class="bola ${situacaoAba(a)}"></span>NF ${esc(a.nota.numero)}/${esc(a.nota.serie)}<small>${esc(a.nota.destinatario.nome.split(" ")[0])}</small></button>
      <button class="aba-x" data-x="${a.id}" aria-label="Fechar NF ${esc(a.nota.numero)}">×</button>
    </div>`).join("") + `<button class="aba-nova" id="abaNova" title="Abrir outro XML (ou cole com Ctrl+V)">+ Novo XML</button>`;
  el.querySelectorAll(".aba-ir").forEach((b) => b.onclick = () => trocarAba(b.dataset.id));
  el.querySelectorAll(".aba-x").forEach((b) => b.onclick = () => fecharAba(b.dataset.x));
  $("abaNova").onclick = abrirEntrada;
}

// ===================== Entrada do XML: colar ou arquivo =====================
let modoEntrada = "colar";
function abrirEntrada() {
  $("entradaVeu").classList.add("aberta");
  renderEntrada();
  setTimeout(() => $("entradaTexto") && $("entradaTexto").focus(), 30);
}
function fecharEntrada() { $("entradaVeu").classList.remove("aberta"); }
function renderEntrada() {
  $("entradaAbas").querySelectorAll("button").forEach((b) => b.setAttribute("aria-selected", b.dataset.e === modoEntrada));
  $("entradaColar").hidden = modoEntrada !== "colar";
  $("entradaArquivo").hidden = modoEntrada !== "arquivo";
}
$("entradaAbas").querySelectorAll("button").forEach((b) => b.onclick = () => { modoEntrada = b.dataset.e; renderEntrada(); });
$("entradaFechar").onclick = fecharEntrada;
$("entradaVeu").onclick = (e) => { if (e.target.id === "entradaVeu") fecharEntrada(); };
$("entradaTexto").oninput = () => {
  const t = $("entradaTexto").value.trim();
  const ok = /^<\?xml|^</.test(t) && /<(NFe|nfeProc|Nfse|NFSe|CompNfse|DPS)\b/.test(t);
  $("entradaInfo").textContent = !t ? "Cole o XML completo da NF-e ou NFS-e." : ok ? `XML reconhecido · ${t.length.toLocaleString("pt-BR")} caracteres` : "Isso nao parece um XML de NF-e ou NFS-e.";
  $("entradaInfo").className = !t ? "" : ok ? "ok" : "erro";
  $("entradaAnalisar").disabled = !ok;
};
$("entradaAnalisar").onclick = () => { abrirXml($("entradaTexto").value, "colado.xml"); };
$("entradaTexto").onkeydown = (e) => { if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && !$("entradaAnalisar").disabled) $("entradaAnalisar").click(); };
$("entradaArquivoInput").onchange = async (e) => { for (const f of e.target.files) abrirXml(await f.text(), f.name); e.target.value = ""; };

// No prototipo: le o cabecalho do XML colado (numero, serie, partes, total) e
// usa itens ilustrativos. Na ferramenta real, quem analisa e o xml-analyzer.js.
function abrirXml(texto, arquivo) {
  const doc = new DOMParser().parseFromString(texto, "application/xml");
  const pega = (tag, raiz) => { const n = (raiz || doc).getElementsByTagNameNS("*", tag)[0] || (raiz || doc).getElementsByTagName(tag)[0]; return n ? n.textContent.trim() : ""; };
  const emit = doc.getElementsByTagNameNS("*", "emit")[0];
  const dest = doc.getElementsByTagNameNS("*", "dest")[0];
  const base = NOTA_LIMPA();
  const numero = pega("nNF") || pega("Numero") || pega("nNFSe") || String(300 + contadorAbas);
  base.nota.numero = numero;
  base.nota.serie = pega("serie") || "1";
  if (emit && pega("xNome", emit)) base.nota.emitente.nome = pega("xNome", emit);
  if (dest && pega("xNome", dest)) base.nota.destinatario.nome = pega("xNome", dest);
  const vnf = parseFloat(pega("vNF"));
  if (vnf) base.nota.totais.vNF = vnf;
  const dh = pega("dhEmi");
  if (dh) base.nota.emissao = `${dh.slice(8, 10)}/${dh.slice(5, 7)}/${dh.slice(0, 4)} ${dh.slice(11, 16)}`;
  base.ocorr.push({ ruleId: "PROTOTIPO.ITENS_ILUSTRATIVOS", sev: "info", titulo: "Itens ilustrativos neste prototipo", item: null, tributo: null, detalhe: "O cabecalho veio do XML colado; os itens sao de exemplo. Na ferramenta real, toda a analise vem do XML.", acao: "" });
  contadorAbas += 1;
  const id = `a${contadorAbas}`;
  ABAS.push({ id, ...base, arquivo });
  fecharEntrada();
  $("entradaTexto").value = "";
  $("entradaTexto").oninput();
  trocarAba(id);
}

// Ctrl+V com um XML em qualquer lugar abre como nova aba
document.addEventListener("paste", (e) => {
  if (["INPUT", "TEXTAREA"].includes(e.target.tagName)) return;
  const t = (e.clipboardData || window.clipboardData).getData("text");
  if (t && /<(NFe|nfeProc|Nfse|NFSe|CompNfse|DPS)\b/.test(t)) { e.preventDefault(); abrirXml(t, "colado.xml"); }
});

// ===================== Botao para fechar/abrir o menu =====================
function alternarMenu() {
  const recolher = !document.body.classList.contains("recolhido");
  fixado = recolher; // recolhido a mao fica recolhido ate abrir de novo
  $("alfinete").setAttribute("aria-pressed", "false");
  mudarMenu(recolher);
  document.body.classList.remove("espiar");
  $("botaoMenu").setAttribute("aria-expanded", String(!recolher));
  $("fecharMenu").setAttribute("aria-expanded", String(!recolher));
}
$("botaoMenu").onclick = alternarMenu;
$("fecharMenu").onclick = alternarMenu;
