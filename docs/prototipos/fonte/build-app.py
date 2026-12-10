"""Monta docs/prototipos/conceito-3-completo.html a partir das partes desta pasta.

Uso (na raiz do repositorio):  python docs/prototipos/fonte/build-app.py
"""
from pathlib import Path

base = Path(__file__).resolve().parent
html = (base / "app.html").read_text(encoding="utf-8")
css = (base / "app.css").read_text(encoding="utf-8")
dados = (base / "_dados-nota.js").read_text(encoding="utf-8")
# as abas trocam estes dados em tempo de execucao
for nome in ["NOTA", "ITENS", "OCORRENCIAS", "XML_TRECHO"]:
    dados = dados.replace(f"const {nome} =", f"let {nome} =")
js = "\n".join((base / f).read_text(encoding="utf-8") for f in ["core.js", "lote.js", "nota.js", "abas.js"]) + """
// ===================== Inicio =====================
const inicial = (location.hash || "#nota-geral").slice(1).split("-");
ir(inicial[0] === "lote" ? "lote" : "nota", inicial[1] || "geral");
// o endereco (#nota-xml, #lote-cenarios...) funciona como link direto para a tela
window.addEventListener("hashchange", () => {
  const [modo, tela] = location.hash.slice(1).split("-");
  if (MENU[modo] && MENU[modo].some((m) => m.t === tela) && (modo !== ESTADO.modo || tela !== ESTADO.tela)) ir(modo, tela);
});
"""
logo = "data:image/png;base64," + (base / "logo.b64").read_text().strip()
out = html.replace("/*LOGO*/", logo).replace("/*CSS*/", css).replace("/*DADOS*/", dados).replace("/*JS*/", js)
destino = base.parent / "conceito-3-completo.html"
destino.write_text(out, encoding="utf-8")
print(f"{destino} ({len(out)} caracteres)")
