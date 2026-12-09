(function () {
  // Funcoes e constantes do nucleo de analise (xml-analyzer.js)
  const {
    baseValidationNotice,
    buildXmlFilename,
    countSeverities,
    detail,
    escapeHtml,
    formatDate,
    formatMoney,
    formatPercentPrecise,
    formatRate,
    formatRateList,
    number,
    round2,
    totalKeys,
    unique,
  } = window.XmlAnalyzer;

  const fields = {
    xmlFile: document.getElementById("xmlFile"),
    appShell: document.getElementById("appShell"),
    sidebarToggle: document.getElementById("sidebarToggle"),
    xmlText: document.getElementById("xmlText"),
    dropZone: document.getElementById("dropZone"),
    analyzeBtn: document.getElementById("analyzeBtn"),
    clearBtn: document.getElementById("clearBtn"),
    status: document.getElementById("status"),
    validationBadge: document.getElementById("validationBadge"),
    heroTitle: document.getElementById("heroTitle"),
    heroSubtitle: document.getElementById("heroSubtitle"),
    heroVNF: document.getElementById("heroVNF"),
    heroItems: document.getElementById("heroItems"),
    heroAlerts: document.getElementById("heroAlerts"),
    nfNumber: document.getElementById("nfNumber"),
    nfSeries: document.getElementById("nfSeries"),
    nfModel: document.getElementById("nfModel"),
    nfDate: document.getElementById("nfDate"),
    nfNature: document.getElementById("nfNature"),
    nfKey: document.getElementById("nfKey"),
    globalSearch: document.getElementById("globalSearch"),
    taxFilter: document.getElementById("taxFilter"),
    issueFilter: document.getElementById("issueFilter"),
    exportReportBtn: document.getElementById("exportReportBtn"),
    overviewAlertCount: document.getElementById("overviewAlertCount"),
    overviewTaxCount: document.getElementById("overviewTaxCount"),
    topAlerts: document.getElementById("topAlerts"),
    highlightTaxes: document.getElementById("highlightTaxes"),
    validationSummary: document.getElementById("validationSummary"),
    validationList: document.getElementById("validationList"),
    totalsStatus: document.getElementById("totalsStatus"),
    totalsGrid: document.getElementById("totalsGrid"),
    totalChecks: document.getElementById("totalChecks"),
    taxSummary: document.getElementById("taxSummary"),
    taxSummaryGrid: document.getElementById("taxSummaryGrid"),
    taxTableWrap: document.getElementById("taxTableWrap"),
    itemsSummary: document.getElementById("itemsSummary"),
    itemsList: document.getElementById("itemsList"),
    stSummary: document.getElementById("stSummary"),
    stList: document.getElementById("stList"),
    importSummary: document.getElementById("importSummary"),
    importList: document.getElementById("importList"),
    issuerDoc: document.getElementById("issuerDoc"),
    issuerDetails: document.getElementById("issuerDetails"),
    recipientDoc: document.getElementById("recipientDoc"),
    recipientDetails: document.getElementById("recipientDetails"),
    formattedXml: document.getElementById("formattedXml"),
    copyFormattedXmlBtn: document.getElementById("copyFormattedXmlBtn"),
    downloadXmlBtn: document.getElementById("downloadXmlBtn"),
    reportText: document.getElementById("reportText"),
    copyReportBtn: document.getElementById("copyReportBtn"),
    ibsCbsRegime: document.getElementById("ibsCbsRegime"),
    ibsCbsRegimeStatus: document.getElementById("ibsCbsRegimeStatus"),
    ibsCbsRegimeHint: document.getElementById("ibsCbsRegimeHint"),
    ibsCbsTotalsGrid: document.getElementById("ibsCbsTotalsGrid"),
    ibsCbsTotalsStatus: document.getElementById("ibsCbsTotalsStatus"),
    ibsCbsChecks: document.getElementById("ibsCbsChecks"),
    ibsCbsSummaryGrid: document.getElementById("ibsCbsSummaryGrid"),
    ibsCbsSummaryStatus: document.getElementById("ibsCbsSummaryStatus"),
    ibsCbsTableWrap: document.getElementById("ibsCbsTableWrap"),
    ibsCbsItems: document.getElementById("ibsCbsItems"),
    ibsCbsItemsStatus: document.getElementById("ibsCbsItemsStatus"),
  };
  const ibsCbsTotalKeys = [
    ["base", "vBCIBSCBS"],
    ["ibsUf", "vIBSUF"],
    ["ibsMun", "vIBSMun"],
    ["ibs", "vIBS"],
    ["cbs", "vCBS"],
    ["is", "vIS"],
    ["dif", "vDif (IBS+CBS)"],
    ["devTrib", "vDevTrib"],
    ["credPres", "vCredPres"],
    ["credPresCondSus", "vCredPresCondSus"],
    ["mono", "Monofasia (IBS+CBS)"],
    ["nfTot", "vNFTot"],
  ];
  const operationPlaceIndicators = {
    0: "Nao se aplica",
    1: "Operacao presencial",
    2: "Nao presencial, pela Internet",
    3: "Nao presencial, teleatendimento",
    4: "NFC-e com entrega a domicilio",
    5: "Presencial, fora do estabelecimento",
    9: "Nao presencial, outros",
  };
  const governmentEntityTypes = {
    1: "Uniao",
    2: "Estado",
    3: "Distrito Federal",
    4: "Municipio",
    5: "Consorcio publico",
    6: "Comite Gestor do IBS",
  };

  let currentAnalysis = null;
  fields.xmlFile.addEventListener("change", async (event) => {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    const text = await file.text();
    fields.xmlText.value = text;
    setStatus(`Arquivo carregado: ${file.name}`, "ok");
    analyze(text);
  });

  fields.dropZone.addEventListener("dragover", (event) => {
    event.preventDefault();
    fields.dropZone.classList.add("is-dragging");
  });
  fields.dropZone.addEventListener("dragleave", () => fields.dropZone.classList.remove("is-dragging"));
  fields.dropZone.addEventListener("drop", async (event) => {
    event.preventDefault();
    fields.dropZone.classList.remove("is-dragging");
    const file = event.dataTransfer.files && event.dataTransfer.files[0];
    if (!file) return;
    const text = await file.text();
    fields.xmlText.value = text;
    setStatus(`Arquivo carregado: ${file.name}`, "ok");
    analyze(text);
  });

  fields.analyzeBtn.addEventListener("click", () => analyze(fields.xmlText.value));
  fields.clearBtn.addEventListener("click", reset);
  fields.copyFormattedXmlBtn.addEventListener("click", () => copyText(currentAnalysis ? currentAnalysis.formattedXml : "", "XML formatado copiado."));
  fields.copyReportBtn.addEventListener("click", () => copyText(fields.reportText.textContent, "Relatorio copiado."));
  fields.downloadXmlBtn.addEventListener("click", exportFormattedXml);
  fields.exportReportBtn.addEventListener("click", () => downloadText("relatorio-xml-fiscal.txt", fields.reportText.textContent));
  fields.globalSearch.addEventListener("input", applyFilters);
  fields.taxFilter.addEventListener("change", applyFilters);
  fields.issueFilter.addEventListener("change", applyFilters);
  fields.sidebarToggle.addEventListener("click", () => setSidebarCollapsed());

  document.querySelectorAll(".tab").forEach((button) => {
    button.addEventListener("click", () => activateTab(button.dataset.tab));
  });

  function analyze(xmlText) {
    const result = window.XmlAnalyzer.analyzeXml(xmlText);
    if (!result.ok) {
      if (result.kind === "malformed") {
        currentAnalysis = null;
        renderMalformedXml(result.rawIssues);
      }
      setStatus(result.message, "error");
      return;
    }
    currentAnalysis = result.analysis;
    renderAnalysis(result.analysis);
    setStatus("Analise concluida.", "ok");
  }

  function renderAnalysis(analysis) {
    renderHero(analysis);
    renderValidations(analysis.validations);
    renderTotals(analysis);
    renderTaxes(analysis);
    renderIbsCbs(analysis);
    renderItems(analysis);
    renderST(analysis);
    renderImports(analysis);
    renderParties(analysis.parties);
    renderXmlAndReport(analysis);
    populateFilters(analysis);
    applyFilters();
  }

  function renderHero(analysis) {
    const errors = analysis.validations.filter((issue) => issue.severity === "error").length;
    const warns = analysis.validations.filter((issue) => issue.severity === "warn").length;
    fields.validationBadge.className = `status-badge ${errors ? "error" : warns ? "warn" : "ok"}`;
    fields.validationBadge.textContent = errors ? "Com erros" : warns ? "Com alertas" : "Sem alertas criticos";
    fields.heroTitle.textContent = `${analysis.invoice.documentType === "nfse" ? "NFS-e" : "NF"} ${analysis.invoice.number} serie ${analysis.invoice.series}`;
    fields.heroSubtitle.textContent = `${analysis.invoice.nature} | ${analysis.invoice.operationType} | ${analysis.invoice.authorization}`;
    fields.heroVNF.textContent = formatMoney(analysis.totals.vNF);
    fields.heroItems.textContent = String(analysis.items.length);
    fields.heroAlerts.textContent = String(errors + warns);
    setText(fields.nfNumber, analysis.invoice.number);
    setText(fields.nfSeries, analysis.invoice.series);
    setText(fields.nfModel, modelLabel(analysis.invoice));
    setText(fields.nfDate, formatDate(analysis.invoice.issuedAt));
    setText(fields.nfNature, analysis.invoice.nature);
    setText(fields.nfKey, analysis.invoice.key);
    fields.overviewAlertCount.textContent = `${errors + warns} encontrados`;
    fields.overviewTaxCount.textContent = `${analysis.taxSummary.length} agrupamentos`;
    fields.topAlerts.innerHTML = renderIssueList(analysis.validations.filter((issue) => issue.severity !== "info").slice(0, 5), "Nenhum alerta critico.");
    fields.highlightTaxes.innerHTML = analysis.taxSummary.slice(0, 8).map((tax) => `<article class="tax-chip ${tax.missingCst ? "tax-warning" : ""}"><span>${escapeHtml(tax.tax)} CST ${escapeHtml(tax.cst)} | Aliq. ${escapeHtml(tax.rateLabel)}</span><strong>${formatMoney(tax.value)}</strong><p>${formatMoney(tax.base)} de base | ${tax.itemCount} item(ns)</p></article>`).join("") || emptyState("Sem impostos identificados.");
  }

  function renderValidations(validations) {
    const counts = countSeverities(validations);
    fields.validationSummary.textContent = `${counts.error} erro(s), ${counts.warn} alerta(s), ${counts.info} informativo(s)`;
    fields.validationList.innerHTML = renderIssueList(validations, "Nenhuma validacao encontrada.", true);
  }

  function renderTotals(analysis) {
    const checks = analysis.totalChecks;
    fields.totalsStatus.textContent = checks.some((check) => check.status === "divergent") ? "Divergencias encontradas" : checks.some((check) => check.status === "not-checked") ? "Totais conferidos parcialmente" : "Totais conferidos";
    fields.totalsGrid.innerHTML = totalKeys.map((key) => metric(key, formatMoney(analysis.totals[key]), ["vNF", "vProd"].includes(key))).join("");
    fields.totalChecks.innerHTML = analysis.totalChecks.map((check) => `
      <article class="stack-item">
        <span class="severity ${checkCss(check)}">${checkLabel(check)}</span>
        <div class="stack-content"><strong>${escapeHtml(check.label)}</strong><p>${check.status === "not-checked" ? `Informado ${formatMoney(check.actual)} | ${escapeHtml(check.reason)}` : `Informado ${formatMoney(check.actual)} | Calculado ${formatMoney(check.expected)} | Dif. ${formatMoney(check.diff)}${check.reason ? ` | ${escapeHtml(check.reason)}` : ""}`}</p></div>
      </article>
    `).join("");
  }

  function checkCss(check) {
    return check.status === "not-checked" ? "info" : check.ok ? "ok" : "warn";
  }

  function checkLabel(check) {
    return check.status === "not-checked" ? "Nao conferido" : check.ok ? "OK" : "Alerta";
  }

  function renderTaxes(analysis) {
    fields.taxSummary.textContent = `${analysis.taxSummary.length} grupos por imposto/CST`;
    fields.taxSummaryGrid.innerHTML = analysis.taxSummary.map((tax) => metric(`${tax.tax} ${tax.cst} | Aliq. ${tax.rateLabel}`, formatMoney(tax.value), tax.missingCst)).join("") || emptyState("Sem impostos.");
    fields.taxTableWrap.innerHTML = `
      <table>
        <thead><tr><th>Imposto</th><th>CST/CSOSN</th><th>Aliquota</th><th>Base</th><th>Valor</th><th>Itens</th></tr></thead>
        <tbody>${analysis.taxSummary.map((tax) => `<tr class="${tax.missingCst ? "tax-warning" : ""}"><td>${escapeHtml(tax.tax)}</td><td>${taxCodeCell(tax)}</td><td class="number">${escapeHtml(tax.rateLabel)}</td><td class="money">${formatMoney(tax.base)}</td><td class="money">${formatMoney(tax.value)}</td><td class="number">${tax.itemCount}</td></tr>`).join("")}</tbody>
      </table>
    `;
  }

  function renderIbsCbs(analysis) {
    const data = analysis.ibsCbs;
    if (!data || !data.present) {
      fields.ibsCbsRegimeStatus.className = "status-badge neutral";
      fields.ibsCbsRegimeStatus.textContent = "Sem IBS/CBS no XML";
      fields.ibsCbsRegime.innerHTML = emptyState("Este XML nao traz os grupos da Reforma Tributaria (IBSCBS, IS ou IBSCBSTot).");
      fields.ibsCbsRegimeHint.textContent = analysis.invoice.year && analysis.invoice.year >= 2026
        ? `A nota foi emitida em ${analysis.invoice.year}, quando a NT 2025.002 ja preve os grupos. Confira se o emissor foi atualizado.`
        : "Os grupos passam a ser exigidos a partir de 2026 pela NT 2025.002-RTC.";
      fields.ibsCbsTotalsStatus.textContent = "Sem XML";
      fields.ibsCbsTotalsGrid.innerHTML = "";
      fields.ibsCbsChecks.innerHTML = "";
      fields.ibsCbsSummaryStatus.textContent = "Sem agrupamentos";
      fields.ibsCbsSummaryGrid.innerHTML = "";
      fields.ibsCbsTableWrap.innerHTML = "";
      fields.ibsCbsItemsStatus.textContent = "Sem itens";
      fields.ibsCbsItems.innerHTML = "";
      return;
    }

    renderIbsCbsRegime(analysis, data);
    renderIbsCbsTotals(analysis, data);
    renderIbsCbsSummary(data);
    renderIbsCbsItems(data);
  }

  function renderIbsCbsRegime(analysis, data) {
    const invoice = analysis.invoice;
    const transition = invoice.year >= 2027 && invoice.year <= 2032;
    fields.ibsCbsRegimeStatus.className = `status-badge ${transition ? "warn" : "ok"}`;
    fields.ibsCbsRegimeStatus.textContent = transition ? "Transicao: ICMS/ISS e IBS/CBS na mesma nota" : "Regime identificado";

    const rateCell = (label, value) => `<article><span>${escapeHtml(label)}</span><strong>${value === 0 || value ? formatPercentPrecise(String(value)) : "-"}</strong></article>`;
    const sample = data.items.length ? data.items[0].ibsCbs : null;
    const cells = [
      `<article><span>Emissao</span><strong>${escapeHtml(formatDate(invoice.issuedAt))}</strong></article>`,
      rateCell("pIBSUF", sample ? sample.ibsUf.rateRaw : null),
      rateCell("pIBSMun", sample ? sample.ibsMun.rateRaw : null),
      rateCell("pCBS", sample ? sample.cbs.rateRaw : null),
    ];
    if (invoice.documentType !== "nfse") {
      cells.push(
        `<article><span>cMunFGIBS</span><strong>${escapeHtml(invoice.municipioIbs || "-")}</strong></article>`,
        `<article><span>cMunFG (ICMS)</span><strong>${escapeHtml(invoice.municipioIcms || "-")}</strong></article>`,
        `<article><span>indFinal</span><strong>${escapeHtml(invoice.indFinal || "-")}</strong></article>`,
        `<article><span>indPres</span><strong>${escapeHtml(describeIndPres(invoice.indPres))}</strong></article>`,
        `<article><span>cIndOp</span><strong>${escapeHtml(invoice.operationPlace || "-")}</strong></article>`,
        `<article><span>Finalidade</span><strong>${escapeHtml(invoice.purpose || "-")}</strong></article>`
      );
      if (invoice.governmentPurchase && invoice.governmentPurchase.present) {
        cells.push(
          `<article><span>Compra governamental</span><strong>${escapeHtml(governmentEntityTypes[invoice.governmentPurchase.entityType] || invoice.governmentPurchase.entityType)}</strong></article>`,
          `<article><span>pRedutor</span><strong>${formatPercentPrecise(invoice.governmentPurchase.reducerRaw)}</strong></article>`
        );
      }
    }
    fields.ibsCbsRegime.innerHTML = cells.join("");

    const rates = data.rates;
    const legal = rates && rates.known
      ? `Para emissao em ${rates.year} a LC 214/2025 preve IBS UF ${rates.ibsUf}% e IBS Municipal ${rates.ibsMun}%${rates.cbs ? ` e CBS ${rates.cbs}%` : ", com a CBS na aliquota de referencia a ser publicada"} (${rates.source}).`
      : "A aliquota de referencia do ano da emissao ainda nao foi publicada, entao o leitor nao confere os percentuais contra a lei - apenas reproduz o calculo com o que o XML informa.";
    const coexistence = transition
      ? " Neste periodo o sistema antigo e o novo convivem: o total do documento com IBS/CBS/IS (vNFTot) e o total da nota do ICMS (vNF) medem coisas diferentes."
      : "";
    fields.ibsCbsRegimeHint.textContent = `${legal}${coexistence}`;
  }

  function describeIndPres(value) {
    if (!value || value === "-") return "-";
    const label = operationPlaceIndicators[value];
    return label ? `${value} - ${label}` : value;
  }

  function renderIbsCbsTotals(analysis, data) {
    const divergent = data.checks.filter((check) => !check.ok);
    fields.ibsCbsTotalsStatus.textContent = divergent.length ? `${divergent.length} divergencia(s)` : "Totais conferidos";
    const totals = data.totals;
    fields.ibsCbsTotalsGrid.innerHTML = ibsCbsTotalKeys
      .filter(([key]) => key !== "mono" || totals.monoPresent)
      .map(([key, label]) => metric(label, formatMoney(totals[key] || 0), ["base", "nfTot"].includes(key)))
      .concat(analysis.invoice.documentType === "nfse" ? [] : [metric("vNF (ICMSTot)", formatMoney(analysis.totals.vNF), false)])
      .join("");
    fields.ibsCbsChecks.innerHTML = data.checks.map((check) => `
      <article class="stack-item">
        <span class="severity ${check.ok ? "ok" : "error"}">${check.ok ? "OK" : "Rejeicao"}</span>
        <div class="stack-content"><strong>${escapeHtml(check.label)} (RV ${escapeHtml(check.rule)})</strong><p>Informado ${formatMoney(check.actual)} | Calculado ${formatMoney(check.expected)} | Dif. ${formatMoney(check.diff)}</p></div>
      </article>
    `).join("") || emptyState("Sem totais de IBS/CBS para conferir.");
  }

  function renderIbsCbsSummary(data) {
    fields.ibsCbsSummaryStatus.textContent = data.summary.length
      ? `${data.summary.length} agrupamento(s)${data.waived ? ` | valor reduzido identificado ${formatMoney(data.waived)}` : ""}`
      : "Sem agrupamentos";
    fields.ibsCbsSummaryGrid.innerHTML = data.summary
      .map((entry) => metric(`CST ${entry.cst} | ${entry.label}`, formatMoney(entry.total), entry.waived > 0))
      .join("") || emptyState("Nenhum item com IBS/CBS.");
    fields.ibsCbsTableWrap.innerHTML = data.summary.length
      ? `
      <table>
        <thead><tr><th>CST</th><th>cClassTrib</th><th>Descricao</th><th>Aliq. efetiva IBS</th><th>Aliq. efetiva CBS</th><th>Base</th><th>IBS</th><th>CBS</th><th>Tributacao regular</th><th>Itens</th></tr></thead>
        <tbody>${data.summary.map((entry) => `
          <tr>
            <td>${escapeHtml(entry.cst || "-")}</td>
            <td>${escapeHtml(entry.cClassTrib || "-")}</td>
            <td>${escapeHtml(entry.label)}</td>
            <td class="number">${escapeHtml(formatRateList(entry.effIbsRates))}</td>
            <td class="number">${escapeHtml(formatRateList(entry.effCbsRates))}</td>
            <td class="money">${formatMoney(entry.base)}</td>
            <td class="money">${formatMoney(entry.ibs)}</td>
            <td class="money">${formatMoney(entry.cbs)}</td>
            <td class="money">${entry.hasRegular ? `${formatMoney(entry.regularTotal)} <small>(reduz ${formatMoney(entry.waived)})</small>` : "-"}</td>
            <td class="number">${entry.itemCount}</td>
          </tr>`).join("")}</tbody>
      </table>`
      : "";
  }

  function renderIbsCbsItems(data) {
    fields.ibsCbsItemsStatus.textContent = `${data.items.length} item(ns) com IBS/CBS${data.isItems.length ? ` | ${data.isItems.length} com IS` : ""}`;
    fields.ibsCbsItems.innerHTML = data.items.map(renderIbsCbsItemCard).join("") || emptyState("Nenhum item com IBS/CBS.");
  }

  function renderIbsCbsItemCard(item) {
    const group = item.ibsCbs;
    const info = IbsCbsEngine.cstInfo(group.cst);
    const statusMap = {
      success: ["ok", "Calculo reproduzido com sucesso"],
      rounding: ["warn", "Diferenca compativel com arredondamento"],
      divergent: ["error", "Calculo divergente dos valores do XML"],
    };
    const status = group.analysis ? statusMap[group.analysis.status] : null;
    const regular = IbsCbsEngine.regularValuesOf(group);
    const pills = [
      `<span class="pill ${info ? "ok" : "warn"}">CST-IBS ${escapeHtml(group.cst || "-")}</span>`,
      `<span class="pill info">cClassTrib ${escapeHtml(group.cClassTrib || "-")}</span>`,
      info && info.benefit ? `<span class="pill warn">${escapeHtml(info.label)}</span>` : "",
      group.mono.present ? '<span class="pill warn">Monofasia</span>' : "",
      group.tribRegular.present ? '<span class="pill info">gTribRegular</span>' : "",
      group.credPres.present ? '<span class="pill info">Credito presumido</span>' : "",
      item.is && item.is.present ? `<span class="pill error">IS ${formatMoney(item.is.value)}</span>` : "",
    ].filter(Boolean).join("");

    return `
      <details class="item-card">
        <summary class="item-summary">
          <div class="item-title">
            <strong>${escapeHtml(String(item.index))}. ${escapeHtml(item.description)}</strong>
            <div class="item-meta">${pills}</div>
          </div>
          <div class="item-total">${formatMoney(round2(group.ibs + group.cbs.value + (item.is ? item.is.value : 0)))}</div>
        </summary>
        <div class="item-body">
          <section class="fiscal-memory">
            <div class="fiscal-memory-header">
              <h4>IBS/CBS - Memoria de calculo</h4>
              ${status ? `<span class="severity ${status[0]}">${escapeHtml(status[1])}</span>` : '<span class="severity info">Monofasia: valores informados por unidade</span>'}
            </div>
            <h5>Dados do XML</h5>
            <div class="mini-grid fiscal-values">
              <div><span>Base IBS/CBS (vBC)</span><strong>${formatMoney(group.base)}</strong></div>
              <div><span>pIBSUF</span><strong>${formatPercentPrecise(group.ibsUf.rateRaw)}</strong></div>
              <div><span>pIBSMun</span><strong>${formatPercentPrecise(group.ibsMun.rateRaw)}</strong></div>
              <div><span>pCBS</span><strong>${formatPercentPrecise(group.cbs.rateRaw)}</strong></div>
              <div><span>pRedAliq IBS</span><strong>${formatPercentPrecise(group.ibsUf.redRateRaw || "0")}</strong></div>
              <div><span>pAliqEfet IBS UF</span><strong>${formatPercentPrecise(group.ibsUf.effectiveRateRaw)}</strong></div>
              <div><span>pAliqEfet IBS Mun</span><strong>${formatPercentPrecise(group.ibsMun.effectiveRateRaw)}</strong></div>
              <div><span>pAliqEfet CBS</span><strong>${formatPercentPrecise(group.cbs.effectiveRateRaw)}</strong></div>
              <div><span>Diferimento</span><strong>${formatMoney(group.ibsUf.dif + group.ibsMun.dif + group.cbs.dif)}</strong></div>
              <div><span>Devolucao de tributos</span><strong>${formatMoney(group.ibsUf.devTrib + group.ibsMun.devTrib + group.cbs.devTrib)}</strong></div>
              <div><span>vIBS informado</span><strong>${formatMoney(group.ibs)}</strong></div>
              <div><span>vCBS informado</span><strong>${formatMoney(group.cbs.value)}</strong></div>
            </div>
            ${group.analysis ? renderIbsCbsCalcLines(group.analysis) : renderMonoLines(group.mono)}
            ${regular ? `
              <h5>Tributacao regular (comparativo)</h5>
              <div class="mini-grid fiscal-values">
                <div><span>IBS sem beneficio</span><strong>${formatMoney(regular.ibs)}</strong></div>
                <div><span>CBS sem beneficio</span><strong>${formatMoney(regular.cbs)}</strong></div>
                <div><span>Valor reduzido</span><strong>${formatMoney(round2(regular.ibs + regular.cbs - group.ibs - group.cbs.value))}</strong></div>
                <div><span>Origem</span><strong>${regular.source === "gTribRegular" ? "gTribRegular do XML" : "Recomposto por pRedAliq"}</strong></div>
              </div>` : ""}
            ${item.is && item.is.present ? `
              <h5>Imposto Seletivo</h5>
              <div class="mini-grid fiscal-values">
                <div><span>CSTIS / cClassTribIS</span><strong>${escapeHtml(item.is.cst || "-")} / ${escapeHtml(item.is.cClassTrib || "-")}</strong></div>
                <div><span>vBCIS</span><strong>${formatMoney(item.is.base)}</strong></div>
                <div><span>pIS</span><strong>${formatPercentPrecise(item.is.rateRaw)}</strong></div>
                <div><span>vIS</span><strong>${formatMoney(item.is.value)}</strong></div>
              </div>
              <p class="hint">O IS integra a base do IBS e da CBS: vProd ${formatMoney(item.productValue)} + vIS ${formatMoney(item.is.value)} = ${formatMoney(round2(item.productValue + item.is.value))}.</p>` : ""}
            ${group.credPres.present ? `
              <h5>Credito presumido</h5>
              <div class="mini-grid fiscal-values">
                <div><span>cCredPres</span><strong>${escapeHtml(group.credPres.code)}</strong></div>
                <div><span>Base</span><strong>${formatMoney(group.credPres.base)}</strong></div>
                <div><span>Credito do IBS</span><strong>${formatMoney(group.credPres.ibsValue)}</strong></div>
                <div><span>Credito da CBS</span><strong>${formatMoney(group.credPres.cbsValue)}</strong></div>
                <div><span>Em condicao suspensiva</span><strong>${formatMoney(group.credPres.condSus)}</strong></div>
              </div>` : ""}
            ${item.hasItemTotal ? `<p class="hint">vItem (VB01): ${formatMoney(item.itemTotal)} - participacao do item no total do documento, ja com IBS, CBS e IS por fora.</p>` : ""}
          </section>
        </div>
      </details>
    `;
  }

  function renderIbsCbsCalcLines(analysis) {
    return `
      <h5>Reconstrucao a partir do proprio XML</h5>
      <ul class="calculation-list">
        ${analysis.lines.map((line) => `
          <li class="calc-line ${line.ok ? "" : "is-divergent"}">
            <span>${escapeHtml(line.label)}<small>${escapeHtml(line.formula)}</small></span>
            <strong>${escapeHtml(line.expected)}${line.ok ? "" : ` <small>XML: ${escapeHtml(line.actual)} | dif. ${escapeHtml(line.diff)}</small>`}</strong>
          </li>`).join("")}
      </ul>
      <p class="fiscal-explanation">${escapeHtml(analysis.explanation)}</p>
    `;
  }

  function renderMonoLines(mono) {
    if (!mono.present) return "";
    return `
      <h5>Monofasia (gIBSCBSMono)</h5>
      <ul class="calculation-list">
        ${mono.entries.map((entry) => `
          <li class="calc-line">
            <span>${escapeHtml(entry.group)}<small>quantidade/base ${number.format(entry.quantity || 0)} | adRem IBS ${number.format(entry.ibsRate || 0)} | adRem CBS ${number.format(entry.cbsRate || 0)}</small></span>
            <strong>IBS ${formatMoney(entry.ibs)} | CBS ${formatMoney(entry.cbs)}</strong>
          </li>`).join("") || "<li class=\"calc-line\"><span>Sem subgrupos reconhecidos</span><strong>-</strong></li>"}
      </ul>
      <p class="fiscal-explanation">Na monofasia o tributo vem por unidade de medida (aliquota ad rem) ou por aliquota especifica, e nao por aplicacao direta da aliquota sobre a base. O leitor soma o que o XML declara, sem recompor o calculo.</p>
    `;
  }

  function renderItems(analysis) {
    fields.itemsSummary.textContent = `${analysis.items.length} item(ns)`;
    fields.itemsList.innerHTML = analysis.items.map(renderItemCard).join("") || emptyState("Nenhum item encontrado.");
  }

  function renderItemCard(item) {
    const taxRows = item.taxes.map((tax) => `<div><span>${escapeHtml(tax.tax)} ${escapeHtml(tax.cst)} | ${formatRate(tax.rate)}</span><strong>${formatMoney(tax.value)}</strong></div>`).join("");
    const technicalRows = item.taxes.map((tax) => `
      <div>
        <span>${escapeHtml(tax.tax)} base</span><strong>${formatMoney(tax.base || 0)}</strong>
      </div>
      <div>
        <span>${escapeHtml(tax.tax)} aliq.</span><strong>${number.format(tax.rate || 0)}%</strong>
      </div>
    `).join("");
    const issuePills = item.issues.map((issue) => `<span class="pill warn">${escapeHtml(issue.title)}</span>`).join("");
    item.searchText = [item.index, item.code, item.description, item.ncm, item.cfop, item.cest, item.cBenef, item.icms && item.icms.cst, item.ibsCbs && item.ibsCbs.cst, item.ibsCbs && item.ibsCbs.cClassTrib, item.is && item.is.cst, item.taxes.map((tax) => `${tax.tax} ${tax.cst} ${formatRate(tax.rate)}`).join(" ")].join(" ").toLowerCase();
    const cBenefPill = item.cBenef ? `<span class="pill info">cBenef ${escapeHtml(item.cBenef)}</span>` : "";
    const ibsCbsPills = item.ibsCbs && item.ibsCbs.present
      ? `<span class="pill info">CST-IBS ${escapeHtml(item.ibsCbs.cst || "-")}</span><span class="pill info">cClassTrib ${escapeHtml(item.ibsCbs.cClassTrib || "-")}</span>`
      : "";
    const isPill = item.is && item.is.present ? `<span class="pill error">IS ${formatMoney(item.is.value)}</span>` : "";
    return `
      <details class="item-card" data-search="${escapeHtml(item.searchText)}" data-taxes="${escapeHtml(item.taxes.map((tax) => tax.tax).join(","))}" data-status="${item.issues.length ? "issues" : ""} ${item.icmsST.hasST ? "st" : ""} ${item.imports.length ? "import" : ""} ${item.ibsCbs && item.ibsCbs.present ? "ibscbs" : ""} ${item.ibsCbs && item.ibsCbs.present && IbsCbsEngine.cstInfo(item.ibsCbs.cst) && IbsCbsEngine.cstInfo(item.ibsCbs.cst).benefit ? "benefit" : ""} ${item.ibsCbs && item.ibsCbs.mono.present ? "mono" : ""}">
        <summary class="item-summary">
          <div class="item-title">
            <strong>${escapeHtml(item.index)}. ${escapeHtml(item.description)}</strong>
            <div class="item-meta">
              <span class="pill info">NCM ${escapeHtml(item.ncm)}</span>
              <span class="pill info">CFOP ${escapeHtml(item.cfop)}</span>
              <span class="pill ${item.icms && item.icms.missingCst ? "warn" : item.icmsST.hasST ? "warn" : "ok"}">CST ${escapeHtml(item.icms ? item.icms.cst : "-")}</span>
              ${cBenefPill}
              ${ibsCbsPills}
              ${isPill}
              ${issuePills}
            </div>
          </div>
          <div class="item-total">${formatMoney(item.total)}</div>
        </summary>
        <div class="item-body">
          <div class="mini-grid summary-detail">
            <div><span>Codigo</span><strong>${escapeHtml(item.code)}</strong></div>
            <div><span>Qtd.</span><strong>${number.format(item.quantity)} ${escapeHtml(item.unit)}</strong></div>
            <div><span>Valor unit.</span><strong>${formatMoney(item.unitValue)}</strong></div>
            <div><span>Desconto</span><strong>${formatMoney(item.discount)}</strong></div>
            <div><span>Frete/Outros</span><strong>${formatMoney(item.freight + item.other)}</strong></div>
          </div>
          <div class="mini-grid summary-detail">${taxRows || "<div><span>Impostos</span><strong>Nao encontrados</strong></div>"}</div>
          <div class="mini-grid technical-only">${technicalRows || "<div><span>Bases</span><strong>Nao encontradas</strong></div>"}</div>
          <div class="technical-only tag-list">
            <span class="pill info">cProd=${escapeHtml(item.code)}</span>
            <span class="pill info">NCM=${escapeHtml(item.ncm)}</span>
            <span class="pill info">CEST=${escapeHtml(item.cest)}</span>
            <span class="pill info">cBenef=${escapeHtml(item.cBenef || "-")}</span>
            <span class="pill info">CFOP=${escapeHtml(item.cfop)}</span>
            <span class="pill info">orig=${escapeHtml(item.icms ? item.icms.origin : "-")}</span>
            <span class="pill info">CST/CSOSN=${escapeHtml(item.icms ? item.icms.cst : "-")}</span>
          </div>
          ${item.icmsST.hasST ? renderIcmsStMemory(item, true) : ""}
        </div>
      </details>
    `;
  }

  function renderST(analysis) {
    fields.stSummary.textContent = analysis.stItems.length ? `${analysis.stItems.length} item(ns) com ST` : "Sem ST identificada";
    fields.stList.innerHTML = analysis.stItems.map((item) => `
      <details class="item-card" open>
        <summary class="item-summary">
          <div class="item-title"><strong>${escapeHtml(item.index)}. ${escapeHtml(item.description)}</strong><div class="item-meta"><span class="pill warn">ICMS ST</span><span class="pill info">CFOP ${escapeHtml(item.cfop)}</span></div></div>
          <div class="item-total">${formatMoney(item.icmsST.value)}</div>
        </summary>
        <div class="item-body">
          <div class="mini-grid">
            <div><span>modBCST</span><strong>${escapeHtml(item.icmsST.mode || "-")}</strong></div>
            <div><span>vBCST</span><strong>${formatMoney(item.icmsST.base)}</strong></div>
            <div><span>pICMSST</span><strong>${number.format(item.icmsST.rate)}%</strong></div>
            <div><span>vICMSST</span><strong>${formatMoney(item.icmsST.value)}</strong></div>
            <div><span>pRedBCST</span><strong>${number.format(item.icmsST.reduction)}%</strong></div>
            <div><span>FCP-ST</span><strong>${formatMoney(item.icmsST.fcpValue)}</strong></div>
          </div>
          ${renderIcmsStMemory(item, false)}
        </div>
      </details>
    `).join("") || emptyState("Nenhum item com ICMS ST encontrado.");
  }

  function renderIcmsStMemory(item, technicalOnly) {
    const st = item.icmsST;
    const result = st.analysis;
    if (!result) return "";
    const statusMap = {
      success: ["ok", "Cálculo reproduzido com sucesso"],
      hypothesis: ["warn", "Imposto conferido; base depende de MVA inferida (hipótese)"],
      "not-checked": ["info", "Não conferido: dados insuficientes"],
      rounding: ["warn", "Diferença possivelmente causada por arredondamento"],
      "unidentified-base": ["warn", "Não foi possível identificar integralmente a composição da base"],
      divergent: ["error", "Cálculo divergente dos valores do XML"],
    };
    const status = statusMap[result.status] || statusMap.divergent;
    const composition = (data) => data.components.map((entry) => `<li><span>${entry.sign < 0 ? "(-)" : "(+)"} ${escapeHtml(entry.label)}</span><strong>${formatMoney(entry.amount.value)}</strong></li>`).join("");
    const mva = result.mva ? `${formatPercentPrecise(result.mva.raw)} <small>(${result.mva.source === "xml" ? "informada no XML" : "inferida matematicamente"})</small>` : "Não disponível";
    const adjusted = result.adjustedMva ? formatPercentPrecise(result.adjustedMva.raw) : "Não foi possível calcular automaticamente por ausência das alíquotas necessárias.";
    return `<section class="fiscal-memory ${technicalOnly ? "technical-only" : ""}">
      <div class="fiscal-memory-header"><h4>ICMS-ST — Memória de cálculo</h4><span class="severity ${status[0]}">${escapeHtml(status[1])}</span></div>
      <h5>Dados do XML</h5>
      <div class="mini-grid fiscal-values">
        <div><span>Mercadoria</span><strong>${formatMoney(item.total)}</strong></div><div><span>Desconto</span><strong>${formatMoney(item.discount)}</strong></div>
        <div><span>Frete</span><strong>${formatMoney(item.freight)}</strong></div><div><span>Seguro</span><strong>${formatMoney(item.insurance)}</strong></div>
        <div><span>Outras despesas</span><strong>${formatMoney(item.other)}</strong></div><div><span>IPI</span><strong>${formatMoney(item.ipi ? item.ipi.value : 0)}</strong></div>
        <div><span>Base ICMS</span><strong>${formatMoney(item.icms.base)}</strong></div><div><span>Alíquota ICMS</span><strong>${formatPercentPrecise(item.icms.rateRaw)}</strong></div>
        <div><span>ICMS próprio</span><strong>${formatMoney(item.icms.value)}</strong></div><div><span>MVA</span><strong>${mva}</strong></div>
        <div><span>Redução BC-ST</span><strong>${formatPercentPrecise(item.icms.st.reductionRaw)}</strong></div><div><span>Base ICMS-ST</span><strong>${formatMoney(st.base)}</strong></div>
        <div><span>Alíquota ICMS-ST</span><strong>${formatPercentPrecise(item.icms.st.rateRaw)}</strong></div><div><span>ICMS-ST</span><strong>${formatMoney(st.value)}</strong></div>
        <div><span>FCP-ST</span><strong>${formatMoney(st.fcpValue)}</strong></div>
      </div>
      <div class="fiscal-columns"><div><h5>Composição da Base ICMS</h5><ul class="calculation-list">${composition(result.ownBaseComposition)}<li class="total"><span>(=) Base calculada</span><strong>${formatMoney(result.ownBaseComposition.calculated.value)}</strong></li></ul><p>Confiança: <strong>${escapeHtml(result.ownBaseComposition.confidence)}</strong>.</p></div>
      ${result.mvaApplies === false ? `<div><h5>Base ICMS-ST</h5><p>Modalidade ${escapeHtml(result.mode.code)} (${escapeHtml(result.mode.label)}): a base ST é declarada no XML (${formatMoney(st.base)}) e não é reconstruída por MVA.</p></div></div>` : `<div><h5>Composição provável da Base ICMS-ST</h5><ul class="calculation-list">${composition(result.stBaseComposition)}<li><span>(=) Base antes da MVA</span><strong>${formatMoney(result.calculatedValues.baseBeforeMva.value)}</strong></li><li><span>(+) MVA ${result.mva ? formatPercentPrecise(result.mva.raw) : "não disponível"}</span><strong>${formatMoney(result.calculatedValues.baseAfterMva.value)}</strong></li><li class="total"><span>(=) Base ST calculada</span><strong>${formatMoney(result.calculatedValues.stBase.value)}</strong></li></ul></div></div>`}
      <h5>Reconstrução e conferência</h5>
      ${renderStSteps(result)}
      <div class="calculation-steps">
        <p>ICMS próprio calculado = ${formatMoney(result.ownIcms.base.value)} × ${formatPercentPrecise(result.ownIcms.rate.raw)} = <strong>${formatMoney(result.ownIcms.calculated.value)}</strong>; XML ${formatMoney(result.ownIcms.xml.value)}; diferença ${formatMoney(result.ownIcms.comparison.difference.value)}.</p>
        ${result.mvaApplies === false ? "" : `<p>Base ST = ${formatMoney(result.calculatedValues.baseAfterMva.value)} × (1 − ${formatPercentPrecise(item.icms.st.reductionRaw)}) = <strong>${formatMoney(result.calculatedValues.stBase.value)}</strong>; XML ${formatMoney(st.base)}; diferença ${formatMoney(result.differences.stBase.difference.value)}.</p>`}
        <p>ICMS presumido = ${formatMoney(st.base)} × ${formatPercentPrecise(item.icms.st.rateRaw)} = ${formatMoney(result.calculatedValues.presumedIcms.value)}. ICMS-ST = presumido − ICMS próprio ${item.icms.hasValue ? "XML" : "calculado"} (${formatMoney(result.calculatedValues.ownDeduction.value)}) = <strong>${formatMoney(result.calculatedValues.stValue.value)}</strong>; XML ${formatMoney(st.value)}; diferença ${formatMoney(result.differences.stValue.difference.value)}.</p>
        <p>Validação reversa: ICMS próprio implicitamente deduzido = <strong>${formatMoney(result.reverse.implicit.value)}</strong>; diferença para vICMS XML ${formatMoney(result.reverse.xmlComparison.difference.value)}.</p>
      </div>
      <p><strong>MVA ajustada:</strong> ${escapeHtml(adjusted)}</p><p class="fiscal-explanation">${escapeHtml(result.explanation)}</p>
    </section>`;
  }

  function renderStSteps(result) {
    if (!result.steps) return "";
    const labels = {
      exact: ["ok", "Conferido"], rounding: ["warn", "Arredondamento"], divergent: ["error", "Divergente"],
      hypothesis: ["warn", "Hipótese"], declared: ["info", "Declarada"], "not-checked": ["info", "Não conferido"],
    };
    const line = (title, step) => {
      const [css, text] = labels[step.status] || labels["not-checked"];
      const diff = step.comparison ? ` Diferença ${formatMoney(step.comparison.difference.value)}.` : "";
      return `<li><span class="severity ${css}">${escapeHtml(text)}</span> <strong>${escapeHtml(title)}</strong>${diff ? escapeHtml(diff) : ""}${step.reason ? ` <small>${escapeHtml(step.reason)}</small>` : ""}</li>`;
    };
    return `<p>Modalidade: <strong>${escapeHtml(result.mode.code || "-")} — ${escapeHtml(result.mode.label)}</strong>.</p>
      <ul class="calculation-list st-steps">${line("Base ICMS-ST", result.steps.base)}${line("Valor ICMS-ST", result.steps.value)}</ul>`;
  }

  function formatMvaSummary(icmsST) {
    if (icmsST.mvaStatus === "informed") return `MVA informada: ${formatPercentPrecise(icmsST.mvaRawUsed)}.`;
    if (icmsST.mvaStatus === "inferred") return `MVA inferida (hipotese): ${formatPercentPrecise(icmsST.mvaRawUsed)}.`;
    if (icmsST.mvaStatus === "not-applicable") return `MVA: nao se aplica (modBCST ${icmsST.mode} - ${icmsST.modeLabel}).`;
    if (icmsST.mvaStatus === "unavailable") return "MVA: nao calculada.";
    return "MVA: nao aplicavel.";
  }

  function renderImports(analysis) {
    fields.importSummary.textContent = analysis.imports.length ? `${analysis.imports.length} registro(s)` : "Sem dados de importacao";
    fields.importList.innerHTML = analysis.imports.map((entry) => `
      <article class="stack-item">
        <span class="severity info">Imp.</span>
        <div class="stack-content">
          <strong>Item ${escapeHtml(entry.item)} | DI/DUIMP ${escapeHtml(entry.di)}</strong>
          <p>Adicao ${escapeHtml(entry.addition)} | Fabricante ${escapeHtml(entry.manufacturer)} | Origem ${escapeHtml(entry.country)} | vII ${formatMoney(entry.ii ? entry.ii.value : 0)} | Base II ${formatMoney(entry.ii ? entry.ii.base : 0)} | Desp. aduaneira ${formatMoney(entry.ii ? entry.ii.customs : 0)}</p>
        </div>
      </article>
    `).join("") || emptyState("Nenhum dado de DI/DUIMP ou II encontrado.");
  }

  function renderParties(parties) {
    fields.issuerDoc.textContent = parties.issuer.document;
    fields.recipientDoc.textContent = parties.recipient.document;
    fields.issuerDetails.innerHTML = detail("Razao social", parties.issuer.name) + detail("CNPJ/CPF", parties.issuer.document) + detail("Inscricao estadual", parties.issuer.ie) + detail("CRT", parties.issuer.crt);
    fields.recipientDetails.innerHTML = detail("Nome", parties.recipient.name) + detail("CNPJ/CPF", parties.recipient.document) + detail("Inscricao estadual", parties.recipient.ie) + detail("Indicador IE", parties.recipient.ieIndicator);
  }

  function renderXmlAndReport(analysis) {
    fields.formattedXml.textContent = analysis.formattedXml;
    fields.reportText.textContent = analysis.report;
  }

  function renderMalformedXml(rawIssues) {
    const issues = [...baseValidationNotice(), ...rawIssues, { severity: "error", title: "XML mal formado", detail: "O arquivo nao pode ser interpretado. Corrija tags, entidades e caracteres antes de analisar." }];
    renderValidations(issues);
    fields.validationBadge.className = "status-badge error";
    fields.validationBadge.textContent = "XML invalido";
    fields.heroAlerts.textContent = String(issues.length);
  }

  function populateFilters(analysis) {
    const taxes = unique(analysis.items.flatMap((item) => item.taxes.map((tax) => tax.tax)));
    fields.taxFilter.innerHTML = '<option value="">Todos impostos</option>' + taxes.map((tax) => `<option value="${escapeHtml(tax)}">${escapeHtml(tax)}</option>`).join("");
  }

  function applyFilters() {
    const term = fields.globalSearch.value.trim().toLowerCase();
    const tax = fields.taxFilter.value;
    const issue = fields.issueFilter.value;
    document.querySelectorAll(".item-card[data-search]").forEach((card) => {
      const matchesTerm = !term || card.dataset.search.includes(term);
      const matchesTax = !tax || card.dataset.taxes.includes(tax);
      const matchesIssue = !issue || card.dataset.status.includes(issue);
      card.hidden = !(matchesTerm && matchesTax && matchesIssue);
    });
  }

  function activateTab(tabId) {
    document.querySelectorAll(".tab").forEach((button) => button.classList.toggle("active", button.dataset.tab === tabId));
    document.querySelectorAll(".tab-panel").forEach((panel) => panel.classList.toggle("active", panel.id === tabId));
  }

  function setSidebarCollapsed(collapsed) {
    const nextState = typeof collapsed === "boolean" ? collapsed : !fields.appShell.classList.contains("sidebar-collapsed");
    fields.appShell.classList.toggle("sidebar-collapsed", nextState);
    fields.sidebarToggle.setAttribute("aria-expanded", String(!nextState));
    fields.sidebarToggle.title = nextState ? "Expandir menu lateral" : "Recolher menu lateral";
    const icon = fields.sidebarToggle.querySelector("span");
    if (icon) icon.textContent = nextState ? ">" : "<";
  }

  function reset() {
    fields.xmlFile.value = "";
    fields.xmlText.value = "";
    currentAnalysis = null;
    setStatus("Aguardando XML.");
    fields.validationBadge.className = "status-badge neutral";
    fields.validationBadge.textContent = "Sem XML";
    fields.heroTitle.textContent = "Carregue uma NF-e ou NFS-e";
    fields.heroSubtitle.textContent = "A analise fiscal aparecera aqui com alertas, totais, impostos e itens navegaveis.";
    ["heroVNF", "heroItems", "heroAlerts"].forEach((id) => (fields[id].textContent = id === "heroVNF" ? formatMoney(0) : "0"));
    ["nfNumber", "nfSeries", "nfModel", "nfDate", "nfNature", "nfKey"].forEach((id) => (fields[id].textContent = "-"));
    fields.validationList.innerHTML = emptyState("Carregue um XML para visualizar validacoes.");
    fields.topAlerts.innerHTML = emptyState("Sem analise.");
    fields.highlightTaxes.innerHTML = emptyState("Sem impostos.");
    fields.totalsGrid.innerHTML = "";
    fields.totalChecks.innerHTML = "";
    fields.itemsList.innerHTML = "";
    fields.ibsCbsRegime.innerHTML = "";
    fields.ibsCbsRegimeHint.textContent = "";
    fields.ibsCbsRegimeStatus.className = "status-badge neutral";
    fields.ibsCbsRegimeStatus.textContent = "Sem XML";
    fields.ibsCbsTotalsGrid.innerHTML = "";
    fields.ibsCbsTotalsStatus.textContent = "Sem XML";
    fields.ibsCbsChecks.innerHTML = "";
    fields.ibsCbsSummaryGrid.innerHTML = "";
    fields.ibsCbsSummaryStatus.textContent = "Sem agrupamentos";
    fields.ibsCbsTableWrap.innerHTML = "";
    fields.ibsCbsItems.innerHTML = "";
    fields.ibsCbsItemsStatus.textContent = "Sem itens";
    fields.stList.innerHTML = "";
    fields.importList.innerHTML = "";
    fields.issuerDetails.innerHTML = "";
    fields.recipientDetails.innerHTML = "";
    fields.formattedXml.textContent = "Carregue um XML para visualizar a versao formatada.";
    fields.reportText.textContent = "Aguardando analise.";
  }

  function metric(label, value, important) {
    return `<article class="metric ${important ? "important" : ""}"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></article>`;
  }

  function modelLabel(invoice) {
    if (invoice.documentType === "nfse") return "NFS-e";
    return invoice.model === "55" ? "55 (NF-e)" : invoice.model;
  }

  function taxCodeCell(tax) {
    const label = tax.missingCst ? `${tax.cst} (alerta)` : tax.cst;
    return `<span class="${tax.missingCst ? "tax-code-missing" : ""}">${escapeHtml(label)}</span>`;
  }

  function renderIssueList(issues, emptyMessage, markInfoTechnical) {
    return issues.length
      ? issues.map((issue) => `<article class="validation-item ${markInfoTechnical && issue.severity === "info" ? "technical-only" : ""}"><span class="severity ${issue.severity}">${severityLabel(issue.severity)}</span><div class="validation-content"><strong>${escapeHtml(issue.title)}</strong><p>${escapeHtml(issue.detail)}</p></div></article>`).join("")
      : emptyState(emptyMessage);
  }

  function emptyState(message) {
    return `<article class="stack-item"><span class="severity info">Info</span><div class="stack-content"><strong>${escapeHtml(message)}</strong></div></article>`;
  }

  function severityLabel(severity) {
    return { error: "Erro", warn: "Alerta", info: "Info", ok: "OK" }[severity] || severity;
  }

  function setText(node, value) {
    node.textContent = value || "-";
    node.title = value || "";
  }

  function setStatus(message, type) {
    fields.status.textContent = message;
    fields.status.className = `status ${type || ""}`.trim();
  }

  function copyText(text, successMessage) {
    if (!text) return;
    navigator.clipboard.writeText(text).then(() => setStatus(successMessage, "ok")).catch(() => setStatus("Nao foi possivel copiar.", "error"));
  }

  function exportFormattedXml() {
    let analysis = currentAnalysis;
    if (!analysis) {
      const xmlText = fields.xmlText.value.trim();
      if (!xmlText) {
        setStatus("Cole ou envie um XML antes de exportar.", "error");
        activateTab("xml");
        return;
      }
      const result = window.XmlAnalyzer.analyzeXml(xmlText);
      if (!result.ok) {
        setStatus(result.kind === "malformed" ? "Nao foi possivel exportar: o XML possui erro de estrutura." : result.message, "error");
        if (result.kind === "malformed") {
          renderMalformedXml(result.rawIssues);
          activateTab("validations");
        }
        return;
      }
      analysis = result.analysis;
      currentAnalysis = analysis;
      renderAnalysis(analysis);
    }

    if (!analysis.formattedXml) {
      setStatus("Analise um XML antes de exportar.", "error");
      activateTab("xml");
      return;
    }

    const filename = buildXmlFilename(analysis);
    downloadText(filename, analysis.formattedXml, "application/xml;charset=utf-8");
    setStatus(`XML exportado: ${filename}`, "ok");
  }

  function downloadText(filename, text, type) {
    if (!text) return;
    const blob = new Blob([text], { type: type || "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  }

  reset();
})();
