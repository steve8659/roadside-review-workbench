const byId = (id) => document.getElementById(id);
const start = byId("start");
const role = byId("role");
const filter = byId("filter");
const detail = byId("detail");
const status = byId("status");
const formatDate = new Intl.DateTimeFormat("en-US", {dateStyle: "medium", timeStyle: "short", timeZone: "UTC"});

let view;
let selection;
let busy = false;
let timeOffset = 0;

const encode = (value) => String(value).replace(/[&<>"']/g, (c) =>
  ({"&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"})[c]);
const utc = (value) => `${formatDate.format(new Date(value))} UTC`;
const rowFor = (id) => view.cases.find((row) => row.id === id);
const labelFor = (row) => {
  if (row.status === "closed") return "Closed";
  if (row.status === "decision") return "Decision recorded";
  return {"on-track":"On track", "due-soon":"Due within 24h", overdue:"Overdue", paused:"Awaiting evidence"}[row.clock.state];
};
const anchor = (id) => document.getElementById(`evidence-${id}`);

function say(message, error = false) {
  status.textContent = message;
  status.classList.toggle("error", error);
}

function relative(row) {
  if (row.clock.state === "decided") return `Decision recorded ${utc(row.decidedAt)}`;
  const ms = row.clock.dueAt ? Date.parse(row.clock.dueAt) - Date.now() - timeOffset : row.clock.remainingMs;
  const minutes = Math.round(Math.abs(ms) / 60000);
  const hours = Math.floor(minutes / 60);
  const duration = hours >= 24 ? `${Math.floor(hours / 24)}d ${hours % 24}h` : `${hours}h ${minutes % 60}m`;
  if (row.clock.state === "paused") return `${duration} remaining when paused`;
  return `${duration} ${ms < 0 ? "overdue" : "remaining"}`;
}

function updateSelection() {
  const rows = view.cases.filter((row) => filter.value === "all" ||
    (filter.value === "closed" ? row.status === "closed" : row.stage === filter.value && row.status !== "closed"));
  if (!rows.some((row) => row.id === selection)) selection = rows[0]?.id;
  byId("cases").innerHTML = rows.length ? rows.map((row) => `
    <li><button type="button" data-case="${row.id}" aria-current="${row.id === selection}">
      <span class="case-id">${row.id} · ${encode(row.record.kind)}</span>
      <span class="case-title">${encode(row.title)}</span>
      <span class="case-meta">${encode(row.carrier)} · ${encode(row.jurisdiction)}</span>
      <span class="badge ${row.clock.state}">${labelFor(row)}</span>
    </button></li>`).join("") : '<li class="empty">No cases match this stage.</li>';
}

function fieldRows(record) {
  const keyValues = [
    ["Report", record.report], ["Vehicle unit", record.unit], ["Event date", record.eventOn], ["Received date", record.receivedOn],
    ...(record.kind === "Inspection" ? [["Total violations", record.violations], ["Out-of-service violations", record.outOfService]] :
      [["People", record.persons ?? "Unavailable"], ["Injuries", record.injured], ["Fatalities", record.fatalities]]),
    ...(record.prior ? [["Other version", `Unit ${record.prior.unit}, count ${record.prior.count}`]] : []),
  ];
  return keyValues.map(([key, value]) => `<dt>${encode(key)}</dt><dd>${encode(value)}</dd>`).join("");
}

function actionForm(row) {
  if (!view.active) return "<p>Start a demo workspace to record a decision.</p>";
  if (row.status === "closed") return "<p>This case is closed. The decision and evidence are recorded in the audit log.</p>";
  if (row.status === "decision") {
    const nextLabel = row.stage === "initial" ? "Request reconsideration" : "Request final review";
    if (view.role !== "requestor") return `<p>${encode(nextLabel)} by switching to the Requestor role.</p>`;
    return `<form data-action="appeal"><label for="appeal-reason">Reason to request further review</label>
      <textarea id="appeal-reason" name="reason" required minlength="8" maxlength="700"></textarea>
      <button class="primary">${nextLabel}</button></form>`;
  }
  if (row.pausedAt) {
    return view.role === "requestor" ?
      '<p>Provide the fictional response to resume the remaining time on this stage.</p><form data-action="resume"><button class="primary">Send fictional evidence response</button></form>' :
      "<p>Switch to the Requestor role to respond to the evidence request.</p>";
  }
  const reviewer = view.stages[row.stage].role;
  if (view.role !== reviewer) return `<p>Select the ${encode(view.personas[reviewer])} role to act on this stage.</p>`;
  return `<form class="decision-form" data-action="decide">
    <fieldset><legend>Disposition</legend>
      <label><input type="radio" name="result" value="correct" required>Approve correction</label>
      <label><input type="radio" name="result" value="uphold" required>Uphold the record</label>
    </fieldset>
    <fieldset><legend>Evidence reviewed</legend>
      ${row.evidence.map((ev) => `<label><input type="checkbox" name="evidence" value="${encode(ev.id)}">${encode(ev.title)}</label>`).join("")}
    </fieldset>
    <label for="rationale">Decision rationale</label>
    <textarea id="rationale" name="reason" required minlength="12" maxlength="700" placeholder="Explain how the evidence supports the disposition."></textarea>
    <button class="primary">Record decision</button>
  </form>
  ${row.asked ? "" : `<details><summary>Request more evidence</summary>
    <form data-action="pause" class="evidence-request">
      <label for="pause-reason">Evidence needed from requestor</label>
      <textarea id="pause-reason" name="reason" required minlength="8" maxlength="700"></textarea>
      <button class="secondary">Request evidence and pause clock</button>
    </form></details>`}`;
}

function showDetail(focus = false) {
  const row = rowFor(selection);
  if (!row) {
    detail.innerHTML = "<h2>No case selected</h2><p>Choose another filter to see more cases.</p>";
    return;
  }
  detail.innerHTML = `
    <div class="detail-heading">
      <div><p class="case-id">${row.id} · ${encode(view.stages[row.stage].label)}</p>
        <h2 id="case-title" tabindex="-1">${encode(row.title)}</h2></div>
     <div class="deadline">
        <span class="badge ${row.clock.state}">${labelFor(row)}</span>
        <p id="remaining">${relative(row)}</p>
        ${row.status === "review" && row.clock.dueAt ? `<p>Due ${utc(row.clock.dueAt)}</p>` : ""}
      </div>
    </div>
    <p>${encode(row.challenge)}</p>
    <section class="detail-block" aria-label="Anomaly flags">
      <h3>Data quality signals</h3>
      ${row.flags.length ? `<ul class="flags">${row.flags.map((flag) => `<li><strong>${encode(flag.title)}</strong><p>${encode(flag.explanation)}</p></li>`).join("")}</ul>` :
       '<p class="muted">No rule triggered. Review the challenge and supporting evidence.</p>'}
    </section>
    <section class="detail-block" aria-label="Imported record">
      <h3>Imported record</h3>
      <dl>${fieldRows(row.record)}</dl>
    </section>
    <section class="detail-block" aria-label="Supporting evidence">
      <h3>Supporting evidence</h3>
      <ul class="evidence-list">${row.evidence.map((ev) => `
        <li><details id="evidence-${ev.id}"><summary>${encode(ev.title)} <span>${encode(ev.type)}</span></summary>
        <p>${encode(ev.text)}</p></details></li>`).join("")}</ul>
    </section>
    <section class="detail-block" aria-label="Review actions">
      <h3>Review action</h3>
      ${actionForm(row)}
    </section>
    <section class="detail-block" aria-label="Case audit log">
      <h3>Audit log</h3>
      <ol class="audit">${row.audit.slice().reverse().map((entry) => `
        <li><strong>${encode(entry.action)}</strong>
          <span class="meta">${encode(entry.actor)} · ${encode(view.stages[entry.stage].label)}</span>
          <time datetime="${encode(entry.at)}">${utc(entry.at)}</time>
          <p>${encode(entry.note)}</p>
          ${entry.evidenceIds.map((id) => `<p><a href="#evidence-${id}" data-evidence-link="${id}">${encode(row.evidence.find((ev) => ev.id === id)?.title ?? id)}</a></p>`).join("")}
        </li>`).join("")}</ol>
    </section>`;
  if (focus) byId("case-title").focus();
}

function display(next, focus = false) {
  view = next;
  timeOffset = Date.parse(view.serverTime) - Date.now();
  start.hidden = view.active;
  byId("persona").hidden = !view.active;
  role.innerHTML = Object.entries(view.personas).map(([key, value]) =>
    `<option value="${key}" ${key === view.role ? "selected" : ""}>${encode(value)}</option>`).join("");
  const pending = view.cases.filter((x) => x.status === "review");
  const metrics = [
    ["Open reviews", pending.length],
    ["Due within 24h or overdue", pending.filter((x) => ["due-soon", "overdue"].includes(x.clock.state)).length],
    ["Awaiting evidence", pending.filter((x) => x.clock.state === "paused").length],
  ];
  byId("metrics").innerHTML = metrics.map(([name, count]) => `<div class="metric"><span>${encode(name)}</span><strong>${count}</strong></div>`).join("");
  updateSelection();
  showDetail(focus);
}

async function api(action) {
  const response = await fetch("/api/workbench", action ? {
    method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify(action),
  } : {});
  const result = await response.json();
  if (!response.ok) throw Object.assign(new Error(result.message), {status: response.status});
  return result;
}

async function perform(action, focus = false) {
  if (busy) return;
  const actionCase = selection;
  busy = true;
  start.disabled = role.disabled = true;
  say("Saving workspace…");
  try {
    const next = await api({...action, caseId: actionCase, revision: view?.revision});
    display(next, focus && selection === actionCase);
    if (action.type === "start") say("Demo started. The intake reviewer can act on initial reviews.");
    else if (action.type === "role") say(`Active role ${next.personas[next.role]}.`);
    else say("Action saved to the case audit log.");
  } catch (error) {
    if (error.status === 409 || error.status === 401) display(await api().catch(() => view));
    role.value = view?.role ?? "";
    say(error.message || "The workspace could not be saved. Try again.", true);
    status.setAttribute("tabindex", "-1");
    status.focus();
  } finally {
    start.disabled = role.disabled = false;
    busy = false;
  }
}

start.addEventListener("click", () => perform({type: "start"}, true));
role.addEventListener("change", () => perform({type: "role", role: role.value}));
filter.addEventListener("change", () => {
  if (!view) return;
  updateSelection();
  showDetail();
});
byId("cases").addEventListener("click", (event) => {
  const button = event.target.closest("button[data-case]");
  if (!button) return;
  selection = button.dataset.case;
  updateSelection();
  showDetail(true);
});
detail.addEventListener("submit", (event) => {
  event.preventDefault();
  const form = event.target;
  const data = new FormData(form);
  perform({type: form.dataset.action, result: data.get("result"), reason: data.get("reason"),
    evidenceIds: data.getAll("evidence")}, true);
});
detail.addEventListener("click", (event) => {
  const link = event.target.closest("a[data-evidence-link]");
  if (!link) return;
  const item = anchor(link.dataset.evidenceLink);
  if (item) item.open = true;
});

start.disabled = true;
api().then((data) => {
  display(data);
  say(data.active ? "Demo workspace loaded." : "Preview the cases below. Start a workspace to take a review action.");
}).catch(() => say("The case list could not load. Refresh the page to try again.", true))
  .finally(() => { start.disabled = false; });
setInterval(() => {
  const row = view && rowFor(selection);
  if (row && byId("remaining")) byId("remaining").textContent = relative(row);
}, 30000);
