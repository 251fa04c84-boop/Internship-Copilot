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
- Require a frozen dataset, at least two independent blinded reviewers, and every recorded disagreement must be adjudicated before scoring (adjudicatedDisagreementCount must equal disagreementCount).
- Recompute unsafe-claim catch rate, supported-claim retention, precision, recall, and F1 from integer confusion counts.
- Require category slices, commit/date/system metadata, and zero export leakage.
- Never place private annotation worksheets, consent records, raw CV/JD content, or re-identification keys in the repository.

A passing validator means the aggregate report is internally consistent and passes these structural/privacy checks. It does not independently prove reviewer identity, consent, blinding, annotation quality, or statistical significance. Those remain documented human-process controls.
