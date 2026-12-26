"use strict";

const themeButton = document.getElementById("theme");
const root = document.documentElement;
const syncTheme = () => themeButton.setAttribute("aria-pressed", String(root.dataset.theme === "dark"));
syncTheme();
themeButton.addEventListener("click", () => {
  root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
  syncTheme();
  try { localStorage.setItem("sarvam-benchmark-theme", root.dataset.theme); } catch {
    // The current choice still applies when storage is unavailable.
  }
});

const names = {
  "105B": "Sarvam 105B",
  "Prism→105B": "Prism → 105B",
  "DeepSeek off": "DeepSeek Flash",
  "105B low": "Sarvam 105B · low reasoning",
  "DeepSeek low": "DeepSeek Flash · low reasoning",
  "Two events: 105B off": "Sarvam 105B · reasoning off",
  "Two events: 105B low": "Sarvam 105B · low reasoning",
  "Two events: DeepSeek low": "DeepSeek Flash · low reasoning",
};
const calculatorNames = {
  get_cash_flow: "Cash flow", get_goals: "Goals", find_savings: "Savings",
  plan_break: "Unplanned expense", check_purchase: "Purchase comparison",
};
const langs = { en: "English", hi: "Hindi", te: "Telugu" };
const groups = { basic: "Basic", intermediate: "Intermediate", hard: "Hard routing", compound: "Two events" };
const handles = {
  E1: "Safe to spend today", E2: "Cut spending", E3: "Car goal date",
  E4: "Price comparison", E5: "Hospital bill", E6: "Urgent scooter repair", E7: "EMI and down payment",
  E8: "Keep the cheaper option", E9: "Missing AC price", E10: "Phone and hospital bill",
  H1: "Safe spending today", H2: "Find spending cuts", H3: "Laptop goal date",
  H4: "Two phone prices", H5: "Lakh and same-day bill", H6: "Repair tomorrow", H7: "TV on EMI",
  H8: "Change only the amount", H9: "Missing hospital bill amount", H10: "Two impacts on a car goal",
  T1: "Safe spending today", T2: "Find spending cuts", T3: "Car down payment date",
  T4: "Romanized Telugu amounts", T5: "Hospital bill today", T6: "Urgent bike repair", T7: "Laptop EMI terms",
  T8: "Preserve the prior date", T9: "Missing laptop price", T10: "Compound question in Telugu",
  CE1: "December to January rollover", CE2: "Missing second amount",
  CH1: "Two events in romanized Hindi", CH2: "Year rollover and missing amount",
  CT1: "Two expenses and a car goal", CT2: "Relative dates and missing amount",
};

function el(tag, text, className) {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  if (className) element.className = className;
  return element;
}

const data = window.benchmarkData;
if (data) {
  drawReport(data);
} else {
  document.getElementById("data-error").hidden = false;
  for (const id of ["metrics", "case-group", "case-language", "download"]) {
    const control = document.getElementById(id);
    if (control.matches("button, select")) control.disabled = true;
    for (const item of control.querySelectorAll("button")) item.disabled = true;
  }
}

