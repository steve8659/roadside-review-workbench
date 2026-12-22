const day = 86400000;
const date = (value) => new Date(value).toISOString();

export const FIXTURES = [
  {
    id: "RR-1041", carrier: "Carrier K-17", jurisdiction: "Illinois",
    title: "Out-of-service count exceeds total violations",
    challenge: "The carrier says the import doubled the out-of-service count. The signed inspection sheet lists one out-of-service violation.",
    record: {kind: "Inspection", report: "DEMO-IL-841", unit: "1", eventOn: "2026-10-05", receivedOn: "2026-10-06", violations: 2, outOfService: 3, primaryCount: 3},
    evidence: [
      {id: "signed", title: "Signed roadside inspection sheet", type: "Source report", text: "The fictional Level I report lists two violations. Only the air-line defect is marked out of service. The lighting defect is marked repair required."},
      {id: "feed", title: "State exchange receipt", type: "Transmission", text: "The first imported row shows two total violations and three out-of-service violations for the same vehicle unit."},
      {id: "note", title: "Carrier statement", type: "Challenge", text: "The carrier asks the reviewer to reconcile the imported count with the signed copy."},
    ],
    age: 20.65, stage: "initial", status: "review",
  },
  {
    id: "RR-2048", carrier: "Carrier M-42", jurisdiction: "Indiana",
    title: "Two versions of a crash count",
    challenge: "The requestor says the crash extract lists two injuries after a supplemental report corrected the count to one.",
    record: {kind: "Crash", report: "DEMO-IN-301", unit: "2", eventOn: "2026-09-22", receivedOn: "2026-09-24", persons: 3, injured: 2, fatalities: 0, primaryCount: 2, prior: {report: "DEMO-IN-301", unit: "2", count: 1}},
    evidence: [
      {id: "supplement", title: "Supplemental crash report", type: "Source report", text: "The supplemental fictional report changes the injury count from two to one for unit 2. It keeps the same report key."},
      {id: "initial", title: "Original report and transmission", type: "Transmission", text: "The original extract shows two injuries for unit 2. A transmission record is available for the original report only."},
      {id: "request", title: "Reconsideration request", type: "Challenge", text: "The applicant identifies the supplemental sheet that the initial reviewer considered and asks a separate reviewer to assess it."},
    ],
    age: 13, stage: "reconsideration", status: "review",
    prior: [{stage: "initial", result: "uphold", reason: "The original report and supplemental sheet were both considered. The original transmission did not include acknowledgment of the supplement.", evidenceIds: ["initial", "supplement"]}],
  },
  {
    id: "RR-1047", carrier: "Carrier J-63", jurisdiction: "Kentucky",
    title: "A delayed transmission",
    challenge: "The carrier thinks a late entry is a duplicate because it appeared during the following reporting period.",
    record: {kind: "Inspection", report: "DEMO-KY-516", unit: "1", eventOn: "2026-10-01", receivedOn: "2026-10-22", violations: 1, outOfService: 0, primaryCount: 0},
    evidence: [
      {id: "receipt", title: "Transmission retry receipt", type: "Transmission", text: "One report was accepted on the third retry, 21 days after the inspection. The earlier attempts returned delivery errors."},
      {id: "record", title: "Inspection report", type: "Source report", text: "The report has one vehicle unit and one lighting violation. The identifiers match the only accepted delivery."},
    ],
    age: 5, stage: "initial", status: "review",
  },
  {
    id: "RR-2052", carrier: "Carrier P-24", jurisdiction: "Missouri",
    title: "Separate vehicles under one crash report",
    challenge: "The requestor claims two records under one report number are duplicates. The final reviewer should compare the vehicle units.",
    record: {kind: "Crash", report: "DEMO-MO-778", unit: "2", eventOn: "2026-09-20", receivedOn: "2026-09-22", persons: 2, injured: 1, fatalities: 0, primaryCount: 1, prior: {report: "DEMO-MO-778", unit: "1", count: 0}},
    evidence: [
      {id: "units", title: "Crash report vehicle-unit sheet", type: "Source report", text: "Units 1 and 2 are separate vehicles in the same fictional collision. Unit 2 has one injury. Unit 1 has zero."},
      {id: "rows", title: "Accepted crash rows", type: "Transmission", text: "Both accepted rows have the same report number. Their vehicle-unit identifiers differ."},
    ],
    age: 43.2, stage: "final", status: "review",
    prior: [
      {stage: "initial", result: "uphold", reason: "The two rows have different vehicle-unit identifiers.", evidenceIds: ["rows"]},
      {stage: "reconsideration", result: "uphold", reason: "The unit sheet independently confirms the rows refer to separate vehicles.", evidenceIds: ["units", "rows"]},
    ],
  },
  {
    id: "RR-1054", carrier: "Carrier T-35", jurisdiction: "Illinois",
    title: "Inspection received before its event date",
    challenge: "The applicant says the date was transposed during data entry. A signed copy was requested at initial review.",
    record: {kind: "Inspection", report: "DEMO-IL-092", unit: "1", eventOn: "2026-10-14", receivedOn: "2026-10-11", violations: 3, outOfService: 1, primaryCount: 1},
    evidence: [
      {id: "header", title: "Imported inspection header", type: "Transmission", text: "The transmitted date precedes the event date by three days. The original source PDF is pending in this exercise."},
      {id: "planned", title: "Requested signed copy", type: "Challenge", text: "The intake reviewer asked for the signed report to confirm the event date."},
    ],
    age: 9.2, stage: "initial", status: "review", paused: 2,
  },
  {
    id: "RR-2027", carrier: "Carrier H-11", jurisdiction: "Indiana",
    title: "Vehicle disposition corrected",
    challenge: "The fictional incident was marked tow-away even though the signed report says the vehicle remained drivable and left under its own power.",
    record: {kind: "Crash", report: "DEMO-IN-264", unit: "1", eventOn: "2026-09-03", receivedOn: "2026-09-05", persons: 1, injured: 0, fatalities: 0, primaryCount: 0},
    evidence: [
      {id: "report", title: "Disposition block of crash report", type: "Source report", text: "The field officer marked drove away. The imported tow-away indicator disagreed with the disposition block."},
    ],
    age: 15, stage: "final", status: "closed",
    prior: [
      {stage: "initial", result: "uphold", reason: "The intake reviewer recorded the original extract as submitted.", evidenceIds: ["report"]},
      {stage: "reconsideration", result: "uphold", reason: "The reviewer retained the source classification pending senior review.", evidenceIds: ["report"]},
      {stage: "final", result: "correct", reason: "The signed disposition block supports a correction to drove away.", evidenceIds: ["report"]},
    ],
  },
];

