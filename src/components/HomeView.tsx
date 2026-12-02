import React from 'react';
import { ArrowRight, CheckCircle2, FileCheck2, ShieldCheck, Sparkles, Sun, Moon } from 'lucide-react';

interface HomeViewProps {
  onNavigateAnalyze: (loadSample?: boolean) => void;
  onNavigateAbout: () => void;
  onNavigateTracker: () => void;
  isDark: boolean;
  onToggleTheme: () => void;
  trackedCount: number;
}

export const HomeView: React.FC<HomeViewProps> = ({
  onNavigateAnalyze,
  onNavigateAbout,
  onNavigateTracker,
  isDark,
  onToggleTheme,
  trackedCount,
}) => {
  const agents = [
    {
      number: '01',
      code: 'Agent A',
      title: 'CV Extractor',
      description: 'Extracts skills, education, projects, experience, and achievements with verbatim supporting CV quotes.',
    },
    {
      number: '02',
      code: 'Agent B',
      title: 'Job Analyst',
      description: 'Parses required skills, preferred qualifications, responsibilities, and domain keywords from the internship post.',
    },
    {
      number: '03',
      code: 'Agent C',
      title: 'Fit Scorer',
      description: 'Calculates an explainable 0–100 rubric score across four weighted dimensions without claiming hiring probability.',
    },
    {
      number: '04',
      code: 'Agent D',
      title: 'Resume Writer',
      description: 'Drafts 4–6 tailored CV bullets mapped to role requirements using strictly verified facts and metrics from your CV.',
    },
    {
      number: '05',
      code: 'Agent E',
      title: 'Communication Writer',
      description: 'Creates a personalized application email and LinkedIn note without inventing recruiter names or relationships.',
    },
    {
      number: '06',
      code: 'Agent F',
      title: 'Improvement Advisor',
      description: 'Generates five concrete, prioritized portfolio and skill-building actions targeting genuine requirement gaps.',
    },
    {
      number: '07',
      code: 'Agent G',
      title: 'Independent Verifier',
      description: 'Audits every factual claim against original CV lines, flags unsupported numbers, and rewrites or removes unverified statements.',
    },
    {
      number: '08',
      code: 'Agent H + Pass 2',
      title: 'Critic & Final Verifier',
      description: 'Scores relevance and clarity (before/after), revises once for impact, and routes all claims through the Verifier a second time.',
    },
  ];

  return (
    <div className="space-y-12 pb-12">
      {/* Workspace Utility Strip (Theme toggle & Privacy statement) */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4 text-xs text-slate-600 dark:text-slate-400">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
          <span className="font-medium text-slate-800 dark:text-slate-200">
            Your CV stays in your browser and is sent only to Gemini for analysis.
          </span>
          <span aria-hidden="true">·</span>
          <span>BuildWithBold India 2026 National Hackathon</span>
        </div>
        <div className="flex items-center gap-3">
          {trackedCount > 0 && (
            <button
              type="button"
              onClick={onNavigateTracker}
              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
            >
              {trackedCount} Tracked {trackedCount === 1 ? 'Application' : 'Applications'}
            </button>
          )}
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 min-h-[36px]"
          >
            {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            <span>{isDark ? 'Light Mode' : 'Dark Mode'}</span>
          </button>
        </div>
      </div>

      {/* Hero Split Section */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-7 flex flex-col justify-between space-y-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8">
          <div className="space-y-4">
            <div className="text-xs font-medium text-blue-600 dark:text-blue-400">
              Evidence-First Internship Application Intelligence · 8-Agent Verification Pipeline
            </div>
            <h1
              className="font-display text-3xl sm:text-4xl lg:text-[2.6rem] font-bold tracking-tight text-slate-900 dark:text-slate-50 leading-[1.15]"
              style={{ textWrap: 'balance' }}
            >
              Tailor internship applications with verbatim CV proof—zero hallucinated claims.
            </h1>
            <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
              Ordinary AI resume matchers invent metrics and copy keywords from job descriptions you have never touched. InternPilot AI runs an eight-agent orchestration where an Independent Verifier audits every generated bullet and outreach email against your exact CV lines—before and after Critic revision.
            </p>
          </div>

          <div className="pt-4 space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigateAnalyze(false)}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-medium text-sm transition-colors whitespace-nowrap shrink-0 min-h-[44px]"
              >
                <span>Analyze Your CV & Job Post</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigateAnalyze(true)}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-900 dark:text-slate-100 font-medium text-sm transition-colors whitespace-nowrap shrink-0 min-h-[44px]"
              >
                <Sparkles className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>Try Judge Sample Demo</span>
              </button>
              <button
                type="button"
                onClick={onNavigateAbout}
                className="inline-flex items-center justify-center px-4 py-3 text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 transition-colors whitespace-nowrap shrink-0 min-h-[44px]"
              >
                Inspect 8-Agent Architecture
              </button>
            </div>

            <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/80">
              <span>Verbatim CV Line Citations</span>
              <span aria-hidden="true">·</span>
              <span>Automatic Unsupported-Claim Removal</span>
              <span aria-hidden="true">·</span>
              <span>Before/After Critic Scoring</span>
              <span aria-hidden="true">·</span>
              <span>Post-Critic Re-Verification</span>
            </div>
          </div>
        </div>

        {/* Right Column: Live Verification Proof Card */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8 flex flex-col justify-between space-y-6">
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span className="font-medium text-slate-900 dark:text-slate-100">
                Signature Verification Mechanism
              </span>
              <span className="font-mono tabular-nums">Dual-Pass Audit</span>
            </div>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              How InternPilot AI Prevents Resume Hallucinations
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Every claim generated by the Resume Writer or revised by the Critic must pass an explicit ground-truth check against your original CV lines.
            </p>
          </div>

          <div className="space-y-4 text-sm">
            <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>VERIFIED CLAIM (Pass 2 Final)</span>
                </span>
                <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                  Critic Clarity: 76 → 92
                </span>
              </div>
              <p className="text-slate-900 dark:text-slate-100 font-medium leading-snug">
                “Engineered REST API endpoints with Express and PostgreSQL connection pooling for CampusPulse, reducing average ticket query latency from 420ms to 145ms across 650+ residents.”
              </p>
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400 font-mono">
                Exact CV Evidence: &quot;Engineered REST API endpoints with Express and PostgreSQL connection pooling, reducing average ticket query latency from 420ms to 145ms.&quot;
              </div>
            </div>

            <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
                  <FileCheck2 className="w-3.5 h-3.5" />
                  <span>UNSUPPORTED CLAIM INTERCEPTED</span>
                </span>
                <span className="font-mono text-slate-500 dark:text-slate-400">Auto-Sanitized</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                If a draft mentions Kubernetes or invented percentage gains not present in your CV, Agent G automatically strips the unsupported claim and rewrites the bullet strictly to your verbatim CV evidence.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Full-Width 4-Column Metric / Architectural Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-1">
          <div className="text-xs text-slate-500 dark:text-slate-400">Agentic Architecture</div>
          <div className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
            8 Specialized Agents
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Sequential and parallel execution with structured JSON response schemas.
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-1">
          <div className="text-xs text-slate-500 dark:text-slate-400">Hallucination Defense</div>
          <div className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
            2 Verification Passes
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Pre-Critic and Post-Critic audits with deterministic verbatim quote checks.
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-1">
          <div className="text-xs text-slate-500 dark:text-slate-400">Explainable Rubric</div>
          <div className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
            0–100 Fit Score
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Transparent 45 / 15 / 25 / 15 breakdown—never presented as hiring probability.
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-1">
          <div className="text-xs text-slate-500 dark:text-slate-400">Zero-Server CV Storage</div>
          <div className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
            100% Browser-Local
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Tracker stores only company, role, score, status, and timestamps in localStorage.
          </p>
        </div>
      </section>

      {/* Eight-Agent Pipeline Directory */}
      <section className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
              The Eight-Agent Verification Pipeline
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              Every internship analysis runs through eight distinct reasoning schemas plus a final post-critic verification gate.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateAnalyze(true)}
            className="text-sm font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
          >
            Run Live Pipeline with Sample Data →
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {agents.map((agent) => (
            <div
              key={agent.number}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between space-y-3"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  <span>{agent.number}. {agent.code}</span>
                </div>
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                  {agent.title}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {agent.description}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
