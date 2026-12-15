# InternPilot AI — Judge Demo Runbook

Date: 2026-12-07

## Demo objective

Show one verifiable workflow, not a long feature tour:

**job requirement → candidate eligibility review → explainable score → generated claim → original-CV evidence → final verified wording → export**

The differentiator is the evidence chain and the candidate's control over scoring inputs. Do not position InternPilot as a guaranteed ATS pass, a perfect fact checker, or a live job-discovery platform.

**Demo fixture note:** The fictional Judge Demo preloads simulated candidate decisions for explicit, source-verified JD requirements so its displayed rubric score is consistent with the ledger. Unverified or inferred proposals remain pending. This is a prepared sample scenario, not a real candidate's recorded choices; live analyses start with requirements pending until the candidate reviews them. The deterministic Judge Demo loads without Gemini. Its `Recalculate sample score` action recalculates only the fit-score rubric locally using the same deterministic scoring function as the server; it does not rerun the other agents or regenerate bullets, outreach, or recommendations. This is safe for an offline score-input demonstration. For a full refreshed analysis and regenerated agent outputs, use an approved live-analysis session with a working Gemini configuration.

## Before the session

- Use only the deterministic Judge Demo or a purpose-built synthetic CV and synthetic job description.
- Do not paste a real candidate's CV, contact details, private job application, or employer data into a public demo.
- Confirm the site is responsive at a phone-sized viewport and that the Analyze screen loads.
- If using live analysis, first confirm that the test environment is explicitly approved and that its Gemini configuration is working. A configured health endpoint alone is not proof that a full analysis succeeds.
- Keep the deterministic demo ready as the fallback. Do not depend on live Gemini, network latency, or a provider response to demonstrate the evidence-integrity concept.
- Have the TXT/DOCX export step available, but only export after reviewing the final accepted result.

## Three-minute judge walkthrough

### 0:00–0:30 — State the problem

“Most resume copilots optimize for a stronger-sounding application. That creates a trust problem: a generated bullet can introduce a tool, metric, seniority level, or achievement that the candidate never supplied. InternPilot makes the evidence trail part of the workflow.”

Show the Analyze screen and the short “Why This Is Different” demonstration.

### 0:30–1:10 — Show the job requirement ledger

Explain that extracted job requirements are shown with their exact JD excerpts and source locations.

- Point out the distinction between explicit required/preferred requirements and inferred mentions.
- In the offline deterministic demo, change a source-verified required/preferred requirement and use `Recalculate sample score` to show the local score update. Explain that this recalculates the rubric only; the prepared agent outputs remain unchanged. In an approved live-analysis session, use `Recalculate using my reviews` to rerun the full pipeline and refresh every agent output.
- Explain that only accepted, source-verified, explicit required/preferred skills enter the skill portion of the fit score.
- Clarify that education and project/experience evidence are separate scoring categories.

Do not imply that a candidate's click proves the skill exists in their CV. The CV evidence is evaluated separately.

### 1:10–1:40 — Show internship eligibility triage

On the eligibility-enabled branch, open the separate **Internship Eligibility Triage** panel. Show one explicit hard gate, one preferred qualification, and one unknown item with the original JD line and the matching CV evidence (or the clear “not found in supplied CV — unknown” state).

- Confirm one item as a candidate self-report, then point out the explicit label that it is not independently verified by the CV.
- Dispute another item or mark it for clarification.
- Show that these review actions do not change the 0–100 fit score.
- Explain that the current review state is session-local and is included in TXT/DOCX only when exported during that session; it is not yet persisted.

Do not present missing CV evidence as ineligibility, and do not use the triage panel to auto-reject or auto-apply.

### 1:40–1:55 — Explain the score

Show the score breakdown:

- Required skills: 45 points maximum
- Project/experience depth: 25 points maximum
- Preferred skills: 15 points maximum
- Education: 15 points maximum

Explain that the rubric is deterministic code-side scoring over the reviewed inputs, not an LLM's unsupported opinion. A score is a decision aid, not a prediction of hiring success.

### 1:55–2:35 — Demonstrate claim verification

Use the supplied deterministic example where a typical generated bullet introduces an unsupported technology and distorts a metric.

Show:
- the original CV evidence line;
- the unsupported portion detected by the verifier;
- the revised/removed wording;
- the independent post-Critic verification result.

Say: “The verifier checks the final revised text against the original CV again. It does not treat the writer or critic as its own source of truth.”

Avoid claiming that deterministic matching can understand every semantic nuance or guarantee that every statement is true.

### 2:35–3:00 — Close with the audit trail

Show the final accepted wording and the TXT or DOCX dossier's claim-level evidence notes. Emphasize that unsupported or removed claims are not silently carried into the export.

Close with: “InternPilot does not just generate a stronger application. It shows which requirements influenced the score, which claims are supported by the candidate's source material, and what was changed before the candidate submits.”

## Safe fallback if live analysis fails

