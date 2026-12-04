# InternPilot AI — Competitive Engineering Matrix

**Repository:** `https://github.com/251fa04c84-boop/Internship-Copilot`  
**Hackathon:** BuildWithBold India 2026 National Hackathon  
**Track:** Agentic AI + Full-Stack Product Engineering

---

## 1. Inspected Repositories & Source-Code Audit Summary

Every repository in the benchmark set was inspected directly via the GitHub REST API and raw source trees (not merely README claims):

| # | Repository | Status | Source Files Inspected | Primary Stack & Demonstrated Capabilities |
|---|---|---|---|---|
| 1 | `SreejaBethu/GEN-AI-CAPSTONE-PROJECT` | **Accessible (HTTP 200)** | `gen-ai-job-application-assistant.ipynb`, `README.md`, `SECURITY.md` | Kaggle Jupyter Notebook using Gemini Pro for single-pass JSON job match output and cover letter generation. No web server, no deterministic claim verifier, no automated test suite. |
| 2 | `PriyamKeshri/Resume-ATS-Tracking` | **Accessible (HTTP 200)** | `app.py`, `llm_retry.py`, `llm_telemetry.py`, `resume_parser.py`, `tests/test_resume_parser.py` | Python + Streamlit app using `google-genai`. Strongest feature is `llm_retry.py`, which implements exponential backoff with a non-zero floor jitter for Gemini `503`/`429` resilience. Lacks multi-agent claim verification or post-critic re-verification. |
| 3 | `NK12131/Auto-Jobs-AI` | **Inaccessible (HTTP 404)** | N/A (Repository private, renamed, or deleted on GitHub) | Recorded honestly as HTTP 404; no claims made about its implementation. |
| 4 | `musadiq7860/job-copilot` | **Accessible (HTTP 200)** | `backend/ai.py`, `backend/main.py`, `backend/parser.py`, `backend/exporter.py`, `frontend/app/tool/page.tsx` | FastAPI + Next.js using Groq (`llama-3.3-70b-versatile`) with 3 free-text prompt functions (`extract_jd_keywords`, `rewrite_resume_bullets`, `generate_cover_letter`). No structured JSON schema validation and zero verification against CV source lines. |
| 5 | `tahsinac/crew-ai-resume-reviewer` | **Accessible (HTTP 200)** | `app.py`, `tools/scraper_tools.py`, `requirements.txt` | Python + Streamlit + CrewAI (`ChatOpenAI` `gpt-4-turbo-preview`) with 2 sequential agents (`analyzer_agent`, `Resume_improver`). Outputs unverified Markdown without line-level CV evidence binding or automated tests. |
| 6 | `Khana-Badosh/Rubric-AI-Resume-Matcher` | **Accessible (HTTP 200)** | `README.md`, `client/src/App.jsx`, `client/src/components/analyzer/*` | React + Node.js + Python + MySQL multi-service architecture. Strongest feature is visual rubric presentation and responsive previews across laptop/tablet/mobile. Requires MySQL database and authentication wall. |
| 7 | `foverse/resumatch` | **Accessible (HTTP 200)** | `app.js`, `index.html`, `auth.js`, `default-cv-*.json` | Client-side JavaScript SPA with pre-populated sample CV/job JSON fixtures for immediate onboarding. Lacks backend secret isolation and deterministic claim verification. |
| 8 | `Sanambir/AutoJob-Finder` | **Accessible (HTTP 200)** | `backend/main.py`, `backend/limiter.py`, `backend/routers/pipeline.py`, `backend/models.py` | FastAPI + TypeScript app using `slowapi` (`Limiter(key_func=get_remote_address)`) for IP rate limiting. Heavy database/scheduler scope outside focused application tailoring. |
| 9 | `DanushKumarM/Job-Copilot` | **Accessible (HTTP 200)** | `backend/src/jobcopilot/generation/validator.py`, `backend/src/jobcopilot/enums.py`, `backend/src/jobcopilot/api/schemas.py` | Python + Pydantic + PostgreSQL. Strongest competitor in verification: `validator.py` implements `validate_claims(claims, facts)` checking that `find_terms(claim.body) - supported_terms` and `find_numbers(claim.body) - supported_numbers` are empty against cited `fact_ids`. However, `fact_numbers` checks raw number strings without unit category (`420ms` vs `420%`), transition direction (`420ms -> 145ms` vs `145ms -> 420ms`), or subject context (`14 components` vs `14-person team`). |
| 10 | `google-gemini/cookbook` | **Accessible (HTTP 200)** | `examples/Agents_Function_Calling_Barista_Bot.ipynb`, `.gemini/styleguide.md` | Official Google Gemini reference patterns for `responseMimeType: 'application/json'` and `responseSchema`. |
| 11 | `google/adk-samples` | **Accessible (HTTP 200)** | `.agents/skills/*/SKILL.md`, `.agents/skills/*/tests/*` | Google Agent Development Kit patterns for modular agent roles, explicit input/output contracts, and deterministic pytest verification suites. |
| 12 | `srbhr/Resume-Matcher` | **Accessible (HTTP 200)** | `AGENTS.md`, `README.md`, `SETUP.md` | Open-source resume tailoring reference emphasizing strict separation of personal data and clear keyword-alignment breakdowns. |

