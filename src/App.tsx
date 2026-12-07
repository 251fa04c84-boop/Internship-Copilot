/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { lazy, Suspense, useEffect, useRef, useState } from 'react';
import {
  AgentTimelineEvent,
  ApplicationStatus,
  CommunicationTone,
  FullAnalysisReport,
  TrackedApplication,
} from './types/internpilot';
import { SAMPLE_CV_TEXT, SAMPLE_JOB_DESCRIPTION_TEXT } from './data/sampleData';
import {
  addTrackedApplication,
  deleteTrackedApplication,
  loadTrackedApplications,
  resetCorruptedTrackerStorage,
  updateTrackedApplicationStatus,
} from './utils/trackerStorage';
import { HomeView } from './components/HomeView';

// Defer heavier screens until the user opens them to keep the mobile-first landing bundle small.
const AnalyzeView = lazy(() => import('./components/AnalyzeView').then((module) => ({ default: module.AnalyzeView })));
const TrackerView = lazy(() => import('./components/TrackerView').then((module) => ({ default: module.TrackerView })));
const AboutView = lazy(() => import('./components/AboutView').then((module) => ({ default: module.AboutView })));
import { buildDeterministicJudgeDemoReport } from './utils/judgeDemoProof';

type ScreenId = 'home' | 'analyze' | 'tracker' | 'about';

const DEFAULT_TIMELINE: AgentTimelineEvent[] = [
  { agentId: 'cv_extractor', agentCode: 'Agent A', agentName: 'CV Extractor', status: 'pending' },
  { agentId: 'job_analyst', agentCode: 'Agent B', agentName: 'Job Analyst', status: 'pending' },
  { agentId: 'fit_scorer', agentCode: 'Agent C', agentName: 'Fit Scorer', status: 'pending' },
  { agentId: 'resume_writer', agentCode: 'Agent D', agentName: 'Resume Writer', status: 'pending' },
  { agentId: 'communication_writer', agentCode: 'Agent E', agentName: 'Communication Writer', status: 'pending' },
  { agentId: 'improvement_advisor', agentCode: 'Agent F', agentName: 'Improvement Advisor', status: 'pending' },
  {
    agentId: 'independent_verifier_initial',
    agentCode: 'Agent G (Pass 1)',
    agentName: 'Independent Verifier — Initial Audit',
    status: 'pending',
  },
  { agentId: 'critic', agentCode: 'Agent H', agentName: 'Critic & Single-Pass Reviser', status: 'pending' },
  {
    agentId: 'independent_verifier_final',
    agentCode: 'Agent G (Pass 2)',
    agentName: 'Independent Verifier — Post-Critic Final Audit',
    status: 'pending',
  },
];

