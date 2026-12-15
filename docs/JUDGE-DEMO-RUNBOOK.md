# InternPilot AI — Judge Demo Runbook

Date: 2026-12-15

## Demo objective

Show one verifiable workflow, not a long feature tour:

**job requirement → candidate decision → explainable score → generated claim → original-CV evidence → final verified wording → export**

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

### 1:10–1:45 — Explain the score

Show the score breakdown:

- Required skills: 45 points maximum
- Project/experience depth: 25 points maximum
- Preferred skills: 15 points maximum
- Education: 15 points maximum

Explain that the rubric is deterministic code-side scoring over the reviewed inputs, not an LLM's unsupported opinion. A score is a decision aid, not a prediction of hiring success.

### 1:45–2:30 — Demonstrate claim verification

Use the supplied deterministic example where a typical generated bullet introduces an unsupported technology and distorts a metric.

Show:
- the original CV evidence line;
- the unsupported portion detected by the verifier;
- the revised/removed wording;
- the independent post-Critic verification result.

Say: “The verifier checks the final revised text against the original CV again. It does not treat the writer or critic as its own source of truth.”

Avoid claiming that deterministic matching can understand every semantic nuance or guarantee that every statement is true.

### 2:30–3:00 — Close with the audit trail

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
| “The verifier checks generated claims against the original CV and rechecks post-Critic text.” | “Hallucinations are impossible” or “100% accurate.” |
| “Detected unsupported claims are flagged, rewritten, or removed before export.” | “Every semantic falsehood is guaranteed to be caught.” |
| “The app does not persist CV/JD text in its own browser storage or application database/disk paths described in the privacy documentation.” | “Your data is never retained by any provider.” |
| “The current CI validates deterministic behavior, build/readiness, and mocked browser interactions.” | “CI proves live Gemini works in production.” |

## Current release caveat

The evidence-first UX, candidate-controlled requirement ledger, tracker, and DOCX/CSV export are included in the `main` release `0cc8894` and deployed at https://internship-copilot-sz6x.onrender.com. The release's GitHub Actions push workflow [#725](https://github.com/251fa04c84-boop/Internship-Copilot/actions/runs/49097503924) passed type-check/lint, deterministic/adversarial tests, production build, server readiness, and browser smoke. The offline workflow sets `RUN_LIVE_GEMINI_TEST=false`; it does not prove a real Gemini request. Use the deployed site for the current product walkthrough, but describe the Judge Demo as a deterministic fixture unless a separate live CV/JD run has been completed and recorded.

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

- [ ] Open the deployed `main` build at https://internship-copilot-sz6x.onrender.com and confirm the visible release matches the current product. Do not present the deterministic Judge Demo as live Gemini output.
- [ ] Use the deterministic Judge Demo and confirm the visible sample-data label before discussing candidate details. All names, employers, institutions, roles, and metrics in this scenario are fictional fixture data.
- [ ] Confirm the requirement ledger shows source excerpts and distinguishes explicit requirements from inferred proposals. Explain that the preloaded accepted decisions belong only to this fictional fixture.
- [ ] Change one verified explicit requirement decision and invoke the local sample-score recalculation. Point out that this recalculates the rubric only; it does not rerun the agents or regenerate outputs.
- [ ] Open one tailored bullet's evidence inspection. Trace the original CV line, the submitted claim, the unsupported detail, and the final approved wording. Then show the post-Critic Pass 2 result.
- [ ] Open the final communication audit and inspect sentence-level evidence before showing the export control.
- [ ] Export the verified dossier only after reviewing the final accepted content. Confirm that the exported file is the one being shown; do not imply that a browser-only demonstration proves a successful provider call.
- [ ] Keep the safe fallback ready: return to the deterministic fixture, state plainly that it is not live Gemini analysis, and continue the evidence-chain walkthrough without repeated retries.

### Evidence boundary for the demo

