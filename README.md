# InternPilot AI — Evidence-First Internship Application Intelligence Platform

**Track:** Agentic AI + Full-Stack Product Engineering (BuildWithBold India 2026 National Hackathon)

InternPilot AI is an evidence-first internship application intelligence platform powered by an eight-agent orchestration and dual-pass independent verification pipeline. Unlike ordinary AI resume matchers that hallucinate technologies, invent metrics, or copy keywords from job descriptions into a candidate's resume, InternPilot AI audits every generated claim against verbatim supporting lines from the original CV—both before and after Critic revision.

---

## 1. Problem Statement

Students and early-career engineers applying for internships face two broken extremes:
1. **Generic Keyword Stuffers:** Traditional ATS resume tools encourage pasting unverified keywords from the job description, leading to immediate rejection during technical interviews when candidates cannot defend fabricated claims.
2. **Single-Pass LLM Hallucinations:** Single-prompt resume generators routinely invent latency percentages, team sizes, or cloud tools (e.g., Kubernetes, Kafka) just to satisfy the prompt's instruction to "align with the job description."
3. **Opaque Match Percentages:** Black-box percentage scores are frequently mispresented as "hiring probabilities" without separating bare keyword mentions from hands-on project proof.

---

## 2. Solution & Competitive Differentiation

InternPilot AI solves this through **evidence-backed resume and outreach generation with dual-pass independent verification**:
- **Verbatim CV Line Grounding:** Every extracted skill, project, and generated resume bullet must cite exact supporting lines from the candidate's original CV.
- **Independent Verifier (Agent G) + Deterministic Verbatim & Numeric Gate:** A dedicated verification agent combined with a zero-token server-side verifier inspects every generated bullet and message. Any unverified numeric metric or fabricated claim is automatically rewritten strictly to verbatim CV facts or removed.
- **Single-Pass Critic (Agent H) + Post-Critic Final Verification (Agent G Pass 2):** After the Critic scores Relevance and Clarity (Before vs. After) and sharpens the language once, all revised content is sent back through the Independent Verifier a second time to guarantee stylistic edits never introduce factual drift.
- **Explainable 0–100 Fit Rubric:** Separates Required Skills (45 pts), Projects & Experience Depth (25 pts), Preferred Skills (15 pts), and Education Foundations (15 pts), explicitly distinguishing bare skills-list keywords from project proof.

---

## 3. Key Features

- **Eight-Agent Live Execution Timeline:** Real-time streaming status and execution telemetry across all 8 specialized agents (9 pipeline stages including Pass 2 Post-Critic verification).
- **Four Comprehensive Analysis Tabs:**
  - **Fit Score:** 0–100 rubric breakdown, strengths, genuine gaps, and matched/partial/missing skills with CV evidence.
  - **Tailored Bullets:** 4–6 tailored bullets with `VERIFIED AGAINST CV` / `AUTO-REWRITTEN` statuses, expandable verbatim CV quotes, Critic before/after Relevance and Clarity scores, Pass 1 vs. Pass 2 diff inspection, and one-click copy.
  - **Email / Message:** Personalized internship application email and LinkedIn outreach note verified against CV evidence without invented recruiter names.
  - **Checklist:** Exactly five prioritized, actionable recommendations addressing genuine skill and project gaps.
- **Privacy-First Local Application Tracker:** Uses browser `localStorage` to track company, role, score, status (`Saved`, `Applied`, `Interview`, `Rejected`, `Offer`), created date, and updated date—with status filtering, search, deletion, and corruption recovery. Never persists raw CVs or job descriptions.
- **Judge Sample Data & One-Click `.TXT` Dossier Export:** Includes clearly labeled fictional `SAMPLE` candidate and internship data for immediate end-to-end evaluation.

---

## 4. Architecture & Eight AI Agents