export default function App() {
  const [activeScreen, setActiveScreen] = useState<ScreenId>('home');
  const [isDark, setIsDark] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem('internpilot_theme');
      if (saved === 'dark' || saved === 'light') return saved === 'dark';
    }
    return false;
  });

  // Analyze state
  const [cvText, setCvText] = useState<string>(SAMPLE_CV_TEXT);
  const [jobDescriptionText, setJobDescriptionText] = useState<string>(SAMPLE_JOB_DESCRIPTION_TEXT);
  const [isSampleLoaded, setIsSampleLoaded] = useState<boolean>(true);
  const [communicationTone, setCommunicationTone] = useState<CommunicationTone>('Professional');
  const [timeline, setTimeline] = useState<AgentTimelineEvent[]>(DEFAULT_TIMELINE);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [isServerWaking, setIsServerWaking] = useState<boolean>(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [report, setReport] = useState<FullAnalysisReport | null>(null);
  const activeAnalysisController = useRef<AbortController | null>(null);
  const [savedSuccessMessage, setSavedSuccessMessage] = useState<string | null>(null);

  // Tracker state
  const [trackedApplications, setTrackedApplications] = useState<TrackedApplication[]>([]);
  const [corruptedStorageError, setCorruptedStorageError] = useState<string | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem('internpilot_theme', isDark ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [isDark]);

  useEffect(() => {
    const loaded = loadTrackedApplications();
    setTrackedApplications(loaded.items);
    setCorruptedStorageError(loaded.corrupted ? loaded.errorMessage || 'Corrupted storage detected.' : null);
  }, []);

  const handleNavigateAnalyze = (loadSample?: boolean) => {
    if (loadSample) {
      setCvText(SAMPLE_CV_TEXT);
      setJobDescriptionText(SAMPLE_JOB_DESCRIPTION_TEXT);
      setIsSampleLoaded(true);
    }
    setActiveScreen('analyze');
  };

  const handleToneChange = (nextTone: CommunicationTone) => {
    setCommunicationTone(nextTone);
    if (report && isSampleLoaded && report.cvExtraction.candidateName === 'Aarav Sharma') {
      const updatedDemo = buildDeterministicJudgeDemoReport(nextTone);
      setReport(updatedDemo);
    }
  };

  const handleRunAnalysis = async (requirementDecisions: Record<string, 'PENDING' | 'ACCEPTED' | 'REJECTED'> = {}) => {
    activeAnalysisController.current?.abort();
    const controller = new AbortController();
    activeAnalysisController.current = controller;
    let reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
    setReport(null);
    setIsRunning(true);
    setIsServerWaking(false);
    setAnalysisError(null);
    setSavedSuccessMessage(null);
    setTimeline(
      DEFAULT_TIMELINE.map((s, idx) => ({
        ...s,
        status: idx < 2 ? 'running' : 'pending',
        summary: idx < 2 ? 'Starting structured extraction...' : undefined,
        durationMs: undefined,
      }))
    );

    // If the first response takes > 5 seconds (Render free plan waking from sleep),
    // surface a clear "Waking the server, this can take up to 60 s" notice.
    const wakingTimeout = setTimeout(() => {
      setIsServerWaking(true);
    }, 5000);

    try {
      const response = await fetch('/api/analyze/stream', {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cvText,
          jobDescriptionText,
          tone: communicationTone,
          requirementDecisions,
        }),
      });

      clearTimeout(wakingTimeout);
      setIsServerWaking(false);

      if (!response.ok) {
        let errorPayload: { error?: string } = {};
        try {
          errorPayload = await response.json();
        } catch {
          // ignore
        }
        throw new Error(
          errorPayload.error || `Server returned status ${response.status}. Please check your inputs and retry.`
        );
      }

      if (!response.body) {
        throw new Error('Streaming response body unavailable.');
      }

      reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let finalReport: FullAnalysisReport | null = null;
      let terminalEventReceived = false;

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          let eventData: {
            type: 'timeline' | 'complete' | 'error';
            timeline?: AgentTimelineEvent[];
            report?: FullAnalysisReport;
            error?: string;
          };
          try {
            eventData = JSON.parse(trimmed);
          } catch {
            throw new Error('Received malformed JSON stream from analysis server.');
          }

          if (terminalEventReceived) {
            throw new Error('Analysis stream sent data after its terminal event. Please retry.');
          }
          if (eventData.type === 'timeline' && Array.isArray(eventData.timeline)) {
            setTimeline(eventData.timeline);
          } else if (eventData.type === 'complete' && eventData.report) {
            terminalEventReceived = true;
            finalReport = eventData.report;
          } else if (eventData.type === 'error') {
            terminalEventReceived = true;
            throw new Error(eventData.error || 'Analysis failed during agent execution.');
          } else {
            throw new Error('Received an unsupported analysis stream event. Please retry.');
          }
        }
      }
      buffer += decoder.decode();
      if (buffer.trim()) {
        let finalEvent: { type: 'timeline' | 'complete' | 'error'; timeline?: AgentTimelineEvent[]; report?: FullAnalysisReport; error?: string };
        try {
          finalEvent = JSON.parse(buffer.trim());
        } catch {
          throw new Error('Received an incomplete JSON event from the analysis server. Please retry.');
        }
        if (terminalEventReceived) {
          throw new Error('Analysis stream sent data after its terminal event. Please retry.');
        }
        if (finalEvent.type === 'complete' && finalEvent.report) {
          terminalEventReceived = true;
          finalReport = finalEvent.report;
        } else if (finalEvent.type === 'error') {
          terminalEventReceived = true;
          throw new Error(finalEvent.error || 'Analysis failed during agent execution.');
        } else if (finalEvent.type === 'timeline' && Array.isArray(finalEvent.timeline)) {
          setTimeline(finalEvent.timeline);
        } else {
          throw new Error('Received an unsupported analysis stream event. Please retry.');
        }
      }
      if (!finalReport) {
        throw new Error('Analysis stream ended before a complete report was received. Please retry.');
      }
      setReport(finalReport);
      setTimeline(finalReport.timeline);
    } catch (err) {
      if (activeAnalysisController.current === controller && !controller.signal.aborted) {
        const message = (err as Error).message || 'Network or Gemini execution error occurred.';
        setAnalysisError(message);
      }
      try {
        await reader?.cancel();
      } catch {
        // The stream may already be closed or errored.
      }
    } finally {
      clearTimeout(wakingTimeout);
      if (activeAnalysisController.current === controller) {
        activeAnalysisController.current = null;
        setIsServerWaking(false);
        setIsRunning(false);
      }
    }
  };

  const handleSaveToTracker = (company: string, role: string, score: number, status: ApplicationStatus = 'Saved') => {
    const updated = addTrackedApplication({ company, role, score, status });
    setTrackedApplications(updated);
    setCorruptedStorageError(null);
    setSavedSuccessMessage(`Saved "${role}" at ${company} to Tracker`);
  };

  const handleUpdateTrackerStatus = (id: string, status: ApplicationStatus) => {
    const updated = updateTrackedApplicationStatus(id, status);
    setTrackedApplications(updated);
  };

  const handleDeleteTrackerApp = (id: string) => {
    const updated = deleteTrackedApplication(id);
    setTrackedApplications(updated);
  };

  const handleResetCorruptedTracker = () => {
    resetCorruptedTrackerStorage();
    setTrackedApplications([]);
    setCorruptedStorageError(null);
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 flex items-center justify-between gap-8 px-4 sm:px-8 py-4 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs border-b border-slate-200 dark:border-slate-800">
        {/* Zone 1: Single text element wordmark */}
        <a
          href="#home"
          onClick={(e) => {
            e.preventDefault();
            setActiveScreen('home');
          }}
          className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50 whitespace-nowrap shrink-0"
        >
          InternPilot AI
        </a>

        {/* Zone 2: 4 concise single-line text navigation links */}
        <nav aria-label="Primary Navigation" className="flex items-center gap-4 sm:gap-7 text-sm font-medium">
          <a
            href="#home"
            onClick={(e) => {
              e.preventDefault();
              setActiveScreen('home');
            }}
            className={`py-1 transition-colors whitespace-nowrap shrink-0 ${
              activeScreen === 'home'
                ? 'text-blue-600 dark:text-blue-400 underline underline-offset-8 decoration-2'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            Home
          </a>
          <a
            href="#analyze"
            onClick={(e) => {
              e.preventDefault();
              setActiveScreen('analyze');
            }}
            className={`py-1 transition-colors whitespace-nowrap shrink-0 ${
              activeScreen === 'analyze'
                ? 'text-blue-600 dark:text-blue-400 underline underline-offset-8 decoration-2'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            Analyze
          </a>
          <a
            href="#tracker"
            onClick={(e) => {
              e.preventDefault();
              setActiveScreen('tracker');
            }}
            className={`py-1 transition-colors whitespace-nowrap shrink-0 ${
              activeScreen === 'tracker'
                ? 'text-blue-600 dark:text-blue-400 underline underline-offset-8 decoration-2'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            Tracker
          </a>
          <a
            href="#about"
            onClick={(e) => {
              e.preventDefault();
              setActiveScreen('about');
            }}
            className={`py-1 transition-colors whitespace-nowrap shrink-0 ${
              activeScreen === 'about'
                ? 'text-blue-600 dark:text-blue-400 underline underline-offset-8 decoration-2'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            About
          </a>
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={() => handleNavigateAnalyze(false)}
            className="px-4 py-2 text-xs sm:text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[38px]"
          >
            New Analysis
          </button>
        </div>
      </header>

      {/* Main Content Container (1440px baseline centered) */}
      <main className="flex-1 w-full max-w-[1360px] mx-auto px-4 sm:px-8 pt-6">
        <Suspense
          fallback={
            <div role="status" aria-live="polite" className="min-h-[45vh] flex items-center justify-center text-sm text-slate-500 dark:text-slate-400">
              Loading workspace…
            </div>
          }
        >
        {activeScreen === 'home' && (
          <HomeView
            onNavigateAnalyze={handleNavigateAnalyze}
            onNavigateAbout={() => setActiveScreen('about')}
            onNavigateTracker={() => setActiveScreen('tracker')}
            isDark={isDark}
            onToggleTheme={() => setIsDark(!isDark)}
            trackedCount={trackedApplications.length}
          />
        )}

        {activeScreen === 'analyze' && (
          <AnalyzeView
            cvText={cvText}
            setCvText={setCvText}
            jobDescriptionText={jobDescriptionText}
            setJobDescriptionText={setJobDescriptionText}
            isSampleLoaded={isSampleLoaded}
            setIsSampleLoaded={setIsSampleLoaded}
            communicationTone={communicationTone}
            onToneChange={handleToneChange}
            timeline={timeline}
            isRunning={isRunning}
            isServerWaking={isServerWaking}
            error={analysisError}
            report={report}
            onRunAnalysis={handleRunAnalysis}
            onLoadJudgeDemoProof={() => {
              setCvText(SAMPLE_CV_TEXT);
              setJobDescriptionText(SAMPLE_JOB_DESCRIPTION_TEXT);
              setIsSampleLoaded(true);
              setAnalysisError(null);
              const demoReport = buildDeterministicJudgeDemoReport(communicationTone);
              setReport(demoReport);
              setTimeline(demoReport.timeline);
            }}
            onSaveToTracker={(company, role, score) => handleSaveToTracker(company, role, score, 'Saved')}
            savedSuccessMessage={savedSuccessMessage}
          />
        )}

        {activeScreen === 'tracker' && (
          <TrackerView
            applications={trackedApplications}
            corruptedStorageError={corruptedStorageError}
            onAddApplication={(company, role, score, status) =>
              handleSaveToTracker(company, role, score, status)
            }
            onUpdateStatus={handleUpdateTrackerStatus}
            onDeleteApplication={handleDeleteTrackerApp}
            onResetCorruptedStorage={handleResetCorruptedTracker}
            onNavigateAnalyze={() => setActiveScreen('analyze')}
          />
        )}

        {activeScreen === 'about' && (
          <AboutView onNavigateAnalyze={handleNavigateAnalyze} />
        )}
        </Suspense>
      </main>

      {/* Quiet Footer with Privacy Guarantee & Theme Switcher */}
      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-6 px-4 sm:px-8 mt-auto">
        <div className="max-w-[1360px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <div>
            InternPilot AI · Your CV and job description are sent to the InternPilot server for processing with Google Gemini.
          </div>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setIsDark(!isDark)}
              className="hover:text-slate-900 dark:hover:text-slate-100 underline"
            >
              Switch to {isDark ? 'Light' : 'Dark'} Mode
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => setActiveScreen('about')}
              className="hover:text-slate-900 dark:hover:text-slate-100 underline"
            >
              Verification & Privacy Methodology
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