---

## 2. Category-by-Category Competitive Engineering Comparison

### 2.1 Resume Parsing and Extraction
1. **Competitor's demonstrated approach:** `musadiq7860/job-copilot` (`backend/ai.py`) passes raw resume text directly to an LLM prompt without structured extraction; `DanushKumarM/Job-Copilot` stores discrete `FactView` records in PostgreSQL.
2. **InternPilot's current implementation:** **Agent A (`cv_extractor`)** extracts skills, education, projects, experience, certifications, and achievements using `cvExtractorSchema`, while `parseCVLines()` in `src/utils/validation.ts` deterministically indexes every CV line with its line number, section (`EDUCATION`, `SKILLS`, `PROJECTS`, `EXPERIENCE`, `CERTIFICATIONS_ACHIEVEMENTS`), and `entityGroup`.
3. **Verified weakness:** Extracted skills previously lacked a deterministic evidence-tier tag distinguishing bare skills-list entries from quantified project/employment proof.
4. **Improvement selected:** Added `classifySkillEvidenceTier()` in `src/utils/validation.ts` and wired it into `validateCVExtractionRuntime()` in `server/agents/schemas.ts`, tagging every skill as `QUANTIFIED_EVIDENCE`, `EMPLOYMENT_EVIDENCE`, `PROJECT_EVIDENCE`, `SKILLS_LIST_ONLY`, or `ABSENT`.
5. **Evidence proving the improvement:** `tests/runTests.ts` (`Test 2.7`) verifies `classifySkillEvidenceTier('React', SAMPLE_CV_TEXT).tier === 'QUANTIFIED_EVIDENCE'` and `classifySkillEvidenceTier('Docker', SAMPLE_CV_TEXT).tier === 'SKILLS_LIST_ONLY'`.

### 2.2 Job Requirement Extraction
1. **Competitor's demonstrated approach:** `musadiq7860/job-copilot` (`extract_jd_keywords`) returns an unstructured markdown string of keywords; `Khana-Badosh/Rubric-AI-Resume-Matcher` separates required, missing, and additional skills.
2. **InternPilot's current implementation:** **Agent B (`job_analyst`)** extracts `companyName`, `roleTitle`, `requiredSkills`, `preferredSkills`, `educationRequirements`, `experienceRequirements`, `responsibilities`, and `keywords` via `jobAnalystSchema`.
3. **Verified weakness:** When `jobAnalysis` was omitted or returned empty skill arrays, the fallback scorer previously used a static default list rather than parsing the actual `jobDescriptionText`.
4. **Improvement selected:** Implemented `extractSkillsDeterministicallyFromJD(jobDescriptionText)` in `server/agents/schemas.ts` to parse `REQUIRED` and `PREFERRED` blocks directly from the provided job description text.
5. **Evidence proving the improvement:** `tests/runTests.ts` (`Test 6.3`) verifies that an empty job description produces `0/45` required skills points and `0/15` preferred skills points rather than falling back to hardcoded skills.

