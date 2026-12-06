import React, { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  FileCheck2,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
} from 'lucide-react';

interface HomeViewProps {
  onNavigateAnalyze: (loadSample?: boolean) => void;
  onNavigateAbout: () => void;
  onNavigateTracker: () => void;
  isDark: boolean;
  onToggleTheme: () => void;
  trackedCount: number;
}

const agents = [
  ['01', 'CV Extractor', 'Extracts skills, education, projects, experience and achievements from your CV.'],
  ['02', 'Job Analyst', 'Identifies required skills, preferred qualifications and role responsibilities.'],
  ['03', 'Fit Scorer', 'Calculates an explainable score using a structured 100-point rubric.'],
  ['04', 'Resume Writer', 'Suggests tailored resume bullets grounded in the available CV evidence.'],
  ['05', 'Communication Writer', 'Drafts professional application messages using the candidate details provided.'],
  ['06', 'Improvement Advisor', 'Highlights skill and experience gaps with practical next steps.'],
  ['07', 'Independent Verifier', 'Checks factual claims against source evidence and flags unsupported details.'],
  ['08', 'Critic & Final Verifier', 'Reviews clarity, revises once and sends revised claims through the second verification pass.'],
];

const processSteps = [
  ['Your CV', 'Source information'],
  ['Job description', 'Role requirements'],
  ['Suggested content', 'Compared with evidence'],
  ['Unsupported details', 'Flagged for review'],
];

