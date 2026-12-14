# InternPilot AI — First-Prize Execution Decisions
**Decision record:** 14 December 2026  
**Competition:** BuildWithBold India 2026 — Agentic AI + Full-Stack Product Engineering

## North-star positioning
**The evidence-first internship decision platform that proves whether a candidate meets a job's requirements—and explains every score and generated claim.**

Do not position InternPilot as another generic AI resume writer, job-board crawler, or "8-agent" demo. Agent count is implementation detail, not customer value.

## Strategic choices (locked unless new evidence disproves them)
1. **Win on evidence integrity, not feature breadth.** Keep source-linked JD requirements, candidate approval, deterministic scoring, claim-level CV provenance, post-Critic re-verification, and proof-carrying exports as the signature workflow.
2. **Add one high-value product capability: internship eligibility triage.** For each requirement, classify it as (a) hard eligibility gate, (b) preferred qualification, or (c) unknown/needs clarification. Show the exact JD excerpt, candidate evidence, confidence/unknown reason, and candidate decision. Never infer eligibility from missing CV text; mark it unknown. Hard gates must be visibly separate from the 0–100 fit score so a high score cannot hide a disqualifying condition.
3. **Make every important result auditable.** Each score component must show its input, rule, arithmetic, and source. Every generated claim must resolve to source CV evidence or be rewritten/removed. Keep user approval before any application submission; do not add auto-apply.
4. **Prove reliability with a reproducible benchmark, not marketing claims.** Use a versioned, labelled synthetic benchmark with explicit expected outcomes for requirement extraction, eligibility classification, claim verification, numeric/context checks, and score calculations. Publish per-category TP/FP/FN, precision/recall, and known limitations. Never describe synthetic performance as real-world accuracy.
5. **Ship the three promised round improvements with visible proof.** Verification clarity, analysis reliability, and application usability each need a judge-visible before/after and a corresponding test/evidence artifact.
6. **Freeze architecture and feature sprawl.** Do not add agents, job-board scraping, ATS auto-submit, Gmail automation, or broad integrations before the core live workflow is proven. No new runtime dependency unless it removes a demonstrated blocker and passes security/license review.

## Judge-demo sequence (target 90–120 seconds)
1. Open the live staging app and identify the workflow as an internship decision, not a resume rewrite.
2. Paste a sample internship JD containing one fabricated or unsupported requirement. Show the exact source excerpt and classify it as unsupported/unknown; do not let it silently affect the score.
3. Review candidate evidence and accept/reject a legitimate requirement. Show the deterministic score changing for the explained reason.
4. Generate a tailored bullet containing an unsupported metric/tool in a controlled fixture. Show the verifier and post-Critic pass flagging, rewriting, or removing it against the exact CV line.
5. Open the proof dossier and show the requirement ledger, score arithmetic, claim provenance, and removed-claim exclusion in the DOCX/TXT export.
6. Close with benchmark results, test run, privacy boundary, and the limitation that synthetic tests are not real-world accuracy.

## Release gates — in this order
### Gate 1: live staging functionality
- Staging must have its own correctly configured Gemini secret and allowed model; do not modify the shared Supabase project's global Auth/SMTP settings.
- Verify health reports provider configured without exposing secret values.
- Complete at least three end-to-end analyses with distinct CV/JD fixtures; verify stream completion, structured errors, timeout/cancellation, retry, and export.
- Staging auto-deploy is disabled. Latest observed live deploy is `55650d319320850b427be9907417923c8cec95ba`, older than PR #9 head `a6e8ffea397ee0219ace8523a6dee8ba808d3d5d`. Verify the exact service/branch and obtain owner approval before any manual staging deploy.
- Production tracks main and auto-deploys on commits. Never push/merge to main or trigger production deploy without explicit approval.

### Gate 2: auth and account isolation
- PR #6 auth, PR #8 tracker isolation, and PR #9 eligibility triage remain draft/open and unmerged. PR #9 head `a6e8ffea397ee0219ace8523a6dee8ba808d3d5d` passed full CI run [#49334631381](https://github.com/251fa04c84-boop/Internship-Copilot/actions/runs/49334631381), including type-check/lint, deterministic/adversarial suite, build, readiness, and browser smoke. Live identity isolation and authenticated quota acceptance are still not established by CI.
- Review dependency chain and all PR checks before merge. Merge only after explicit owner approval.
- Verify same-browser sign-out/account-switch: account A tracker never appears for B; sign-out clears sensitive transient state; account B gets only B's tracker namespace.
- Verify server-side quota isolation with two valid accounts and ensure client-supplied userId/role cannot override verified identity.
- Document that browser-local tracker namespacing is not server-side authorization for future cloud-persisted records.

### Gate 3: benchmark and evidence pack
- Label benchmark cases before running; include positive and adversarial cases and expected outputs.
- Report raw counts and per-category precision/recall/F1, with confidence limitations and no cherry-picking.
- Validate exports manually for readability and verify REMOVED claims never appear.
- Capture screenshots/video from actual staging behavior only; never present mocked CI flows as live Gemini results.

### Gate 4: judge readiness
- Complete all three promised round improvements.
- Rehearse the 90–120 second flow on a clean browser profile and mobile viewport.
- Prepare concise answers on privacy, hallucination controls, deterministic vs model-assisted stages, failure handling, and limitations.
- Freeze feature scope before submission; prioritize no crashes, clear states, accessible mobile UX, and fast recovery.

## Current verified state (14 December 2026)
- PR #8 head: 093f3bf8189aba2c0800c5f0ebf66a0be5fa3316.
- GitHub Actions run #776 (49207145228): **success**. Type-check/lint, 240 deterministic/adversarial tests (0 failed, 1 skipped), production build, server readiness, and Playwright browser smoke all completed successfully.
- PR #8 remains draft/open and targets PR #6's auth feature branch; PR #6 remains draft/open and targets main.
- Staging Render service: auto-deploy disabled; latest observed live deploy `55650d319320850b427be9907417923c8cec95ba`, older than PR #9 head. Production Render service: auto-deploy enabled, tracks main; no production action was taken.
- Latest PR #9 CI is green. Live Gemini success, same-browser account-switch, live quota isolation, manual TXT/DOCX export acceptance, held-out evaluation, and full judge-flow recording remain unverified. Do not claim them complete.
- No production deployment or shared Supabase project-wide configuration change is authorized by this decision record.

## Decision rule
A feature is accepted only if it improves a named judging dimension, is visible in the core demo, has deterministic tests or a clearly documented live validation, and does not weaken privacy, correctness, or reliability. Otherwise defer it.