### 2.3 Fit Scoring
1. **Competitor's demonstrated approach:** `PriyamKeshri/Resume-ATS-Tracking` and `tahsinac/crew-ai-resume-reviewer` ask the LLM to output a match percentage directly in JSON or Markdown, which varies across runs for identical inputs.
2. **InternPilot's current implementation:** **Agent C (`fit_scorer`)** uses `computeDeterministicFitScore()` in `server/agents/schemas.ts` across a 100-point rubric: Required Skills (`45`), Projects & Practical Experience (`25`), Preferred Skills (`15`), and Education & Foundations (`15`).
3. **Verified weakness:** Deduplication of project/experience lines previously keyed on `lineNumber` rather than `normalizedLine`, meaning copy-pasting the same project line multiple times in a CV could increase project depth points; irrelevant non-technical project lines could also be counted.
4. **Improvement selected:** Keyed `uniqueProjectEvidence`, `uniqueEmploymentEvidence`, and `uniqueMetricLines` on `normalizedLine`, enforced `isMeaningfulTechnicalEvidenceLine()`, added composite partial-token matching (`PARTIAL_TOKEN`), sanitized LLM-supplied `strengths`/`gaps`, and added `awardedExplanations` alongside `deductionExplanations`.
5. **Evidence proving the improvement:** `tests/runTests.ts` (`Test 6.1`, `Test 6.2`, `Test 6.3`) verifies identical scores across runs, zero inflation from 4x copy-pasted CV lines, `0/25` project points for non-technical baking/poetry projects, and sanitization of poisoned LLM strength explanations.

### 2.4 Evidence Verification
1. **Competitor's demonstrated approach:** `DanushKumarM/Job-Copilot` (`validator.py`) checks whether skill terms and raw numbers in a claim appear in the set of cited `FactView` statements. Other competitors (`musadiq7860`, `PriyamKeshri`, `tahsinac`, `SreejaBethu`) have no programmatic evidence verifier.
2. **InternPilot's current implementation:** `verifySupportingLineAgainstCV()` and `decomposeAndVerifyBulletClaims()` in `src/utils/validation.ts` require exact or forward-only contiguous CV substring quotes (`rec.normalizedLine.includes(normalizedClaim)`) and decompose every bullet into atomic claim clauses.
3. **Verified weakness:** A bullet that cited one valid CV line (e.g. from `EXPERIENCE`) while splicing a metric or fact from a *different* CV section (e.g. `420ms -> 145ms` from `PROJECTS`) could previously match against the full-CV token check.
4. **Improvement selected:** Added `entityGroup` segmentation in `parseCVLines()` and cross-entity fact/metric splice detection in `decomposeAndVerifyBulletClaims()`, restricting each bullet's factual tokens, technologies, and numbers to its cited CV entity group.
5. **Evidence proving the improvement:** `tests/runTests.ts` (`Test 2.1`–`2.8`) proves rejection of fabricated quotes, reverse-substring attacks, fuzzy token overlap, short quotes (`<12` chars), cross-section splicing, and seniority inflation.

### 2.5 Hallucination Prevention
1. **Competitor's demonstrated approach:** Prompt-only instructions (`"Do not invent facts"`) in `musadiq7860/job-copilot` and `SreejaBethu/GEN-AI-CAPSTONE-PROJECT`; raw number set difference in `DanushKumarM/Job-Copilot`.
2. **InternPilot's current implementation:** Deterministic context-aware numeric verification (`extractNumericMentionsWithContext`, `findUnverifiedNumbersInText`) plus `KNOWN_TECH_AND_DOMAIN_TERMS` and `RESTRICTED_UNVERIFIED_CLAIM_TERMS` scanning.
3. **Verified weakness:** Hyphenated duration units like `"9-month internship"` needed explicit hyphen-aware suffix parsing so `"9 recurring runtime prop errors"` (`COUNT_METRIC`) could never authorize `"9-month internship"` (`DURATION`), and skills listed only in `TECHNICAL SKILLS` (`Docker`) needed to be blocked from being promoted into a project achievement bullet.
4. **Improvement selected:** Updated `extractNumericMentionsWithContext()` to parse hyphenated duration and team-size suffixes (`-month`, `-year`, `-person`, `-member`) and enforced skills-list-only restrictions inside `decomposeAndVerifyBulletClaims()` and `verifyCommunicationSentencesAgainstCV()`.
5. **Evidence proving the improvement:** `tests/runTests.ts` (`Test 2.7`, `Test 3.1`–`3.4`) proves rejection of `420ms` vs `420%`, `14 components` vs `14-person team`, `650+` vs `6,500+`, `9 errors` vs `9-month internship`, swapped `145ms to 420ms`, and skills-list-only `Docker` promotion.