function drawReport(report) {
  const compared = report.summary.rows.filter(row => ["105B", "Prism→105B", "DeepSeek off"].includes(row.variant));
  const resultsBody = document.getElementById("results-rows");
  for (const row of compared) {
    const tr = el("tr");
    tr.dataset.winner = String(row.variant === "DeepSeek off");
    const model = el("th", names[row.variant] + (row.variant === "DeepSeek off" ? " · reasoning off" : ""));
    model.scope = "row";
    tr.append(model, el("td", row.material + "/" + row.n), el("td", row.hard.material + "/" + row.hard.n),
      el("td", row.apiP50 + " / " + row.apiP95 + " ms"), el("td", "₹" + row.avg.toFixed(4)));
    resultsBody.append(tr);
  }

  const times = document.getElementById("calculator-timings");
  for (const [id, sample] of Object.entries(report.summary.local)) {
    const item = el("div");
    item.append(el("dt", calculatorNames[id]), el("dd", sample.p95ms.toFixed(2) + " ms"));
    times.append(item);
  }
  setupScoreboard(compared);
  setupCases(report.cases);
  document.getElementById("download").addEventListener("click", () => {
    const file = new Blob([JSON.stringify(report, null, 2) + "\n"], { type: "application/json" });
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = "sarvam-finance-initial-benchmark.json";
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
}

function setupScoreboard(rows) {
  const metricControls = document.getElementById("metrics");
  const chart = document.getElementById("scoreboard");
  const leader = document.getElementById("metric-leader");
  const value = document.getElementById("metric-value");
  const description = document.getElementById("metric-description");
  const metrics = {
    accuracy: { title: "Correct actions and inputs", get: row => row.material, highIsBest: true, max: 30,
      display: row => [String(row.material), " / " + row.n] },
    latency: { title: "Fastest p95 API latency", get: row => row.apiP95, highIsBest: false, max: 1000,
      display: row => [String(row.apiP95), " ms"] },
    cost: { title: "Lowest mean cost per question", get: row => row.avg, highIsBest: false, max: .012,
      display: row => ["₹" + row.avg.toFixed(4), ""] },
  };
  const drawn = rows.map(row => {
    const item = el("li");
    const label = el("strong", names[row.variant]);
    const reading = el("b");
    const track = el("span", undefined, "score-track");
    track.setAttribute("aria-hidden", "true");
    const bar = el("i");
    track.append(bar);
    item.append(label, reading, track);
    chart.append(item);
    return {row, item, reading, bar};
  });
  function update(key) {
    const metric = metrics[key];
    const best = rows.reduce((a, b) => {
      const change = metric.get(b) - metric.get(a);
      return (metric.highIsBest ? change > 0 : change < 0) ? b : a;
    });
    const [headline, unit] = metric.display(best);
    description.textContent = metric.title;
    leader.textContent = names[best.variant];
    value.replaceChildren(document.createTextNode(headline), el("span", unit));
    for (const entry of drawn) {
      const [number, suffix] = metric.display(entry.row);
      entry.item.dataset.best = String(entry.row === best);
      entry.reading.textContent = number + suffix;
      entry.bar.style.setProperty("--ratio", Math.min(1, metric.get(entry.row) / metric.max));
    }
    for (const button of metricControls.querySelectorAll("button")) {
      button.setAttribute("aria-pressed", String(button.dataset.metric === key));
    }
  }
  metricControls.addEventListener("click", event => {
    const button = event.target.closest("button[data-metric]");
    if (button) update(button.dataset.metric);
  });
  update("accuracy");
}

function setupCases(cases) {
  const group = document.getElementById("case-group");
  const language = document.getElementById("case-language");
  const index = document.getElementById("case-index");
  const detail = document.getElementById("case-detail");
  let modelPreference;
  function showCase(sample) {
    for (const button of index.querySelectorAll("button")) {
      button.setAttribute("aria-pressed", String(button.dataset.caseId === sample.id));
    }
    const heading = el("h3", handles[sample.id]);
    const meta = el("p", [sample.id, langs[sample.lang], groups[sample.group]].join(" · "), "case-meta");
    const prompt = el("blockquote", sample.input, "prompt");
    prompt.lang = sample.lang;
    detail.replaceChildren(heading, meta, prompt);
    if (sample.prior) {
      detail.append(el("p", "Prior inputs  " + JSON.stringify(sample.prior), "prior"));
    }
    const control = el("div", undefined, "case-model");
    const label = el("label", "Actual output from");
    label.htmlFor = "case-model";
    const models = el("select");
    models.id = "case-model";
    for (const variant of sample.variants) {
      const option = el("option", names[variant.name]);
      option.value = variant.name;
      models.append(option);
    }
    const suggested = sample.group === "compound" ? "Two events: DeepSeek low" : "DeepSeek off";
    models.value = sample.variants.some(variant => variant.name === modelPreference) ? modelPreference : suggested;
    control.append(label, models);
    const output = el("div");
    detail.append(control, output);
    function showOutput() {
      const result = sample.variants.find(variant => variant.name === models.value);
      if (!result) {
        output.replaceChildren(el("p", "No model output was recorded for this case."));
        return;
      }
      const comparison = el("div", undefined, "case-output");
      const expected = el("section");
      expected.append(el("h4", "Expected"), el("pre", JSON.stringify(sample.gold, null, 2)));
      const actual = el("section");
      const nonNull = result.actual && Object.fromEntries(Object.entries(result.actual).filter(([, val]) => val !== null));
      actual.append(el("h4", "Actual"), el("pre", nonNull ? JSON.stringify(nonNull, null, 2) : "No complete structured output"));
      comparison.append(expected, actual);
      const outcome = el("div", undefined, "case-outcome");
      const state = el("strong", result.exact ? "Matched expected output" : "Output differed");
      state.dataset.pass = String(result.exact);
      const timing = result.ms + " ms API time" + (result.cost === null ? "" : " · ₹" + result.cost.toFixed(4) + " estimated");
      const differences = result.errors.map(error => error.field).join(", ");
      outcome.append(state, el("p", timing + (differences ? " · Fields that differed  " + differences : "")));
      output.replaceChildren(comparison, outcome, el("p", "Null fields are hidden here. The download includes complete outputs.", "case-helper"));
    }
    models.addEventListener("change", () => {
      modelPreference = models.value;
      showOutput();
    });
    showOutput();
  }
  function filterCases() {
    const selected = cases.filter(sample => sample.group === group.value && (language.value === "all" || sample.lang === language.value));
    selected.sort((a, b) => Number(b.id === "T8") - Number(a.id === "T8"));
    index.replaceChildren();
    if (!selected.length) {
      detail.replaceChildren(el("h3", "No cases match"), el("p", "Try another case set or language.", "case-helper"));
      return;
    }
    for (const sample of selected) {
      const button = el("button");
      button.type = "button";
      button.dataset.caseId = sample.id;
      button.append(el("strong", handles[sample.id]), el("span", sample.id + " · " + langs[sample.lang]));
      button.addEventListener("click", () => showCase(sample));
      index.append(button);
    }
    showCase(selected[0]);
  }
  group.addEventListener("change", filterCases);
  language.addEventListener("change", filterCases);
  filterCases();
}
