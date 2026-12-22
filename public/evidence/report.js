const element = (id) => document.getElementById(id);

async function read(name) {
  const res = await fetch(`/evidence/${name}.json`);
  if (!res.ok) throw new Error("Report unavailable");
  return res.json();
}

function table(target, rows) {
  for (const values of rows) {
    const tr = document.createElement("tr");
    for (const [index, value] of values.entries()) {
      const part = document.createElement(index === 0 ? "th" : "td");
      if (index === 0) part.scope = "row";
      else part.className = "data-value";
      part.textContent = value;
      tr.append(part);
    }
    target.append(tr);
  }
}

read("benchmark").then((report) => {
  table(element("benchmark-summary"), [
    ["True positives", report.counts.tp], ["False positives", report.counts.fp],
    ["True negatives", report.counts.tn], ["False negatives", report.counts.fn],
    ["False positive rate", `${report.rates.falsePositive}%`],
    ["False negative rate", `${report.rates.falseNegative}%`],
    ["Precision", `${report.rates.precision}%`], ["Recall", `${report.rates.recall}%`],
  ]);
  table(element("benchmark-families"), report.families.map((row) => [row.name, row.records, row.knownErrors, row.flagged]));
  element("benchmark-note").textContent =
    `Fixture seed ${report.seed}. The rates describe these synthetic scenarios. Every disposition requires a human reviewer.`;
}).catch(() => { element("benchmark-note").textContent = "Benchmark results could not load."; });

read("source-profile").then((profile) => {
  for (const row of profile.sources) {
    const item = document.createElement("li");
    const link = document.createElement("a");
    link.href = row.url;
    link.textContent = row.title;
    item.append(link, ` · ${row.sampleRows} rows profiled · source updated ${row.sourceUpdated}`);
    element("sources").append(item);
  }
  element("profile-note").textContent = profile.method;
}).catch(() => { element("profile-note").textContent = "The public data profile could not load."; });

read("accessibility").then((report) => {
  table(element("accessibility-results"), report.axe.map((page) => [page.state, page.violations.length]));
  for (const step of report.keyboard) {
    const item = document.createElement("li");
    item.textContent = step;
    element("keyboard").append(item);
  }
  element("accessibility-note").textContent =
    `Chromium ${report.chromium}. The test used accessibility tree inspection as a screen-reader proxy. Manual screen-reader testing remains open.`;
}).catch(() => { element("accessibility-note").textContent = "The accessibility results could not load."; });
