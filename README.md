# Roadside Review Workbench

[Open the live demo](https://roadside-review-workbench.vercel.app/) · [Evaluation and accessibility](https://roadside-review-workbench.vercel.app/evidence/) · [Threat model](docs/threat-model.md)

Review fictional roadside inspection and crash challenges. A state reviewer can compare an imported record with evidence, record a reasoned outcome, or request more evidence. A separate persona handles each subsequent review.

This is a portfolio demonstration with masked carrier names and made-up source documents. Not affiliated with FMCSA.

## Walk through an inspection

1. Start a demo workspace and open **RR-1041**. The imported report shows three out-of-service violations and two total violations.
2. Open the signed inspection sheet. It supports one out-of-service violation.
3. Record a disposition, select the evidence you relied on, and explain the reasoning. The audit log saves the reviewer role, action, timestamp and evidence references.
4. Switch to **Requestor** to request reconsideration. Switch to **Independent reviewer** to act on that stage. The final review uses the **Senior reviewer** role.

The clock models 21 calendar days for initial review and reconsideration and 45 for final review. Asking the requestor for evidence pauses the current stage. A response resumes its remaining time. The demo displays timestamps in UTC. [FMCSA implementation bulletin](https://www.fmcsa.dot.gov/newsroom/fmcsa-announces-all-50-states-have-implemented-reformed-dataqs-review-process-enhancing) · [Federal Register notice](https://www.federalregister.gov/d/2026-07429)

## Evaluation

The detector flagged 115 of 150 synthetic errors and 50 of 450 valid records. On this fixture set, the false-positive rate was **11.11%** and the false-negative rate was **23.33%**. Valid late transmissions accounted for the false positives. An incorrect carrier attribution or tow-away value can look coherent in the imported fields. Those errors remain visible in a signed source report for a human to verify. [Raw benchmark](public/evidence/benchmark.json)

The source profiler sampled 500 public rows each from FMCSA inspection, crash and census datasets. It retrieves only the profiled columns and publishes aggregate counts. [Source profile](public/evidence/source-profile.json)

## Run and verify locally

Node.js 24 is required. SQLite keeps local demo workspaces between requests. A Vercel deployment uses private Blob with compare-and-swap writes.

```sh
npm ci
npm start
```

Open `http://127.0.0.1:4173`. Run `npm test` for workflow and HTTP tests, `npm run evaluate` to reproduce the fixture report, and `npm run test:browser` after installing Playwright Chromium to verify keyboard navigation, accessibility semantics and the review sequence.

## Delivery

GitHub Actions runs workflow and HTTP tests, browser checks, published benchmark parity and Terraform validation. Vercel runs tests and benchmark verification before publishing a build. [Infrastructure](infra/) · [CI workflow](.github/workflows/checks.yml)
