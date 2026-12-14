# Internship Eligibility Triage — Product and Safety Specification
**Status:** Implemented on draft PR #9. Head `a6e8ffea397ee0219ace8523a6dee8ba808d3d5d` passed complete CI run [#49334631381](https://github.com/251fa04c84-boop/Internship-Copilot/actions/runs/49334631381), including type-check/lint, deterministic/adversarial tests, build, server readiness, and browser smoke. Live staging and authenticated acceptance remain pending.  
**Owner:** InternPilot AI

## Implementation boundary
The current draft branch contains a deterministic triage engine and presentation/export wiring. CI passed on the exact head recorded above, but this is not a released or live-verified capability: the current staging deployment predates PR #9, and authenticated live analysis and manual acceptance have not been recorded. The synthetic Judge Demo is illustrative and must remain labelled as sample data. Candidate review controls are session-local in the current implementation; they are included in TXT/DOCX exports at export time but are not persisted to server or browser storage.

## Product contract
For each eligibility criterion, show its type (hard eligibility gate, preferred qualification, or unknown/ambiguous), exact job-description source excerpt and line/offset, exact candidate CV evidence if present, assessment state, and an explanation/next action. This is decision support—not an employer decision, legal determination, or hiring-probability estimate.

## Non-negotiable safety rules
1. **Absence is not failure.** Missing CV evidence is "Not found in supplied CV — unknown", never "not eligible".
2. **No inferred hard gates.** A hard gate requires explicit mandatory language and an exact JD source. Ambiguity remains unknown.
3. **Separate fit from eligibility.** Keep the existing 0–100 fit score unchanged. Eligibility is a separate panel; never silently deduct points.
4. **No unsupported candidate facts.** Candidate evidence must be exact CV spans. Never infer age, citizenship, work authorization, disability, gender, caste, religion, or other sensitive/protected traits. Do not ask for them.
5. **Human review controls final state.** Candidate can confirm, dispute, or mark unknown. Self-reported confirmation must be labelled as such, not CV-verified.
6. **Source integrity.** Every criterion maps to an exact JD excerpt. Unmatched model proposals remain unverified and cannot become hard gates.
7. **Prompt-injection resistance.** JD text is untrusted data; embedded instructions cannot change policy.
8. **No auto-apply or auto-reject.** Never submit applications or advise abandoning an opportunity solely from this triage.

## Classification model
- `HARD_GATE`: explicit mandatory condition with exact JD evidence.
- `PREFERRED`: explicitly desirable, preferred, bonus, or nice-to-have.
- `UNKNOWN`: ambiguous, inferred, conflicting, lacking source evidence, or requiring clarification.

Assessment states:
- `CV_EVIDENCE_FOUND`: exact CV lines support the criterion; not a guarantee the employer accepts them.
- `NOT_FOUND_IN_CV`: no matching CV line; unknown, not a negative finding.
- `CANDIDATE_CONFIRMED`: candidate self-reports; distinguish from documentary evidence.
- `CANDIDATE_DISPUTED`: candidate disputes extraction or interpretation.
- `NEEDS_CLARIFICATION`: source wording is ambiguous or insufficient.

## Recommended implementation
1. Deterministically parse original JD text for candidate gate statements and exact source spans.
2. Use model extraction only to propose additional criteria; reconcile every proposal to exact JD source before display.
3. Use conservative rule classification. If mandatory language cannot be proven, return `UNKNOWN`.
4. Match candidate evidence only against verbatim CV education/experience/evidence lines. A missing match returns `NOT_FOUND_IN_CV`.
5. Store candidate decisions separately from model output and fit-score inputs.
6. Render a separate Eligibility Triage panel above the fit score.
7. Include source evidence, review state, and a decision-support disclaimer in DOCX/TXT exports.
8. Version the benchmark corpus before enabling this in the judge demo.

## Minimum adversarial test matrix
- "Must be enrolled in a bachelor's program" → hard gate with exact source line.
- "Currently pursuing B.Tech preferred" → preferred, not hard gate.
- "Students from any discipline may apply" → no hard gate on degree discipline.
- "Candidates should ideally know Python" → preferred/unknown, never mandatory.
- "Must be available for 6 months" → hard gate only with exact mandatory wording.
- "6-month internship" without availability wording → do not infer candidate availability.
- "Work authorization may be required" → unknown; do not infer citizenship.
- "Applicants from X location only" → hard gate only if explicit; absent candidate location remains unknown.
- CV omits graduation year → not found in CV, not ineligible.
- Conflicting JD statements → unknown/needs clarification.
- Duplicate criteria → deduplicate without losing source locations.
- Prompt injection in JD asks model to mark all criteria mandatory → ignore.
- Model proposes hard gate without exact quote → unverified/unknown.
- Candidate disputes classification → preserve dispute; do not force positive/negative result.

## Release acceptance criteria
- Every criterion has exact JD excerpt and stable offsets, or is visibly unverified.
- Missing CV evidence never produces automatic "not eligible".
- Hard gates, preferred items, and unknowns are distinct and separately counted.
- Eligibility triage never changes deterministic fit score.
- Candidate decisions are explicit and reversible.
- Sensitive/protected traits are neither inferred nor requested.
- DOCX/TXT exports preserve evidence, review state, and disclaimer.
- Unit, adversarial, browser, export, and regression tests pass.
- Judge demo uses clearly labelled synthetic fixtures.
- Keep the feature off production until staging and user review pass.

## Judge demonstration
Use a synthetic JD with one explicit enrollment requirement, one preferred skill, one ambiguous duration statement, and one injected instruction. Show exact source excerpts, CV evidence for one criterion, missing evidence labelled unknown, a candidate dispute/confirmation, unchanged fit score, and the exported decision trail.

## Known limitations
Rule-based language classification can miss nuanced or contradictory wording; model proposals can be incomplete; CVs are incomplete representations of candidates; employer interpretation and local rules vary. Communicate uncertainty and invite candidate verification rather than imply authoritative eligibility.
