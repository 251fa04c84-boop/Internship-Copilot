# InternPilot AI — Competitive Strategy & Evidence-Integrity Roadmap

**Research snapshot:** 6 December 2026
**Competition:** BuildWithBold India 2026 National Hackathon
**Track:** Agentic AI + Full-Stack Product Engineering
**Status:** Strategy and proposed roadmap. Planned capabilities below are not represented as implemented until code, tests, and demo evidence exist.

## 1. What the judges score

The published BuildWithBold India 2026 listing says final evaluation considers product functionality, technical implementation, originality, user experience, improvement across rounds, completion and reliability, practical value, and future potential. The published event window is 29 December 2026–7 January 2027, with a functional-product round and a final-improvement round.

Official listing: https://unstop.com/hackathons/buildwithbold-india-2026-national-hackathon-buildx-1832178

A polished homepage is useful but insufficient. The winning case must be a reliable central workflow, clear technical evidence, and visible improvement between rounds.

## 2. Competitor benchmark — public capabilities observed

This is a feature benchmark, not a claim that InternPilot is superior to every project. Competitor repositories change; re-check current source before making public comparisons.

### Job-Copilot — https://github.com/DanushKumarM/Job-Copilot

Its public README describes:
- A reviewed fact bank: facts can be verified, rejected, or revised, with superseding rather than silent edits.
- Generated claims stored with citations to facts; validators reject uncited claims, unverified facts, and unsupported skills or numbers.
- Hard filters, requirement-to-fact mapping, code-computed score breakdowns, application lifecycle state machine, append-only event/audit logs, and LLM-call cost logging.
- Read-only Gmail outcome tracking and Greenhouse/Lever browser-extension form filling that leaves final submission to the user.

**Lesson:** claim provenance alone is not enough. We need transparent source-to-output traceability, user correction, auditability, and reliable application workflow.

### career-ops — https://github.com/career-ops-hq/career-ops

Its public README and project site describe:
- Local-first job search and evaluation, live-posting checks, and 150+ job sources.
- Requirement-importance explanations, CV/cover-letter tailoring, company/contact research, interview preparation, tracker, and outcome-pattern analysis.
- Human-in-the-loop application filling; the user reviews and submits.

**Lesson:** broad workflow and trust-respecting human control are compelling. We should not try to recreate a large job-board crawler. Our wedge should be the integrity of internship-specific application content.

### JobHuntr — https://github.com/lookr-fyi/job-application-bot-by-ollama-ai

Its public README describes multi-board discovery, background job search, tailored resumes, application automation, and a job tracker.

**Lesson:** automation can reduce effort, but InternPilot should keep a clear user-approval boundary. Never submit applications or send outreach automatically.

### Other references

The existing engineering matrix lists resume ATS, resume matching, CrewAI reviewer, and Gemini/ADK references. Treat those as a dated reference set, not a complete survey of all competitors or proof that another project lacks a feature.

## 3. InternPilot's defensible position

**Positioning:** an evidence-first internship application workbench that shows candidates and reviewers why each generated factual claim is supported by the candidate's CV.

The end-to-end evidence chain we should make visible is:

1. Candidate CV → indexed source lines and evidence tiers.
2. Job description → requirements with exact source excerpts and explicit/inferred labels.
3. Requirement-to-candidate mapping → supported, partial, missing, or needs confirmation.
4. Fit score → transparent rubric and deductions, with the inputs visible.
5. Generated resume bullets and outreach → atomic claims linked to CV evidence.
6. Independent verification → post-Critic re-verification and removed/revised claims.
7. Export → a reviewable dossier showing the evidence and decisions.

### What exists today

- Eight specialized agents across nine execution stages, with structured Gemini output and NDJSON timeline.
- Code-side 100-point fit-score arithmetic (45 required skills, 25 depth, 15 preferred skills, 15 education).
- CV claim decomposition, exact source-span checks, evidence tiers, context-aware numeric checks, sentence-level outreach checks, and post-Critic verification.
- Browser-side PDF text extraction, DOCX/TXT exports, local metadata tracker, API boundary/security controls, and adversarial tests.

### Important precision limits to disclose

- Fit-score arithmetic is deterministic **given the extracted requirement list**. Job Analyst extraction is model-assisted today, so the complete CV+JD-to-score pipeline is not guaranteed to produce an identical requirement list on every run.
- The verifier is a deterministic rule-based guardrail, not a proof of semantic truth for every possible sentence. Always review generated material before submission.
- PDF binary parsing is browser-side; extracted CV text is sent to the InternPilot server and configured Google Gemini model for analysis. Do not describe the entire analysis as browser-local.
- Tracker metadata is stored in browser localStorage; raw CV/JD content is not stored there.
- Do not claim zero hallucinations, perfect PDF extraction, guaranteed hiring outcomes, or universal ATS compatibility.

## 4. Three high-value improvements to build and demonstrate