```
[Candidate CV Text] + [Internship Job Description Text]
         │
         ├──► Agent A: CV Extractor (Skills, Education, Projects, Experience + Verbatim CV Lines)
         └──► Agent B: Job Analyst (Required/Preferred Skills, Responsibilities, Keywords)
                   │
                   ▼
         Agent C: Fit Scorer (Explainable 0-100 Rubric: 45 / 25 / 15 / 15 + Keyword vs. Proof Audit)
                   │
         ┌─────────┼─────────────────────────┐
         ▼         ▼                         ▼
   Agent D:     Agent E:                  Agent F:
Resume Writer  Communication Writer   Improvement Advisor
(4-6 Bullets)  (Email + LinkedIn)     (Exactly 5 Actions)
         │         │
         └────┬────┘
              ▼
   Agent G (Pass 1): Independent Verifier + Deterministic Verbatim/Numeric Gate
   (Audits every claim against original CV; auto-rewrites or removes unsupported claims)
              │
              ▼
   Agent H: Critic (Scores Relevance & Clarity 0-100 Before/After; revises once without new facts)
              │
              ▼
   Agent G (Pass 2): Independent Verifier — Post-Critic Final Audit
   (Re-verifies all Critic revisions against the original CV)
```

---

## 5. Technology Stack

- **Frontend:** React 19, TypeScript, Tailwind CSS v4 (Dark & Light Mode with `@custom-variant dark`), Lucide Icons.
- **Backend:** Node.js, Express (`server.ts`), NDJSON streaming pipeline (`/api/analyze/stream`) and REST JSON endpoint (`/api/analyze`).
- **AI Integration:** `@google/genai` SDK (`gemini-4-hydrogen`) with strict `responseSchema` structured JSON output and runtime validators for every agent.
- **Storage:** Browser `localStorage` (minimized metadata only for Application Tracker).

---

## 6. Setup & Environment Variables

### Prerequisites
- Node.js 20+ and npm

### Environment Variables (`.env.example`)
Create a `.env` file locally (or configure via the AI Studio **Settings > Secrets** panel):
```env
GEMINI_API_KEY="your_gemini_api_key_here"
APP_URL="http://localhost:3000"
```
*Security Note:* `GEMINI_API_KEY` is accessed strictly on the Express backend (`server.ts`) and is never exposed in client-side bundles or source code.

### Installation & Local Development
```bash
npm install
npm run dev
```
The full-stack Express + Vite server starts on `http://localhost:3000`.

---

## 7. Testing

Run the automated test suite covering all 8 agents, runtime JSON schemas, rubric scoring, initial verification, hallucination auto-rewriting/removal, post-critic verification, tracker CRUD, filtering, deletion, `localStorage` corruption recovery, and sample data validation:

```bash
npm test
```

Type-check and build verification:
```bash
npm run lint
npm run build
```

---

## 8. Deployment

1. Build the production frontend bundle:
   ```bash
   npm run build
   ```
2. Start the production Express server in `NODE_ENV=production`:
   ```bash
   NODE_ENV=production npm start
   ```

---

## 9. Privacy & Limitations

### Privacy Guarantee
> **"Your CV stays in your browser and is sent only to Gemini for analysis."**

- Zero third-party analytics or tracking scripts.
- No server-side database or disk persistence of CVs or job descriptions.
- The local Application Tracker stores only `company`, `role`, `score`, `status`, `createdAt`, and `updatedAt`.

### Known Limitations
- Accepts plain text CV and job description inputs (users paste text directly from their resume or job posting).
- Requires an active `GEMINI_API_KEY` in the server environment to execute live LLM inference.
- Multi-agent orchestration performs sequential verification passes (Pass 1 Verifier → Critic → Pass 2 Verifier), which prioritizes factual accuracy over single-call speed (~12–25 seconds end-to-end).

---

## 10. Planned Improvements

1. FUTURE — A job-post URL fetcher.
2. FUTURE — PDF CV upload and parsing.
3. FUTURE — A weekly follow-up reminder agent.