### 2.6 Agent Orchestration
1. **Competitor's demonstrated approach:** `tahsinac/crew-ai-resume-reviewer` runs 2 sequential CrewAI agents; `PriyamKeshri/Resume-ATS-Tracking` runs a single Gemini call with `llm_retry.py`.
2. **InternPilot's current implementation:** `runInternPilotPipeline()` in `server/agents/orchestrator.ts` orchestrates 8 specialized Gemini agents across 9 execution stages with parallel execution where dependencies allow (`Agent A || Agent B`, then `Agent C`, then `Agent D || Agent E || Agent F`, then `Agent G Pass 1`, then `Agent H Critic`, then `Agent G Pass 2`), backed by `withBoundedRetry()` and real-time NDJSON streaming.
3. **Verified weakness:** If a client disconnected mid-stream, `server.ts` listened for `'Aborted'` (capitalized) instead of Node's standard lowercase `'aborted'` event, and lacked an automatic per-request timeout guard.
4. **Improvement selected:** Fixed `req.on('aborted', ...)` in `server.ts` and added a configurable `requestTimeoutMs` timer that triggers `abortController.abort()`.
5. **Evidence proving the improvement:** `tests/runTests.ts` (`Test 7.3`, `Test 9.1`) verifies `AbortSignal` cancellation and full 9-stage pipeline execution.

### 2.7 Critic and Revision Workflow
1. **Competitor's demonstrated approach:** None of the 9 competitor repositories implement a post-critic independent verification pass (`Pass 2`).
2. **InternPilot's current implementation:** **Agent H (`critic`)** scores relevance and clarity before and after a single revision pass, and **Agent G (`Pass 2`)** binds `criticEvaluation.revisedBullets` and `criticEvaluation.revisedCommunication` directly into `enforceDeterministicVerificationGate(..., 2)`.
3. **Verified weakness:** The email subject line (`revisedCommunication.emailSubject`) was previously passed through without running `findUnverifiedNumbersInText` and `findUnsupportedTermsInText`.
4. **Improvement selected:** Added `verifyEmailSubjectAgainstCV()` in `src/utils/validation.ts` and wired it into `enforceDeterministicVerificationGate()` so any unsupported employer (`Stripe`, `Razorpay`), technology (`Kubernetes`), or metric (`95%`) injected into the email subject by the Critic is stripped and replaced with a verified subject line.
5. **Evidence proving the improvement:** `tests/runTests.ts` (`Test 5.1`, `Test 5.2`) tests all 8 adversarial Critic injections (`Kubernetes`, `14->40`, `9->95%`, `Stripe`, `IEEE research paper`, `led a team`, `650->6,500`, and `Razorpay` in bullets and email subject) and proves Pass 2 catches and sanitizes every single one.

### 2.8 Application Communication
1. **Competitor's demonstrated approach:** `SreejaBethu/GEN-AI-CAPSTONE-PROJECT` and `musadiq7860/job-copilot` generate cover letters via unconstrained free-text prompts.
2. **InternPilot's current implementation:** **Agent E (`communication_writer`)** generates an application email and concise LinkedIn note, audited sentence-by-sentence by `verifyCommunicationSentencesAgainstCV()`.
3. **Verified weakness:** Factual sentences in outreach messages needed to enforce the same skills-list-only restriction as resume bullets so a candidate with `Docker` only in `TECHNICAL SKILLS` cannot claim in an email that they built production `Docker` clusters.
4. **Improvement selected:** Added skills-list-only experience claim detection to `verifyCommunicationSentencesAgainstCV()` in `src/utils/validation.ts` and added LinkedIn sentence audit logs to `AnalyzeView.tsx`.
5. **Evidence proving the improvement:** `tests/runTests.ts` (`Test 4.1`, `Test 4.2`, `Test 5.2`) verifies sentence-level sanitization of email subject, email body, and LinkedIn outreach.