These are proposed milestones. Do not mark them complete until implementation and test evidence exist.

### Improvement A — Job-description evidence ledger and internship eligibility triage

For every extracted requirement:
- Preserve the exact supporting JD excerpt and source line/offset.
- Label it as explicit or inferred; inferred requirements must never silently become hard eligibility rules.
- Classify it as skill, education, experience, location/work-mode, graduation-year, CGPA, availability, or application requirement where supported.
- Verify every excerpt against the original JD using exact/contiguous source matching.
- Show requirement state as **Supported**, **Partial**, **Missing**, or **Needs confirmation**.
- Let the candidate review/correct the requirement list before final scoring.
- Calculate the score only from the reviewed, evidence-backed requirement set and disclose the rubric.

**Judge proof:** deliberately inject a fabricated requirement and show that it is rejected because no matching JD excerpt exists. Show a hard eligibility condition as unknown when the CV does not provide evidence, rather than guessing.

### Improvement B — Reproducible adversarial evaluation benchmark

Create a versioned, synthetic evaluation corpus across CS, ECE/embedded, and data/business CVs. Include honest paraphrases and deliberate attacks:
- invented tools, employers, titles, responsibilities, and relationships;
- metric/unit swaps, changed values, reversed before/after direction, and borrowed metrics across projects;
- skill-list-only technologies promoted into project claims;
- unsupported outreach sentences and subject lines;
- malformed, scanned, sparse, and noisy CV/JD inputs;
- Critic-injected unsupported claims.

Report counts and rates only from a reproducible run:
- false-accept rate (unsupported claim accepted);
- false-reject rate (supported claim rejected);
- precision/recall by claim category;
- requirement-excerpt verification rate;
- export integrity (removed claims absent from export);
- latency and Gemini calls/cost per analysis.

Keep synthetic fixture results separate from real-user outcomes. Never advertise a target as a measured result.

### Improvement C — Proof-carrying application dossier

Extend the existing DOCX/TXT output so the user can inspect:
- normalized job requirements and exact JD excerpts;
- fit-score inputs, weights, awards, and deductions;
- each generated claim, its source CV line IDs/spans, evidence tier, and verification status;
- every rewritten/removed claim and why;
- communication sentence audit;
- safe run metadata such as model/configuration and timestamp;
- a final user-review checklist.

Keep the candidate in control. Export only on user action. Do not automatically submit applications or send messages.

## 5. Demo strategy

A strong 90–120 second demonstration should tell one coherent story:

1. Start with a clearly labeled fictional CV and internship JD.
2. Show the JD evidence ledger: a real requirement, an inferred requirement, and a fabricated requirement that is rejected.
3. Show the candidate's evidence tier and why a skill-list-only item earns less credit than project evidence.
4. Run the multi-agent pipeline and show the live timeline.
5. Show an intentionally corrupted bullet (invented technology and changed metric).
6. Show Pass 1, Critic revision, and Pass 2 rejecting unsupported changes.
7. Open the claim evidence drawer and export the proof-carrying dossier.
8. Finish with the privacy boundary and the candidate's final approval.

Use fictional data only in public demos. Label all illustrative values. Keep a fallback recording and precomputed deterministic proof path in case Gemini or the deployment is unavailable.

## 6. Delivery plan aligned to the published rounds

### Before Round 1 — now through 28 December 2026
- Correct absolute or ambiguous product claims in README and security documentation.
- Implement and test Improvement A first; it closes the most important audit gap.
- Add benchmark corpus and measured evaluation output for Improvement B.
- Prepare a concise Round 1 PDF with problem, users, workflow, architecture, evidence examples, measured results, privacy, and roadmap.
- Record the demo and verify the public deployment from a clean browser.

### Round 2 — published window 31 December 2026–3 January 2027
- Deliver the complete central workflow.
- Show the JD ledger, requirement mapping, evidence checks, scoring, and export working end to end.
- Capture CI, test counts, measured benchmark report, and demo evidence.

### Round 3 — published window 5–7 January 2027
- Deliver the three promised improvements.
- Fix major defects discovered in judge-style testing.
- Freeze features before final submission; prioritize reliability, clear UX, and reproducible proof over extra agents or speculative integrations.

## 7. Release gates

Do not call a feature complete unless:
- its UI path works on mobile and desktop;
- input and output schemas are runtime-validated;
- positive and adversarial tests cover it;
- CI passes on the exact commit;
- the public demo is checked against the deployed commit;
- privacy wording matches actual data flow;
- the README and judge PDF make only evidence-backed claims.

## 8. Non-goals for this competition

- No auto-submit, auto-email, or hidden browser automation.
- No copying competitor branding, code, or claims.
- No unverified "zero hallucination," "100% accurate," or "guaranteed placement" promises.
- No broad job-board crawler until the evidence-first central workflow is excellent.
- No merging to main or production deployment without maintainer approval.
