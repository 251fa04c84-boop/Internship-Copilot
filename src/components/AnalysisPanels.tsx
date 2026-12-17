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
  <AnalysisTimeline timeline={timeline} isRunning={isRunning} />
);

export const ResultsSummary: React.FC<{ report: FullAnalysisReport }> = ({ report }) => {
  const requirements = report.jobRequirementLedger?.requirements ?? [];
  const pendingRequirementCount = requirements.filter((item) => item.reviewStatus === 'PENDING').length;
  const scoringReadyCount = requirements.filter((item) =>
    item.sourceStatus === 'VERIFIED' && item.category !== 'INFERRED' && item.reviewStatus === 'ACCEPTED'
  ).length;
  const topGaps = report.fitScore.missingSkills.slice(0, 3);
  const bullets = report.finalVerification.bullets.filter((bullet) => bullet.status !== 'REMOVED').slice(0, 3);
  const email = report.finalVerification.communication;
  return (
    <section aria-label="Results summary" className="grid gap-4 rounded-2xl border border-blue-200 bg-white p-5 shadow-sm dark:border-blue-900 dark:bg-slate-900">
      {!report.isDeterministicDemo && typeof report.clientElapsedMs === 'number' && (
        <div role="status" aria-label="Analysis timing" className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold">Complete analysis time</span>
            <span className="font-mono tabular-nums">{(report.clientElapsedMs / 1000).toFixed(1)}s / 60s</span>
          </div>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
            {typeof report.totalDurationMs === 'number'
              ? `Server pipeline: ${(report.totalDurationMs / 1000).toFixed(1)}s. `
              : ''}
            {report.clientElapsedMs <= 60_000
              ? 'Within the 60-second target for this run.'
              : 'Over the 60-second target for this run.'}
            {' '}All agent roles and verification steps remain included.
          </p>
        </div>
      )}
      {pendingRequirementCount > 0 && (
        <div role="status" aria-live="polite" className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-100">
          <p className="font-semibold">Provisional fit score — job requirements still need your review.</p>
          <p className="mt-1 text-xs leading-relaxed">
            {pendingRequirementCount} of {requirements.length} extracted requirements are pending review; {scoringReadyCount} source-verified requirements are currently approved for skill scoring. Only source-verified requirements you accept affect the required/preferred skill portions of this score. Review the job requirements below and run the analysis again to recalculate it. This score is not a hiring probability.
          </p>
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-[auto_1fr]">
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
      </div>
      <div className="grid gap-4 border-t border-slate-100 pt-4 dark:border-slate-800 md:grid-cols-2">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Tailored bullets</h3>
          {bullets.length ? <ul className="mt-2 space-y-2">{bullets.map((bullet) => <li key={bullet.id} className="rounded-lg bg-slate-50 px-3 py-2 text-sm leading-5 text-slate-700 dark:bg-slate-800 dark:text-slate-200">{bullet.finalBulletText}</li>)}</ul> : <p className="mt-2 text-sm text-slate-500">No active tailored bullets in this report.</p>}
          <p className="mt-2 text-xs text-slate-500">Copy individual bullets and download the full text from the Tailored Bullets panel below.</p>
        </div>
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Outreach email</h3>
          <p className="mt-2 text-xs font-semibold text-slate-600 dark:text-slate-300">Subject: {email.emailSubject}</p>
          <p className="mt-2 whitespace-pre-line text-sm leading-5 text-slate-700 dark:text-slate-200">{email.finalEmailBody.slice(0, 360)}{email.finalEmailBody.length > 360 ? '…' : ''}</p>
          <p className="mt-2 text-xs text-slate-500">Copy or download the full email from the Email panel below.</p>
        </div>
      </div>
    </section>
  );
};
