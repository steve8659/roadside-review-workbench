import assert from "node:assert/strict";
import test from "node:test";
import {applyAction, clockFor, createWorkspace, present} from "../lib/workflow.mjs";
import {flagRecord} from "../lib/flags.mjs";

const HOUR = 3600000;
const DAY = 24 * HOUR;
const now = Date.parse("2026-12-22T16:00:00Z");
const first = "RR-1041";
const paused = "RR-1054";
const caseFor = (state, id = first) => state.cases.find((x) => x.id === id);
const action = (state, type, fields, at = now) => applyAction(state, {type, revision:state.revision, ...fields}, at);
const switchTo = (state, role) => action(state, "role", {role});
const input = {caseId:first, result:"correct", reason:"The signed copy lists one applicable violation.", evidenceIds:["signed"]};

test("initial, reconsideration and final deadlines use calendar days", () => {
  const state = createWorkspace(now);
  for (const [id, days] of [[first, 21], ["RR-2048", 21], ["RR-2052", 45]]) {
    const row = caseFor(state, id);
    const due = new Date(Date.parse(row.startedAt) + days * DAY).toISOString();
    assert.equal(clockFor(row, now).dueAt, due);
    assert.equal(clockFor(row, Date.parse(due)).state, "overdue");
  }
});

test("responding resumes the remaining interval", () => {
  const state = switchTo(createWorkspace(now), "requestor");
  const before = clockFor(caseFor(state, paused), now);
  assert.equal(before.state, "paused");
  assert.equal(before.dueAt, null);
  const resumed = action(state, "resume", {caseId:paused}, now + HOUR);
  const after = clockFor(caseFor(resumed, paused), now + HOUR);
  assert.equal(before.remainingMs, after.remainingMs);
  assert.equal(after.state, "on-track");
  assert.equal(caseFor(resumed, paused).audit.at(-1).action, "Fictional response received");
});

test("only the assigned stage role can record a decision", () => {
  const state = switchTo(createWorkspace(now), "senior");
  assert.throws(() => action(state, "decide", input), {status:403});
});

test("a decision requires cited evidence and written rationale", () => {
  const state = createWorkspace(now);
  for (const bad of [{evidenceIds:[]}, {evidenceIds:["missing"]}, {evidenceIds:["signed","signed"]}, {reason:"No."}]) {
    assert.throws(() => action(state, "decide", {...input, ...bad}), {status:422});
  }
  const decided = action(state, "decide", input);
  assert.equal(caseFor(decided).status, "decision");
  assert.equal(caseFor(decided).audit.at(-1).actor, "Intake reviewer");
  assert.deepEqual(caseFor(decided).audit.at(-1).evidenceIds, ["signed"]);
  assert.equal(caseFor(state).status, "review");
});

test("a requestor routes an appeal to the next independent stage", () => {
  const state = action(createWorkspace(now), "decide", input);
  const requestor = switchTo(state, "requestor");
  const appealed = action(requestor, "appeal", {caseId:first, reason:"Please check the disposition again."}, now + HOUR);
  assert.equal(caseFor(appealed).stage, "reconsideration");
  assert.equal(Date.parse(clockFor(caseFor(appealed), now).dueAt), now + HOUR + 21 * DAY);
  assert.throws(() => action(switchTo(appealed, "intake"), "decide", input), {status:403});
  assert.equal(caseFor(action(switchTo(appealed, "independent"), "decide", input)).audit.at(-1).actor, "Independent reviewer");
});

test("the final decision closes the case", () => {
  const state = switchTo(createWorkspace(now), "senior");
  const closed = action(state, "decide", {caseId:"RR-2052", result:"uphold", reason:"The evidence shows that the units differ.", evidenceIds:["units"]});
  const requestor = switchTo(closed, "requestor");
  assert.equal(caseFor(closed, "RR-2052").status, "closed");
  assert.throws(() => action(requestor, "appeal", {caseId:"RR-2052", reason:"Please reconsider the evidence."}), {status:409});
});

test("a reviewer can pause one active stage while awaiting the requestor", () => {
  const state = createWorkspace(now);
  const frozen = action(state, "pause", {caseId:first, reason:"Please send the fictional original report."});
  assert.equal(clockFor(caseFor(frozen), now+DAY).state, "paused");
  assert.throws(() => action(frozen, "decide", input), {status:409});
  assert.throws(() => action(frozen, "resume", {caseId:first}), {status:403});
});

test("stale actions cannot overwrite completed event history", () => {
  const state = createWorkspace(now);
  const correct = {type:"decide", revision:state.revision, ...input};
  const next = applyAction(state, correct, now);
  assert.throws(() => applyAction(next, correct, now), {status:409});
});

test("flags are explanatory and never mutate the review state", () => {
  const state = createWorkspace(now);
  const rows = present(state, now).cases;
  assert.equal(rows.find((x) => x.id === first).flags[0].code, "counts");
  assert.equal(rows.find((x) => x.id === "RR-1047").flags[0].code, "reporting_lag");
  assert.equal(rows.find((x) => x.id === "RR-2052").flags.length, 0);
  assert.equal(caseFor(state).status, "review");
  assert.deepEqual(flagRecord({kind:"Crash",report:"C001",unit:"1",eventOn:"2026-10-05",receivedOn:"2026-10-07",injured:1,fatalities:0}), []);
});
