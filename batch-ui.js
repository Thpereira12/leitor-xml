/*
 * Tela "Lote" do Leitor XML. Le varios arquivos (ou uma pasta), processa em
 * fatias para nao travar a pagina e mostra cenarios, ocorrencias e falhas.
 * Toda a analise acontece no navegador; nenhum arquivo e enviado.
 */
(function () {
  const { escapeHtml, formatMoney } = window.XmlAnalyzer;
  const { createBatch, SCENARIO_FIELDS, scenariosCsv, occurrencesCsv, documentsCsv, batchMarkdown, baseLabel, BASE_TAXES } = window.BatchAnalyzer;

  const CHUNK_SIZE = 10;
  const el = (id) => document.getElementById(id);
  const fields = {
    files: el("batchFiles"),
    folder: el("batchFolder"),
    clear: el("batchClearBtn"),
    status: el("batchStatus"),
    progress: el("batchProgress"),
    kpis: el("batchKpis"),
    scenarioSummary: el("batchScenarioSummary"),
    scenarios: el("batchScenarios"),
    occurrences: el("batchOccurrences"),
    failures: el("batchFailures"),
    exportScenarios: el("batchExportScenarios"),
    exportOccurrences: el("batchExportOccurrences"),
    exportDocuments: el("batchExportDocuments"),
    exportMarkdown: el("batchExportMarkdown"),
    anonymize: el("batchAnonymize"),
  };
  if (!fields.files) return;

  let current = null;
  let runId = 0;

  fields.files.addEventListener("change", (event) => run(event.target.files));
  fields.folder.addEventListener("change", (event) => run(event.target.files));
  fields.clear.addEventListener("click", reset);
  fields.exportScenarios.addEventListener("click", () => current && download("cenarios-fiscais.csv", scenariosCsv(current)));
  fields.exportOccurrences.addEventListener("click", () => current && download("ocorrencias-por-regra.csv", occurrencesCsv(current)));
  fields.exportDocuments.addEventListener("click", () => current && download("documentos-do-lote.csv", documentsCsv(current)));
  fields.exportMarkdown.addEventListener("click", () => {
    if (!current) return;
    const anonimizar = fields.anonymize.checked;
    const stamp = window.BatchAnalyzer.localIsoString().slice(0, 10);
    download(`relatorio-lote-${stamp}.md`, batchMarkdown(current, { anonimizar }), "text/markdown;charset=utf-8");
  });

  async function run(fileList) {
    const files = Array.from(fileList || []).filter((file) => /\.xml$/i.test(file.name));
    fields.files.value = "";
    fields.folder.value = "";
    if (!files.length) {
      fields.status.textContent = "Nenhum arquivo .xml encontrado na selecao.";
      return;
    }
    const myRun = ++runId;
    const batch = createBatch();
    setExportEnabled(false);
    fields.progress.hidden = false;
    fields.progress.max = files.length;
    fields.progress.value = 0;
    for (let index = 0; index < files.length; index += 1) {
      const file = files[index];
      const name = file.webkitRelativePath || file.name;
      try {
        const text = await readText(file);
        if (myRun !== runId) return;
        batch.add(name, text);
      } catch (error) {
        if (myRun !== runId) return;
        batch.addFailure(name, `Nao foi possivel ler o arquivo: ${error && error.message ? error.message : "erro de leitura"}.`);
      }
      if ((index + 1) % CHUNK_SIZE === 0 || index === files.length - 1) {
        fields.progress.value = index + 1;
        fields.status.textContent = `Analisando ${index + 1} de ${files.length}...`;
        await new Promise((resolve) => setTimeout(resolve, 0));
        if (myRun !== runId) return;
      }
    }
    current = batch.result();
    fields.progress.hidden = true;
    render(current);
    setExportEnabled(true);
  }

  function readText(file) {
    if (typeof file.text === "function") return file.text();
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(reader.error || new Error("erro de leitura"));
      reader.readAsText(file, "utf-8");
    });
  }

  function reset() {
    runId += 1;
    current = null;
    fields.progress.hidden = true;
    fields.status.textContent = "Selecione varios XMLs ou uma pasta";
    fields.kpis.innerHTML = "";
    fields.scenarioSummary.textContent = "-";
    fields.scenarios.innerHTML = "";
    fields.occurrences.innerHTML = "";
    fields.failures.innerHTML = "";
    setExportEnabled(false);
  }

  function setExportEnabled(enabled) {
    [fields.exportScenarios, fields.exportOccurrences, fields.exportDocuments, fields.exportMarkdown].forEach((button) => { button.disabled = !enabled; });
  }

  function metric(label, value, important) {
    return `<article class="metric ${important ? "important" : ""}"><span>${escapeHtml(label)}</span><strong>${escapeHtml(String(value))}</strong></article>`;
  }

  function render(result) {
    const r = result.resumo;
    fields.status.textContent = `${r.analisados} de ${r.arquivos} arquivo(s) analisado(s)`;
    fields.kpis.innerHTML = [
      metric("Arquivos", r.arquivos),
      metric("Analisados", r.analisados, true),
      metric("Falhas", r.falhas),
      metric("Duplicatas", r.duplicatas),
      metric("Itens", r.itens),
      metric("Cenarios", r.cenarios, true),
      metric("Variacao de aliquota", r.cenariosComVariacao),
      metric("Variacao de base", r.cenariosComVariacaoBase),
      metric("Valor total", formatMoney(r.valorTotal)),
    ].join("");
    renderScenarios(result);
    renderOccurrences(result);
    renderFailures(result);
  }

  function renderScenarios(result) {
    const list = result.cenarios;
    fields.scenarioSummary.textContent = `${list.length} cenario(s)`;
    if (!list.length) {
      fields.scenarios.innerHTML = "";
      return;
    }
    // So mostra as colunas da chave que tem valor em algum cenario.
    const columns = SCENARIO_FIELDS.filter((field) => list.some((entry) => entry.chave[field.key]));
    const rates = (values) => values.length ? escapeHtml(values.map((value) => `${String(value).replace(".", ",")}%`).join(" / ")) : "";
    fields.scenarios.innerHTML = `
      <table>
        <thead><tr><th>Cenario</th>${columns.map((field) => `<th>${escapeHtml(field.label)}</th>`).join("")}<th>Notas</th><th>Itens</th><th>Valor itens</th><th>ICMS</th><th>Aliq. ICMS</th><th>ST</th><th class="batch-base">Base de calculo (evidencia)</th><th>NCMs</th><th>Exemplos</th></tr></thead>
        <tbody>${list.map((entry) => `
          <tr class="${entry.variacao || entry.variacaoBase ? "batch-variation" : ""}" title="${[entry.variacao ? "Mais de uma aliquota ou reducao no mesmo cenario" : "", entry.variacaoBase ? "Componente incluido na base em uns itens e excluido em outros" : ""].filter(Boolean).join(" / ")}">
            <td><strong>${escapeHtml(entry.id)}</strong>${entry.variacao ? '<span class="batch-sub">variacao de aliquota</span>' : ""}${entry.variacaoBase ? '<span class="batch-sub">variacao de base</span>' : ""}</td>
            ${columns.map((field) => `<td>${escapeHtml(entry.chave[field.key] || "")}</td>`).join("")}
            <td class="number">${entry.documentos}</td>
            <td class="number">${entry.itens}</td>
            <td class="money">${formatMoney(entry.somas.vProd)}</td>
            <td class="money">${formatMoney(entry.somas.icms)}</td>
            <td class="number">${rates(entry.aliquotasIcms)}${entry.reducoesIcms.length ? `<span class="batch-sub">red. ${rates(entry.reducoesIcms)}</span>` : ""}</td>
            <td class="money">${entry.somas.st ? formatMoney(entry.somas.st) : ""}${entry.aliquotasSt.length ? `<span class="batch-sub">${rates(entry.aliquotasSt)}${entry.mvas.length ? ` · MVA ${escapeHtml(entry.mvas.join(" / "))}` : ""}</span>` : ""}</td>
            <td class="batch-base">${BASE_TAXES.filter((tax) => entry.bases[tax]).map((tax) => `<span class="batch-sub"><strong>${escapeHtml(tax)}:</strong> ${escapeHtml(baseLabel(entry.bases[tax]))}</span>`).join("")}</td>
            <td>${escapeHtml(entry.ncms.map((ncm) => ncm.ncm).join(", "))}${entry.ncmsDistintos > entry.ncms.length ? `<span class="batch-sub">+${entry.ncmsDistintos - entry.ncms.length} outros</span>` : ""}</td>
            <td>${entry.exemplos.map((example) => `<span class="batch-sub">${escapeHtml(example)}</span>`).join("")}</td>
          </tr>`).join("")}
        </tbody>
      </table>`;
  }

  function renderOccurrences(result) {
    const label = { error: "Erro", warn: "Alerta", info: "Info" };
    if (!result.ocorrencias.length) {
      fields.occurrences.innerHTML = "";
      return;
    }
    fields.occurrences.innerHTML = `
      <table>
        <thead><tr><th>Severidade</th><th>Regra</th><th>Descricao</th><th>Notas afetadas</th><th>Ocorrencias</th><th>Exemplos</th></tr></thead>
        <tbody>${result.ocorrencias.map((entry) => `
          <tr>
            <td><span class="severity ${escapeHtml(entry.severidade)}">${escapeHtml(label[entry.severidade] || entry.severidade)}</span></td>
            <td><code>${escapeHtml(entry.ruleId)}</code></td>
            <td>${escapeHtml(entry.titulo)}</td>
            <td class="number">${entry.documentos}</td>
            <td class="number">${entry.ocorrencias}</td>
            <td>${entry.exemplos.map((example) => `<span class="batch-sub">${escapeHtml(example)}</span>`).join("")}</td>
          </tr>`).join("")}
        </tbody>
      </table>`;
  }

  function renderFailures(result) {
    const failures = result.documentos.filter((doc) => doc.status !== "ok");
    const items = [
      ...failures.map((doc) => ({ severity: "error", title: `Falha: ${doc.file}`, detail: doc.motivo })),
      ...result.duplicatas.map((dup) => ({ severity: "info", title: `Duplicata: ${dup.file}`, detail: `Mesma chave de acesso de ${dup.primeiroArquivo}; contada uma vez so.` })),
    ];
    fields.failures.innerHTML = items.map((item) => `<article class="validation-item"><span class="severity ${item.severity}">${item.severity === "error" ? "Erro" : "Info"}</span><div class="validation-content"><strong>${escapeHtml(item.title)}</strong><p>${escapeHtml(item.detail)}</p></div></article>`).join("");
  }

  function download(filename, content, type) {
    const blob = new Blob([content], { type: type || "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
})();
