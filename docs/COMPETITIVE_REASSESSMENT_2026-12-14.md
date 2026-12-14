# InternPilot AI — Competitive Reassessment
**Snapshot:** 14 December 2026 (updated after eligibility triage implementation and CI runs #829/#830)  
**Competition:** BuildWithBold India 2026 National Hackathon  
**Track:** Agentic AI + Full-Stack Product Engineering

## Executive verdict

InternPilot is a credible finalist-level engineering candidate, but first prize is **not yet evidenced**. Its strongest wedge is evidence-integrity for internship applications: source-verified JD requirements, candidate review before scoring, deterministic score arithmetic, claim-level CV provenance, numeric/context checks, post-Critic re-verification, and an exportable review dossier.

The project must not claim to be ahead of every entrant. Public event listings report roughly 1,100 registrations, but do not expose a verified list/ranking of actual submitted or finalist projects. The repositories below are capability benchmarks, not confirmed BuildWithBold entrants.

## Published judging criteria

The public event listing names:
- Product functionality
- Technical implementation
- Originality
- User experience
- Improvement across rounds
- Completion and reliability
- Practical value and future potential

The listing describes Round 2 as a functional product with a working central workflow and Round 3 as delivery of the three promised improvements, with core defects resolved. Public event window: 29 December 2026–7 January 2027. Re-check the organiser's final instructions and round-specific deadlines before submission.

Primary listing: https://unstop.com/hackathons/buildwithbold-india-2026-national-hackathon-buildx-1832178

## Competitor and reference benchmark

| Project | Publicly documented strength | Implication for InternPilot |
|---|---|---|
| [Job-Copilot](https://github.com/DanushKumarM/Job-Copilot) | Local-first workflow, reviewed fact bank, claim citations, validators, deterministic score breakdowns, append-only audit events, read-only Gmail outcome tracking, ATS form assistance with user-controlled submission. | The closest technical challenge to our evidence-integrity positioning. We must demonstrate internship-specific JD evidence, source spans, candidate-controlled scoring, and the post-Critic gate—not merely claim provenance. |
| [career-ops](https://github.com/career-ops-hq/career-ops) | Broad job-search workflow, job discovery, fit evaluation, tailoring, interview prep, tracker, local-first agent skills. Its public repository showed a very large community and recent activity at this snapshot. | A breadth/community benchmark, not a direct one-to-one hackathon entrant. Do not try to outbuild its job-board crawler. Win on depth and verifiable integrity for internship applications. |
| [JobHuntr](https://github.com/lookr-fyi/job-application-bot-by-ollama-ai) | Multi-board discovery, application assistance, tailored materials and automation positioning. | Keep InternPilot's user approval boundary explicit; no hidden or automatic submission. |
| [Resume-Matcher](https://github.com/srbhr/Resume-Matcher) | Established resume matching/ATS workflow. | Explain why evidence tiers and claim provenance are more trustworthy than keyword overlap alone. |
| [CrewAI resume reviewer](https://github.com/tahsinac/crew-ai-resume-reviewer) | Multi-agent resume review. | Agent count is not a differentiator by itself. Show independent validation and deterministic gates. |

This is a public capability comparison, not an exhaustive survey. A feature absent from a README or inspected source must be treated as unknown, not as proof that a competitor lacks it. Repository popularity is not a measure of hackathon judging quality.

## InternPilot evidence-backed strengths

1. **JD evidence ledger:** requirements are checked against exact JD lines and source offsets. Only source-verified, explicit, candidate-accepted requirements enter the skill score. Inferred/unverified/pending/rejected items are excluded.
2. **Deterministic scoring:** the 100-point arithmetic is code-side (45 required, 25 depth, 15 preferred, 15 education) once the requirement set is fixed. JD extraction remains model-assisted; the complete pipeline is not guaranteed to extract an identical requirement set on every run.
3. **Claim integrity:** generated bullets are decomposed into claims and checked against CV evidence, including evidence tiers, numeric units, direction, subject context, and cross-project/employer borrowing.
4. **Post-Critic gate:** a second verification pass checks revised claims against the original CV.
5. **Communication review:** email subject/body and LinkedIn sentences are checked against CV evidence.
6. **Proof export:** DOCX/TXT exports include the reviewed JD ledger, verified/re-written content, supporting CV lines, claim breakdowns, communication audits, and recommendations; removed claims are excluded.
7. **Adversarial regression suite:** the 14 December CI run recorded 240 passed, 0 failed, 1 skipped (the optional live Gemini integration test). This is a synthetic/deterministic engineering test result, not a real-world accuracy rate.
8. **Security hardening:** the auth feature branch requires verified Supabase bearer tokens for analysis APIs and scopes browser-local tracker keys to the authenticated user ID. These changes are still in draft PRs and are not part of production main.

## Honest gaps and release blockers

- **Live AI proof:** Render's latest observed staging deployment is commit `55650d319320850b427be9907417923c8cec95ba`, which predates PR #9 head `a6e8ffea397ee0219ace8523a6dee8ba808d3d5d`. CI is green on the PR head, but no successful authenticated live Gemini analysis is evidenced here. Do not change production to resolve staging.
- **Authentication release:** PR #6 (Supabase auth) and PR #8 (tracker isolation) remain draft/open at this snapshot. The user observed two distinct account sessions, but live per-account quota isolation and same-browser account-switch behavior still need end-to-end verification.
- **Browser CI:** PR #9 head `a6e8ffea397ee0219ace8523a6dee8ba808d3d5d` passed complete workflow [#49334631381](https://github.com/251fa04c84-boop/Internship-Copilot/actions/runs/49334631381), including browser smoke. This is automated CI evidence, not live mobile or authenticated acceptance.
- **Docs/deployment parity:** production main and the auth feature branch are not the same release. Feature-branch security documentation must not be represented as production behavior.
- **Real-user evidence:** no measured user retention, internship placement outcomes, or verified recruiter feedback is available. Do not invent adoption, placement, or accuracy statistics.

## Round-improvement status — the actual three commitments in the Round 1 brief

The Round 1 proposal draft commits to these three Round 3 improvements. They must not be confused with the separate strategic A/B/C roadmap in the 6 December strategy document.

| Promised improvement | Evidence at this snapshot | Status |
|---|---|---|
| 1 — Verification clarity | Candidate-reviewed JD ledger, claim-level CV evidence drawers, supported/rewritten/removed outcomes, sentence-level outreach audits, and DOCX/TXT exports with supporting lines and claim breakdowns. | **Core capability implemented.** Verify that unresolved/unsupported claims are visibly differentiated in the final judge flow and that the exported dossier is readable on mobile/desktop. |
| 2 — Analysis reliability | API deadlines, cancellation, retry-safe streaming, cold-start state, structured provider errors, 240 passing deterministic/adversarial tests. | **Strong offline engineering evidence.** Latest Playwright browser smoke is green on PR #9 head; authenticated live Gemini success remains unverified. |
| 3 — Application usability | Mobile-first three-step flow, PDF upload/paste, three outreach tones, tracker metadata, follow-up dates, CSV export, and the account-scoped tracker changes in PR #8. | **Substantial functionality implemented.** The latest account-isolation branch has green browser CI; same-browser account-switch verification and an end-to-end live staging check remain. |

The internship eligibility triage is implemented on draft PR #9, stacked on PR #8. It has deterministic source spans, conservative required/preferred/unknown classification, exact CV phrase evidence, candidate review controls, TXT/DOCX exports, Judge Demo wiring, and regression/browser tests. Code CI runs #829/#830 passed. The feature is not deployed or live-verified; candidate review state is session-local and is included in exports only at export time. A measured benchmark report with per-category error rates remains a strategic opportunity—not a substitute for the three commitments.

## Priority order to maximize judging strength

1. **Make the central workflow work live:** staging Gemini key/configuration, successful real analysis, no provider leakage, reliable streaming, and clean mobile/desktop run. Keep production untouched until separately approved.
2. **Close privacy/auth release gates:** green CI, live two-account quota isolation, same-browser sign-out/account-switch test, and clear account-scoped local tracker behavior.
3. **Finish the three-round proof:** live-verify eligibility triage, create a measured benchmark report from the existing synthetic corpus, manually validate DOCX/TXT evidence exports, and clearly document the session-local review limitation.
4. **Produce judge evidence:** 90–120 second demo, one intentionally fabricated JD requirement rejected, one unsupported CV claim/metric removed after Critic, visible score recalculation after candidate review, exported dossier, and reproducible CI run.
5. **Freeze:** stop adding agents and broad integrations. Prioritize reliability, UX, and evidence over feature count.

## Internal judging readiness assessment

Qualitative readiness, not an official score or probability:

- Technical implementation: **Strong**
- Evidence-integrity originality: **Strong**
- Product functionality: **Promising, but live staging proof incomplete**
- User experience: **Promising; latest CI browser smoke is green, live authenticated/mobile staging walkthrough remains pending**
- Improvement across rounds: **Partially evidenced; complete all three with measured proof**
- Completion/reliability: **Not release-ready while PRs and live gates remain open**
- Practical value/future potential: **Strong problem relevance; real-user validation still missing**

**Bottom line:** InternPilot has a credible path to compete for first place if it demonstrates a complete live workflow and measurable improvements. Today, it is not yet defensible to say it is the likely winner or ahead of all competitors.