### 2.9 Exports and Document Quality
1. **Competitor's demonstrated approach:** `PriyamKeshri/Resume-ATS-Tracking` exports raw text/PDF via `fpdf`; `musadiq7860/job-copilot` exports raw LLM output.
2. **InternPilot's current implementation:** `formatReportAsTxt()` in `src/utils/exportTxt.ts` exports a structured plain-text dossier.
3. **Verified weakness:** Previously, `formatReportAsTxt()` printed `Removed Claim: ${b.originalBulletText}` for `REMOVED` bullets, which meant a rejected hallucination string could appear inside the exported `.TXT` file.
4. **Improvement selected:** Filtered `formatReportAsTxt()` to export ONLY active verified/rewritten bullets (`b.status !== 'REMOVED' && b.finalBulletText.trim().length > 0`) and included `awardedExplanations` and `deductionExplanations`.
5. **Evidence proving the improvement:** `tests/runTests.ts` (`Test 9.2`) injects a `REMOVED` bullet (`SECRET_HALLUCINATED_CLAIM_THAT_WAS_REMOVED`) and asserts that `formatReportAsTxt()` excludes it completely.

### 2.10 Application Tracking
1. **Competitor's demonstrated approach:** `Sanambir/AutoJob-Finder` and `DanushKumarM/Job-Copilot` require backend SQL databases and user accounts.
2. **InternPilot's current implementation:** `src/utils/trackerStorage.ts` provides zero-account `localStorage` persistence storing only minimized metadata (`id`, `company`, `role`, `score`, `status`, `createdAt`, `updatedAt`).
3. **Verified weakness:** None; `loadTrackedApplications()` actively strips any injected `cvText` or `jobDescriptionText` properties and recovers cleanly from corrupted JSON.
4. **Improvement selected:** Preserved `src/utils/trackerStorage.ts` and its corruption recovery banner in `TrackerView.tsx`.
5. **Evidence proving the improvement:** `tests/runTests.ts` (`Test 8.1`) verifies CRUD, status filtering, active stripping of injected `cvText`/`jobDescriptionText`, and corrupted JSON recovery.

### 2.11 Privacy and Security
1. **Competitor's demonstrated approach:** `Sanambir/AutoJob-Finder` uses `slowapi` (`get_remote_address`); several client-side repos expose API keys or wildcard CORS.
2. **InternPilot's current implementation:** `server.ts` keeps `GEMINI_API_KEY` strictly on the server, disables `trust proxy` (`req.socket.remoteAddress` rate limiting across `/api/analyze` and `/api/analyze/stream`), caps JSON payloads at `150KB` (`413`), handles malformed JSON (`400`), and redacts credentials in error messages (`sanitizeErrorMessage`).
3. **Verified weakness:** `POST /api/*` routes needed strict RFC 6454 serialized `Origin` validation (`403`) that rejects missing, `"null"`, whitespace-padded, path/query/fragment/credential-bearing, scheme-mismatched, or hostile origins without relying on wildcard `.run.app`/`.google.com` suffix trust, attacker-controlled `Host` headers, or permissive `new URL()` configuration fallbacks, alongside strict RFC 9110 `Content-Type: application/json` enforcement (`415`).
4. **Improvement selected:** Added `parseStrictSerializedOrigin()`, `buildConfiguredTrustedOrigins()`, `validateRequestOrigin()` (`403 FORBIDDEN_ORIGIN` with explicit `MISSING_ORIGIN`, `MALFORMED_ORIGIN`, and `UNTRUSTED_ORIGIN` reasons), and `isValidJsonContentType()` (`415 UNSUPPORTED_MEDIA_TYPE`) in `server.ts`, removed all `.run.app`/`.google.com` suffix wildcards and `Host` fallbacks, and documented the honest `Browser -> Stateless Express Proxy -> Google Gemini API` data flow and CSRF protection boundary across the UI and README.
5. **Evidence proving the improvement:** `tests/runTests.ts` (`Test 7.1`–`7.4`, `Test 10.15`–`10.20`, `Test 11.1`–`11.4`, `Test 12.1`–`12.2`) verifies `400`, `403` (missing, malformed, whitespace-padded, path/query/fragment/credential-bearing, scheme/port-mismatched, spoofed `Host`, hostile `.run.app`/`.google.com`, and invalid config closure), `200` (explicitly configured `trustedOrigins`), `413`, `415` (rejecting `application/jsonp` and `text/plain`), `429` (ignoring spoofed `X-Forwarded-For`), `503`, key redaction, and request cancellation cleanup.

