import React from 'react';
import { Loader2 } from 'lucide-react';
import type { AgentTimelineEvent } from '../types/internpilot.ts';

interface AnalysisTimelineProps {
  timeline: AgentTimelineEvent[];
  isRunning: boolean;
}

export const AnalysisTimeline: React.FC<AnalysisTimelineProps> = ({ timeline, isRunning }) => {
  const completedSteps = timeline.filter((step) => step.status === 'completed').length;

  return (
    <details open={isRunning} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
      <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3 text-sm font-semibold text-slate-900 dark:border-slate-800 dark:text-slate-100">
        <span>How this was checked</span>
        <span className="text-xs font-normal text-slate-500 dark:text-slate-400">{completedSteps} / {timeline.length} stages completed</span>
      </summary>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-4">
        {timeline.map((step, idx) => {
          const isCompleted = step.status === 'completed';
          const isStepRunning = step.status === 'running';
          const isFailed = step.status === 'failed';
          return (
            <div
              key={step.agentId}
              className={`p-3.5 rounded-lg border text-xs transition-colors ${
                isCompleted
                  ? 'border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/40 dark:bg-emerald-950/20'
                  : isStepRunning
                  ? 'border-blue-400 dark:border-blue-600 bg-blue-50/50 dark:bg-blue-950/30'
                  : isFailed
                  ? 'border-red-300 dark:border-red-800 bg-red-50/50 dark:bg-red-950/30'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="font-mono font-semibold text-slate-700 dark:text-slate-300 tabular-nums">
                  0{idx + 1}. {step.agentCode}
                </span>
                <span className="font-mono text-[11px] tabular-nums">
                  {isCompleted && (
                    <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                      DONE {step.durationMs ? `(${(step.durationMs / 1000).toFixed(1)}s)` : ''}
                    </span>
                  )}
                  {isStepRunning && (
                    <span className="text-blue-600 dark:text-blue-400 font-medium inline-flex items-center gap-1">
                      <Loader2 className="w-3 h-3 animate-spin" />
                      RUNNING
                    </span>
                  )}
                  {isFailed && <span className="text-red-600 dark:text-red-400 font-medium">FAILED</span>}
                  {step.status === 'pending' && (
                    <span className="text-slate-400 dark:text-slate-600">QUEUED</span>
                  )}
                </span>
              </div>
              <div className="font-medium text-slate-900 dark:text-slate-100 mb-1">
                {step.agentName}
              </div>
              {step.summary && (
                <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-snug">
                  {step.summary}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </details>
  );
};