1. Do not repeatedly submit requests or switch to a real CV/JD to troubleshoot during judging.
2. Load the deterministic Judge Demo and walk through the requirement/claim evidence story.
3. State clearly that this is a deterministic demonstration, not a live Gemini run.
4. If asked about live integration, distinguish what has been validated:
   - Offline deterministic tests and the production build have passed in CI.
   - Browser smoke tests exercise responsive layout, navigation, stale-report invalidation, and cancellation/retry against a mocked analysis endpoint.
   - These checks do not prove that a live Gemini request succeeds.
5. Offer to show a live run only after the approved test environment has been independently verified.

## Claims to make — and claims to avoid

| Safe, evidence-aligned claim | Avoid |
|---|---|
| “The fit score is calculated by a deterministic rubric over reviewed inputs.” | “The score predicts whether you will get hired.” |
| “The ledger exposes source excerpts and distinguishes explicit from inferred requirements.” | “The model always extracts every requirement correctly.” |
| “Eligibility triage separates hard gates, preferences, and unknowns; missing CV evidence is not treated as ineligibility.” | “The triage guarantees the candidate is eligible or ineligible.” |
| “Candidate triage review is session-local in this draft and appears in exports made during that session.” | “Candidate eligibility decisions are permanently saved or independently verified.” |
| “The verifier checks generated claims against the original CV and rechecks post-Critic text.” | “Hallucinations are impossible” or “100% accurate.” |
| “Detected unsupported claims are flagged, rewritten, or removed before export.” | “Every semantic falsehood is guaranteed to be caught.” |
| “The app does not persist CV/JD text in its own browser storage or application database/disk paths described in the privacy documentation.” | “Your data is never retained by any provider.” |
| “The current CI validates deterministic behavior, build/readiness, and mocked browser interactions.” | “CI proves live Gemini works in production.” |

## Current release caveat

This runbook describes draft PR implementation. The eligibility triage is present on PR #9 stacked on PR #8; it is not live on the public Render deployment. The public Render service currently tracks `main`; the draft PR changes are not live. Do not claim the live URL contains these changes until the dependent PRs are reviewed, approved, merged, and a deployment is verified.

## Judge Q&A

**Why is this different from an ATS score tool?**

The score is only one step. The requirement ledger records which JD evidence the candidate approved, and the claim verifier records which original-CV evidence supports the final generated wording.

**Can the model invent a requirement?**

A model proposal without a matching source excerpt remains unverified/inferred and is not eligible for the explicit required/preferred skill score.

**Does accepting a JD requirement mean the candidate has that skill?**

No. Acceptance is the candidate's decision about whether the requirement should be considered. CV evidence is evaluated separately.

**Does the verifier guarantee truth?**

No. It uses deterministic evidence checks and a second verification pass to reduce unsupported claims. It cannot guarantee that every possible semantic error is detected.

**Is live Gemini proven by the current CI?**

No. The optional live test is skipped in offline CI. The browser cancellation/retry test uses a mocked endpoint. A credentialed integration test in an approved safe environment remains a separate release-validation item.


## Operator preflight checklist — 2026-12-09

Complete this checklist before screen-sharing. It is an operator aid, not a substitute for a live product test.

- [ ] Open the exact build intended for judging. The public Render service currently follows `main`; the draft PR implementation is not available there until reviewed, merged, and deployed. Do not use the public URL as proof of the draft branch.
- [ ] Use the deterministic Judge Demo and confirm the visible sample-data label before discussing candidate details. All names, employers, institutions, roles, and metrics in this scenario are fictional fixture data.
- [ ] Confirm the requirement ledger shows source excerpts and distinguishes explicit requirements from inferred proposals. Explain that the preloaded accepted decisions belong only to this fictional fixture.
- [ ] Change one verified explicit requirement decision and invoke the local sample-score recalculation. Point out that this recalculates the rubric only; it does not rerun the agents or regenerate outputs.
- [ ] Open one tailored bullet's evidence inspection. Trace the original CV line, the submitted claim, the unsupported detail, and the final approved wording. Then show the post-Critic Pass 2 result.
- [ ] Open the final communication audit and inspect sentence-level evidence before showing the export control.
- [ ] Export the verified dossier only after reviewing the final accepted content. Confirm that the exported file is the one being shown; do not imply that a browser-only demonstration proves a successful provider call.
- [ ] Keep the safe fallback ready: return to the deterministic fixture, state plainly that it is not live Gemini analysis, and continue the evidence-chain walkthrough without repeated retries.

### Evidence boundary for the demo

