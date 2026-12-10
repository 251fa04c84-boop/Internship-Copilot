import React from 'react';
import { ArrowRight, FileText, Mail, ShieldCheck, Sparkles } from 'lucide-react';
interface HomeViewProps { onNavigateAnalyze: (loadSample?: boolean) => void; }
const steps = [
  { number: '01', title: 'Paste your CV and the job post.', description: 'Start with the experience you have and the internship you want.', icon: FileText },
  { number: '02', title: 'Get your fit score, tailored bullets and email.', description: 'See where your experience matches the role and get application-ready drafts.', icon: Mail },
  { number: '03', title: 'Review what was checked.', description: 'Open the evidence behind claims and see what was rewritten or flagged.', icon: ShieldCheck },
];
const privacyLine = 'Your CV text is sent to our server and to Gemini to run the analysis. The tracker stores only company, role, score, status, dates and notes in your browser.';
export const HomeView: React.FC<HomeViewProps> = ({ onNavigateAnalyze }) => (
  <div className="ip-home -mx-4 -mt-6 overflow-hidden bg-slate-50 text-slate-950 dark:bg-slate-950 dark:text-slate-50">
    <div className="mx-auto max-w-7xl px-5 sm:px-8">
      <section className="grid items-center gap-10 py-14 sm:py-20 lg:grid-cols-[1.05fr_.95fr] lg:gap-16">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[.14em] text-blue-700 dark:border-blue-900 dark:bg-blue-950/50 dark:text-blue-300"><span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Evidence-first application copilot</div>
          <h1 className="mt-6 max-w-2xl text-4xl font-semibold leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl">Tailor your internship application to the role, with every claim checked against your CV.</h1>
          <p className="mt-6 max-w-xl text-base leading-7 text-slate-600 dark:text-slate-300 sm:text-lg">Paste your CV and a job post. Get a fit score, tailored bullets and an outreach email. Each claim is checked against your CV text, and unsupported claims are rewritten or flagged.</p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <button type="button" onClick={() => onNavigateAnalyze(false)} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-600/15 transition hover:-translate-y-0.5 hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2">Analyze my CV <ArrowRight className="h-4 w-4" /></button>
            <button type="button" onClick={() => onNavigateAnalyze(true)} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-6 py-3 text-sm font-semibold text-slate-800 transition hover:border-blue-300 hover:bg-blue-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:border-blue-800 dark:hover:bg-slate-800"><Sparkles className="h-4 w-4 text-blue-600 dark:text-blue-400" /> Try with a sample CV</button>
          </div>
        </div>
        <div className="relative mx-auto w-full max-w-xl">
          <div className="absolute -inset-4 rounded-[2rem] bg-gradient-to-br from-blue-200/70 via-cyan-100/40 to-emerald-100/60 blur-2xl dark:from-blue-950/60 dark:via-cyan-950/20 dark:to-emerald-950/30" />
          <div className="relative overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl shadow-slate-900/10 dark:border-slate-800 dark:bg-slate-900">
            <div className="border-b border-slate-100 px-5 py-4 dark:border-slate-800"><p className="text-xs font-semibold text-slate-900 dark:text-slate-100">A clearer, evidence-backed application</p><p className="mt-1 text-[10px] text-slate-500">Illustrative example · Not a live analysis</p></div>
            <div className="space-y-4 p-5 sm:p-6">
              <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-4 dark:border-rose-900 dark:bg-rose-950/25"><p className="text-[10px] font-bold uppercase tracking-wider text-rose-700 dark:text-rose-300">Before · Unsupported</p><p className="mt-2 text-sm font-medium text-slate-800 dark:text-slate-100">Improved platform performance by 40% using Kubernetes.</p><p className="mt-1 text-xs text-slate-600 dark:text-slate-400">The sample CV does not provide evidence for this metric or technology.</p></div>
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-900 dark:bg-emerald-950/25"><p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">After · Supported by CV</p><p className="mt-2 text-sm font-semibold text-slate-800 dark:text-slate-100">Reduced ticket query latency from 420 ms to 145 ms.</p><p className="mt-2 border-t border-emerald-200 pt-2 text-xs leading-5 text-slate-700 dark:border-emerald-900 dark:text-slate-300"><strong>CV evidence line:</strong> “Optimized ticket queries, reducing average latency from 420ms to 145ms.”</p></div>
            </div>
            <div className="border-t border-slate-100 bg-slate-50 px-5 py-3 text-[10px] text-slate-500 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">One example of how unsupported details are handled.</div>
          </div>
        </div>
      </section>
      <section className="border-y border-slate-200 py-10 dark:border-slate-800"><div className="grid gap-8 sm:grid-cols-3">{steps.map(({ number, title, description, icon: Icon }) => <article key={number} className="flex gap-4"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300"><Icon className="h-5 w-5" /></span><div><p className="text-[10px] font-semibold tracking-[.16em] text-blue-600 dark:text-blue-400">STEP {number}</p><h2 className="mt-1 text-base font-semibold text-slate-900 dark:text-slate-100">{title}</h2><p className="mt-2 max-w-sm text-sm leading-6 text-slate-600 dark:text-slate-400">{description}</p></div></article>)}</div></section>
      <footer className="border-t border-slate-200 py-6 text-xs leading-6 text-slate-500 dark:border-slate-800 dark:text-slate-400">{privacyLine}</footer>
    </div>
  </div>
);