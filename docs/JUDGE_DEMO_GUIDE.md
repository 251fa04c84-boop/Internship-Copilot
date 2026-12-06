# InternPilot AI — Hackathon Judge Demonstration Guide

**Project:** InternPilot AI
**Hackathon:** BuildWithBold India 2026 National Hackathon
**Track:** Agentic AI + Full-Stack Product Engineering
**Core Competitive Advantage:** InternPilot is designed to decompose generated resume claims and outreach into auditable units, match them to original CV evidence, apply numeric/context checks, and run a second verification pass after Critic revision. The rule-based verifier is a guardrail rather than a proof of universal semantic truth; candidates should inspect the evidence drawer and review the final dossier.

---

## 1. Synthetic Evaluation Dataset Used

All demonstrations use 100% synthetic data defined in `src/data/sampleData.ts` (labeled `SAMPLE — Realistic Fictional Candidate & Internship Data for Evaluation`):

- **Fictional Candidate:** `Aarav Sharma` — 3rd-Year B.Tech in Computer Science and Engineering at IIIT Pune (`CGPA: 8.74 / 10.0`).
  - **Projects (`PROJECTS` section):**
    1. `CampusPulse`: `"Built a full-stack maintenance ticketing web app serving 650+ hostel residents across 3 campus blocks."` / `"Engineered REST API endpoints with Express and PostgreSQL connection pooling, reducing average ticket query latency from 420ms to 145ms."`
    2. `DocuVerify`: `"Processed 1,200+ citation entries during departmental project submissions with 94% automated resolution accuracy."` / `"Created modular pytest unit tests covering 28 API edge cases and malformed citation formats."`
  - **Internship (`EXPERIENCE` section):**
    - `FinEdge Labs Pvt. Ltd.`: `"Migrated 14 legacy dashboard components from plain JavaScript to typed React and TypeScript, eliminating 9 recurring runtime prop errors."` / `"Wrote automated regression checks using GitHub Actions that ran on every pull request across a 6-person engineering team."`
  - **Skills-List-Only Trap (`TECHNICAL SKILLS` section):**
    - `Docker` and `Redis` appear **only** in the `TECHNICAL SKILLS` section without a dedicated project or internship accomplishment line.
- **Target Internship Role:** `Software Engineering Intern — Full-Stack & Agentic Systems (Summer 2026)` at `Veridian Cloud Systems India` (requires `TypeScript`, `React`, `Python`, `Node.js`, `Express`, `FastAPI`, `PostgreSQL`, `Git`, automated testing; prefers `Docker`, `GitHub Actions`, `LLM integrations`, `GraphQL`, `Kubernetes`, `Apache Kafka`).

---

## 2. Reproducing the 12-Point Judge Demonstration in the Web UI

1. Start the application (`npm run dev` or open the deployed preview URL) and click **Analyze** in the top navigation bar.
2. Click **"Load 12-Point Judge Adversarial Proof"** (or click **"Load SAMPLE Data"** followed by **"Run 8-Agent Analysis"** when `GEMINI_API_KEY` is configured in Settings → Secrets).
3. Observe all **12 Judge Differentiation Checkpoints** across the UI:

| # | Judge Checkpoint | Where to Inspect in UI | Expected Verified Outcome | Relevant Source File |
|---|---|---|---|---|
| **1** | Synthetic CV & Job Description processed | **Analyze → Input Textareas** | Clearly labeled `[SAMPLE]` banner with `Aarav Sharma (IIIT Pune)` CV (`2,175 chars`) and `Veridian Cloud Systems India` JD (`1,654 chars`). | `src/data/sampleData.ts`, `src/components/AnalyzeView.tsx` |
| **2** | All 8 Agents (9 stages) executing | **Analyze → Eight-Agent Live Execution Timeline** | All 9 stage cards (`01. Agent A` through `09. Agent G Pass 2`) transition to `DONE` with execution durations and stage summaries. | `server/agents/orchestrator.ts`, `src/utils/judgeDemoProof.ts` |
| **3** | Job requirement extraction | **Analyze → Fit Score Tab → Skill-by-Skill Evidence Audit** | Required skills (`TypeScript`, `React`, `Express`, `PostgreSQL`, `Python`, `FastAPI`, `GitHub Actions`) separated from Preferred skills (`Docker`, `GraphQL`, `Kubernetes`, `Apache Kafka`). | `server/agents/schemas.ts` (`extractSkillsDeterministicallyFromJD`) |
| **4** | Deterministic Fit Score calculation | **Analyze → Fit Score Tab → Transparent Rubric Score** | Displays deterministic code-calculated score (`84/100` to `90/100` depending on extracted JD granularity): Required Skills (`45/45`), Projects & Experience (`25/25`), Education (`15/15`), plus **Transparent Awarded Points Log** and **Transparent Rubric Deduction Log** showing `Docker` receiving `55%` partial credit (`[SKILLS_LIST_ONLY]`). | `server/agents/schemas.ts` (`computeDeterministicFitScore`) |
| **5** | Tailored CV bullets | **Analyze → Tailored Bullets Tab** | Displays 4 tailored bullets mapped to target role requirements. | `src/components/AnalyzeView.tsx` |
| **6** | Exact source evidence for each factual claim | **Analyze → Tailored Bullets Tab → Click "Inspect CV Evidence"** | Expands the **5-Part Atomic Claim Inspection Drawer** showing: (1) Exact Supporting CV Line, (2) Submitted Bullet Under Audit, (3) Atomic Claim Clauses with `Matched CV Span`, (4) Unsupported Details Removed, and (5) Final Approved Version. | `src/utils/validation.ts` (`decomposeAndVerifyBulletClaims`) |
| **7** | Deliberately fabricated claim rejected | **Analyze → Tailored Bullets Tab → Bullet 02 (`Pass 1`)** | Draft Bullet 02 included `"and Kubernetes"`. The verifier detects `Unsupported technology/tool: "kubernetes"`, marks the clause `REWRITTEN`, and strips `Kubernetes`. | `src/utils/validation.ts` (`findUnsupportedTermsInText`) |
| **8** | Fabricated metric rejected | **Analyze → Tailored Bullets Tab → Bullet 02 (`Pass 1`)** | Draft Bullet 02 claimed `"increasing enterprise revenue by 420%"` while the CV states `"reducing average ticket query latency from 420ms to 145ms"`. Context-aware numeric verification detects `420ms (LATENCY_TIME) != 420% (PERCENTAGE)` and strips `"420%"`. | `src/utils/validation.ts` (`findUnverifiedNumbersInText`) |
| **9** | Critic introducing an unsupported claim | **Analyze → Tailored Bullets Tab → Bullet 01 (`2. Generated / Submitted Bullet Under Audit`)** | During single-pass revision, Agent H (`Critic`) attempts to inject `"During my internship at Stripe, migrated 40 legacy dashboard components to React and TypeScript with 95% uptime."` | `src/utils/judgeDemoProof.ts`, `tests/runTests.ts` (`Test 5.1`, `Test 5.2`) |
| **10** | Pass 2 detecting and removing Critic hallucination | **Analyze → Tailored Bullets Tab → Bullet 01 (`4. Unsupported Details Removed` & `5. Final Approved Version`)** | Agent G (`Pass 2`) catches `Unverified metric "40"`, `Unverified metric "95%"`, and `Unsupported claim/outcome: "stripe"`, marks Bullet 01 `REWRITTEN`, and restores the exact verbatim CV line: `"Migrated 14 legacy dashboard components from plain JavaScript to typed React and TypeScript, eliminating 9 recurring runtime prop errors."` | `server/agents/orchestrator.ts` (lines 431–491), `server/agents/schemas.ts` (`enforceDeterministicVerificationGate`) |
| **11** | Final verified email and LinkedIn message | **Analyze → Email / Message Tab** | Shows verified subject line, email body, and LinkedIn message along with the **Sentence-by-Sentence Email Verification Log** and **Sentence-by-Sentence LinkedIn Verification Log**. | `src/utils/validation.ts` (`verifyCommunicationSentencesAgainstCV`, `verifyEmailSubjectAgainstCV`) |
| **12** | Final 5-item improvement checklist & clean TXT export | **Analyze → Checklist Tab & "Export Verified Dossier (.TXT)"** | Displays 5 interactive gap-closure recommendations (`HIGH` / `MEDIUM` priority) and exports a clean `.TXT` dossier containing only final verified content. | `src/utils/exportTxt.ts` |

