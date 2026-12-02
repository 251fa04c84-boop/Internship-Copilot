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
      role: 'Transparent 0–100 Rubric Evaluation',
      details:
        'Computes an explainable score across Required Skills (45 pts), Projects & Experience Depth (25 pts), Preferred Skills (15 pts), and Education Foundations (15 pts). Distinguishes bare keyword listing from demonstrated project proof.',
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
      role: 'Dual-Pass Hallucination & Verbatim Quote Gate',
      details:
        'Audits every generated claim against original CV lines and runs a deterministic 0-token verbatim and numeric check. Unsupported claims or invented numbers are automatically rewritten strictly to CV facts or removed.',
    },
    {
      code: 'Agent H · Critic',
      role: 'Before/After Scoring & Single-Pass Revision',
      details:
        'Scores Relevance (0–100) and Clarity (0–100) before and after revision, identifies stylistic or structural weaknesses, revises once without adding new facts, and sends all revised outputs back to Agent G (Pass 2).',
    },
  ];

  return (
    <div className="space-y-12 pb-16">
      {/* Header */}
      <div className="border-b border-slate-200 dark:border-slate-800 pb-6 space-y-2">
        <div className="text-xs font-medium text-blue-600 dark:text-blue-400">
          Architecture, Verification Methodology & Privacy Specification
        </div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100">
          About InternPilot AI
        </h1>
        <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 max-w-3xl leading-relaxed">
          Built for the BuildWithBold India 2026 National Hackathon (Track: Agentic AI + Full-Stack Product Engineering), InternPilot AI replaces black-box resume keyword stuffing with an evidence-first, dual-verified multi-agent pipeline.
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
            2. Dual-Pass Independent Verification Process
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Most generative resume tools fail because a single LLM call is asked to align with a job description and subtly fabricates technologies or metrics to please the prompt. InternPilot AI enforces a strict three-barrier defense:
          </p>
          <ol className="list-decimal list-inside space-y-2.5 text-xs sm:text-sm text-slate-700 dark:text-slate-300">
            <li>
              <strong>Initial Independent Audit (Agent G Pass 1):</strong> Checks every bullet and outreach draft against the original CV text, returning exact verbatim supporting lines.
            </li>
            <li>
              <strong>Deterministic Verbatim & Numeric Gate:</strong> A zero-token server-side validator checks that cited CV lines and numeric metrics (e.g., latency figures, percentages, user counts) actually exist in the raw CV string.
            </li>
            <li>
              <strong>Post-Critic Final Audit (Agent G Pass 2):</strong> After Agent H (Critic) improves clarity and relevance, the revised content is audited a second time by Agent G so stylistic edits never introduce factual drift.
            </li>
          </ol>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
            3. Explainable Scoring Methodology (0–100)
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            InternPilot AI never presents its Fit Score as a hiring probability or automated ATS pass prediction. Instead, it evaluates verifiable evidence across four transparent weights:
          </p>
          <ul className="space-y-2 text-xs sm:text-sm text-slate-700 dark:text-slate-300 font-mono">
            <li className="flex justify-between border-b border-slate-100 dark:border-slate-800 pb-1.5">
              <span>Required Technical Skills (with project proof)</span>
              <span className="font-semibold tabular-nums">45 points</span>
            </li>
            <li className="flex justify-between border-b border-slate-100 dark:border-slate-800 pb-1.5">
              <span>Project & Internship Complexity / Outcomes</span>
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
            Keywords listed in a skills section without supporting project or internship evidence are flagged as Partial Matches rather than full competency.
          </p>
        </div>
      </section>

      {/* Section 3: Privacy & Security Architecture */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2 text-blue-600 dark:text-blue-400 text-xs font-semibold">
          <ShieldCheck className="w-4 h-4" />
          <span>PRIVACY & DATA MINIMIZATION</span>
        </div>
        <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
          &ldquo;Your CV stays in your browser and is sent only to Gemini for analysis.&rdquo;
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
          <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1">
            <div className="font-semibold text-slate-900 dark:text-slate-100">
              No External CV Database
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              The backend server operates as a stateless proxy to the Gemini API. Raw CVs and job descriptions are never logged or written to disk.
            </p>
          </div>
          <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1">
            <div className="font-semibold text-slate-900 dark:text-slate-100">
              Minimized Tracker Storage
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              When you save an application to the Tracker, only company name, role title, numeric score, status, and timestamps are stored in browser localStorage.
            </p>
          </div>
          <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1">
            <div className="font-semibold text-slate-900 dark:text-slate-100">
              Zero Third-Party Analytics
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              No ad trackers, session recorders, or external telemetry scripts are loaded. API credentials remain strictly server-side via environment variables.
            </p>
          </div>
        </div>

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
