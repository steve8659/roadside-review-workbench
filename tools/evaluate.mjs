import {readFile, writeFile} from "node:fs/promises";
import {flagRecord} from "../lib/flags.mjs";

const SEED = 20261222;
let seed = SEED;
const integer = (max) => {
  seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
  return Math.floor((seed / 2 ** 32) * max);
};
const dateAt = (index) => new Date(Date.UTC(2026, 8, 1) + index * 86400000).toISOString().slice(0, 10);

function inspection() {
  const day = 1 + integer(20);
  const violations = 1 + integer(6);
  const outOfService = integer(violations + 1);
  return {kind: "Inspection", report: "BENCH-I", unit: "1", eventOn: dateAt(day), receivedOn: dateAt(day + integer(8)),
    violations, outOfService, primaryCount: outOfService};
}

function crash() {
  const day = 1 + integer(20);
  const persons = 1 + integer(5);
  const injured = integer(persons + 1);
  const fatalities = integer(persons - injured + 1);
  return {kind: "Crash", report: "BENCH-C", unit: "2", eventOn: dateAt(day), receivedOn: dateAt(day + integer(8)),
    persons, injured, fatalities, primaryCount: injured};
}

const scenarios = [
  ["Routine inspection", 220, false, inspection],
  ["Multiple vehicles, distinct units", 180, false, () => ({...crash(), prior:{report:"BENCH-C", unit:"1", count:integer(5)}})],
  ["Valid delayed transmission", 50, false, () => ({...inspection(), receivedOn:dateAt(36+integer(6))})],
  ["Transposed event date", 30, true, () => ({...inspection(), receivedOn:dateAt(0)})],
  ["Duplicated out-of-service count", 30, true, () => {const row = inspection(); return {...row, outOfService:row.violations + 1};}],
  ["Inflated crash casualty count", 25, true, () => {const row = crash(); return {...row, injured:row.persons + 1};}],
  ["Conflicting copy for the same vehicle", 30, true, () => {const row = crash(); return {...row, prior:{report:row.report,unit:row.unit,count:row.primaryCount+1}};}],
  ["Wrong carrier visible only in signed evidence", 20, true, () => ({...inspection(), carrierAlias:"FICTIONAL-ALIAS"} )],
  ["Wrong tow-away value visible only in signed evidence", 15, true, () => ({...crash(), towAway:"Yes"})],
];

const counts = {tp:0, fp:0, tn:0, fn:0};
const families = scenarios.map(([name, size, wrong, create]) => {
  let flagged = 0;
  for (let i = 0; i < size; i += 1) {
    const alerted = flagRecord(create()).length > 0;
    flagged += Number(alerted);
    counts[wrong ? (alerted ? "tp" : "fn") : (alerted ? "fp" : "tn")] += 1;
  }
  return {name, records: size, knownErrors: wrong ? size : 0, flagged};
});
const percent = (numerator, denominator) => Number((100 * numerator / denominator).toFixed(2));
const report = {
  version: 1, seed: SEED, records: families.reduce((a, x) => a + x.records, 0), counts, families,
  rates: {
    falsePositive: percent(counts.fp, counts.fp + counts.tn),
    falseNegative: percent(counts.fn, counts.fn + counts.tp),
    precision: percent(counts.tp, counts.tp + counts.fp),
    recall: percent(counts.tp, counts.tp + counts.fn),
  },
};
const published = "public/evidence/benchmark.json";
const output = JSON.stringify(report, null, 2) + "\n";
if (process.argv[2] === "--check") {
  if (await readFile(published, "utf8") !== output) throw new Error("Published benchmark is stale.");
} else {
  await writeFile(process.argv[2] ?? published, output);
}
console.log(JSON.stringify({records: report.records, counts, ...report.rates}));
