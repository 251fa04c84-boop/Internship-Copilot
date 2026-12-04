# InternPilot AI — Evidence-First Internship Application Intelligence Platform

**Track:** Agentic AI + Full-Stack Product Engineering (BuildWithBold India 2026 National Hackathon)  
**Repository:** `https://github.com/251fa04c84-boop/Internship-Copilot`

InternPilot AI is an evidence-first internship application intelligence platform powered by an eight-agent orchestration and a fail-closed, dual-pass independent verification engine. Unlike ordinary AI resume matchers that hallucinate technologies, invent metrics, or trust an LLM's self-reported "verified" flag, InternPilot AI decomposes every generated resume bullet into atomic factual claims, verifies every factual outreach sentence independently, checks numeric values with unit and subject context, and computes the final 0–100 Fit Score deterministically in application code.

---

## 1. Problem Statement

Students and early-career engineers applying for internships face three critical failure modes in existing AI resume tools:
1. **Unverified Keyword Stuffing:** Traditional ATS tools copy missing keywords from job descriptions into resumes, causing candidates to fail technical interviews when questioned on tools they never used.
2. **Single-Pass & Post-Revision LLM Hallucinations:** Generative resume tools routinely fabricate latency percentages, inflate team sizes, or slip in technologies from the job description (e.g., Kubernetes, Kafka) during stylistic rewriting.
3. **Unsafe Fuzzy Verification & Opaque Scores:** Naive substring or token-overlap matchers falsely mark claims as "verified" when a real CV line is embedded inside a longer fabricated claim, or when the number `420` from `420ms latency` is reused in `420% revenue`. Furthermore, LLM-invented percentage scores are frequently mispresented as "hiring probabilities."

---

## 2. Solution & Competitive Differentiation

InternPilot AI solves these challenges with **fail-closed deterministic engineering paired with eight structured AI agents**:
- **Fail-Closed Evidence Verification Engine (`src/utils/validation.ts`):** Rejects reverse-substring matches (`claimedLine.includes(cvLine)`), rejects fuzzy token-overlap approvals, rejects short/ambiguous quotes, and requires authentic verbatim or contiguous CV line evidence before considering any claim.
- **Claim-Level Resume Bullet Decomposition:** Every tailored bullet is split into atomic clauses (`ACTION`, `TECHNOLOGY`, `NUMERIC_RESULT`, etc.). A bullet with three supported facts and one unsupported fact **never** receives a `VERIFIED` badge—unsupported details are stripped and the bullet is rewritten strictly to verbatim CV facts (or marked `REMOVED` if grounded only in a bare skills list).
- **Context-Aware Numeric Verification:** Numbers are verified together with their unit category (`PERCENTAGE`, `LATENCY_TIME`, `CURRENCY`, `CGPA_SCORE`, `YEAR_DATE`, `DURATION`, `TEAM_SIZE`, `RANKING`, `COUNT_METRIC`), transition direction (`from` vs. `to`), and domain subject noun.
- **Sentence-Level Email & LinkedIn Verification:** Every factual sentence in the application email and LinkedIn note is verified against the CV for degree, academic year, institution, employer, technology, and metrics.
- **Post-Critic Pass 2 Integrity (`server/agents/orchestrator.ts`):** After Agent H (Critic) revises bullets and outreach once for clarity and relevance, Pass 2 binds the Critic's actual revised text directly into the fail-closed deterministic verifier so the Critic can never introduce unverified facts.
- **Deterministic Code-Calculated Fit Score (`server/agents/schemas.ts`):** Application code calculates the final 0–100 score using a transparent 45 / 25 / 15 / 15 rubric with deduplicated evidence lines.

---

## 3. Architecture & Eight-Agent Workflow

