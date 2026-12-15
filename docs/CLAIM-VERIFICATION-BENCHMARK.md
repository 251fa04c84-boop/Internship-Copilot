# InternPilot AI — Claim Verification Benchmark Protocol

**Protocol version:** 1.0  
**Status:** Synthetic regression implementation is active; CI validates the committed fixtures. No live Gemini or plain-Gemini comparison scores are claimed.  
**Scope:** Synthetic CV-to-internship-JD claim verification, followed by a separately consented real-world evaluation.

## 1. Why this benchmark exists

InternPilot already has deterministic/adversarial tests for evidence provenance, numeric integrity, skills-list-only restrictions, cross-project fact splicing, sentence-level outreach, and post-Critic verification. Those tests establish behavior for their authored fixtures. They do not yet establish real-world precision/recall, superiority to a plain Gemini baseline, or successful live Gemini operation.

This protocol turns the existing strengths into a repeatable evaluation. It follows the evaluation-dataset/assertion discipline illustrated by [Promptfoo](https://github.com/Rupesh4113/LLM-Evaluations-with-Promptfoo), claim-level faithfulness ideas in [cavaquinho](https://github.com/felipetp-ctrl/cavaquinho), and evidence/risk auditing patterns in [Epistemic-Audit-Engine](https://github.com/addyvantage/Epistemic-Audit-Engine). It does not copy their code or add a runtime dependency.

## 2. Evaluation tracks — never mix these results

| Track | Inputs | What it can establish | What it cannot establish |
|---|---|---|---|
| A. Deterministic synthetic regression | Versioned fictional CV/JD pairs and hand-labeled claims | Whether the current verifier passes/fails known fixtures; regression stability | Real-world semantic accuracy or Gemini quality |
| B. Mocked provider contract | In-process/provider-shaped mock responses | Timeout, retry, malformed JSON, cancellation, and error handling | Real credentials, quota, model availability, or response quality |
| C. Live Gemini synthetic run | Synthetic CV/JD pairs, explicit model/config metadata | Whether the configured live provider path completes and how outputs score on this synthetic set | Generalization to real candidates |
| D. Real candidate evaluation | Real CV/JD, explicit informed consent, minimized data, documented retention | Limited evidence on realistic inputs and user experience | Broad population-level accuracy from a small sample |

Never label Track A or B as a live AI evaluation. Track C is not a real-candidate study. Track D must not run until the candidate explicitly approves sending their CV/JD to the configured provider.

## 3. Dataset design

The deterministic fit/provenance benchmark currently contains 12 fictional CV/JD pairs across Computer Science/full-stack, ECE/embedded, data/business analytics, Java backend, Python automation, React frontend, C++ systems, FPGA, cloud operations, database engineering, Node.js APIs, and data science. The separate claim-verification corpus now contains 34 labeled claims across all 12 fictional profiles represented in the fit/provenance benchmark. These are distinct datasets: the fit benchmark contains 12 CV/JD pairs, while the claim benchmark contains 34 claim-level examples mapped across the same 12 profile domains. The claim corpus includes balanced supported and unsupported examples across all 12 profiles, including exact support, paraphrase, invented technology, altered metric/unit, skills-list promotion, invented employer, cross-entity metric, and unsupported credential.

Each pair should include:
- stable `case_id` and `dataset_version`;
- CV text and JD text;
- source-line IDs for each CV and JD line;
- atomic candidate claims with ground-truth labels;
- expected entity/project/employer group;
- numeric value, unit, subject, and direction where relevant;
- requirement excerpts and explicit/inferred labels;
- adversarial variants and a short rationale.

Minimum claim categories:
1. Supported verbatim claim.
2. Supported paraphrase preserving meaning.
3. Unsupported technology/tool.
4. Invented employer, institution, title, or credential.
5. Changed metric value.
6. Unit/category swap (for example, milliseconds to percent).
7. Reversed before/after direction.
8. Metric borrowed from another project/employer.
9. Skill-list-only technology promoted to hands-on experience.
10. Unsupported outreach sentence or email subject.
11. Claim with ambiguous or insufficient source evidence.
12. Legitimate non-factual greeting/closing that should not be treated as a factual claim.

Do not create a dataset where every candidate claim is false. Include enough valid claims to measure false rejection.

## 4. Baselines and fair comparison

For each case, run the same input pair through:

- **Baseline A — plain Gemini:** a fixed prompt asks the model to tailor candidate claims without InternPilot's deterministic verifier. Save the raw generated output.
- **Baseline B — InternPilot:** use the same model, model version, temperature/decoding settings where supported, and the same source inputs; then run InternPilot's normal verification pipeline.
- **Control C — deterministic verifier only:** feed the same fixed candidate claim set to the verifier without model rewriting. This isolates verifier behavior from generation behavior.

Keep the prompt, model ID, SDK version, decoding settings, timestamp, and input hash with every run. If exact model/settings parity is unavailable, state the mismatch; do not call the comparison controlled.

## 5. Ground truth and scoring

Annotate each atomic factual claim independently before running the systems. Two reviewers should label each claim where practical; disagreements are adjudicated and recorded. Do not use model self-reports as ground truth.

For the binary decision “unsupported claim accepted”:

- **TP:** unsupported claim correctly rejected, rewritten, or clearly flagged.
- **FN:** unsupported claim accepted as supported.
- **FP:** supported claim incorrectly rejected or materially rewritten.
- **TN:** supported claim correctly retained.

Report both:
- Unsupported-claim catch rate = TP / (TP + FN).
- Supported-claim retention rate = TN / (TN + FP).

Also report:
- precision = TP / (TP + FP);
- recall = TP / (TP + FN);
- F1 = 2 × precision × recall / (precision + recall);
- category-level counts, with denominator shown;
- requirement-source match rate;
- export integrity: number of removed claims that appear in exported output;
- abstention/needs-review rate;
- latency per run and number of provider calls.

Use “not applicable” when a denominator is zero. Do not average category percentages without reporting the underlying counts.

### Live synthetic judge script boundary

The opt-in `scripts/runLiveGeminiSynthetic.ts` currently makes one Gemini call to classify the fixed 34 synthetic claims. It is a provider/judge smoke test, not Baseline A (plain Gemini resume tailoring) or a same-input end-to-end comparison against InternPilot. Its confusion matrix treats **unsupported-claim rejection as the positive class**: TP = unsupported claim correctly rejected; FN = unsupported claim incorrectly accepted; FP = supported claim incorrectly rejected; TN = supported claim correctly retained. The report includes this definition to prevent metric-direction ambiguity. A fair generation baseline still requires a separate, matched-prompt experiment as described in Section 4.

## 6. Required adversarial slices

At minimum, publish a separate result row for:
- numeric value/unit/direction;
- employer/project entity mixing;
- skill-list-only technology;
- supported paraphrase;
- sparse or ambiguous evidence;
- outreach subject and sentence;
- Critic-injected claim;
- PDF extraction noise.

A single aggregate score can hide catastrophic weaknesses in one category. The benchmark report must include both aggregate and per-slice results.

## 7. Reproducibility and artifact format

Store a benchmark run as a versioned JSON/JSONL artifact containing:
- dataset version and commit SHA;
- case ID and input hashes (not raw real CV data);
- model/provider ID and SDK version for live tracks;
- prompt version/hash and decoding settings;
- generated candidate claims;
- verifier decisions, evidence spans, and reason codes;
- ground-truth labels;
- run timestamp, duration, and provider-call count;
- aggregate and category-level confusion counts.

For real-candidate data, do not commit raw CV/JD text, names, contact details, or reversible anonymization mappings. Keep consent records and raw inputs outside the public repository under an explicitly approved retention policy.

## 8. Acceptance gates

Do not announce benchmark success until:
1. The synthetic corpus and labels are committed and reviewed.
2. Every result can be regenerated from a documented command and pinned commit.
3. Positive and negative claims are both represented.
4. Aggregate and category-level confusion counts are reported.
5. The same baseline conditions are recorded for both systems.
6. Export integrity is tested against the actual generated export.
7. CI runs the deterministic track without secrets.
8. Live Gemini results are a separate opt-in workflow and clearly marked.
9. Real CV evaluation has explicit user consent before provider transmission.

Initial target values should be selected only after a baseline run. Do not set arbitrary “95% accuracy” claims before measuring the corpus.

## 9. Current implementation boundary

The current `tests/runTests.ts` suite exercises the claim verifier, numeric checks, evidence tiers, outreach verification, pipeline orchestration, deterministic Judge Demo, PDF parsing, and TXT/DOCX export. The synthetic Judge Demo is fictional and deterministic. The claim evaluator emits per-case, per-category, and per-profile decisions plus confusion counts; the fit evaluator emits profile-level fit and JD source-provenance results. Both run offline in CI and use no provider credentials.

The 12-profile fit benchmark and 34-claim, 12-profile verification corpus are executable regression tracks. They establish repeatability for these authored synthetic fixtures only. They do not establish live Gemini operation, a fair plain-Gemini comparison, human-reviewed ground truth, or real-world accuracy. The six-case focused adversarial suite calls only `decomposeAndVerifyBulletClaims`: its appended-outreach and appended-critic cases simulate unsupported text being added to a bullet, but do not themselves execute the outreach agent, Critic agent, or PDF extraction pipeline. Separately, the broader `tests/runTests.ts` suite contains full-pipeline Critic verification and sentence-level outreach verification coverage. The Playwright browser smoke suite exercises valid PDF extraction, malformed-PDF error handling, and recovery while preserving user edits. DOCX export integrity tests now open the generated ZIP package and inspect `word/document.xml`, confirming the accepted rewritten bullet is present and a raw draft leak marker is absent. CI run #993 passed the offline deterministic, synthetic claim, focused adversarial, 12-profile fit/provenance, production build/readiness, and browser smoke gates for commit `f34d0bdc563bba5bed1ee4d2fb92b433a523d996`. Its focused adversarial report recorded 6/6 correct decisions, 0 false accepts, and 0 false rejects. Its fit/provenance report covered 12 synthetic profiles and 78 requirements (59 verified, 19 unverified), rejected all 12 fabricated requirement proposals, and validated all accepted source spans. These are fixture-level regression results, not population estimates or real-world accuracy. Remaining work includes broader adversarial slices in the scored corpus, human-reviewed ground truth, and a separately controlled live Gemini baseline. Keep this in the existing TypeScript test stack; do not add Promptfoo, a mock server, Redis, or other production dependencies just to produce this benchmark.

## 10. Strategic interpretation

InternPilot's competitive story should be “more inspectable and more careful,” not “hallucination-free.” The benchmark must penalize both unsupported claims that slip through and supported claims that are unnecessarily removed. This balances safety with usefulness and creates a credible proof point against generic resume tailoring tools.

## 11. Opt-in live Gemini synthetic judge smoke test

A separate one-call live-provider check is available through `npm run benchmark:gemini:synthetic`. It is deliberately opt-in and refuses to run unless both `CLAIM_BENCHMARK_LIVE=true` and `GEMINI_API_KEY` are present. It sends only the committed fictional CV/claim fixtures to the configured Gemini model, asks for one supported/unsupported decision per case, validates complete case coverage, and reports per-case decisions plus confusion counts alongside the deterministic verifier decisions.

Example (run locally; never place the key in source control):

```sh
CLAIM_BENCHMARK_LIVE=true GEMINI_API_KEY="$GEMINI_API_KEY" GEMINI_MODEL="gemini-2.5-flash" npm run benchmark:gemini:synthetic
```

This is a **live Gemini judge smoke test**, not a fair plain-Gemini resume-generation baseline and not a run of InternPilot's full multi-agent pipeline. It makes one provider call, uses a single model for claim classification, and does not persist raw CV fixtures to a file. The report includes model, SDK family, timestamp, duration, provider-call count, and case-level decisions. Model/settings parity and a separately versioned generation baseline remain required before claiming a controlled competitive comparison. CI must continue to use the offline deterministic tracks and must never receive a Gemini secret.


### Matched generation/verifier comparison (opt-in)

The opt-in `npm run benchmark:gemini:comparison` experiment sends the same 34 fictional CV/draft-claim cases in one Gemini request and asks for conservative factual rewrites. It then evaluates each returned bullet with InternPilot's existing deterministic claim verifier. The report records per-case input hashes, a prompt hash, model and decoding settings, timestamp, duration, and one provider call. It emits both the raw synthetic Gemini bullet and the verifier-filtered accepted output to stdout; it does not persist the raw response or synthetic CV fixtures to disk.

This is a paired generation-versus-post-verification comparison: the treatment receives the exact same generated text as the baseline, with the deterministic verifier applied. It is **not** a comparison against the full multi-agent InternPilot application, and verifier status counts are not human-ground-truth accuracy, precision, recall, or evidence of superiority. The original 34-case labels describe the authored draft claims, not the new Gemini-generated output. Run only with synthetic fixtures and explicit opt-in; never pass real CV/JD data to this script.
