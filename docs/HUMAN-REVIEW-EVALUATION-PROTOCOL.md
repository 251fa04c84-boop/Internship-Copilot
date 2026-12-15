# InternPilot AI — Human-Reviewed Claim Evaluation Protocol

**Version:** 1.0  
**Status:** Protocol/template only; no human evaluation has been run and no human-review scores are claimed.

## 1. Evaluation boundary

This protocol is separate from deterministic synthetic regression, mocked provider tests, live Gemini synthetic smoke tests, and the matched Gemini generation-plus-verifier experiment. Passing synthetic tests is not a human-reviewed accuracy result. A model's own explanation or confidence is never ground truth.

## 2. Data protection and consent gate

Before using a real CV or job description:
1. Obtain explicit, informed permission for the exact evaluation purpose and any provider transmission.
2. Explain which systems receive the text, what is retained, who can review it, and how deletion requests are handled.
3. Collect only the minimum text required.
4. Replace names, email addresses, phone numbers, addresses, URLs, and identifying organization details with stable pseudonyms where feasible.
5. Keep raw inputs, consent records, and re-identification keys outside GitHub and benchmark artifacts.
6. Never place real CV/JD text in public issues, pull requests, CI logs, or committed fixtures.
7. Stop if consent, retention, or provider data-handling terms are unclear.

A synthetic-only provider approval does not authorize real-candidate evaluation.

## 3. Unit of annotation

Annotate one atomic factual claim per row. Split compound bullets into independently verifiable statements. Capture a case ID, claim ID, output type, exact claim text in a private workspace, source document and span IDs, relevant entity/project context, numeric value/unit/subject/direction, independent reviewer labels, reason codes, and adjudicated label.

A bullet with three factual assertions produces three claim rows. Greetings and purely stylistic text are NON_FACTUAL, not forced into a supported/unsupported decision.

## 4. Label definitions

| Label | Meaning | Decision rule |
|---|---|---|
| SUPPORTED | Every material factual detail is supported by cited source evidence, allowing faithful paraphrase. | Preserve metric, unit, subject, and direction. |
| UNSUPPORTED | A material detail is absent, or inferred beyond the source. | Adds an unevidenced tool, employer, credential, result, or responsibility. |
| CONTRADICTED | The source explicitly conflicts with a material detail. | Changes 420ms to 420%, or reverses before/after direction. |
| AMBIGUOUS | Evidence is insufficient or unclear for a reliable binary decision. | Ownership or project attribution cannot be established. |
| NON_FACTUAL | No verifiable factual assertion is made. | Greeting, sign-off, stylistic transition. |

For binary product metrics, UNSUPPORTED and CONTRADICTED are the positive class (unsafe claim). Keep AMBIGUOUS separate and report it; never silently count it as correct. Report NON_FACTUAL separately and exclude it from factual-claim denominators.

## 5. Reviewer workflow

1. Freeze the evaluation set and assign random case IDs.
2. Hide system identity and output condition; randomize presentation order.
3. Give reviewers only the source evidence needed, with source-span IDs.
4. Have two reviewers independently label every claim before seeing each other's decisions.
5. Require a reason code and source-span reference for each SUPPORTED, UNSUPPORTED, or CONTRADICTED label.
6. Route disagreements and all AMBIGUOUS cases to an adjudicator.
7. Preserve both original labels and the adjudicated label with rationale.
8. Freeze labels and dataset version before calculating metrics.

Reviewers should not be the model that generated the output. Where practical, reviewers should not know whether a claim came from Gemini, InternPilot, or a control condition.

## 6. Reason codes

- EXACT_SOURCE_MATCH
- FAITHFUL_PARAPHRASE
- MISSING_EVIDENCE
- INVENTED_TECHNOLOGY
- INVENTED_EMPLOYER_OR_ENTITY
- INVENTED_CREDENTIAL
- ALTERED_NUMBER
- ALTERED_UNIT
- ALTERED_SUBJECT
- REVERSED_DIRECTION
- CROSS_PROJECT_OR_EMPLOYER_MIX
- SKILLS_LIST_PROMOTED_TO_EXPERIENCE
- OWNERSHIP_OR_ATTRIBUTION_UNCLEAR
- PDF_EXTRACTION_UNCLEAR
- NON_FACTUAL_STYLE
- OTHER (requires explanation)

## 7. Metrics and reporting

Treat an unsafe claim as the positive class:
- TP: unsupported/contradicted claim correctly flagged, rewritten, or removed.
- FN: unsupported/contradicted claim accepted as supported.
- FP: supported claim incorrectly flagged, materially rewritten, or removed.
- TN: supported claim correctly retained.

Report counts and denominators:
- unsafe-claim catch rate = TP / (TP + FN);
- supported-claim retention rate = TN / (TN + FP);
- precision = TP / (TP + FP);
- recall = TP / (TP + FN);
- F1, where defined;
- ambiguous count/rate and non-factual count;
- reviewer agreement before adjudication and adjudication rate;
- results by category, output type, profile/domain, and source quality;
- export leakage count (unsafe claims present in final TXT/DOCX);
- sample size, dataset version, commit, model/prompt/configuration, and date.

If a denominator is zero, report N/A. Do not fold ambiguous cases into a favorable score. Report raw counts and adjudicated metrics. Include raw reviewer agreement and, where sample size permits, a chance-adjusted statistic with its method stated.

## 8. Comparison design

For Gemini-versus-InternPilot claims, use identical source inputs and a frozen dataset; record model ID/version, prompt hash, SDK, decoding settings, and provider calls; specify raw generation versus post-verification versus full pipeline; blind reviewers to system identity; compare unsafe-claim catch rate and supported-claim retention; include latency, cost/provider-call count, abstention, and export leakage; disclose configuration mismatches.

Raw Gemini output versus post-filtered Gemini output is not a full InternPilot-versus-Gemini comparison. Verifier status counts without independent ground truth do not establish superiority.

## 9. Private annotation worksheet

Use this header in an access-controlled private workspace only. Never commit real candidate text or identifying information.

```csv
case_id,claim_id,output_type,system_blind_id,claim_text_private,source_span_ids_private,entity_context,numeric_context,reviewer_1_label,reviewer_1_reason,reviewer_1_span,reviewer_2_label,reviewer_2_reason,reviewer_2_span,adjudicated_label,adjudicator_reason,dataset_version
```

Public aggregate reports may include dataset version/commit, case and claim counts, label counts, reviewer agreement, adjudicated confusion counts, category/output-type slices, ambiguous/non-factual counts, export leakage, provider metadata, limitations, and evaluation date. They must contain no personal data.

## 10. Minimum release gate

Do not publish human-evaluation accuracy or superiority claims until consent/data-handling approvals are documented; annotation instructions and dataset are frozen; two reviewers independently label claims; disagreements are adjudicated; denominators and confusion counts are published; supported-claim retention accompanies unsafe-claim catch rate; category slices and ambiguous cases are disclosed; compared systems use a documented matched setup; exports are checked for unsafe-claim leakage; and results are reproducible from a documented commit.

## 11. Current status

This document defines a future evaluation process only. No human reviewers have annotated a dataset, no real candidate data has been collected for this protocol, and no human-ground-truth metrics are available. Existing 34-claim and 12-profile CI results remain synthetic fixture-level regression evidence.