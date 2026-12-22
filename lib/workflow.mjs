import {FIXTURES, seedCases} from "./cases.mjs";
import {flagRecord} from "./flags.mjs";

const DAY = 86400000;
export const STAGES = {
  initial: {label: "Initial review", days: 21, role: "intake"},
  reconsideration: {label: "Reconsideration", days: 21, role: "independent"},
  final: {label: "Final review", days: 45, role: "senior"},
};
export const PERSONAS = {
  intake: "Intake reviewer",
  independent: "Independent reviewer",
  senior: "Senior reviewer",
  requestor: "Requestor",
};

export class WorkflowError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const instant = (ms) => new Date(ms).toISOString();

export function createWorkspace(now = Date.now()) {
  return {revision: 0, role: "intake", expiresAt: instant(now + DAY), cases: seedCases(now)};
}

export function clockFor(row, now) {
  const due = Date.parse(row.startedAt) + STAGES[row.stage].days * DAY + row.pausedMs;
  const frozenAt = row.pausedAt ?? row.decidedAt;
  const remainingMs = due - (frozenAt ? Date.parse(frozenAt) : now);
  return {
    dueAt: row.pausedAt ? null : instant(due),
    remainingMs,
    state: row.status !== "review" ? "decided" : row.pausedAt ? "paused" :
      remainingMs <= 0 ? "overdue" : remainingMs <= DAY ? "due-soon" : "on-track",
  };
}

export function present(state, now) {
  return {
    serverTime: instant(now), revision: state.revision, role: state.role, expiresAt: state.expiresAt,
    personas: PERSONAS, stages: STAGES,
    cases: state.cases.map((row) => {
      const {prior, ...fixture} = FIXTURES.find((item) => item.id === row.id);
      return {...fixture, ...row, flags: flagRecord(fixture.record), clock: clockFor(row, now)};
    }),
  };
}

function requireRole(role, work) {
  if (role !== STAGES[work.stage].role) {
    throw new WorkflowError(403, "Select the assigned reviewer to act on this stage.");
  }
}

function validateNarrative(value, min, name) {
  const normalized = typeof value === "string" ? value.trim() : "";
  if (normalized.length < min || normalized.length > 700) {
    throw new WorkflowError(422, `${name} must be ${min}–700 characters.`);
  }
  return normalized;
}

function evidenceIdsFor(input, fixture) {
  const ids = input.evidenceIds;
  if (!Array.isArray(ids) || !ids.length || ids.length > fixture.evidence.length
      || new Set(ids).size !== ids.length || ids.some((id) => !fixture.evidence.some((e) => e.id === id))) {
    throw new WorkflowError(422, "Select at least one valid item of evidence.");
  }
  return ids;
}

function append(work, role, now, action, note, ids = []) {
  work.audit.push({at: instant(now), actor: PERSONAS[role], action, stage: work.stage, note, evidenceIds: ids});
}

export function applyAction(previous, input, now = Date.now()) {
  if (!input || input.revision !== previous.revision) {
    throw new WorkflowError(409, "The case changed. Review the latest details and try again.");
  }
  const next = structuredClone(previous);
  next.revision += 1;
  if (input.type === "role") {
    if (!Object.hasOwn(PERSONAS, input.role)) throw new WorkflowError(422, "Unknown demo role.");
    next.role = input.role;
    return next;
  }
  const work = next.cases.find((row) => row.id === input.caseId);
  if (!work) throw new WorkflowError(404, "This demo case could not be found.");
  const fixture = FIXTURES.find((row) => row.id === work.id);
  switch (input.type) {
    case "decide": {
      requireRole(next.role, work);
      if (work.status !== "review" || work.pausedAt) throw new WorkflowError(409, "Resume the active review before recording a decision.");
      if (input.result !== "correct" && input.result !== "uphold") throw new WorkflowError(422, "Choose a disposition.");
      const ids = evidenceIdsFor(input, fixture);
      const reason = validateNarrative(input.reason, 12, "Decision rationale");
      work.decision = input.result;
      work.status = work.stage === "final" ? "closed" : "decision";
      work.decidedAt = instant(now);
      append(work, next.role, now, input.result === "correct" ? "Correction approved" : "Record upheld", reason, ids);
      break;
    }
    case "pause": {
      requireRole(next.role, work);
      if (work.status !== "review" || work.asked) throw new WorkflowError(409, "This stage already used its evidence request.");
      const reason = validateNarrative(input.reason, 8, "Evidence request");
      work.pausedAt = instant(now);
      work.asked = true;
      append(work, next.role, now, "More evidence requested", reason);
      break;
    }
    case "resume": {
      if (next.role !== "requestor") throw new WorkflowError(403, "Switch to the requestor to respond.");
      if (work.status !== "review" || !work.pausedAt) throw new WorkflowError(409, "This case has no outstanding evidence request.");
      work.pausedMs += Math.max(0, now - Date.parse(work.pausedAt));
      work.pausedAt = null;
      append(work, next.role, now, "Fictional response received", "Requestor confirmed availability of the fictional source material. The same review clock resumed.");
      break;
    }
    case "appeal": {
      if (next.role !== "requestor") throw new WorkflowError(403, "Switch to the requestor to request further review.");
      if (work.status !== "decision" || work.stage === "final") throw new WorkflowError(409, "This case is not eligible for a further demo review.");
      const reason = validateNarrative(input.reason, 8, "Request rationale");
      work.stage = work.stage === "initial" ? "reconsideration" : "final";
      Object.assign(work, {status: "review", startedAt: instant(now), pausedMs: 0, pausedAt: null, asked: false, decision: null, decidedAt: null});
      append(work, next.role, now, "Next review requested", reason);
      break;
    }
    default:
      throw new WorkflowError(422, "Unknown workflow action.");
  }
  return next;
}
