# InternPilot AI — Judge Demo Runbook

Date: 2026-12-07

## Demo objective

Show one verifiable workflow, not a long feature tour:

**job requirement → candidate decision → explainable score → generated claim → original-CV evidence → final verified wording → export**

The differentiator is the evidence chain and the candidate's control over scoring inputs. Do not position InternPilot as a guaranteed ATS pass, a perfect fact checker, or a live job-discovery platform.

**Demo fixture note:** The fictional Judge Demo preloads simulated candidate decisions for explicit, source-verified JD requirements so its displayed rubric score is consistent with the ledger. Unverified or inferred proposals remain pending. This is a prepared sample scenario, not a real candidate's recorded choices; live analyses start with requirements pending until the candidate reviews them. The deterministic Judge Demo loads without Gemini, but its Recalculate button currently submits the full analysis request to the server and requires a working, approved Gemini configuration. Do not use that button during an offline fallback demo. Demonstrate candidate decision changes and score recalculation only in an approved live-analysis session; otherwise explain the scoring gate and use the deterministic pipeline tests as engineering evidence, not as a live UI recalculation.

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
- In the offline deterministic demo, point out the preloaded accepted decisions and explain that pending/rejected/inferred items are excluded from skill scoring; do not change a decision unless you are prepared to run the full server analysis. In an approved live-analysis session, accept one source-verified requirement, reject another, then recalculate and show the score change.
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

This runbook describes the draft PR implementation. The public Render service currently tracks `main`; the draft PR changes are not live. Do not claim the live URL contains these changes until the dependent PRs are reviewed, approved, merged, and a deployment is verified.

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
