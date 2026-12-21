# InternPilot AI — Evidence-First Multi-Agent Internship Application Copilot

**What it is:** InternPilot AI is an 8-agent internship application co-pilot that calculates an explainable `0–100` fit score using a deterministic code-side rubric over extracted job requirements and candidate evidence, tailors resume bullets, drafts outreach in three selectable tones (`Professional`, `Technical`, `Friendly`), and exports an evidence-checked `.docx` or `.txt` dossier for candidate review.
**Live Deployment URL:** [https://internship-copilot-sz6x.onrender.com](https://internship-copilot-sz6x.onrender.com)
**Release note:** The live Render service currently tracks `main`; the open draft PR changes described here are not live until the dependent PRs are reviewed, approved, and merged.
**How to test in 60 seconds:** Open the app → choose **Try with a sample CV** to inspect a clearly labelled prepared sample result, or add your own CV and job description and run an analysis. Sample output is a fixture, not a live Gemini response. PDF text extraction runs in your browser; scanned/image-only PDFs need pasted text or separate OCR.
**Evidence-integrity approach:** InternPilot AI checks generated resume claims and outreach against the original CV using claim-level evidence matching, numeric/context rules, and a second verification pass after Critic revision. Unsupported details detected by these checks are flagged, rewritten, or removed before export. These deterministic checks are guardrails, not a mathematical guarantee that every possible statement is true; candidates must review all generated material before submitting.
**Hackathon Track:** BuildWithBold India 2026 National Hackathon — *Agentic AI + Full-Stack Product Engineering*.

---

## 1. Key Capabilities (Round 2 & Round 3 Improvements)

- **Three-Step Mobile-First Workflow (`Step 1: Add CV` → `Step 2: Add Job` → `Step 3: Results`):**
  - **Step 1 (Browser PDF Upload or Paste):** Upload a `.pdf` CV whose binary is parsed in the browser via `pdfjs-dist` (the extracted text is sent to the server for analysis), review the extracted text in the editable box, or paste CV text directly. Detects scanned/image-only PDFs and displays a clear prompt to paste text. PDF uploads are limited to `10 MB` and `100` pages; extracted text must fit the `35,000`-character CV limit.
  - **Step 2 (Job Description & Outreach Tone Selector):** Paste the target internship posting and select **Professional**, **Technical**, or **Friendly** outreach tone. Tone changes wording style only; each sentence is checked against CV evidence, and unsupported details detected by the rules are flagged or removed. Candidates should review the final message before sending.
  - **Step 3 (Plain-Language Summary Card, Evidence Drawer & `.DOCX` / `.TXT` Export):** Displays a plain-language summary card at the top of results (`"X bullets verified, Y rewritten, Z removed, fit score N/100"` plus a one-sentence explanation), expandable 5-part claim provenance drawers, and one-click `.DOCX` (`src/utils/exportDocx.ts`) and `.TXT` (`src/utils/exportTxt.ts`) exports that exclude all `REMOVED` claims.
- **30-Second "Why This Is Different" Judge Demo Mode:** Side-by-side comparison on the Analyze screen showing a typical AI resume bullet with an invented tool (`Kubernetes`) and distorted metric (`420% enterprise revenue`) next to InternPilot AI catching and stripping both against the exact CV evidence line (`420ms to 145ms`).
- **Candidate-Controlled Job Requirement Ledger:** Job Analyst proposals are reconciled to exact job-description excerpts, source line numbers, and explicit/inferred categories. Candidates can accept, reject, or leave verified proposals pending; only accepted, source-verified, explicit required/preferred skills enter those Fit Score components. Inferred, unverified, pending, and rejected requirements are excluded. Education and project/experience scoring remain separate.
- **Internship Eligibility Triage (draft PR #9):** Separately classifies extracted JD criteria as `HARD_GATE`, `PREFERRED`, or `UNKNOWN`, shows exact JD source excerpts and contiguous CV evidence, and allows candidate confirmation/dispute/clarification. Missing CV evidence remains unknown—not an automatic rejection. Candidate review is session-local and does not alter the 0–100 fit score; current review state is included in TXT/DOCX only when exported in that session.
- **Cold-Start Resilience for Render Free Tier:** If the initial request takes `> 5s` while a sleeping Render instance spins up, the UI automatically displays `"Waking the server, this can take up to 60 s"`.
- **Privacy & Local Storage:** CV/JD text is sent to the server and configured Gemini API only when analysis runs; the app does not write CV/JD text or uploaded PDF binaries to browser localStorage, a server database, or server disk. The local Tracker stores application metadata only: company, role, fit score, status, optional deadline, follow-up date, job link, notes, and timestamps. It does not store CV/JD text or uploaded PDF binaries; the theme preference is stored separately. Provider retention policies remain separate.

---

## 2. Eight-Agent Verification Architecture

```
                         +-----------------------------+
                         |  Browser (PDF or Text CV    |
                         |  + Job Post + Tone Choice)  |
                         +--------------+--------------+
                                        |
                    POST /api/analyze/stream (NDJSON Stream)
                                        |
              +-------------------------+-------------------------+
              |                                                   |
              v                                                   v
   +---------------------+                             +---------------------+
   | Agent A             |                             | Agent B             |
   | CV Extractor        |                             | Job Analyst         |
   | (Verbatim CV lines  |                             | (Required vs.       |
   |  + Evidence Tiers)  |                             |  Preferred skills)  |
   +----------+----------+                             +----------+----------+
              |                                                   |
              +-------------------------+-------------------------+
                                        |
                                        v
                         +-----------------------------+
                         | Agent C: Fit Scorer         |
                         | Deterministic Code Rubric:  |
                         | 45 Req + 25 Depth +         |
                         | 15 Pref + 15 Edu = 0..100   |
                         +--------------+--------------+
                                        |
         +------------------------------+------------------------------+
         |                              |                              |
         v                              v                              v
+--------------------+        +--------------------+        +--------------------+
| Agent D            |        | Agent E            |        | Agent F            |
| Resume Writer      |        | Communication      |        | Improvement        |
| (4-6 bullets bound |        | Writer (Email +    |        | Advisor            |
|  to CV quotes)     |        | LinkedIn in Tone)  |        | (Exactly 5 items)  |
+---------+----------+        +---------+----------+        +---------+----------+
          |                             |                             |
          +--------------+--------------+                             |
                         |                                            |
                         v                                            |
          +-----------------------------+                             |
          | Agent G (Pass 1)            |                             |
          | Independent Verifier        |                             |
          | - Atomic claim decomposition|                             |
          | - Context-aware numeric gate|                             |
          | - Sentence outreach audit   |                             |
          +--------------+--------------+                             |
                         |                                            |
                         v                                            |
          +-----------------------------+                             |
          | Agent H: Critic             |                             |
          | - Relevance Before -> After |                             |
          | - Clarity Before -> After   |                             |
          | - Single revision pass      |                             |
          +--------------+--------------+                             |
                         |                                            |
                         v                                            |
          +-----------------------------+                             |
          | Agent G (Pass 2 - Final)    |                             |
          | Post-Critic Fail-Closed     |                             |
          | Re-Verification Gate        |                             |
          +--------------+--------------+                             |
                         |                                            |
                         +----------------------+---------------------+
                                                |
                                                v
                         +--------------------------------------------+
                         | Final Verified Application Dossier         |
                         | (.DOCX Export, .TXT Export, Local Tracker) |
                         +--------------------------------------------+
```

**Scoring gate:** Agent B's required/preferred proposals pass through the candidate-controlled requirement ledger before Agent C calculates the score. CV evidence from Agent A is evaluated against the approved scoring inputs; unverified or unapproved JD proposals do not silently become scoring requirements.

---

## 3. Environment Configuration & Local Setup

### Prerequisites
- Node.js `>=22.6.0` and `npm`

### Environment Variables (`.env` or Render Environment)

| Variable | Default | Purpose |
|---|---|---|
| `GEMINI_API_KEY` | *(Legacy single-key fallback)* | Server-side Google Gemini API key (`@google/genai`). Never exposed to the browser. |
| `GEMINI_API_KEY_1` … `GEMINI_API_KEY_4` | *(Optional; use numbered slots instead of the legacy key)* | Up to four server-side credentials. Never commit or expose these values. |
| `GEMINI_PROJECT_ID_1` … `GEMINI_PROJECT_ID_4` | *(Required for each numbered key to participate in cross-project failover)* | Non-secret Google Cloud project IDs corresponding by slot number. Keys in the same project share project quota and are deduplicated. If any configured numbered key has no project ID, cross-key failover is conservatively disabled. |
| `GEMINI_MODEL` | `gemini-helium` | Configurable Gemini model name. Defaults to the current Gemini Helium stable model; supports structured outputs and the configured low thinking level. Shown in `GET /api/health`. If the configured model is not found (`404` / `NOT_FOUND`), the server returns HTTP `503` with error code `MODEL_UNAVAILABLE`. |
| `TRUST_PROXY_HOPS` | `0` | Number of reverse-proxy hops to trust for rate limiting. Default `0` ignores `X-Forwarded-For` and uses `req.socket.remoteAddress`. Set a non-zero value only after verifying the complete proxy chain for the deployed service; do not assume Render is exactly one hop. |
| `APP_URL` | *(Optional in dev)* | Canonical serialized origin of the deployed application (e.g., `https://internship-copilot-sz6x.onrender.com`). |
| `TRUSTED_ORIGINS` | *(Optional)* | Comma-separated list of additional strict serialized origins (`scheme://host[:port]`) allowed to call `/api/*`. |

### Commands

```bash
# 1. Install dependencies cleanly from lockfile
npm ci

# 2. Run TypeScript static typecheck
npm run lint

# 3. Run deterministic & adversarial test suite
npm test

# 4. Build production frontend bundle
npm run build

# 5. Start full-stack server (port 3000)
npm run dev
```

---

## 4. Security, Privacy & Competitive Engineering Documentation

- **[Security & Privacy Architecture (`docs/SECURITY.md`)](docs/SECURITY.md):** Detailed specification of browser-local PDF parsing, RFC 6454 serialized `Origin` validation, `TRUST_PROXY_HOPS` rate-limiting behavior, RFC 9110 `Content-Type` enforcement, and API key redaction.
- **[Competitive Engineering Matrix (`docs/COMPETITIVE_ENGINEERING_MATRIX.md`)](docs/COMPETITIVE_ENGINEERING_MATRIX.md):** Historical engineering benchmark; not an exhaustive or current claim about competitor capabilities.
- **[Competitive Reassessment (`docs/COMPETITIVE_REASSESSMENT_2026-12-14.md`)](docs/COMPETITIVE_REASSESSMENT_2026-12-14.md):** Evidence-based review of current differentiators, benchmark competitors, judging criteria, release blockers, and next priorities.
- **[First-Prize Execution Decisions](docs/FIRST_PRIZE_EXECUTION_DECISIONS_2026-12-14.md):** Locked positioning, release gates, judge-demo priorities, and feature-freeze decisions.
- **[Internship Eligibility Triage Specification](docs/INTERNSHIP_ELIGIBILITY_TRIAGE_SPEC.md):** Specification and current draft-branch implementation notes for separating hard gates, preferred qualifications, and unknowns without automatically rejecting candidates. PR #9 is stacked on draft PRs #8 and #6; it is not in production.
- **[Competitive Strategy & Evidence Roadmap (`docs/COMPETITIVE_STRATEGY_2026-12-06.md`)](docs/COMPETITIVE_STRATEGY_2026-12-06.md):** Dated public competitor review, product positioning, three proposed improvements, and judge-demo strategy.
- **[Judge Demo Runbook](docs/JUDGE-DEMO-RUNBOOK.md):** Three-minute evidence-first walkthrough, safe fallback, claim boundaries, and judge Q&A.
- **[Competitive Research & Execution Strategy (`docs/competitive-research-and-execution-strategy.md`)](docs/competitive-research-and-execution-strategy.md):** User-supplied competitor references, source-pattern review, license-review limits, and prioritized technical/product roadmap.
- **[Judge Demonstration Guide (`docs/JUDGE_DEMO_GUIDE.md`)](docs/JUDGE_DEMO_GUIDE.md):** Step-by-step walkthrough of the 12 judge checkpoints and CLI verification.

---

## 5. Verification Status Table

Only capabilities that are deterministically tested and verified in this repository are listed below:

| Capability | Verification Status | How It Is Verified |
|---|---|---|
| Claim-level CV provenance & exact source spans | **VERIFIED** | `src/utils/validation.ts` (`findExactSourceSpan`, `decomposeAndVerifyBulletClaims`) tested in `tests/runTests.ts` |
| Candidate-controlled JD requirement approval gate | **VERIFIED** | Requirement source offsets, explicit/inferred classification, accept/reject decisions, and scoring eligibility are covered by adversarial tests in `tests/runTests.ts` |
| Browser layout, navigation, cancellation, and retry smoke | **VERIFIED** | Playwright Chromium CI checks 320/375/768/1280px widths, primary navigation, cancellation, and retry against a mocked API |
| Context-aware numeric & unit/subject verification | **VERIFIED** | `src/utils/validation.ts` (`extractNumericMentionsWithContext`, `findUnverifiedNumbersInText`) tested across CS, ECE, and Data Analytics fixture CVs in `tests/runTests.ts` |
| Post-Critic Pass 2 fail-closed re-verification | **VERIFIED** | `server/agents/orchestrator.ts` & `server/agents/schemas.ts` tested with adversarial Critic injections in `tests/runTests.ts` |
| Deterministic `0–100` Fit Score rubric | **VERIFIED** | `server/agents/schemas.ts` (`computeDeterministicFitScore`) tested for repeatability and 4 evidence tiers in `tests/runTests.ts` |
| Browser PDF text extraction & scanned-PDF warning | **VERIFIED** | `src/utils/pdfParser.ts` (`evaluateExtractedPdfPages`, `extractTextFromPdfArrayBuffer`) tested in `tests/runTests.ts` |
| Internship eligibility triage & candidate review | **CI VERIFIED — DRAFT BRANCH ONLY** | PR #9 CI covers conservative classification, exact JD/CV evidence, candidate review, score isolation, and TXT/DOCX exports; live staging acceptance remains pending |
| `.DOCX` and `.TXT` exports excluding `REMOVED` bullets | **VERIFIED** | `src/utils/exportDocx.ts` & `src/utils/exportTxt.ts` tested against `REMOVED` claims in `tests/runTests.ts` |
| Outreach tone selector (`Professional` / `Technical` / `Friendly`) | **VERIFIED** | `server/agents/orchestrator.ts` & `src/utils/judgeDemoProof.ts` tested for distinct wording and sentence-level CV verification in `tests/runTests.ts` |
| `TRUST_PROXY_HOPS` rate limiting & `MODEL_UNAVAILABLE` handling | **VERIFIED** | `server.ts` tested with spoofed `X-Forwarded-For` (`hops=0` vs `hops=1`) and `GEMINI_MODEL` in `tests/runTests.ts` |
| Live Gemini API E2E inference | **OPT-IN** | Runs only when `RUN_LIVE_GEMINI_TEST=true` and either `GEMINI_API_KEY` or a complete numbered `GEMINI_API_KEY_1..4` / `GEMINI_PROJECT_ID_1..4` pool is configured. Uses synthetic CV/JD fixtures and the same environment-based credential resolver as the server; otherwise skipped honestly. |

---

## 6. Recommended GitHub Repository Topics (For Maintainer)

Apply these topics in GitHub (**About → Settings gear icon → Topics**):

`agentic-ai` `gemini-api` `typescript` `react` `resume-tailoring` `evidence-checking` `internship-copilot` `buildwithbold-2026`
