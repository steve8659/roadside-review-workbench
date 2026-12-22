export const CHECKS = {
  event_order: {title: "Received date precedes the event", field: "Event and received dates", explanation: "Compare the original report timestamp with the transmission receipt."},
  counts: {title: "Reported totals are inconsistent", field: "Violation or person counts", explanation: "Reconcile the imported counts with the fields on the signed report."},
  conflicting_copy: {title: "Two versions disagree for the same vehicle", field: "Report, vehicle unit and count", explanation: "Check the vehicle unit and which version the agency accepted."},
  reporting_lag: {title: "More than 14 days between event and receipt", field: "Event and received dates", explanation: "Some late filings are valid. Check the transmission receipt and amendment history."},
};

const DAY = 86400000;

export function flagRecord(record) {
  const flags = [];
  const add = (code) => flags.push({code, ...CHECKS[code]});
  const elapsed = Date.parse(record.receivedOn) - Date.parse(record.eventOn);
  if (elapsed < 0) add("event_order");
  if (record.kind === "Inspection" && record.outOfService > record.violations) add("counts");
  if (record.kind === "Crash" && Number.isInteger(record.persons)
      && record.injured + record.fatalities > record.persons) add("counts");
  if (record.prior && record.prior.report === record.report && record.prior.unit === record.unit
      && record.prior.count !== record.primaryCount) add("conflicting_copy");
  if (elapsed > 14 * DAY) add("reporting_lag");
  return flags;
}
