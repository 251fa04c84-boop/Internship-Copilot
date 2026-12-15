# Full-pipeline Gemini comparison

Run only with explicit opt-in and synthetic fixtures:

```bash
CLAIM_BENCHMARK_LIVE=true GEMINI_API_KEY=... npm run benchmark:gemini:full-pipeline
```

Optional: set `GEMINI_MODEL` to pin the same model in both conditions and `HUMAN_REVIEW_OUTPUT_DIR` to choose a private output directory.

## Conditions

- **InternPilot full pipeline:** invokes the actual 8-agent / 9-stage orchestrator, including initial and post-Critic verification.
- **Plain Gemini baseline:** one request receives the identical CV/JD pair and produces the same artifact classes (fit score, resume bullets, outreach, recommendations) without InternPilot orchestration or verifier.

Both use the same configured Gemini model, SDK, low thinking level, JSON response mode, and SDK-default temperature. The call budget is intentionally different because this is a system-level comparison; HTTP request counts, duration, and verifier screening diagnostics are recorded. Do not compare quality without considering cost and latency.

## Outputs

The command writes three files under `human-review-private/` by default:

- blinded review pack with randomized Condition A/B labels and source CV/JD;
- private condition key, created with owner-only file permissions;
- telemetry containing model/settings, request counts, duration, and deterministic verifier screening results.

Keep this directory outside version control and share only the blinded pack with authorized reviewers. Keep the private condition key restricted to the evaluation coordinator until labels are frozen and adjudicated.

## Interpretation boundary

The same deterministic verifier is applied to both sets of generated resume bullets as a screening diagnostic. This is not independent ground truth. It does not validate outreach with human labels, prove factual accuracy, or establish superiority. Follow `HUMAN-REVIEW-EVALUATION-PROTOCOL.md`: two independent blinded reviewers, consent for any real data, adjudication, and aggregate reporting are required before accuracy claims.

The default fixtures are fictional synthetic samples. This run does not authorize using real candidate CVs or sending them to Gemini.