Release validation on 2026-12-13 is commit `0cc889495f23b52fd85cf6da7570638ab464c419`, with successful GitHub Actions push workflow [#725](https://github.com/251fa04c84-boop/Internship-Copilot/actions/runs/49097503924). The workflow's type-check/lint, deterministic/adversarial suite, production build, server readiness, and Playwright browser smoke all passed. The live Gemini test is intentionally disabled in this offline workflow. This is evidence for the tested deterministic and browser paths only—not proof of a successful live provider call or real-world semantic accuracy.

These results support claims about the tested deterministic code paths, build/readiness, and mocked browser interactions. They do not establish successful live Gemini credentials/model/quota/provider behavior, real-world semantic accuracy, or production availability of the draft branch. Do not describe the skipped live test as passed.


## Detailed synthetic proof crosswalk

The older `JUDGE_DEMO_GUIDE.md` contains a longer 12-checkpoint walkthrough. This section preserves its unique test narrative in the canonical runbook so the guide can later be archived only after a reviewer confirms no unique operational material remains. All names, organizations, metrics, and job details in this scenario are fictional.

1. **Synthetic inputs:** confirm the `[SAMPLE]` label and the fictional Aarav Sharma / Veridian Cloud Systems India pair. Never present it as a real candidate.
2. **Pipeline stages:** the prepared demonstration displays the eight-agent workflow across nine stages, including the second verification pass. Explain that deterministic Judge Demo output is not evidence of a live Gemini call.
3. **Requirement extraction:** inspect required versus preferred skills and source evidence. Do not imply that every extracted item is correct without source review.
4. **Deterministic scoring:** show the 100-point rubric and awarded/deducted points. The score is deterministic only after its inputs are fixed and reviewed.
5. **Tailored bullets:** show the target requirement attached to each proposed bullet.
6. **Atomic evidence inspection:** open the claim drawer and trace the source CV line, submitted claim, matched span, unsupported details, and final wording.
7. **Unsupported technology:** show a fabricated technology such as Kubernetes being removed when it is not evidenced by the relevant CV experience.
8. **Numeric integrity:** demonstrate why a latency value such as `420ms` cannot be converted into a percentage/revenue claim such as `420%`.
9. **Critic attack:** show the prepared Critic injection attempting to add an unsupported employer, project, or metric.
10. **Pass 2 interception:** show the independent second verification stage rejecting the injected content against the original CV.
11. **Outreach audit:** inspect email subject, email body, and LinkedIn sentences independently; distinguish factual claims from greetings/closings.
12. **Final dossier:** show the improvement checklist and TXT/DOCX export only after reviewing the final accepted output; confirm removed claims are absent.

### Reproducibility note

The authoritative executable regression command is `npm test` (see the current package scripts). The exact pass/fail/skip counts must be taken from the CI run for the commit being demonstrated. Do not reuse historical counts from this guide as current results. The deterministic Judge Demo is a fixture, and the optional live Gemini path remains a separate validation item.


## Regression-suite coverage map

Use `npm test` for the executable suite. The current test runner includes coverage in these areas; exact pass/fail/skip counts must come from the workflow for the commit under review.

- **Evidence provenance:** authentic source-line binding, atomic claim IDs, source spans, unrelated-line exclusion, multi-claim attribution, paraphrase handling, and cross-project/employer metric-splice rejection.
- **Numeric integrity:** values, unit categories, scale, subject association, and before/after direction (including latency/time, percentage, counts, team size, and duration).
- **Outreach:** independent email-subject and sentence checks for email/LinkedIn content, across supported tone variants.
- **Post-Critic verification:** adversarial injections of technologies, employers, metrics, organizations, achievements, and altered quantities are checked again against the original CV.
- **Fit scoring:** deterministic rubric repeatability and evidence-tier weighting, including the distinction between a skills-list-only mention and project/employment evidence.
- **Requirement ledger:** source-backed requirement decisions, scoring eligibility, stale-state handling, and reconciliation of bullets/recommendations to approved requirements.
- **PDF and export safety:** browser PDF extraction edge cases, scanned/image-only PDF detection, and exclusion of removed claims from TXT/DOCX output.
- **Application tracker:** local metadata storage, filtering, status updates, deletion, limits, and corrupted-storage recovery.
- **API/provider boundary:** strict Origin parsing, trusted-origin configuration, proxy-hop-aware rate limiting, JSON content-type enforcement, payload limits, request cancellation, secret redaction, structured-output validation, and provider error handling.
- **Browser journey:** responsive navigation, requirement review, offline score recalculation, export gating, stale-input invalidation, cancellation, and retry. The analysis endpoint in browser smoke is mocked; it is not a live Gemini proof.

### Historical guide disposition

The former `JUDGE_DEMO_GUIDE.md` has been consolidated into this runbook: the 12-point walkthrough is now the “Detailed synthetic proof crosswalk” above, and the test coverage summary is now maintained here. Keep this runbook as the single operational judge-demo document. The separate strategy and competitive matrix documents remain supporting research references until their unique material is reviewed and consolidated; do not delete them solely to reduce file count.
