# BuildWithBold India 2026 — Round 1 Proposal Draft

> **Status:** Internal submission draft. The organiser's public listing says Round 1 is a structured PDF proposal, but does not publish a mandatory template or exact section list. Confirm the final format and upload route in the official Unstop portal / organiser group before submitting.
>
> **Hackathon:** BuildWithBold India 2026 — National Hackathon  
> **Organiser:** BuildX  
> **Tracks:** Agentic AI; Full-Stack Product Engineering  
> **Project:** InternPilot AI  
> **Repository:** https://github.com/251fa04c84-boop/Internship-Copilot  
> **Current live URL:** https://internship-copilot-sz6x.onrender.com  
> **Official listing:** https://unstop.com/hackathons/buildwithbold-india-2026-national-hackathon-buildx-1832178

---

## 1. Project title

**InternPilot AI — Evidence-First Internship Application Copilot**

## 2. One-line pitch

InternPilot AI helps students turn a CV and an internship description into an explainable fit assessment and tailored application materials, while checking generated claims against the candidate's actual experience.

## 3. Problem

Students applying for internships often face three connected problems:

1. They cannot easily tell whether their CV matches a particular role or which requirements they genuinely satisfy.
2. Generic AI resume tools can produce polished but unsupported claims, exaggerate metrics, or add technologies the candidate has never used.
3. Repeating the work for every application—comparing requirements, rewriting bullets, drafting outreach and tracking applications—is time-consuming and difficult to audit.

The result is wasted application effort and a risk that candidates submit inaccurate information about their skills or achievements.

## 4. Proposed solution

InternPilot AI is a mobile-first, full-stack application copilot. A candidate supplies a CV and a target internship description. The system extracts candidate evidence, identifies job requirements, calculates an explainable fit score, proposes tailored resume bullets and drafts outreach. It then checks generated claims against the source CV and surfaces unsupported or changed claims for review.

The product is designed around a simple principle: **a stronger application should be clearer and better targeted, not less truthful.**

## 5. Primary user journey

1. **Add a CV:** Upload a text-based PDF or paste CV text. Browser-side PDF extraction lets the candidate review and edit extracted text before analysis.
2. **Add a job:** Paste the internship description and choose an outreach tone.
3. **Review results:** Inspect the fit score, matching and missing requirements, evidence-backed bullet suggestions, verification outcomes and outreach draft.
4. **Decide and export:** Review the generated content, then export candidate-approved materials. The candidate remains responsible for checking the final application.
5. **Track applications:** Save application metadata such as company, role, score, status, deadline, follow-up date, job link and notes in the browser tracker.

## 6. What makes the approach different

- **Evidence-linked generation:** Resume and outreach claims are compared with source CV evidence rather than accepted just because an LLM generated them.
- **Deterministic fit scoring:** The fit score uses an explicit code-side rubric (45 points required-skill match, 25 depth, 15 preferred-skill match and 15 education) rather than an unexplained model opinion.
- **Candidate-controlled requirement review:** Job requirements are reconciled to excerpts from the supplied job description. Candidates can accept, reject or leave proposals pending; unverified or rejected items do not count as accepted requirements.
- **Two-pass verification:** Generated content is checked, revised where needed and checked again. The checks are safeguards, not a guarantee that every possible statement is true.
- **Practical workflow:** The same workspace supports analysis, review, export and application tracking.

## 7. Technical approach

The application uses a React and TypeScript frontend with a Node.js/Express server. The analysis workflow uses Google Gemini through the configured server-side integration for extraction, job analysis and language generation. A deterministic code-side scoring layer computes the fit score. Evidence checks apply claim-level matching and numeric/context rules, with a second verification pass after critique and revision.

At a high level:

**Browser CV/JD input → server analysis workflow → requirement reconciliation + deterministic score → tailored content → evidence checks and revision → candidate review and export.**

The system streams analysis progress to the browser. PDF text extraction runs in the browser; extracted CV text and the job description are sent to the application server and configured Gemini service when the candidate starts analysis.

## 8. Privacy and responsible-use boundaries

- CV text, job-description text and extracted PDF text are transmitted to the application server and configured Gemini service for analysis.
- The application does not intentionally persist raw CV/JD text or uploaded PDF binaries in browser localStorage, a server database or server disk.
- The browser tracker stores application metadata only. Theme preference is stored separately.
- Provider retention and processing policies are separate from the application's own storage behavior.
- Evidence matching is a guardrail, not a mathematical guarantee. Candidates must review every generated claim and approve all materials before submitting them to an employer.
- The product does not submit job applications automatically or make hiring decisions.

## 9. Demonstration scenario