```
[Candidate CV Text] + [Internship Job Description Text]
         │
         ├──► Agent A: CV Extractor (Skills, Education, Projects, Experience + Verbatim CV Lines)
         └──► Agent B: Job Analyst (Required/Preferred Skills, Responsibilities, Keywords)
                   │
                   ▼
         Agent C: Fit Scorer (Deterministic Code Rubric: 45 / 25 / 15 / 15 + Deduction Log)
                   │
         ┌─────────┼─────────────────────────┐
         ▼         ▼                         ▼
   Agent D:     Agent E:                  Agent F:
Resume Writer  Communication Writer   Improvement Advisor
(4-6 Bullets)  (Email + LinkedIn)     (Exactly 5 Actions)
         │         │
         └────┬────┘
              ▼
   Agent G (Pass 1): Independent Verifier + Fail-Closed Claim/Sentence/Numeric Gate
   (Decomposes claims, checks numeric context & sentences; rewrites or removes unsupported claims)
              │
              ▼
   Agent H: Critic (Scores Relevance & Clarity 0-100 Before/After; revises once without new facts)
              │
              ▼
   Agent G (Pass 2): Independent Verifier — Post-Critic Final Audit
   (Re-verifies every Critic bullet, email sentence, LinkedIn sentence, and metric against raw CV)
```

---

## 4. Evidence Verification & Deterministic Fit Scoring Methodology

### A. Fail-Closed Evidence & Claim Verification (`src/utils/validation.ts`)
1. **Verbatim Line Authentication (`verifySupportingLineAgainstCV`):** Normalizes whitespace and punctuation consistently while preserving technical tokens (`c++`, `node.js`, `%`, `+`). Rejects empty/short strings (`< 12` chars) and checks strictly whether the quote is an exact CV line or an authentic contiguous substring of a CV line.
2. **Skills-List vs. Experience Separation:** Lines from the `SKILLS` section of a CV cannot be used as sole evidence to validate a project or internship accomplishment bullet.
3. **Context-Aware Numeric Gate (`findUnverifiedNumbersInText`):** Extracts numeric values with their unit category, `from`/`to` transition direction, and local subject nouns. Rejects:
   - Same number with a different unit (`420ms` in CV vs. `420%` in generated text).
   - Same number in an unrelated context (`420ms latency` in CV vs. `420ms revenue` or `14 components` vs. `14 team members`).
   - Reversed before/after metrics (`from 420ms to 145ms` swapped to `from 145ms to 420ms`).
   - Invented percentages, team sizes, durations, years, or CGPAs.
4. **Sentence-Level Communication Gate (`verifyCommunicationSentencesAgainstCV`):** Splits the email body and LinkedIn message into sentences. Greetings and polite closings are classified as `NON_FACTUAL` only after verifying they contain zero numbers or technical claims. Every factual sentence is checked for academic year (`3rd-year` vs. `final-year`), degree (`B.Tech` vs. `M.Tech`/`Ph.D`), employers, technologies, and metrics.

### B. Deterministic Fit Scoring Rubric (`computeDeterministicFitScore`)
Application code calculates the final 0–100 score across four transparent categories:
- **Required Skills (45 points):** Differentiates four evidence tiers:
  - `100%` (`QUANTIFIED_EVIDENCE`): Skill demonstrated in an `EXPERIENCE` or `PROJECTS` entity with measurable outcomes.
  - `95%` (`EMPLOYMENT_EVIDENCE`): Skill demonstrated in an unquantified `EXPERIENCE` accomplishment bullet.
  - `90%` (`PROJECT_EVIDENCE`): Skill demonstrated in an unquantified `PROJECTS` accomplishment bullet.
  - `55%` (`SKILLS_LIST_ONLY`): Skill listed only in `TECHNICAL SKILLS` (or a bare project header with no accomplishment bullet).
  - `50%` (`PARTIAL_TOKEN`): Partial match on a composite requirement.
  - `0%` (`ABSENT`): Absent from the CV.
