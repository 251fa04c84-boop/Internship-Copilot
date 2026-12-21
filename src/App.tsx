/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { AuthPanel } from './components/AuthPanel';
import { supabaseClient } from './utils/supabase';
import { Menu, Moon, Sun, X } from 'lucide-react';
import {
  AgentTimelineEvent,
  ApplicationStatus,
  CommunicationTone,
  FullAnalysisReport,
  TrackedApplication,
} from './types/internpilot';
import { SAMPLE_CV_TEXT, SAMPLE_JOB_DESCRIPTION_TEXT } from './data/sampleData';
import { consumeAnalysisStream } from './utils/analysisStream';
import {
  addTrackedApplication,
  createUserScopedTrackerStorage,
  deleteTrackedApplication,
  loadTrackedApplications,
  resetCorruptedTrackerStorage,
  updateTrackedApplicationStatus,
  updateTrackedApplicationDetails,
} from './utils/trackerStorage';
import { HomeView } from './components/HomeView';

// Defer heavier screens until the user opens them to keep the mobile-first landing bundle small.
const AnalyzeView = lazy(() => import('./components/AnalyzeView').then((module) => ({ default: module.AnalyzeView })));
const TrackerView = lazy(() => import('./components/TrackerView').then((module) => ({ default: module.TrackerView })));
const AboutView = lazy(() => import('./components/AboutView').then((module) => ({ default: module.AboutView })));
import { buildDeterministicJudgeDemoReport, recalculateDeterministicJudgeDemoReport } from './utils/judgeDemoProof';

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
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isDark, setIsDark] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = window.localStorage.getItem('internpilot_theme');
        if (saved === 'dark' || saved === 'light') return saved === 'dark';
      } catch {
        // Use the default light theme when browser storage is blocked.
      }
    }
    return false;
  });

  // Start with empty inputs so a normal analysis never silently submits demo data.
  // The sample is available only when the user explicitly chooses the sample/demo action.
  const [cvText, setCvText] = useState<string>('');
  const [jobDescriptionText, setJobDescriptionText] = useState<string>('');
  const [isSampleLoaded, setIsSampleLoaded] = useState<boolean>(false);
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
  const [trackerUserId, setTrackerUserId] = useState<string | null>(null);
  const trackerUserIdRef = useRef<string | null>(null);
  const [corruptedStorageError, setCorruptedStorageError] = useState<string | null>(null);
  const [trackerActionError, setTrackerActionError] = useState<string | null>(null);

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

  // Best-effort wake-up request for a sleeping service; never blocks initial rendering.
  useEffect(() => {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 1800);
    void fetch('/api/health', { method: 'GET', headers: { Accept: 'application/json' }, cache: 'no-store', signal: controller.signal })
      .catch(() => undefined)
      .finally(() => window.clearTimeout(timeoutId));
    return () => { window.clearTimeout(timeoutId); controller.abort(); };
  }, []);

  // Track the verified Supabase identity. Never expose tracker state before an identity is known.
  useEffect(() => {
    if (!supabaseClient) return;
    const { data } = supabaseClient.auth.onAuthStateChange((_event, session) => {
      const nextUserId = session?.user.id ?? null;
      if (trackerUserIdRef.current === nextUserId) return;
      trackerUserIdRef.current = nextUserId;
      // Clear prior-account tracker and transient analysis data before the next identity is rendered.
      activeAnalysisController.current?.abort();
      activeAnalysisController.current = null;
      setIsRunning(false);
      setIsServerWaking(false);
      setCvText('');
      setJobDescriptionText('');
      setIsSampleLoaded(false);
      setReport(null);
      setTimeline(DEFAULT_TIMELINE);
      setAnalysisError(null);
      setSavedSuccessMessage(null);
      setTrackedApplications([]);
      setCorruptedStorageError(null);
      setTrackerActionError(null);
      setTrackerUserId(nextUserId);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!trackerUserId) {
      setTrackedApplications([]);
      setCorruptedStorageError(null);
      setTrackerActionError(null);
      return;
    }
    const scopedStorage = createUserScopedTrackerStorage(trackerUserId);
    const loaded = loadTrackedApplications(scopedStorage);
    setTrackedApplications(loaded.items);
    setCorruptedStorageError(loaded.corrupted ? loaded.errorMessage || 'Corrupted storage detected.' : null);
    setTrackerActionError(!loaded.corrupted ? loaded.errorMessage || null : null);
  }, [trackerUserId]);

  useEffect(() => () => {
    // Do not leave a network request running if the application root unmounts.
    activeAnalysisController.current?.abort();
    activeAnalysisController.current = null;
  }, []);

  const invalidateCurrentReport = () => {
    // A report is only valid for the exact inputs and requirement decisions that produced it.
    setReport(null);
    setTimeline(DEFAULT_TIMELINE);
    setAnalysisError(null);
    setSavedSuccessMessage(null);
  };

  const handleCvTextChange = (nextText: string) => {
    // Any input mutation makes an in-flight analysis stale; stop it before clearing its report.
    activeAnalysisController.current?.abort();
    activeAnalysisController.current = null;
    setIsRunning(false);
    setIsServerWaking(false);
    setCvText(nextText);
    invalidateCurrentReport();
  };

  const handleJobDescriptionTextChange = (nextText: string) => {
    // CV/JD edits must never allow an older stream to repopulate a cleared report.
    activeAnalysisController.current?.abort();
    activeAnalysisController.current = null;
    setIsRunning(false);
    setIsServerWaking(false);
    setJobDescriptionText(nextText);
    invalidateCurrentReport();
  };

  const handleNavigateAnalyze = (loadSample?: boolean) => {
    setIsMenuOpen(false);
    if (loadSample) {
      // Replacing both inputs invalidates any report tied to the previous CV/JD.
      activeAnalysisController.current?.abort();
      activeAnalysisController.current = null;
      setIsRunning(false);
      setIsServerWaking(false);
      invalidateCurrentReport();
      setCvText(SAMPLE_CV_TEXT);
      setJobDescriptionText(SAMPLE_JOB_DESCRIPTION_TEXT);
      setIsSampleLoaded(true);
    }
    setActiveScreen('analyze');
  };

  const handleToneChange = (nextTone: CommunicationTone) => {
    setCommunicationTone(nextTone);
    if (report?.isDeterministicDemo) {
      const updatedDemo = buildDeterministicJudgeDemoReport(nextTone);
      setReport(updatedDemo);
    } else {
      invalidateCurrentReport();
    }
  };

  const handleCancelAnalysis = () => {
    const controller = activeAnalysisController.current;
    if (!controller) return;
    setAnalysisError('Analysis cancelled. You can safely retry.');
    controller.abort();
  };

  const handleRunAnalysis = async (requirementDecisions: Record<string, 'PENDING' | 'ACCEPTED' | 'REJECTED'> = {}) => {
    activeAnalysisController.current?.abort();
    const controller = new AbortController();
    activeAnalysisController.current = controller;
    // Measures this run from before session lookup through receipt of the final streamed report.
    const analysisStartedAt = performance.now();
    let reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
    let receivedTimelineUpdate = false;
    setReport(null);
    setIsRunning(true);
    setIsServerWaking(false);
    setAnalysisError(null);
    setSavedSuccessMessage(null);
    // If the first response takes > 5 seconds (Render free plan waking from sleep),
    // surface a clear "Waking the server, this can take up to 60 s" notice.
    const wakingTimeout = setTimeout(() => {
      setIsServerWaking(true);
    }, 5000);

    try {
      if (!supabaseClient) {
        throw new Error('Sign-in is not configured yet. Please try again later.');
      }
      const { data: sessionData, error: sessionError } = await supabaseClient.auth.getSession();
      if (sessionError || !sessionData.session?.access_token) {
        throw new Error('Please sign in with your email before running an analysis.');
      }
      // Do not show agents as running until authentication succeeds and a real
      // analysis request is about to be sent.
      setTimeline(
        DEFAULT_TIMELINE.map((s, idx) => ({
          ...s,
          status: idx < 2 ? 'running' : 'pending',
          summary: idx < 2 ? 'Starting structured extraction...' : undefined,
          durationMs: undefined,
        }))
      );
      const response = await fetch('/api/analyze/stream', {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sessionData.session.access_token}`,
        },
        body: JSON.stringify({
          cvText,
          jobDescriptionText,
          tone: communicationTone,
          requirementDecisions,
        }),
      });

      clearTimeout(wakingTimeout);
      if (activeAnalysisController.current !== controller) return;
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
      const finalReport = await consumeAnalysisStream(reader, (nextTimeline) => {
        // A superseded stream must never overwrite the active run's timeline.
        if (activeAnalysisController.current === controller) {
          receivedTimelineUpdate = true;
          setTimeline(nextTimeline);
        }
      });
      if (activeAnalysisController.current !== controller) return;
      const clientElapsedMs = Math.round(performance.now() - analysisStartedAt);
      const reportWithClientTiming = { ...finalReport, clientElapsedMs };
      setReport(reportWithClientTiming);
      setTimeline(finalReport.timeline);
    } catch (err) {
      if (activeAnalysisController.current === controller && !controller.signal.aborted) {
        const message = (err as Error).message || 'Network or Gemini execution error occurred.';
        // If the request failed before the server emitted a timeline event,
        // restore pending stages instead of leaving a false RUNNING state.
        if (!receivedTimelineUpdate) setTimeline(DEFAULT_TIMELINE);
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

  const handleSaveToTracker = (company: string, role: string, score: number, status: ApplicationStatus = 'Saved', details?: Pick<TrackedApplication, 'deadline' | 'followUpDate' | 'jobLink' | 'notes'>) => {
    if (!trackerUserId) { setTrackerActionError('Sign in to save applications to your private tracker.'); return false; }
    try {
      const updated = addTrackedApplication({ company, role, score, status, ...details }, createUserScopedTrackerStorage(trackerUserId));
      setTrackedApplications(updated);
      setCorruptedStorageError(null);
      setTrackerActionError(null);
      setSavedSuccessMessage(`Saved "${role}" at ${company} to Tracker`);
      return true;
    } catch (error) {
      setSavedSuccessMessage(null);
      setTrackerActionError(error instanceof Error ? error.message : 'Tracker storage failed. Your changes were not saved.');
      return false;
    }
  };

  const handleUpdateTrackerStatus = (id: string, status: ApplicationStatus) => {
    if (!trackerUserId) { setTrackerActionError('Sign in to manage your private tracker.'); return; }
    try {
      setTrackedApplications(updateTrackedApplicationStatus(id, status, createUserScopedTrackerStorage(trackerUserId)));
      setTrackerActionError(null);
    } catch (error) {
      setTrackerActionError(error instanceof Error ? error.message : 'Tracker storage failed. Your changes were not saved.');
    }
  };

  const handleUpdateTrackerDetails = (
    id: string,
    details: Partial<Pick<TrackedApplication, 'deadline' | 'followUpDate' | 'jobLink' | 'notes'>>
  ) => {
    if (!trackerUserId) { setTrackerActionError('Sign in to manage your private tracker.'); return false; }
    try {
      setTrackedApplications(updateTrackedApplicationDetails(id, details, createUserScopedTrackerStorage(trackerUserId)));
      setTrackerActionError(null);
      return true;
    } catch (error) {
      setTrackerActionError(error instanceof Error ? error.message : 'Tracker storage failed. Your changes were not saved.');
      return false;
    }
  };

  const handleDeleteTrackerApp = (id: string) => {
    if (!trackerUserId) { setTrackerActionError('Sign in to manage your private tracker.'); return; }
    try {
      setTrackedApplications(deleteTrackedApplication(id, createUserScopedTrackerStorage(trackerUserId)));
      setTrackerActionError(null);
    } catch (error) {
      setTrackerActionError(error instanceof Error ? error.message : 'Tracker storage failed. Your changes were not saved.');
    }
  };

  const handleResetCorruptedTracker = () => {
    if (!trackerUserId) { setTrackerActionError('Sign in to manage your private tracker.'); return; }
    try {
      resetCorruptedTrackerStorage(createUserScopedTrackerStorage(trackerUserId));
      setTrackedApplications([]);
      setCorruptedStorageError(null);
      setTrackerActionError(null);
    } catch {
      setTrackerActionError('Tracker storage could not be reset because browser storage is blocked or unavailable.');
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 relative flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:gap-8 sm:px-8 sm:py-4 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs border-b border-slate-200 dark:border-slate-800">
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

        <button type="button" className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300 sm:hidden" aria-label={isMenuOpen ? 'Close navigation menu' : 'Open navigation menu'} aria-expanded={isMenuOpen} aria-controls="primary-navigation" onClick={() => setIsMenuOpen((open) => !open)}>
          {isMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
        </button>
        {/* Compact mobile menu; full navigation remains inline on wider screens. */}
        <nav id="primary-navigation" aria-label="Primary Navigation" onClick={() => setIsMenuOpen(false)} className={`${isMenuOpen ? 'flex' : 'hidden'} absolute left-0 right-0 top-full z-40 flex-col items-stretch gap-1 border-b border-slate-200 bg-white px-4 py-3 text-sm font-medium shadow-lg dark:border-slate-800 dark:bg-slate-900 sm:static sm:flex sm:w-auto sm:flex-row sm:items-center sm:gap-7 sm:border-0 sm:bg-transparent sm:p-0 sm:text-sm sm:shadow-none`}>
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

        <AuthPanel />
        {/* Single accessible theme control; analysis remains available in primary navigation and the home hero. */}
        <button
          type="button"
          onClick={() => setIsDark(!isDark)}
          aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
          title={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
          className="order-2 grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 sm:order-none"
        >
          {isDark ? <Sun className="h-4 w-4" aria-hidden="true" /> : <Moon className="h-4 w-4" aria-hidden="true" />}
        </button>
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
          <HomeView onNavigateAnalyze={handleNavigateAnalyze} />
        )}

        {activeScreen === 'analyze' && (
          <AnalyzeView
            cvText={cvText}
            setCvText={handleCvTextChange}
            jobDescriptionText={jobDescriptionText}
            setJobDescriptionText={handleJobDescriptionTextChange}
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
            onCancelAnalysis={handleCancelAnalysis}
            onLoadJudgeDemoProof={() => {
              // Prevent a live stream from racing with or overwriting the deterministic proof.
              activeAnalysisController.current?.abort();
              activeAnalysisController.current = null;
              setIsRunning(false);
              setIsServerWaking(false);
              setCvText(SAMPLE_CV_TEXT);
              setJobDescriptionText(SAMPLE_JOB_DESCRIPTION_TEXT);
              setIsSampleLoaded(true);
              setAnalysisError(null);
              const demoReport = buildDeterministicJudgeDemoReport(communicationTone);
              setReport(demoReport);
              setTimeline(demoReport.timeline);
            }}
            onRecalculateJudgeDemo={(decisions) => {
              if (!report?.isDeterministicDemo) return;
              const updatedDemo = recalculateDeterministicJudgeDemoReport(report, decisions);
              setReport(updatedDemo);
              setTimeline(updatedDemo.timeline);
            }}
            onSaveToTracker={(company, role, score) => handleSaveToTracker(company, role, score, 'Saved')}
            savedSuccessMessage={savedSuccessMessage}
          />
        )}

        {activeScreen === 'tracker' && (
          <TrackerView
            applications={trackedApplications}
            corruptedStorageError={corruptedStorageError}
            trackerActionError={trackerActionError}
            onAddApplication={(company, role, score, status, details) =>
              handleSaveToTracker(company, role, score, status, details)
            }
            onUpdateStatus={handleUpdateTrackerStatus}
            onUpdateDetails={handleUpdateTrackerDetails}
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

      {/* Quiet Footer with Privacy and Methodology Link */}
      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-6 px-4 sm:px-8 mt-auto">
        <div className="max-w-[1360px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <div>
            Your CV and job-description text are sent to our server and to Gemini to run the analysis. The tracker stores company, role, score, status, deadline and follow-up dates, job links, notes, and created/updated timestamps in your browser. CV and job-description text are not stored in the tracker.
          </div>
          <div className="flex items-center gap-4">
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