Historical baseline (2026-12-09): commit `35686fe339c8e4dce7063fe2f72fe62d5e36874f` passed workflow runs [#493](https://github.com/251fa04c84-boop/Internship-Copilot/actions/runs/48328683160) and [#494](https://github.com/251fa04c84-boop/Internship-Copilot/actions/runs/48328703301), with 228 deterministic tests passed and one optional credentialed Gemini test skipped. This is retained as historical evidence, not the current release baseline.

Latest PR #9 baseline (2026-12-14): commit `a6e8ffea397ee0219ace8523a6dee8ba808d3d5d` passed complete GitHub Actions run [#49334631381](https://github.com/251fa04c84-boop/Internship-Copilot/actions/runs/49334631381): dependency install, TypeScript/lint, deterministic/adversarial suite, production build, server readiness, and Playwright browser smoke. This proves the CI-covered draft-branch paths only; it does not prove live Gemini inference, authenticated account isolation, or staging deployment of this commit.

These results support claims about the tested deterministic code paths, build/readiness, and mocked browser interactions. They do not establish successful live Gemini credentials/model/quota/provider behavior, real-world semantic accuracy, or production availability of the draft branch. Do not describe the skipped live test as passed.

## Release acceptance matrix — 2026-12-14

This matrix separates completed automated checks from live acceptance that has not yet been performed.

| Area | Current evidence | Release acceptance still required |
|---|---|---|
| PR #9 code quality | Latest head `a6e8ffea397ee0219ace8523a6dee8ba808d3d5d`; workflow [#49334631381](https://github.com/251fa04c84-boop/Internship-Copilot/actions/runs/49334631381) passed all steps, including type-check/lint, deterministic/adversarial suite, build, readiness, and Playwright browser smoke. | CI evidence is current for this head. Keep PR draft until dependency review and owner approval; future code changes will require fresh CI. |
| Staging deployment | Render staging service is on branch `feature/eligibility-triage-engine-2026-12-14`, but the latest live deploy is commit `55650d319320850b427be9907417923c8cec95ba`. Auto-deploy is disabled. | A deliberate staging deploy of the reviewed PR head is required before claiming this code is live. Do not deploy automatically as part of this runbook. |
| Gemini inference | Prior health check showed `geminiConfigured: true`, which only proves configuration presence. | In an approved staging session, complete one synthetic CV/JD analysis and confirm all stages finish; inspect provider errors and the final report. |
| Two-user tracker isolation | Unit coverage verifies separate user namespaces and preserves unscoped legacy records. | Sign in as account A, create a synthetic tracker record, sign out, sign in as account B, and verify A's record is absent. Create B's record, switch back, and verify each account sees only its own record. |
| Export behavior | Deterministic TXT/DOCX generation and browser visibility checks pass in CI. | Download both files in a real staging browser session and open them to verify section numbering, triage evidence, and disclaimer. |
| Performance | The application now reports end-to-end analysis duration. No authenticated live run has been timed. | Record at least three comparable synthetic runs; report each duration and median. Do not claim a 60–120 second target until measured. |
| Demo evidence | Deterministic Judge Demo is available as a fallback. | Capture the final staging build, one successful live run if available, export files, and the exact tested commit SHA. |

### Live analysis performance worksheet

Use only the approved staging build and synthetic CV/JD inputs. Do not include real candidate data in timing notes.

| Run | Build commit | Cache state | Start (local time) | End (local time) | Reported duration (s) | Outcome / provider error |
|---|---|---|---|---|---:|---|
| 1 |  | Cold |  |  |  |  |
| 2 |  | Warm |  |  |  |  |
| 3 |  | Warm |  |  |  |  |

**Measurement rules**

1. Confirm the staging URL, deployed commit SHA, authenticated test identity, and synthetic fixture before each run.
2. Start timing when the user invokes analysis; stop when the complete report and final verifier state are visible.
3. Record both wall-clock time and the duration displayed by the application. If they differ, preserve both values and investigate; do not silently substitute one.
4. Record failed, timed-out, or retried runs. Do not discard slow runs from the median.
5. Calculate the median only after three completed comparable runs. Report the individual results, median, and any failures together.
6. A configured Gemini key or successful health endpoint is not evidence of successful inference. Confirm a completed provider-backed analysis.

**Current result:** No authenticated live timing measurements have been recorded. The 60–120 second objective remains unverified.

### Safe two-account acceptance procedure

1. Use two test identities that the operator controls. Do not share passwords, OTPs, session cookies, or access tokens.
2. Sign in as account A and add a clearly synthetic tracker entry such as `Isolation Test A`.
3. Sign out using the app's sign-out control. Confirm the tracker clears before another identity is signed in.
4. Sign in as account B. Confirm `Isolation Test A` is not visible; add `Isolation Test B`.
5. Sign out, sign back in as account A, and confirm only A's entry is visible.
6. Repeat after a page refresh. Record the tested commit and browser, without capturing personal data.

**Stop conditions:** If the wrong account's record appears, if tracker state remains visible while signed out, or if auth identity is uncertain, stop acceptance and preserve the evidence. Do not attempt to repair data by manually editing localStorage.

### Current staging boundary

As of 2026-12-14, Render reports the latest staging deployment as live at commit `55650d319320850b427be9907417923c8cec95ba` (deploy `dep-dcfvbojncjis73eu3o50`); auto-deploy is disabled. This is older than PR #9 head `a6e8ffea397ee0219ace8523a6dee8ba808d3d5d`. Do not claim PR #9 is deployed. Live Gemini inference, same-browser account switching, live per-user quota isolation, and manual export acceptance remain pending. Keep production untouched; staging deployment also requires deliberate owner approval.