- **Projects & Practical Experience Depth (25 points):** Up to `10` points for unique verified project accomplishment lines (requiring an engineering action verb and technical artifact), up to `10` points for unique verified employment/internship lines, and up to `5` points for quantified technical outcomes. Evidence lines are deduplicated by canonicalized token signature so duplicate lines or repeated keywords never inflate scores.
- **Preferred Skills (15 points):** Scored using the same 4-tier `100% / 95% / 90% / 55% / 0%` hierarchy.
- **Education & Foundations (15 points):** `7` points for documented university degree entry, `5` points for CS/Engineering field alignment, and `3` points for core CS coursework/algorithmic foundations.
- **Non-Probability Disclaimer:** Always includes an explicit notice that the Fit Score measures requirement alignment and is **not** a hiring probability.

---

## 5. Technology Stack

- **Frontend:** React 19, TypeScript, Tailwind CSS v4 (Dark & Light Mode via `@custom-variant dark`), Lucide Icons.
- **Backend:** Node.js `>=22.6.0` (native TypeScript execution for `node server.ts` in production and `tsx server.ts` in development), Express 4.
- **AI Integration:** `@google/genai` SDK (`gemini-4-hydrogen`) with strict `responseSchema` structured JSON output and server-side deterministic validators.
- **CI & Testing:** GitHub Actions (`.github/workflows/ci.yml`), committed `package-lock.json` for reproducible `npm ci`, and 66-suite deterministic + adversarial test runner (`tests/runTests.ts`).

---

## 6. Environment Setup & Local Execution

### Prerequisites
- **Node.js `>=22.6.0`** (tested on Node.js `v22.23.5`, which natively supports `node server.ts` type-stripping in production).
- `npm`

### Environment Variables (`.env.example`)
Create a `.env` file locally (or configure `GEMINI_API_KEY` in Google AI Studio **Settings > Secrets**):
```env
GEMINI_API_KEY="your_gemini_api_key_here"
APP_URL="http://localhost:3000"
SHARED_APP_URL="http://localhost:3000"
TRUSTED_ORIGINS="http://localhost:3000,http://127.0.0.1:3000"
```
**Strict Origin Configuration Format:** `APP_URL`, `SHARED_APP_URL`, and every comma-separated entry in `TRUSTED_ORIGINS` must be a strict RFC 6454 serialized `http:` or `https:` origin (`scheme://host[:port]`) with **no trailing slash, no path, no query string, no fragment, no user credentials, and no leading or trailing whitespace** (and no spaces around commas in `TRUSTED_ORIGINS`). Configured values are validated strictly via `parseStrictSerializedOrigin()` with no permissive `new URL()` fallback, so invalid configuration entries are rejected rather than broadened into trusted base origins.

### Local Development
```bash
npm ci
npm run dev
```
Starts the full-stack Express + Vite middleware server on `http://localhost:3000`.

---

## 7. Testing & Production Deployment

### Run Automated & Adversarial Tests
The core 66-suite test runner uses deterministic fixtures and **does not require a live Gemini API key**:
```bash
npm test
```

### Type-Check & Production Build
```bash
npm run lint
npm run build
```

### Production Startup
```bash
npm run build
NODE_ENV=production npm start
```
In production (`NODE_ENV=production`), `node server.ts` serves the compiled static frontend bundle from `dist/` and mounts `/api/health`, `/api/analyze`, and `/api/analyze/stream` on port `3000`.

---

## 8. Privacy, Security & Data Handling Specification

