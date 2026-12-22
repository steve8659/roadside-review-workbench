import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {mkdir, mkdtemp, rm, writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {setTimeout as delay} from "node:timers/promises";
import AxeBuilder from "@axe-core/playwright";
import {chromium} from "playwright";

const remote = process.env.BASE_URL;
const base = remote ?? "http://127.0.0.1:4177";
const tmp = remote ? null : await mkdtemp(join(tmpdir(), "roadside-check-"));
const server = remote ? null : spawn(process.execPath, ["tools/serve.mjs"], {
  stdio:"ignore", env:{...process.env, REVIEW_PORT:"4177", REVIEW_DB_PATH:join(tmp,"review.sqlite")},
});

async function ready() {
  for (let i = 0; i < 40; i += 1) {
    if (await fetch(base).then((response) => response.ok).catch(() => false)) return;
    await delay(100);
  }
  throw new Error("The workbench did not start.");
}

const sections = [];
async function scan(page, state) {
  const results = await new AxeBuilder({page}).withTags([
    "wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa",
  ]).analyze();
  sections.push({state, pages:1, passes:results.passes.length, violations:results.violations.map((v) => ({id:v.id, impact:v.impact}))});
  assert.deepEqual(results.violations.map((v) => ({id:v.id, nodes:v.nodes.map((n) => n.target)})), [], state);
}

async function selectRole(page, value, label) {
  await page.getByLabel("Demo role").selectOption(value);
  await page.getByRole("status").getByText(`Active role ${label}.`, {exact:true}).waitFor();
}

async function decide(page, resultText, evidenceText, rationale) {
  const radio = page.getByRole("radio", {name:resultText});
  await radio.focus();
  await page.keyboard.press("Space");
  await page.getByRole("checkbox", {name:evidenceText, exact:true}).press("Space");
  await page.getByRole("textbox", {name:"Decision rationale"}).focus();
  await page.keyboard.type(rationale);
  await page.getByRole("button", {name:"Record decision", exact:true}).press("Enter");
  await page.getByRole("status").getByText("Action saved to the case audit log.", {exact:true}).waitFor();
}

let browser;
try {
  await ready();
  browser = await chromium.launch({
    executablePath:process.env.REVIEW_CHROMIUM,
    args:["--no-sandbox"],
  });
  const desktop = await browser.newContext({viewport:{width:1360,height:930}});
  const page = await desktop.newPage();
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.goto(base);
  await page.getByRole("status").getByText(/Preview the cases/).waitFor();
  await page.keyboard.press("Tab");
  assert.equal(await page.evaluate(() => document.activeElement.textContent), "Skip to workbench");
  await scan(page, "Desktop case preview");
  await page.getByRole("button", {name:"Start demo workspace"}).press("Enter");
  await page.getByLabel("Demo role").waitFor();
  assert.equal(await page.getByLabel("Demo role").inputValue(), "intake");
  await page.getByText("Signed roadside inspection sheet", {exact:false}).first().press("Enter");
  await page.getByText(/The fictional Level I report/).waitFor();
  const tree = await page.getByRole("main").ariaSnapshot();
  for (const namedElement of ["Case queue","Evidence reviewed","Decision rationale","Audit log"]) assert.ok(tree.includes(namedElement));
  await scan(page, "Desktop review with evidence expanded");
  await decide(page, "Approve correction", "Signed roadside inspection sheet", "The signed inspection sheet supports one out-of-service violation.");
  await page.getByText("Correction approved", {exact:true}).waitFor();
  await selectRole(page, "requestor", "Requestor");
  await page.getByRole("textbox", {name:"Reason to request further review"}).fill("Please independently verify the corrected total.");
  await page.getByRole("button", {name:"Request reconsideration"}).press("Enter");
  await page.getByText("RR-1041 · Reconsideration", {exact:true}).waitFor();
  await selectRole(page, "independent", "Independent reviewer");
  await decide(page, "Uphold the record", "State exchange receipt", "The receipt was compared with the initial decision.");
  await selectRole(page, "requestor", "Requestor");
  await page.getByRole("textbox", {name:"Reason to request further review"}).fill("Please resolve the record disposition at final review.");
  await page.getByRole("button", {name:"Request final review"}).press("Enter");
  await selectRole(page, "senior", "Senior reviewer");
  await decide(page, "Approve correction", "Signed roadside inspection sheet", "The signed evidence is sufficient for the final correction.");
  await page.getByText(/This case is closed/).waitFor();
  await page.reload();
  await page.getByText(/This case is closed/).waitFor();
  const newContext = await browser.newContext({viewport:{width:390,height:850}});
  const narrow = await newContext.newPage();
  await narrow.goto(base);
  await narrow.getByRole("status").getByText(/Preview the cases/).waitFor();
  assert.equal(await narrow.evaluate(() => document.documentElement.scrollWidth), 390);
  await scan(narrow, "Narrow screen case preview");
  await narrow.getByRole("link", {name:"Testing and data sources"}).click();
  await narrow.getByRole("heading", {name:"Evaluation and source data"}).waitFor();
  await narrow.getByText("115", {exact:true}).first().waitFor();
  await scan(narrow, "Evaluation and source data");
  assert.deepEqual(pageErrors, []);
  await mkdir("test-results", {recursive:true});
  await writeFile("test-results/accessibility.json", JSON.stringify({
    chromium:browser.version(), axe:sections,
    keyboard:["Skip link", "Started with Enter", "Expanded evidence with Enter", "Selected disposition and citation with Space",
      "Entered rationale and submitted with Enter", "Completed the three-role review"],
    accessibleNames:["Case queue","Evidence reviewed","Decision rationale","Audit log"],
    persistedAfterReload:true, independentBrowserSession:true, narrowViewportPixels:390,
  }, null, 2) + "\n");
  console.log(JSON.stringify(sections));
} finally {
  await browser?.close();
  if (server) {
    server.kill();
    await new Promise((resolve) => server.once("close", resolve));
    await rm(tmp, {recursive:true,force:true});
  }
}