Use the clearly labelled prepared sample CV and sample job description to demonstrate a concrete integrity check:

- Source evidence in the sample CV: a project metric records ticket query latency improving from **420 ms to 145 ms**.
- A deliberately bad example changes the metric to an unsupported **420% enterprise revenue** claim and adds an unsupported technology.
- InternPilot's evidence checks should flag or remove the unsupported technology and distorted metric, while retaining the source-supported latency result.

This is a prepared demonstration fixture, not a live Gemini result and not a claim about a real candidate. The demo should show the source evidence beside the generated claim and the system's disposition.

## 10. Current implementation and honest status

The full-stack application, evidence-first analysis workflow, deterministic fit scoring, candidate-controlled job-requirement ledger, claim-level evidence review, PDF text intake, DOCX/TXT and tracker CSV exports, application tracker, and automated tests are integrated on `main`. The release commit `0cc889495f23b52fd85cf6da7570638ab464c419` is deployed on the public Render service at https://internship-copilot-sz6x.onrender.com. Render's successful build/deploy and GitHub Actions push workflow [#725](https://github.com/251fa04c84-boop/Internship-Copilot/actions/runs/49097503924) are confirmed for this release. The workflow passed TypeScript/lint, the deterministic/adversarial test suite, production build, server readiness, and Playwright browser smoke.

**Important validation boundary:** this CI workflow is intentionally offline and sets `RUN_LIVE_GEMINI_TEST=false`. A successful build, health check, and configured `GEMINI_API_KEY` do not prove a real Gemini analysis with an actual CV and internship description. Real-world semantic accuracy, provider availability/quota behavior, and a documented live end-to-end run remain unproven and must be reported as pending until performed and recorded. The prepared Judge Demo is a deterministic fixture, not live Gemini evidence. Do not present sample output as a real candidate result.

## 11. Proposed development milestones

### Round 1 — Proposal
Present the problem, target users, core workflow, technical approach, evidence-integrity differentiator and a realistic implementation plan.

### Round 2 — Functional product
Demonstrate the end-to-end CV-to-results workflow with a working link and source repository. Prioritise:
1. Reliable CV and job-description intake with clear input limits and error handling.
2. Explainable requirement matching and claim-level evidence review.
3. Candidate-controlled exports and application tracking.

### Round 3 — Three measurable improvements
Commit to and demonstrate these three improvements in the Round 2 plan:
1. **Verification clarity:** show each generated claim beside its source evidence and clearly distinguish supported, rewritten, removed and unresolved claims.
2. **Analysis reliability:** improve provider error handling, cancellation/retry behavior and visible loading/cold-start states; test failure paths as well as the happy path.
3. **Application usability:** refine the mobile review flow and tracker so candidates can manage follow-ups and export their own application records.

These are proposed milestones, not claims that all three are already complete.

## 12. Expected impact

InternPilot AI aims to help students:
- focus on internships that better match their actual experience;
- identify genuine skill gaps before applying;
- create clearer, role-specific application materials;
- reduce unsupported or exaggerated claims;
- manage multiple applications more consistently.

Success should be evaluated through task completion, correctness of evidence links, candidate ability to understand the score, export reliability, and usability on mobile—not by claiming guaranteed interviews or placements.

## 13. Submission checklist

- [ ] Confirm the official Round 1 PDF template, page limit and required fields with BuildX.
- [ ] Confirm whether the team entry must be individual or include teammates (the public listing allows teams of 1–4).
- [ ] Confirm the exact submission link and deadline in Unstop; the public listing currently displays **28 December 2026, 6:29 PM IST** as the registration deadline.
- [ ] Export this proposal into the organiser's required PDF format after confirming the template.
- [ ] Add current, genuine product screenshots and a short demo only after checking that they show the actual deployed version.
- [ ] Verify the live URL and repository access immediately before submission.
- [ ] Do not describe draft-branch features as live.
- [ ] Do not claim a live Gemini test unless one is performed with valid credentials and its result is recorded.
- [ ] Keep a copy of the submitted PDF and submission confirmation.

---

## Public event information to re-check before submission

The Unstop listing describes Round 1 as a structured PDF proposal. It says Round 2 is for Round 1 qualifiers and requires an updated PDF, working product link and source-code repository. It describes Round 3 as final product improvement and lists product functionality, technical implementation, originality, user experience, improvement across rounds, completion/reliability and practical value as judging considerations.

The listing gives event dates of **29 December 2026 – 7 January 2027**, online mode, a team size of 1–4 and free registration. It also states a ₹399 per-team fee only for teams selected for Round 3. Reconfirm all dates, fees, rules and submission instructions directly with the organiser; public listings can change.