We document the actual frontend-to-backend-to-Gemini data flow and security boundaries transparently:
1. **Browser → Express Backend → Gemini API:** When a user clicks **Run 8-Agent Analysis**, the browser sends `cvText` and `jobDescriptionText` over HTTP POST to the application's Express backend (`/api/analyze/stream` or `/api/analyze`). The Express server holds the server-side `GEMINI_API_KEY` and forwards the text to Google's Gemini API (`gemini-4-hydrogen`) to run the eight structured agents.
2. **Stateless Server Processing (Zero Server Persistence or CV Logging):** The Express server processes request payloads in transient memory only for the duration of the HTTP request. It does **not** use a server database, does **not** write CVs or job descriptions to disk, and never logs raw CV or job description content to the console.
3. **Minimized Browser `localStorage` Application Tracker:** The Tracker stores only six fields in browser `localStorage` (`id`, `company`, `role`, `score`, `status`, `createdAt`, `updatedAt`). Any extraneous fields (such as raw CV or job description text) are actively stripped by `loadTrackedApplications` and `saveTrackedApplications`.
4. **Strict API, Origin & Content-Type Security (`server.ts`):**
   - **Strict RFC 6454 Serialized Origin Validation (`parseStrictSerializedOrigin` & `buildConfiguredTrustedOrigins`):** State-changing `POST /api/*` requests require a strict serialized `Origin` header (`scheme "://" host [ ":" port ]`). Missing headers (`MISSING_ORIGIN`), `"null"`, leading/trailing/internal whitespace, non-HTTP(S) schemes, invalid ports (`0`, `>65535`, leading-zero ports, empty ports), or `Origin` values containing credentials (`user@`), paths (`/path` or trailing `/`), query strings (`?x=1`), or fragments (`#frag`) are rejected with `403 FORBIDDEN_ORIGIN` (`MALFORMED_ORIGIN`). Both incoming `Origin` headers and configured trusted origins (`TRUSTED_ORIGINS`, `APP_URL`, `SHARED_APP_URL`) are parsed exclusively by `parseStrictSerializedOrigin()` without trimming or permissive `new URL()` fallback. Complete canonical origins (`scheme + lowercase hostname + effective port`, preserving IPv6 literals and default-port equivalence) are compared. Wildcard `.run.app`/`.google.com` suffix trust and attacker-controlled `Host` header fallbacks are disabled.
   - **Actual Cross-Origin & CSRF Protection Boundary:** InternPilot AI is a stateless API with **no cookie-based session authentication or ambient browser credentials**. Cross-site request protection relies on two defense-in-depth layers: (a) strict `Origin` header allowlist validation on all state-changing `/api/*` endpoints, and (b) strict RFC 9110 `Content-Type: application/json` validation (`isValidJsonContentType`), which rejects simple HTML form/script media types (`text/plain`, `application/x-www-form-urlencoded`, `multipart/form-data`, `application/jsonp`) with `415 UNSUPPORTED_MEDIA_TYPE` and forces browsers to execute a CORS preflight before sending cross-origin JSON POST requests. Because no authenticated user session cookies exist, cryptographic CSRF synchronizer tokens are not applicable; if cookie-based authentication were ever introduced in a future system, dedicated anti-CSRF tokens and `SameSite` cookies would be required in addition to `Origin` and `Content-Type` validation.
   - **Proxy, Rate-Limit, Size & Cancellation Guards:** `trust proxy` is disabled (`false`); rate limiting across `/api/analyze` and `/api/analyze/stream` binds to `req.socket.remoteAddress` and ignores spoofed `X-Forwarded-For` headers. Enforces a `150KB` body size limit (`413`), credential redaction on error responses, and `req.on('aborted')` + `AbortController` pipeline cancellation.

