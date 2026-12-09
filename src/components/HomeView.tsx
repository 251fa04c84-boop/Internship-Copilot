import React from 'react';
import {
  ArrowRight,
  BadgeCheck,
  BriefcaseBusiness,
  Check,
  FileSearch,
  ShieldCheck,
  Sparkles,
  Target,
  WandSparkles,
} from 'lucide-react';

interface HomeViewProps {
  onNavigateAnalyze: (loadSample?: boolean) => void;
  onNavigateAbout: () => void;
  onNavigateTracker: () => void;
  isDark: boolean;
  onToggleTheme: () => void;
  trackedCount: number;
}

const workflow = [
  {
    number: '01',
    title: 'Understand the role',
    description: 'Extract required and preferred criteria from the job description, then review them before scoring.',
    icon: FileSearch,
  },
  {
    number: '02',
    title: 'Measure real fit',
    description: 'Compare accepted requirements with evidence in your CV using a transparent scoring rubric.',
    icon: Target,
  },
  {
    number: '03',
    title: 'Verify every claim',
    description: 'Create tailored application content and check factual claims against the original CV.',
    icon: BadgeCheck,
  },
];

export const HomeView: React.FC<HomeViewProps> = ({
  onNavigateAnalyze,
  onNavigateAbout,
  onNavigateTracker,
  isDark,
  onToggleTheme,
  trackedCount,
}) => {
  return (
    <div className="ip-home -mx-4 -mt-6 bg-slate-50 text-slate-950 dark:bg-slate-950 dark:text-slate-50">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <div className="flex min-h-14 flex-wrap items-center justify-between gap-3 border-b border-slate-200 py-3 dark:border-slate-800">
          <div className="flex items-center gap-2 text-sm font-semibold tracking-tight">
            <span className="grid h-8 w-8 place-items-center rounded-xl bg-blue-600 text-white">
              <BriefcaseBusiness className="h-4 w-4" />
            </span>
            InternPilot <span className="text-blue-600 dark:text-blue-400">AI</span>
          </div>
          <div className="flex items-center gap-2">
            {trackedCount > 0 && (
              <button type="button" onClick={onNavigateTracker} className="rounded-full px-3 py-2 text-xs font-medium text-slate-600 transition hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-800">
                Tracker · {trackedCount}
              </button>
            )}
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
              className="rounded-full border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 transition hover:bg-white dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-900"
            >
              {isDark ? 'Light mode' : 'Dark mode'}
            </button>
          </div>
        </div>

        <section className="grid items-center gap-12 py-14 sm:py-20 lg:grid-cols-[1.05fr_.95fr] lg:gap-16">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[.14em] text-blue-700 dark:border-blue-900 dark:bg-blue-950/50 dark:text-blue-300">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              Evidence-first application copilot
            </div>
            <h1 className="mt-6 max-w-2xl text-4xl font-semibold leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl">
              Make your application stronger.
              <span className="block text-blue-600 dark:text-blue-400">Keep every claim honest.</span>
            </h1>
            <p className="mt-6 max-w-xl text-base leading-7 text-slate-600 dark:text-slate-300 sm:text-lg">
              Turn a CV and job description into a clear fit assessment, evidence-backed resume improvements and verified outreach—without inventing experience.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <button
                type="button"
                onClick={() => onNavigateAnalyze(false)}
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-600/15 transition hover:-translate-y-0.5 hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
              >
                Start your analysis <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigateAnalyze(true)}
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-6 py-3 text-sm font-semibold text-slate-800 transition hover:border-blue-300 hover:bg-blue-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:border-blue-800 dark:hover:bg-slate-800"
              >
                <Sparkles className="h-4 w-4 text-blue-600 dark:text-blue-400" /> Explore sample
              </button>
            </div>
            <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5"><Check className="h-3.5 w-3.5 text-emerald-600" /> Explainable fit score</span>
              <span className="inline-flex items-center gap-1.5"><Check className="h-3.5 w-3.5 text-emerald-600" /> CV-linked evidence</span>
              <span className="inline-flex items-center gap-1.5"><Check className="h-3.5 w-3.5 text-emerald-600" /> Independent final audit</span>
            </div>
          </div>

          <div className="relative mx-auto w-full max-w-xl">
            <div className="absolute -inset-4 rounded-[2rem] bg-gradient-to-br from-blue-200/70 via-cyan-100/40 to-emerald-100/60 blur-2xl dark:from-blue-950/60 dark:via-cyan-950/20 dark:to-emerald-950/30" />
            <div className="relative overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl shadow-slate-900/10 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800">
                <div>
                  <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">Application evidence brief</p>
                  <p className="mt-1 text-[10px] text-slate-500">Illustrative interface · Sample data</p>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                  <ShieldCheck className="h-3 w-3" /> Evidence-led
                </span>
              </div>
              <div className="space-y-4 p-5 sm:p-6">
                <div className="rounded-2xl bg-slate-950 p-5 text-white dark:bg-slate-800">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-[10px] font-medium uppercase tracking-[.16em] text-slate-400">The core question</p>
                      <p className="mt-2 max-w-xs text-xl font-semibold leading-snug">Can you support what your application says?</p>
                    </div>
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-blue-500/20 text-blue-300"><WandSparkles className="h-5 w-5" /></span>
                  </div>
                  <div className="mt-5 grid grid-cols-3 gap-2">
                    <div className="rounded-xl bg-white/10 p-3"><p className="text-[9px] text-slate-400">INPUTS</p><p className="mt-1 text-xs font-semibold">CV + JD</p></div>
                    <div className="rounded-xl bg-white/10 p-3"><p className="text-[9px] text-slate-400">REVIEW</p><p className="mt-1 text-xs font-semibold">Evidence</p></div>
                    <div className="rounded-xl bg-white/10 p-3"><p className="text-[9px] text-slate-400">OUTPUT</p><p className="mt-1 text-xs font-semibold">Verified</p></div>
                  </div>
                </div>
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800 dark:text-slate-100">Claim review example</span>
                    <span className="text-slate-500">Illustration only</span>
                  </div>
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-900 dark:bg-emerald-950/30">
                    <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800 dark:text-emerald-300"><BadgeCheck className="h-4 w-4" /> Supported by CV evidence</div>
                    <p className="mt-2 text-sm font-medium text-slate-800 dark:text-slate-100">Built a student management system using Java and SQL.</p>
                    <p className="mt-2 text-[11px] leading-5 text-slate-600 dark:text-slate-400">The project and technologies are present in the supplied sample CV.</p>
                  </div>
                  <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 dark:border-amber-900 dark:bg-amber-950/30">
                    <div className="flex items-center gap-2 text-xs font-semibold text-amber-800 dark:text-amber-300"><ShieldCheck className="h-4 w-4" /> Needs evidence</div>
                    <p className="mt-2 text-sm font-medium text-slate-800 dark:text-slate-100">Improved system performance by 40%.</p>
                    <p className="mt-2 text-[11px] leading-5 text-slate-600 dark:text-slate-400">No performance metric appears in the sample CV, so it should not be stated as fact.</p>
                  </div>
                </div>
              </div>
              <div className="border-t border-slate-100 bg-slate-50 px-5 py-3 text-[10px] text-slate-500 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
                Example content only. Actual results depend on the CV and job description submitted.
              </div>
            </div>
          </div>
        </section>

        <section className="border-y border-slate-200 py-10 dark:border-slate-800">
          <div className="grid gap-8 sm:grid-cols-3">
            {workflow.map((step) => {
              const Icon = step.icon;
              return (
                <article key={step.number} className="flex gap-4">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300"><Icon className="h-5 w-5" /></span>
                  <div>
                    <p className="text-[10px] font-semibold tracking-[.16em] text-blue-600 dark:text-blue-400">STEP {step.number}</p>
                    <h2 className="mt-1 text-base font-semibold text-slate-900 dark:text-slate-100">{step.title}</h2>
                    <p className="mt-2 max-w-sm text-sm leading-6 text-slate-600 dark:text-slate-400">{step.description}</p>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        <section className="grid gap-8 py-14 sm:py-16 lg:grid-cols-[.8fr_1.2fr] lg:items-center">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[.16em] text-blue-600 dark:text-blue-400">Why it is different</p>
            <h2 className="mt-3 text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">Not another resume generator.</h2>
            <p className="mt-4 max-w-md text-sm leading-6 text-slate-600 dark:text-slate-400">
              Most tools focus on producing more content. InternPilot focuses on whether that content is relevant, traceable and safe to use.
            </p>
            <button type="button" onClick={onNavigateAbout} className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400">
              See the verification method <ArrowRight className="h-4 w-4" />
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <article className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs font-semibold text-slate-500">01 · TRACEABILITY</p>
              <h3 className="mt-3 text-lg font-semibold">Every claim has a source check.</h3>
              <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-400">Resume bullets and factual outreach are checked against the original CV.</p>
            </article>
            <article className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs font-semibold text-slate-500">02 · CANDIDATE CONTROL</p>
              <h3 className="mt-3 text-lg font-semibold">You review job requirements.</h3>
              <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-400">Candidate decisions are explicit; accepting a requirement never proves skill possession.</p>
            </article>
            <article className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs font-semibold text-slate-500">03 · CONSISTENCY</p>
              <h3 className="mt-3 text-lg font-semibold">Scoring is explainable.</h3>
              <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-400">A deterministic rubric makes the fit assessment inspectable rather than a hiring prediction.</p>
            </article>
            <article className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs font-semibold text-slate-500">04 · FINAL REVIEW</p>
              <h3 className="mt-3 text-lg font-semibold">Revisions are checked again.</h3>
              <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-400">Revised content passes a second verification before it reaches the final dossier.</p>
            </article>
          </div>
        </section>

        <section className="mb-12 overflow-hidden rounded-3xl bg-slate-950 px-6 py-10 text-white dark:bg-blue-950 sm:px-10 sm:py-14">
          <div className="mx-auto flex max-w-4xl flex-col items-start justify-between gap-6 sm:flex-row sm:items-center">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[.16em] text-blue-300">Start with evidence</p>
              <h2 className="mt-3 max-w-2xl text-3xl font-semibold leading-tight sm:text-4xl">Build an application you can stand behind.</h2>
              <p className="mt-3 max-w-xl text-sm leading-6 text-slate-300">Review the requirements. Understand your fit. Export a verified application dossier.</p>
            </div>
            <button type="button" onClick={() => onNavigateAnalyze(false)} className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-white px-6 py-3 text-sm font-semibold text-slate-950 transition hover:bg-blue-50">
              Start analysis <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </section>

        <footer className="flex flex-col gap-2 border-t border-slate-200 py-6 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400 sm:flex-row sm:items-center sm:justify-between">
          <span>InternPilot AI · Evidence-first internship application intelligence.</span>
          <span>CV and job description content is sent to the application server and configured AI provider for analysis.</span>
        </footer>
      </div>
    </div>
  );
};
