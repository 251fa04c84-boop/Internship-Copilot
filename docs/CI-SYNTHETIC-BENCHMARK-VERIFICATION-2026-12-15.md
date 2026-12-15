# InternPilot synthetic benchmark verification — 2026-12-15

## Verified revision

- Branch: `feature/executable-claim-benchmark-2026-12-15`
- Commit: `bb69d6786d863e7853a6b80c669d7695a98272b4`
- GitHub Actions run: [#997](https://github.com/251fa04c84-boop/Internship-Copilot/actions/runs/49470607698)
- Result: **success** (all steps completed).

## Gates passed

1. Reproducible dependency installation from lockfile.
2. TypeScript type-check and lint.
3. Offline deterministic and adversarial test suite.
4. Synthetic claim verification benchmark.
5. Focused adversarial claim benchmark.
6. Synthetic CV/JD fit and requirement-provenance benchmark.
7. Production frontend build.
8. Production server startup/readiness smoke check.
9. Playwright browser smoke: responsive navigation, requirement review, cancellation/retry, and PDF-related flows.

## Scope of evidence

This is a successful offline CI run against committed fictional fixtures. It is not evidence of a live Gemini request, a fair plain-Gemini generation comparison, real-candidate accuracy, or a production deployment.

The committed benchmark suite contains 34 synthetic claim examples across 12 fictional profile domains and a separate 12-profile CV/JD fit/provenance benchmark. The focused six-case adversarial suite previously recorded 6/6 correct decisions (0 false accepts and 0 false rejects); the fit/provenance suite previously recorded 12 fabricated requirement proposals rejected and all accepted source spans valid. Those are fixture-level regression results, not population estimates.

## Remaining controlled-evaluation work

- Implement a matched synthetic Gemini generation comparison and preserve the distinction between raw generation and verifier-filtered output.
- Record prompt/model/configuration hashes, input hashes, provider-call counts, per-case outcomes, and category-level metrics.
- Keep live provider execution opt-in and synthetic-only; never send real CV/JD data without explicit informed consent.
- Do not claim superiority until the controlled comparison is actually run and reviewed.

## Safety and release boundary

No production deployment or PR merge is authorized by this verification record. CI secrets are not required for the offline benchmark gates.
