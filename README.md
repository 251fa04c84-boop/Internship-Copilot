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
- **Required Skills (45 points):** Full credit (`100%`) when a required skill is demonstrated in an `EXPERIENCE` or `PROJECTS` line; partial credit (`55%`) when listed only in the `SKILLS` section; `0%` when absent.
- **Projects & Practical Experience Depth (25 points):** Up to `10` points for unique verified project evidence lines, up to `10` points for unique verified employment/internship lines, and up to `5` points for quantified technical outcomes. Evidence lines are deduplicated by line number to prevent double credit.
- **Preferred Skills (15 points):** Scored using the same `100%` demonstrated / `55%` skills-list-only / `0%` absent hierarchy.
- **Education & Foundations (15 points):** `7` points for documented university degree entry, `5` points for CS/Engineering field alignment, and `3` points for core CS coursework/algorithmic foundations.
- **Non-Probability Disclaimer:** Always includes an explicit notice that the Fit Score measures requirement alignment and is **not** a hiring probability.

---

## 5. Technology Stack

- **Frontend:** React 19, TypeScript, Tailwind CSS v4 (Dark & Light Mode via `@custom-variant dark`), Lucide Icons.
- **Backend:** Node.js `>=22.6.0` (native TypeScript execution for `node server.ts` in production and `tsx server.ts` in development), Express 4.
- **AI Integration:** `@google/genai` SDK (`gemini-4-hydrogen`) with strict `responseSchema` structured JSON output and server-side deterministic validators.
- **CI & Testing:** GitHub Actions (`.github/workflows/ci.yml`) and deterministic + adversarial test runner (`tests/runTests.ts`).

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
```

### Local Development
```bash
npm install
npm run dev
```
Starts the full-stack Express + Vite middleware server on `http://localhost:3000`.

---

## 7. Testing & Production Deployment

### Run Automated & Adversarial Tests
The core test suite uses deterministic mocks and **does not require a live Gemini API key**:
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

We document the actual frontend-to-backend-to-Gemini data flow transparently:
1. **Browser → Express Backend → Gemini API:** When a user clicks **Run 8-Agent Analysis**, the browser sends `cvText` and `jobDescriptionText` over HTTP POST to the application's Express backend (`/api/analyze/stream` or `/api/analyze`). The Express server holds the server-side `GEMINI_API_KEY` and forwards the text to Google's Gemini API (`gemini-4-hydrogen`) to run the eight structured agents.
2. **Stateless Server Processing (Zero Server Persistence or CV Logging):** The Express server processes request payloads in transient memory only for the duration of the HTTP request. It does **not** use a server database, does **not** write CVs or job descriptions to disk, and never logs raw CV or job description content to the console.
3. **Minimized Browser `localStorage` Application Tracker:** The Tracker stores only six fields in browser `localStorage` (`id`, `company`, `role`, `score`, `status`, `createdAt`, `updatedAt`). Any extraneous fields (such as raw CV or job description text) are actively stripped by `loadTrackedApplications` and `saveTrackedApplications`.
4. **API Hardening:** Both `/api/analyze` and `/api/analyze/stream` enforce a strict `150KB` JSON body limit, per-IP rate limiting using `req.socket.remoteAddress` (ignoring spoofed `X-Forwarded-For` headers), credential redaction on error messages, and `AbortController` cancellation on client disconnect.

### Known Limitations
- Accepts plain text CV and job description inputs pasted by the user.
- Live AI inference requires a valid `GEMINI_API_KEY` configured on the server.
- Sequential multi-agent verification passes prioritize factual accuracy over single-call latency (~12–25 seconds end-to-end on live Gemini calls).

---

## 9. Judge Demonstration Guide & Competitive Engineering Matrix

- **Detailed 12-Point Judge Walkthrough:** [`docs/JUDGE_DEMO_GUIDE.md`](./docs/JUDGE_DEMO_GUIDE.md)
- **12-Repository Source-Code Competitive Matrix:** [`docs/COMPETITIVE_ENGINEERING_MATRIX.md`](./docs/COMPETITIVE_ENGINEERING_MATRIX.md)

Judges can evaluate InternPilot AI in under 3 minutes using both the live UI and the deterministic adversarial test suite:

1. **Instant Sample & 12-Point Adversarial Proof Workflow (Web UI):**
   - Open the application and click **Analyze** in the top navigation bar (where the clearly labeled `SAMPLE` data for *Aarav Sharma, IIIT Pune* and *Veridian Cloud Systems India* is preloaded).
   - Click **Load 12-Point Judge Adversarial Proof** to inspect the complete deterministic 8-agent (9-stage) execution report, or click **Run 8-Agent Analysis** to execute the live Gemini streaming pipeline.
2. **Inspect Deterministic Fit Score, Awarded Points & Deduction Log (Tab 1 — Fit Score):**
   - View the `0–100` score breakdown across Required Skills (`/45`), Projects & Experience (`/25`), Preferred Skills (`/15`), and Education (`/15`).
   - Observe the **Transparent Awarded Points Log**, **Transparent Rubric Deduction Log**, and **Skill-by-Skill Evidence Audit**, which labels skills demonstrated in projects/employment (`[PROJECT]`, `[EMPLOYMENT]`) as `MATCHED` (`100%` credit), while skills listed only in the skills section (`Docker` -> `[SKILLS_LIST_ONLY]`) receive `PARTIAL` (`55%` credit), and absent skills (`Kubernetes`, `GraphQL`, `Apache Kafka`) receive `MISSING` (`0%` credit).
3. **Inspect 5-Part Atomic Claim Verification & Critic Pass 1 vs. Pass 2 (Tab 2 — Tailored Bullets):**
   - Click **Inspect CV Evidence** on any bullet to view: (1) Exact Supporting CV Line(s), (2) Generated/Submitted Bullet Under Audit, (3) Individual Atomic Claim Verification with `Matched CV Span`, (4) Unsupported Details Removed, and (5) Final Approved Version.
   - Verify the Critic's Before/After Relevance and Clarity scores at the top of the tab.
4. **Inspect Sentence-by-Sentence Email & LinkedIn Verification (Tab 3 — Email / Message):**
   - Review the personalized email and LinkedIn message alongside the **Sentence-by-Sentence Email Verification Log** and **Sentence-by-Sentence LinkedIn Verification Log**.
5. **Inspect Gap-Grounded Checklist & Privacy-First Tracker (Tab 4 & Tracker Screen):**
   - Check off items in the **Checklist** tab (5 concrete recommendations).
   - Click **Save to Application Tracker**, navigate to **Tracker**, filter by status (`Saved`, `Applied`, `Interview`, `Rejected`, `Offer`), update a status, or export the verified `.TXT` dossier.
6. **Verify 29 Adversarial Hallucination & Security Suites (CLI):**
   - Run `npm test` to execute all 29 deterministic and adversarial test suites offline.

---

## 10. Planned Improvements

1. FUTURE — A job-post URL fetcher.
2. FUTURE — PDF CV upload and parsing.
3. FUTURE — A weekly follow-up reminder agent.
