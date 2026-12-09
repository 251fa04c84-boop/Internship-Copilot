import React from 'react';
import { ShieldCheck } from 'lucide-react';

interface AboutViewProps {
  onNavigateAnalyze: (loadSample?: boolean) => void;
}

export const AboutView: React.FC<AboutViewProps> = ({ onNavigateAnalyze }) => {
  const agentDetails = [
    {
      code: 'Agent A · CV Extractor',
      role: 'Structured Ground-Truth Extraction',
      details:
        'Parses skills, education, projects, internships, certifications, and achievements into a strict JSON schema. Every extracted node attaches the exact verbatim line from the candidate CV.',
    },
    {
      code: 'Agent B · Job Analyst',
      role: 'Requirement & Responsibility Decomposition',
      details:
        'Separates mandatory skills from preferred nice-to-have skills, extracts degree/experience expectations, and identifies core engineering responsibilities.',
    },
    {
      code: 'Agent C · Fit Scorer',
      role: 'Deterministic 0–100 Rubric Evaluation',
      details:
        'Application code deterministically computes the 0–100 score across Required Skills (45 pts), Projects & Experience Depth (25 pts), Preferred Skills (15 pts), and Education Foundations (15 pts). Distinguishes bare skills-list keywords (55% partial credit) from demonstrated project/employment proof (100% credit).',
    },
    {
      code: 'Agent D · Resume Writer',
      role: 'Evidence-Bounded Bullet Synthesis',
      details:
        'Generates 4–6 tailored CV bullets mapped directly to target internship requirements using only verified candidate facts, technologies, and metrics.',
    },
    {
      code: 'Agent E · Communication Writer',
      role: 'Truthful Outreach Generation',
      details:
        'Drafts a personalized application email and concise LinkedIn note referencing real candidate projects without inventing recruiter names, mutual connections, or unverified qualifications.',
    },
    {
      code: 'Agent F · Improvement Advisor',
      role: 'Five Actionable Gap-Closure Recommendations',
      details:
        'Produces exactly five prioritized, concrete recommendations (specific builds, test suites, or documentation improvements) addressing genuine requirement gaps.',
    },
    {
      code: 'Agent G · Independent Verifier (Pass 1 & Pass 2)',
      role: 'Fail-Closed Claim, Sentence & Context-Aware Numeric Gate',
      details:
        'Decomposes every bullet into atomic factual claims, checks every factual email and LinkedIn sentence, and verifies numbers with unit/subject context against original CV lines. Any unsupported addition is stripped and rewritten to verbatim CV evidence or removed.',
    },
    {
      code: 'Agent H · Critic',
      role: 'Before/After Scoring & Single-Pass Revision',
      details:
        'Scores Relevance (0–100) and Clarity (0–100) before and after revision, identifies stylistic or structural weaknesses, revises once without adding new facts, and sends all revised outputs back through Agent G (Pass 2).',
    },
  ];

  return (
    <div className="space-y-12 pb-16">
      {/* Header */}
      <div className="border-b border-slate-200 dark:border-slate-800 pb-6 space-y-2">
        <div className="text-xs font-medium text-blue-600 dark:text-blue-400">
          Architecture, Fail-Closed Verification Methodology & Transparent Data Flow
        </div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100">
          About InternPilot AI
        </h1>
        <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 max-w-3xl leading-relaxed">
          InternPilot AI helps candidates understand how their CV matches a role and prepare application materials with supporting evidence.
        </p>
      </div>

      {/* Section 1: The Eight AI Agents */}
      <section className="space-y-4">
        <h2 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
          1. Eight-Agent Orchestration & Schema Architecture
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {agentDetails.map((agent) => (
            <div
              key={agent.code}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2"
            >
              <div className="text-xs font-mono font-semibold text-blue-600 dark:text-blue-400">
                {agent.code}
              </div>
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                {agent.role}
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                {agent.details}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Section 2: Verification & Scoring Methodology */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
            2. How claims are checked against your CV
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Generated text is checked against the original CV. The checks look for supporting wording and context; they are safeguards, not a guarantee that every statement is true:
          </p>
          <ol className="list-decimal list-inside space-y-2.5 text-xs sm:text-sm text-slate-700 dark:text-slate-300">
            <li>
              <strong>Check each resume bullet:</strong> Important facts, technologies, actions and outcomes must have supporting CV evidence. A skill listed without project or work context is not treated as proof of experience.
            </li>
            <li>
              <strong>Check numbers in context:</strong> A number is checked with its unit and subject, so a latency measurement cannot be used to support a revenue claim.
            </li>
            <li>
              <strong>Check revised content again:</strong> Factual sentences in the email and LinkedIn note are checked, and revised resume bullets go through another evidence check before display.
            </li>
          </ol>
          <div className="rounded-lg border border-blue-200 bg-blue-50/70 p-4 text-xs leading-relaxed text-slate-700 dark:border-blue-900 dark:bg-blue-950/30 dark:text-slate-300">
            <strong className="block text-slate-900 dark:text-slate-100">Example</strong>
            <p className="mt-2"><span className="font-semibold">Before:</span> “Improved system performance by 40%.”</p>
            <p className="mt-1"><span className="font-semibold">After:</span> Keep only a result and metric that the supplied CV actually supports.</p>
            <p className="mt-1 text-slate-500 dark:text-slate-400">If the CV has no evidence for the 40% figure, the number should be removed or rewritten—not guessed.</p>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
            3. Deterministic Fit Scoring Methodology (0–100)
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Application code computes the final numerical 0–100 score deterministically so identical inputs always yield identical scores. It is never presented as a hiring probability:
          </p>
          <ul className="space-y-2 text-xs sm:text-sm text-slate-700 dark:text-slate-300 font-mono">
            <li className="flex justify-between border-b border-slate-100 dark:border-slate-800 pb-1.5">
              <span>Required Technical Skills (100% project/work, 55% list-only)</span>
              <span className="font-semibold tabular-nums">45 points</span>
            </li>
            <li className="flex justify-between border-b border-slate-100 dark:border-slate-800 pb-1.5">
              <span>Project & Internship Depth + Quantified Outcomes</span>
              <span className="font-semibold tabular-nums">25 points</span>
            </li>
            <li className="flex justify-between border-b border-slate-100 dark:border-slate-800 pb-1.5">
              <span>Preferred / Nice-to-Have Skills</span>
              <span className="font-semibold tabular-nums">15 points</span>
            </li>
            <li className="flex justify-between pb-1">
              <span>Education & Computer Science Foundations</span>
              <span className="font-semibold tabular-nums">15 points</span>
            </li>
          </ul>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Evidence lines are deduplicated by line number so the same CV line cannot be double-counted for depth points.
          </p>
        </div>
      </section>

      {/* Section 3: Transparent Privacy & Data Flow Architecture */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2 text-blue-600 dark:text-blue-400 text-xs font-semibold">
          <ShieldCheck className="w-4 h-4" />
          <span>TRANSPARENT PRIVACY & DATA FLOW SPECIFICATION</span>
        </div>
        <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
          Your CV text and job description are sent through the InternPilot server to Google Gemini for analysis.
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
          <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1">
            <div className="font-semibold text-slate-900 dark:text-slate-100">
              1. Browser → Stateless Express Proxy → Gemini
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              When you run an analysis, your browser submits the CV and job description over HTTP POST to the application&apos;s Express backend (<code>/api/analyze/stream</code>), which holds the server-side <code>GEMINI_API_KEY</code> and forwards the text to the Google Gemini API for structured inference.
            </p>
          </div>
          <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1">
            <div className="font-semibold text-slate-900 dark:text-slate-100">
              2. Temporary processing during analysis
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              The app processes CV and job text in memory while an analysis request runs and does not intentionally save that text to its own database or disk. Hosting and AI providers may process or retain requests under their own policies.
            </p>
          </div>
          <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1">
            <div className="font-semibold text-slate-900 dark:text-slate-100">
              3. Minimized Browser localStorage Tracker
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              The Application Tracker persists only six metadata fields in your browser&apos;s <code>localStorage</code>: <code>id</code>, <code>company</code>, <code>role</code>, <code>score</code>, <code>status</code>, and timestamps (<code>createdAt</code>, <code>updatedAt</code>). Raw CVs and job descriptions are stripped and never persisted.
            </p>
          </div>
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
          This describes InternPilot&apos;s application behavior only. Hosting and Google Gemini may process or retain submitted text under their own policies; this application does not make retention guarantees for those providers.
        </p>

        <div className="pt-2">
          <button
            type="button"
            onClick={() => onNavigateAnalyze(true)}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-medium transition-colors"
          >
            Test Complete 8-Agent Workflow with Sample Data →
          </button>
        </div>
      </section>
    </div>
  );
};