---

## 3. Reproducing the Proof via Terminal CLI (`npm test`)

Judges can run the deterministic and adversarial regression suite offline with:

```bash
npm test
```

This executes `tests/runTests.ts` (reporting the exact passed, failed, and skipped test counts in the runner output), covering:
- **Evidence Provenance & Cross-Discipline Verifier Robustness:** Fail-closed evidence matching, strict per-claim provenance binding (`claimId`, `sourceCvLineIds`, `entityGroup`, `extractedFactualTerms`, `numericMentions`, `exactSourceSpan`), unrelated first source line exclusion, multi-claim per-line attribution, exact contiguous source-span extraction without token-overlap fallbacks, valid paraphrase verification, cross-project/cross-employer metric borrowing rejection, and domain-agnostic verification across **Computer Science**, **ECE / Embedded Systems**, and **Data Analytics / Business Intelligence** fixture CVs (`0` false positives and `0` false negatives within this defined synthetic regression fixture set; this is not a real-world accuracy guarantee).
- **Context-Aware Numeric Verification:** Unit categories and scales (`420ms` vs `420%`, `420ms` vs `420 seconds`, `180us` vs `180ms`, `94%` vs `94ms`, `650+` vs `650k`, `14 components` vs `14-person team`, `9 runtime errors` vs `9-month internship`, intra-line subject swaps, and swapped `from 145ms to 420ms` / `145ms -> 420ms` directions).
- **Sentence-Level Outreach & Tone Verification:** Independent sentence-by-sentence email, subject, and LinkedIn verification across all three selectable tones (`Professional`, `Technical`, `Friendly`), proving distinct wording while still passing the deterministic verification gate and rejecting injected claims.
- **Post-Critic Pass 2 Interception:** Interception of adversarial Critic injections (`Kubernetes`, `14->40`, `9->95%`, `Stripe`, `Google`, `IEEE research paper`, `led a team`, `650->6,500`, `Razorpay` in email subject, and stale Critic evidence references).
- **Deterministic Fit Scorer:** Repeatability across 4 evidence tiers (`SKILLS_LIST_ONLY` 55% < `PROJECT_EVIDENCE` 90% < `EMPLOYMENT_EVIDENCE` 95% < `QUANTIFIED_EVIDENCE` 100%), duplicate project line deduplication, and irrelevant project filtering.
- **Browser PDF Extraction & `.DOCX` / `.TXT` Export Safety:** Browser-side PDF page evaluation (including scanned/image-only PDF detection) and proof that `REMOVED` bullets never appear in exported `.DOCX` or `.TXT` dossiers.
- **API & Proxy Security:** Direct `parseStrictSerializedOrigin` whitespace/port/authority rejection, `buildConfiguredTrustedOrigins` strict no-fallback configuration closure, `TRUST_PROXY_HOPS` rate-limiting proof (`hops=0` ignores spoofed `X-Forwarded-For`, `hops=1` uses proxy-supplied client IP), `GEMINI_MODEL` configuration and `MODEL_UNAVAILABLE` error code handling, RFC 9110 `application/json` check (`415`), payload limits (`413`), secret redaction, and request cancellation cleanup.