### 2.12 Accessibility and Mobile UX
1. **Competitor's demonstrated approach:** `Khana-Badosh/Rubric-AI-Resume-Matcher` demonstrates 3-viewport responsive layouts; Streamlit apps (`PriyamKeshri`, `tahsinac`) rely on default Streamlit widgets with limited claim-level drill-down.
2. **InternPilot's current implementation:** Responsive React 19 + Tailwind CSS v4 interface with light/dark mode, ARIA `tablist`/`tab`/`checkbox`/`alert` roles, keyboard navigation (`Enter`/`Space` on checklist cards), and expandable evidence drawers.
3. **Verified weakness:** The bullet evidence drawer needed to present all 5 audit layers plus strict evidence-binding fields (`claimId`, `sourceCvLineIds`, `entityGroup`, `extractedFactualTerms`, `numericMentions`) and visual export feedback.
4. **Improvement selected:** Upgraded `src/components/AnalyzeView.tsx` with the 5-part atomic claim inspection drawer displaying bound CV line IDs, entity groups, extracted factual terms, numeric mentions, export confirmation feedback, awarded points log, and LinkedIn sentence-by-sentence audit log.
5. **Evidence proving the improvement:** `tests/runTests.ts` (`Test 9.3`) and production Vite build verification confirm all ARIA landmarks and responsive layouts.

### 2.13 Testing and CI
1. **Competitor's demonstrated approach:** `PriyamKeshri/Resume-ATS-Tracking` has `tests/test_resume_parser.py`; `DanushKumarM/Job-Copilot` has backend unit tests; 6 of 9 competitors have zero automated tests.
2. **InternPilot's current implementation:** `tests/runTests.ts` + `.github/workflows/ci.yml` + committed `package-lock.json` (`npm ci`).
3. **Verified weakness:** Needed explicit Phase 2, Phase 3, Phase 3.1, and Phase 4 adversarial test suites covering claim-specific provenance binding, exact contiguous source-span extraction without token-overlap fallback, valid paraphrase verification, cross-project/cross-employer/Education/Skills metric borrowing, skills-list-only promotion, fabricated degrees/certifications/dates, shared-word false positives, numeric unit/scale/direction/subject mismatches, duplicate/irrelevant project inflation, Critic injections and stale evidence references, smuggled greeting/closing claims, communication cross-entity splices, strict serialized Origin parsing and config closure, strict RFC 9110 `Content-Type` validation, oversized payloads, and request cancellation cleanup.
4. **Improvement selected:** Expanded `tests/runTests.ts` to 66 deterministic & adversarial test suites (with explicit `passed`, `failed`, and `skipped` counts), generated a reproducible `package-lock.json` for `npm ci`, and added a bounded readiness polling loop with an `EXIT` cleanup trap to `.github/workflows/ci.yml`.
5. **Evidence proving the improvement:** Executing `npm test` runs all 66 deterministic test suites with `66 passed, 0 failed, 1 skipped (optional live Gemini E2E)`, and GitHub Actions CI executes the complete verification pipeline cleanly.

### 2.14 Deployment and Demonstration Quality
1. **Competitor's demonstrated approach:** `foverse/resumatch` bundles sample JSON profiles so evaluators can test the UI without typing from scratch.
2. **InternPilot's current implementation:** Includes synthetic `SAMPLE_CV_TEXT` and `SAMPLE_JOB_DESCRIPTION_TEXT` (`src/data/sampleData.ts`) plus a one-click **"Load 12-Point Judge Adversarial Proof"** mode (`src/utils/judgeDemoProof.ts`) and `docs/JUDGE_DEMO_GUIDE.md`.
3. **Verified weakness:** Previously, `server.ts` checked `fs.existsSync(distIndex)` when `NODE_ENV` was unset, and `vite.config.ts` used CommonJS `__dirname` instead of `import.meta.dirname`.
4. **Improvement selected:** Replaced `__dirname` with `import.meta.dirname` in `vite.config.ts`, enforced Vite middleware whenever `NODE_ENV !== 'production'` in `server.ts`, and created `docs/JUDGE_DEMO_GUIDE.md`.
5. **Evidence proving the improvement:** Both development (`tsx server.ts`) and production (`NODE_ENV=production node server.ts`) startup succeed cleanly and serve `/` and `/api/health`.
