# Human-review aggregate report schema

The validator checks public, aggregate-only output. It does not create labels, infer consent, or turn synthetic tests into human-evaluation evidence.

## Run

```bash
npm run validate:human-review -- path/to/human-review-aggregate.json
```

Exit codes: 0 valid; 1 report failed validation; 2 missing path or unreadable/invalid JSON.

## Required report shape

```json
{
  "reportVersion": "human-review-aggregate-v1",
  "evaluationType": "human-reviewed",
  "dataset": { "version": "frozen-v1", "frozen": true, "caseCount": 12, "claimCount": 40 },
  "reviewers": { "blinded": true, "independentReviewerCount": 2, "disagreementCount": 4, "adjudicatedDisagreementCount": 4 },
  "labelCounts": { "SUPPORTED": 20, "UNSUPPORTED": 8, "CONTRADICTED": 4, "AMBIGUOUS": 5, "NON_FACTUAL": 3 },
  "confusion": { "TP": 10, "FN": 2, "FP": 3, "TN": 17 },
  "metrics": {
    "unsafeClaimCatchRate": 0.833333,
    "supportedClaimRetentionRate": 0.85,
    "precision": 0.769231,
    "recall": 0.833333,
    "f1": 0.8
  },
  "categorySlices": [{ "category": "numeric_integrity", "claimCount": 8 }],
  "exportLeakageCount": 0,
  "metadata": {
    "commitSha": "0123456789abcdef0123456789abcdef01234567",
    "evaluationDate": "2026-12-15",
    "systemsCompared": ["internpilot_full_pipeline", "gemini_baseline"]
  }
}
```

The example values illustrate the schema only; they are not measured results. Confusion counts must reconcile with the adjudicated labels. Ambiguous and non-factual labels are reported separately and excluded from the binary confusion matrix.

## Privacy and integrity checks

- Reject raw claim/CV/JD fields and obvious email/phone values.
- Require a frozen dataset, at least two independent blinded reviewers, and an adjudication count no greater than disagreements.
- Recompute unsafe-claim catch rate, supported-claim retention, precision, recall, and F1 from integer confusion counts.
- Require category slices, commit/date/system metadata, and zero export leakage.
- Never place private annotation worksheets, consent records, raw CV/JD content, or re-identification keys in the repository.

A passing validator means the aggregate report is internally consistent and passes these structural/privacy checks. It does not independently prove reviewer identity, consent, blinding, annotation quality, or statistical significance. Those remain documented human-process controls.


## End-to-end evaluation handoff

1. Freeze and version the synthetic evaluation set before generating outputs. Record its version and case/claim counts.
2. Generate the blinded pack with `CLAIM_BENCHMARK_LIVE=true GEMINI_API_KEY=...` and `npm run benchmark:gemini:full-pipeline`. The default fixtures are synthetic. Do not substitute real CV/JD data unless the data subjects have given informed consent for the external Gemini processing and the evaluation.
3. Give reviewers only the blinded pack and the annotation instructions in `HUMAN-REVIEW-EVALUATION-PROTOCOL.md`. Keep the condition key private until independent labels and disagreements are frozen.
4. Obtain two independent reviews, adjudicate disagreements, and calculate the aggregate metrics from adjudicated labels. Do not invent, interpolate, or infer missing human labels.
5. Produce an aggregate-only JSON report matching the schema above. Exclude raw CV/JD text, reviewer contact details, per-claim annotations, consent records, and the private condition key.
6. Run the validator locally with `npm run validate:human-review -- path/to/human-review-aggregate.json`. A pass confirms structural consistency and basic privacy checks only; it is not evidence that the human process actually occurred.
7. Publish accuracy or superiority claims only after the review process is complete and limitations, sample size, cost, and latency are disclosed.

The benchmark generator, blinded review process, and aggregate validator are separate stages. A generated pack is not a completed human evaluation, and a passing aggregate validator is not a substitute for source annotations or reviewer attestations held securely outside the repository.
