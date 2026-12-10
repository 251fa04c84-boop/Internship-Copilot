import React from 'react';
import type { ReactNode } from 'react';
import type { AgentTimelineEvent, FullAnalysisReport } from '../types/internpilot';
import { AnalysisTimeline } from './AnalysisTimeline';

interface ChildrenPanelProps { children: ReactNode; }

export const InputPanel: React.FC<ChildrenPanelProps> = ({ children }) => (
  <section aria-label="CV and job description inputs" className="space-y-4">{children}</section>
);

export const BulletsPanel: React.FC<ChildrenPanelProps> = ({ children }) => (
  <section aria-label="Tailored resume bullets" className="space-y-6">{children}</section>
);

export const EmailPanel: React.FC<ChildrenPanelProps> = ({ children }) => (
  <section aria-label="Outreach email" className="space-y-6">{children}</section>
);

export const AgentTimelinePanel: React.FC<{ timeline: AgentTimelineEvent[]; isRunning: boolean }> = ({ timeline, isRunning }) => (
  <details className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900" open={isRunning}>
    <summary className="cursor-pointer text-sm font-semibold text-slate-900 dark:text-slate-100">How this was checked</summary>
    <div className="mt-4"><AnalysisTimeline timeline={timeline} isRunning={isRunning} /></div>
  </details>
);

export const ResultsSummary: React.FC<{ report: FullAnalysisReport }> = ({ report }) => {
  const topGaps = report.fitScore.missingSkills.slice(0, 3);
  return (
    <section aria-label="Results summary" className="grid gap-4 rounded-2xl border border-blue-200 bg-white p-5 shadow-sm dark:border-blue-900 dark:bg-slate-900 sm:grid-cols-[auto_1fr]">
      <div className="flex min-w-28 flex-col justify-center rounded-xl bg-blue-50 p-4 text-center dark:bg-blue-950/50">
        <span className="text-xs font-semibold uppercase tracking-wide text-blue-700 dark:text-blue-300">Fit score</span>
        <strong className="mt-1 text-4xl tabular-nums text-blue-700 dark:text-blue-300">{report.fitScore.overallScore}<span className="text-base">/100</span></strong>
      </div>
      <div className="min-w-0">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Top 3 gaps</h3>
        {topGaps.length ? (
          <ol className="mt-2 grid gap-2 sm:grid-cols-3">
            {topGaps.map((gap, index) => <li key={gap.skill} className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700 dark:bg-slate-800 dark:text-slate-200"><span className="mr-2 text-xs font-bold text-blue-600 dark:text-blue-400">{index + 1}.</span>{gap.skill}</li>)}
          </ol>
        ) : <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">No missing skills were identified in this report.</p>}
      </div>
    </section>
  );
};
