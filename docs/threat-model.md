# Threat model

Roadside Review Workbench handles fictional challenges and a limited public data profile. Reviewers have separate roles within each demo workspace. A visitor can switch among the four demo personas. A state deployment would need identity-bound assignments and agency retention and access controls.

```mermaid
flowchart LR
    A["Browser"] -->|HTTPS and session cookie| B["Vercel function"]
    B -->|Scoped read and conditional write| C["Private Blob store"]
    D["Public FMCSA datasets"] -->|Projected fields| E["Aggregate profile"]
```

| Risk | Control | How to check it |
| --- | --- | --- |
| A visitor reads or edits another visitor's case history | Random per-browser workspace ID, HTTP-only cookie and private storage. The API uses the cookie to select the workspace. | Start two workspaces and compare role and case state after an edit. |
| A cross-site request acts on a session | Exact origin on mutations, SameSite cookie, and server-side write authorization. | The HTTP test sends a request from a different origin and expects rejection. |
| A reviewer skips a stage or makes two independent decisions | The server enforces the role assigned to each stage. Only the requestor can request the next review or send an evidence response. Persona switching is intentional in this demo. | Attempt an initial disposition as the senior reviewer. Complete an escalation with distinct roles. |
| Stale tabs duplicate a disposition or lose an audit entry | The revision and Blob ETag must match. Each accepted update saves the decision and audit entry together in one workspace document. Audit events have no edit or remove action. | Submit two decisions concurrently with one revision. The API accepts one and preserves one event. |
| An anomaly flag encourages a bad disposition | Rules identify the checked fields. Recording a decision requires a selected outcome, cited evidence and a written rationale. | Compare the late but valid transmission with the true count mismatch. |
| A note or a downloaded record injects unsafe markup | Plain text data is escaped before display. The profiler requests only allowlisted fields and saves aggregate counts. | Inspect the server and UI entry points. |
| Accidental sensitive data or excessive storage | The UI asks for fictional notes, limits input size, and keeps private state for a one-day session. Blob writes have a two-day expiration. | Check session expiry, input limits, and Blob configuration. |
| Dependency or deployment changes bypass validation | Locked dependencies, named browser and HTTP checks, restricted CI permissions, and a build-time test gate. | Review the Actions run and the production build for the same commit. |

Application audit events are append-only through the API. Storage administrators retain access to the underlying objects. Vercel usage limits apply to the public demo. A state deployment would need workload rate limits, verified agency identities, administrative access auditing, and agency records controls.