export const HomeView: React.FC<HomeViewProps> = ({
  onNavigateAnalyze,
  onNavigateAbout,
  onNavigateTracker,
  isDark,
  onToggleTheme,
  trackedCount,
}) => {
  const [proofMode, setProofMode] = useState<'typical' | 'internpilot'>('internpilot');

  return (
    <div className="ip-home -mx-4 sm:-mx-8 bg-[#f5f1e8] text-[#20252b] dark:bg-[#171a1d] dark:text-[#f5f1e8]">
      <div className="mx-auto max-w-6xl space-y-0 px-5 sm:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#d9d3c8] py-4 text-xs dark:border-white/15">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#438b39]" />
            <span className="font-medium">Evidence-backed career assistance</span>
            <span className="hidden text-[#827d73] sm:inline">· Built for thoughtful applications</span>
          </div>
          <div className="flex items-center gap-3">
            {trackedCount > 0 && (
              <button type="button" onClick={onNavigateTracker} className="font-medium text-[#397c32] hover:underline">
                {trackedCount} tracked {trackedCount === 1 ? 'application' : 'applications'}
              </button>
            )}
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
              className="inline-flex min-h-9 items-center gap-2 rounded-full border border-[#d9d3c8] px-3 py-1.5 transition hover:bg-black/5 dark:border-white/20 dark:hover:bg-white/10"
            >
              {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              <span>{isDark ? 'Light' : 'Dark'} mode</span>
            </button>
          </div>
        </div>

        <section className="grid gap-10 py-14 md:grid-cols-[1.08fr_.92fr] md:items-center md:py-20">
          <div>
            <p className="mb-6 inline-flex items-center gap-2 rounded-full border border-[#d9d3c8] bg-white/60 px-3 py-1.5 font-mono text-[11px] uppercase tracking-wide text-[#5e625c] dark:border-white/15 dark:bg-white/5 dark:text-[#c6c2b9]">
              <span className="h-2 w-2 rounded-full bg-[#72b84c]" />
              Evidence-backed career assistance
            </p>
            <h1 className="max-w-3xl font-display text-5xl leading-[1.03] tracking-tight sm:text-6xl lg:text-7xl">
              Build stronger applications. Keep every claim{' '}
              <span className="decoration-[#9bd66b] decoration-[7px] underline underline-offset-4">backed by evidence.</span>
            </h1>
            <p className="mt-6 max-w-xl text-base leading-7 text-[#5c605c] dark:text-[#c4c0b7] sm:text-lg">
              Your next opportunity deserves more than an AI-generated resume. InternPilot helps you understand job requirements, evaluate your experience, improve your resume and verify important claims against your actual CV.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => onNavigateAnalyze(false)}
                className="inline-flex min-h-12 items-center gap-2 rounded-full bg-[#20252b] px-6 py-3 text-sm font-medium text-[#f5f1e8] transition hover:-translate-y-0.5 hover:bg-[#303840] dark:bg-[#f5f1e8] dark:text-[#20252b] dark:hover:bg-white"
              >
                Analyze my CV <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigateAbout()}
                className="inline-flex min-h-12 items-center rounded-full border border-[#cfc8bb] px-6 py-3 text-sm font-medium transition hover:border-[#20252b] dark:border-white/25 dark:hover:border-white"
              >
                Explore how it works
              </button>
              <button
                type="button"
                onClick={() => onNavigateAnalyze(true)}
                className="inline-flex min-h-12 items-center gap-2 rounded-full px-4 py-3 text-sm font-medium text-[#397c32] transition hover:bg-[#72b84c]/10"
              >
                <Sparkles className="h-4 w-4" /> Try sample demo
              </button>
            </div>
            <p className="mt-5 font-mono text-[10px] uppercase tracking-wide text-[#77766e] dark:text-[#aaa69d]">
              Evidence-backed suggestions · Two verification passes · Explainable fit scoring
            </p>
          </div>

          <div className="relative mx-auto w-full max-w-lg">
            <div className="absolute -inset-3 rotate-2 rounded-[28px] bg-[#9bd66b]/45" />
            <div className="relative rounded-[24px] bg-[#20252b] p-5 text-[#f5f1e8] shadow-2xl sm:p-7">
              <div className="mb-5 flex items-center justify-between font-mono text-[10px] uppercase tracking-widest text-white/55">
                <span>Evidence review flow</span><span>Illustration</span>
              </div>
              <ol className="space-y-3">
                {processSteps.map(([title, detail], index) => (
                  <li key={title} className="flex items-center gap-4 rounded-xl border border-white/15 p-4">
                    <span className="font-mono text-xs text-[#a8df78]">{String(index + 1).padStart(2, '0')}</span>
                    <div>
                      <p className="text-sm font-medium">{title}</p>
                      <p className="mt-1 font-mono text-[10px] text-white/55">{detail}</p>
                    </div>
                    {index === 2 && <CheckCircle2 className="ml-auto h-4 w-4 text-[#a8df78]" />}
                    {index === 3 && <FileCheck2 className="ml-auto h-4 w-4 text-[#e5bd72]" />}
                  </li>
                ))}
              </ol>
              <p className="mt-4 text-[10px] leading-5 text-white/50">
                Illustrative workflow. Actual evidence and analysis results depend on the CV and job description submitted.
              </p>
            </div>
          </div>
        </section>

        <section className="grid grid-cols-2 border-y border-[#d9d3c8] py-7 dark:border-white/15 md:grid-cols-4">
          {[
            ['8', 'Specialist AI agents'],
            ['2', 'Verification passes'],
            ['100-point', 'Job-fit scoring rubric'],
            ['Claim-level', 'Evidence attribution'],
          ].map(([value, label], index) => (
            <div key={label} className={`py-3 ${index % 2 === 1 ? 'pl-4 md:pl-8' : 'md:pl-2'} ${index > 1 ? 'md:border-l md:border-[#d9d3c8] md:dark:border-white/15' : ''}`}>
              <div className="font-display text-3xl sm:text-4xl">{value}</div>
              <p className="mt-1 max-w-[12rem] text-xs text-[#686b64] dark:text-[#bdb8ae] sm:text-sm">{label}</p>
            </div>
          ))}
        </section>

        <section className="py-16 sm:py-24">
          <div className="mb-10 max-w-2xl">
            <p className="font-mono text-[10px] uppercase tracking-[.2em] text-[#6d7566] dark:text-[#a8b29f]">How InternPilot works</p>
            <h2 className="mt-3 font-display text-4xl leading-tight sm:text-5xl">Eight specialised agents, working together.</h2>
            <p className="mt-4 max-w-xl text-sm leading-6 text-[#62665f] dark:text-[#c4c0b7]">
              Each agent has a focused role in turning your CV and a job description into a more useful application.
            </p>
          </div>
          <div className="grid gap-px overflow-hidden rounded-2xl border border-[#d9d3c8] bg-[#d9d3c8] dark:border-white/15 dark:bg-white/15 sm:grid-cols-2 lg:grid-cols-4">
            {agents.map(([number, title, description], index) => (
              <article key={number} className={`min-h-48 p-5 sm:p-6 ${index >= 6 ? 'bg-[#20252b] text-[#f5f1e8]' : 'bg-[#fbf9f4] text-[#20252b] dark:bg-[#22272b] dark:text-[#f5f1e8]'}`}>
                <span className={`font-mono text-[10px] ${index >= 6 ? 'text-[#a8df78]' : 'text-[#77766e] dark:text-[#a8a49b]'}`}>{number} / 08</span>
                <h3 className="mt-7 font-display text-2xl">{title}</h3>
                <p className={`mt-2 text-xs leading-5 ${index >= 6 ? 'text-white/65' : 'text-[#656960] dark:text-[#c4c0b7]'}`}>{description}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="-mx-5 bg-[#eae5d9] px-5 py-16 dark:bg-[#20262a] sm:-mx-8 sm:px-8 sm:py-24">
          <div className="mx-auto grid max-w-6xl items-center gap-10 md:grid-cols-2">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[.2em] text-[#6d7566] dark:text-[#a8b29f]">Evidence before confidence</p>
              <h2 className="mt-3 max-w-lg font-display text-4xl leading-tight sm:text-5xl">Don't just generate a claim. Check it.</h2>
              <p className="mt-4 max-w-md text-sm leading-6 text-[#62665f] dark:text-[#c4c0b7]">
                Compare an unsupported example with the evidence-first approach. This is a demonstration, not a real candidate result.
              </p>
              <div className="mt-7 inline-flex flex-wrap rounded-full border border-[#cfc8bb] bg-white/60 p-1 dark:border-white/15 dark:bg-white/5">
                {([
                  ['typical', 'Typical AI suggestion'],
                  ['internpilot', 'InternPilot approach'],
                ] as const).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setProofMode(mode)}
                    aria-pressed={proofMode === mode}
                    className={`rounded-full px-3 py-2 text-xs transition sm:px-4 ${proofMode === mode ? 'bg-[#20252b] text-white dark:bg-[#f5f1e8] dark:text-[#20252b]' : 'text-[#656960] dark:text-[#c4c0b7]'}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <div className="rounded-2xl border border-[#d7d0c4] bg-[#fbf9f4] p-6 shadow-sm dark:border-white/15 dark:bg-[#171a1d] sm:p-8">
              <p className="mb-5 inline-flex rounded-full border border-[#d9d3c8] px-3 py-1 font-mono text-[9px] uppercase tracking-wide text-[#77766e] dark:border-white/15 dark:text-[#aaa69d]">
                Demonstration only · Not a real CV or analysis
              </p>
              {proofMode === 'typical' ? (
                <>
                  <p className="font-mono text-[10px] uppercase tracking-widest text-[#a34f43]">Unsupported example claim</p>
                  <p className="mt-4 font-display text-2xl leading-snug line-through decoration-[#b85b4b] decoration-2 sm:text-3xl">
                    “Led a team of 15 developers and increased performance by 40%.”
                  </p>
                  <p className="mt-5 text-sm leading-6 text-[#686b64] dark:text-[#bdb8ae]">
                    Without source evidence for the team size and result, those details should not be presented as facts.
                  </p>
                </>
              ) : (
                <>
                  <p className="font-mono text-[10px] uppercase tracking-widest text-[#397c32]">Evidence-first approach</p>
                  <p className="mt-4 font-display text-2xl leading-snug sm:text-3xl">
                    Check each factual detail against the candidate's actual CV before presenting it as a supported claim.
                  </p>
                  <p className="mt-5 border-l-2 border-[#72b84c] pl-3 text-sm leading-6 text-[#686b64] dark:text-[#bdb8ae]">
                    Evidence status: source required. Unsupported details are flagged for review.
                  </p>
                </>
              )}
            </div>
          </div>
        </section>

        <section className="py-16 sm:py-24">
          <div className="mb-10 max-w-2xl">
            <p className="font-mono text-[10px] uppercase tracking-[.2em] text-[#6d7566] dark:text-[#a8b29f]">Your data and privacy</p>
            <h2 className="mt-3 font-display text-4xl leading-tight sm:text-5xl">Your information deserves careful handling.</h2>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            {[
              ['Server processing', 'Your CV and job description are sent to the InternPilot server for processing.'],
              ['Google Gemini', 'AI analysis uses the Google Gemini model configured for the application.'],
              ['Browser storage', 'The tracker stores application metadata locally; raw CV and job-description content are not stored there.'],
            ].map(([title, description]) => (
              <article key={title} className="rounded-2xl border border-[#d9d3c8] bg-white/45 p-6 dark:border-white/15 dark:bg-white/5">
                <h3 className="font-display text-2xl">{title}</h3>
                <p className="mt-3 text-sm leading-6 text-[#62665f] dark:text-[#c4c0b7]">{description}</p>
              </article>
            ))}
          </div>
          <p className="mt-6 text-xs leading-5 text-[#77766e] dark:text-[#aaa69d]">
            Review the application's privacy and verification methodology for more information about data processing and limitations.
          </p>
          <button type="button" onClick={onNavigateAbout} className="mt-3 text-sm font-medium text-[#397c32] hover:underline">
            Read verification & privacy methodology <ArrowRight className="ml-1 inline h-3.5 w-3.5" />
          </button>
        </section>

        <section className="-mx-5 pb-14 sm:-mx-8 sm:pb-20">
          <div className="mx-5 rounded-3xl bg-[#20252b] px-6 py-14 text-center text-[#f5f1e8] sm:mx-8 sm:px-10 sm:py-20">
            <h2 className="mx-auto max-w-2xl font-display text-4xl leading-tight sm:text-6xl">
              Make your next application more <em className="text-[#a8df78]">thoughtful.</em>
            </h2>
            <p className="mx-auto mt-5 max-w-xl text-sm leading-6 text-white/65 sm:text-base">
              Understand your fit. Improve your resume. Check the evidence behind your claims.
            </p>
            <button
              type="button"
              onClick={() => onNavigateAnalyze(false)}
              className="mt-8 inline-flex min-h-12 items-center gap-2 rounded-full bg-[#a8df78] px-7 py-3 text-sm font-semibold text-[#20252b] transition hover:-translate-y-0.5 hover:bg-[#b9eb8d]"
            >
              Start an analysis <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </section>

        <footer className="flex flex-col gap-3 border-t border-[#d9d3c8] py-7 text-xs text-[#77766e] dark:border-white/15 dark:text-[#aaa69d] sm:flex-row sm:items-center sm:justify-between">
          <span>InternPilot AI · Evidence-backed career assistance.</span>
          <span>Built to help applicants present their real skills with clarity and confidence.</span>
        </footer>
      </div>
    </div>
  );
};