const ROLES = {initial: "Intake reviewer", reconsideration: "Independent reviewer", final: "Senior reviewer"};

export function seedCases(now) {
  return FIXTURES.map((fixture) => {
    const start = now - fixture.age * day;
    const audit = [{at: date(start - (fixture.prior?.length ?? 0) * 2 * day), actor: "Requestor", action: "Challenge submitted",
      stage: "initial", note: "Synthetic challenge opened for review.", evidenceIds: []}];
    for (const [i, prior] of (fixture.prior ?? []).entries()) {
      audit.push({at: date(start - (fixture.prior.length - i - 1) * day), actor: ROLES[prior.stage],
        action: prior.result === "correct" ? "Correction approved" : "Record upheld",
        stage: prior.stage, note: prior.reason, evidenceIds: prior.evidenceIds});
    }
    if (fixture.prior?.length && fixture.status === "review") {
      audit.push({at: date(start), actor: "Requestor", action: "Next review requested",
        stage: fixture.stage, note: "Case routed to an independent reviewer.", evidenceIds: []});
    }
    const pausedAt = fixture.paused ? date(now - fixture.paused * day) : null;
    if (pausedAt) audit.push({at: pausedAt, actor: "Intake reviewer", action: "More evidence requested", stage: "initial",
      note: "Please provide the signed inspection report so the event date can be confirmed.", evidenceIds: []});
    return {
      id: fixture.id, stage: fixture.stage, status: fixture.status, startedAt: date(start),
      pausedMs: 0, pausedAt, asked: Boolean(pausedAt), audit,
      decision: fixture.status === "closed" ? fixture.prior.at(-1).result : null,
      decidedAt: fixture.status === "closed" ? date(start) : null,
    };
  });
}