### Verification Status Classification
| Capability / Component | Status | Verification Proof |
|---|---|---|
| Strict Evidence-Binding Claim Model (`claimId`, `sourceCvLineIds`, `entityGroup`, `extractedFactualTerms`, `numericMentions`, `exactSourceSpan`) | **Implemented & Tested locally** | `src/utils/validation.ts`, `tests/runTests.ts` (`Tests 2.1–2.8`, `10.1–10.6`, `13.1–13.10`) |
| Context-Aware Numeric Verification (unit, scale, subject, before/after direction, per-claim line isolation) | **Implemented & Tested locally** | `src/utils/validation.ts`, `tests/runTests.ts` (`Tests 3.1–3.4`, `10.7–10.9`, `13.5–13.7`) |
| Sentence-Level Email, Subject & LinkedIn Verification (including smuggled greeting/closing claims & cross-entity splices) | **Implemented & Tested locally** | `src/utils/validation.ts`, `tests/runTests.ts` (`Tests 4.1–4.2`, `10.13–10.14`, `11.5`) |
| Post-Critic Pass 2 Re-Verification Gate (including stale evidence reference detection) | **Implemented & Tested locally** | `server/agents/orchestrator.ts`, `tests/runTests.ts` (`Tests 5.1–5.2`, `10.12`, `13.10`) |
| Deterministic 100-Point Fit Score Rubric (`45/25/15/15`, 4 evidence tiers, deduplication) | **Implemented & Tested locally** | `server/agents/schemas.ts`, `tests/runTests.ts` (`Tests 6.1–6.3`, `10.10–10.11`) |
| API Security (Strict Serialized Origin & Config Closure, `415` RFC 9110 JSON, `413` Size, `429` Rate Limit, Abort cleanup) | **Implemented & Tested locally** | `server.ts`, `tests/runTests.ts` (`Tests 7.1–7.4`, `10.15–10.20`, `11.1–11.4`, `12.1–12.2`) |
| Reproducible Lockfile Installation (`package-lock.json` + `npm ci`) | **Implemented & Tested locally** | `package-lock.json`, verified via clean `npm ci` (`0 vulnerabilities`) |
| Production Static Build & `NODE_ENV=production node server.ts` Smoke Check | **Tested locally & Verified in CI** | Verified via `npm run build` + `NODE_ENV=production PORT=3456 node server.ts` (`/api/health` & `/`) |
| GitHub Actions CI Workflow (`.github/workflows/ci.yml`) | **Implemented & Verified in CI** | `.github/workflows/ci.yml` (Passing on GitHub Actions run `46903032965`) |
| Live Gemini E2E Inference (`RUN_LIVE_GEMINI_TEST=true`) | **Implemented** (skipped in offline test run when `GEMINI_API_KEY` is unset) | `tests/runTests.ts` (`1 skipped` in offline environment) |
| Job-Post URL Fetcher, PDF CV Parsing, Weekly Reminder Agent | **Planned** | Documented in Section 10 (`Planned Improvements`) |

---

## 9. Judge Demonstration Guide & Competitive Engineering Matrix

- **Detailed 12-Point Judge Walkthrough:** [`docs/JUDGE_DEMO_GUIDE.md`](./docs/JUDGE_DEMO_GUIDE.md)
- **12-Repository Source-Code Competitive Matrix:** [`docs/COMPETITIVE_ENGINEERING_MATRIX.md`](./docs/COMPETITIVE_ENGINEERING_MATRIX.md)

Judges can evaluate InternPilot AI in under 3 minutes using both the live UI and the 66-suite deterministic adversarial test runner:
1. Open **Analyze** and click **Load 12-Point Judge Adversarial Proof** (or **Run 8-Agent Analysis** with a configured `GEMINI_API_KEY`).
2. Inspect the **Fit Score** tab (`45/25/15/15` rubric, awarded/deducted point logs, and 4-tier skill evidence audit).
3. Inspect the **Tailored Bullets** tab and click **Inspect CV Evidence** on any bullet to view `claimId`, `entityGroup`, `sourceCvLineIds`, `extractedFactualTerms`, `numericMentions`, and Pass 1 vs. Pass 2 Critic interception.
4. Inspect the **Email / Message** tab for sentence-by-sentence email and LinkedIn verification logs.
5. Run `npm test` in the terminal to execute all **66 deterministic and adversarial test suites** offline.

---

## 10. Planned Improvements

1. FUTURE — A job-post URL fetcher.
2. FUTURE — PDF CV upload and parsing.
3. FUTURE — A weekly follow-up reminder agent.
