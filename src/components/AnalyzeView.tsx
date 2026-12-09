import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookmarkPlus,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Download,
  FileSpreadsheet,
  FileText,
  FileUp,
  Loader2,
  Play,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  AgentTimelineEvent,
  CommunicationTone,
  FullAnalysisReport,
  VerifiedBullet,
} from '../types/internpilot.ts';
import { SAMPLE_CV_TEXT, SAMPLE_JOB_DESCRIPTION_TEXT, SAMPLE_LABEL } from '../data/sampleData.ts';
import { validateAnalysisInputs } from '../utils/validation.ts';
import { formatReportAsTxt, triggerTxtDownload } from '../utils/exportTxt.ts';
import { buildDeterministicJudgeDemoReport } from '../utils/judgeDemoProof.ts';
import { requirementDecisionKey, type RequirementReviewStatus } from '../utils/jobRequirementLedger.ts';

interface AnalyzeViewProps {
  cvText: string;
  setCvText: (val: string) => void;
  jobDescriptionText: string;
  setJobDescriptionText: (val: string) => void;
  isSampleLoaded: boolean;
  setIsSampleLoaded: (val: boolean) => void;
  communicationTone: CommunicationTone;
  onToneChange: (tone: CommunicationTone) => void;
  timeline: AgentTimelineEvent[];
  isRunning: boolean;
  isServerWaking?: boolean;
  error: string | null;
  report: FullAnalysisReport | null;
  onRunAnalysis: (decisions?: Record<string, RequirementReviewStatus>) => void;
  onCancelAnalysis: () => void;
  onLoadJudgeDemoProof?: () => void;
  onRecalculateJudgeDemo: (decisions: Record<string, RequirementReviewStatus>) => void;
  onSaveToTracker: (company: string, role: string, score: number) => void;
  savedSuccessMessage: string | null;
}

type ResultTab = 'fit_score' | 'tailored_bullets' | 'email_message' | 'checklist';

const TONE_OPTIONS: CommunicationTone[] = ['Professional', 'Technical', 'Friendly'];

export function buildPlainLanguageSummary(report: FullAnalysisReport): {
  headline: string;
  explanationSentence: string;
  verifiedCount: number;
  rewrittenCount: number;
  removedCount: number;
} {
  const finalBullets = report.finalVerification.bullets;
  const pass1Bullets = report.initialVerification.bullets;

  let verifiedCount = 0;
  let rewrittenCount = 0;
  let removedCount = 0;
  const interceptedDetails: string[] = [];

  finalBullets.forEach((b, idx) => {
    const pass1Match = pass1Bullets[idx];
    const wasRewrittenInPass1 = pass1Match?.status === 'REWRITTEN';
    if (b.status === 'REMOVED') {
      removedCount += 1;
    } else if (b.status === 'REWRITTEN' || wasRewrittenInPass1) {
      rewrittenCount += 1;
    } else {
      verifiedCount += 1;
    }

    const combinedUnsupported = [
      ...(pass1Match?.unsupportedClaimsFound || []),
      ...(b.unsupportedClaimsFound || []),
    ];
    for (const item of combinedUnsupported) {
      if (!interceptedDetails.includes(item)) {
        interceptedDetails.push(item);
      }
    }
  });

  const headline = `${verifiedCount} bullets verified, ${rewrittenCount} rewritten, ${removedCount} removed, fit score ${report.fitScore.overallScore}/100`;

  const outreachStatus = report.finalVerification.communication.status;
  const outreachSummary = `Outreach verification: ${outreachStatus.toLowerCase()} after sentence-level checks against CV evidence.`;
  let explanationSentence =
    `All retained CV bullets passed the final evidence checks without requiring a rewrite or removal. ${outreachSummary}`;

  if (rewrittenCount > 0 || removedCount > 0) {
    const conciseReasons = interceptedDetails
      .slice(0, 3)
      .map((r) => r.replace(/^[^:]+:\s*/, ''))
      .join('; ');
    const bulletSummary =
      rewrittenCount > 0 && removedCount > 0
        ? `${rewrittenCount} bullet(s) were rewritten using supported CV evidence and ${removedCount} unsupported bullet(s) were removed (${conciseReasons || 'unsupported claims or metrics'}).`
        : rewrittenCount > 0
        ? `${rewrittenCount} bullet(s) were rewritten using supported CV evidence (${conciseReasons || 'unsupported claims or metrics'}).`
        : `${removedCount} bullet(s) were removed because supporting CV evidence was insufficient (${conciseReasons || 'unverified claim'}).`;
    explanationSentence = `${bulletSummary} ${outreachSummary}`;
  }

  return {
    headline,
    explanationSentence,
    verifiedCount,
    rewrittenCount,
    removedCount,
  };
}

export const AnalyzeView: React.FC<AnalyzeViewProps> = ({
  cvText,
  setCvText,
  jobDescriptionText,
  setJobDescriptionText,
  isSampleLoaded,
  setIsSampleLoaded,
  communicationTone,
  onToneChange,
  timeline,
  isRunning,
  isServerWaking = false,
  error,
  report,
  onRunAnalysis,
  onCancelAnalysis,
  onLoadJudgeDemoProof,
  onRecalculateJudgeDemo,
  onSaveToTracker,
  savedSuccessMessage,
}) => {
  const [activeTab, setActiveTab] = useState<ResultTab>('fit_score');
  const [requirementReviews, setRequirementReviews] = useState<Record<string, RequirementReviewStatus>>({});
  const [hasPendingRequirementChanges, setHasPendingRequirementChanges] = useState(false);

  // The server-returned ledger is authoritative after every completed analysis.
  // This prevents decisions from a previous JD/run lingering in the review controls.
  useEffect(() => {
    const requirements = report?.jobRequirementLedger?.requirements ?? [];
    setRequirementReviews(
      Object.fromEntries(
        requirements.map((item) => [
          requirementDecisionKey(item.text, item.category),
          item.reviewStatus,
        ])
      )
    );
    setHasPendingRequirementChanges(false);
  }, [report?.generatedAt]);
  const [showWhyDifferentDemo, setShowWhyDifferentDemo] = useState<boolean>(false);
  const [expandedEvidenceIds, setExpandedEvidenceIds] = useState<Record<string, boolean>>({
    bullet_1: true,
    v_bullet_1: true,
    rev_bullet_1: true,
    demo_b1: true,
    demo_b2: true,
  });
  const [showPassComparison, setShowPassComparison] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [exportedFeedback, setExportedFeedback] = useState(false);
  const [exportedDocxFeedback, setExportedDocxFeedback] = useState(false);
  const [checkedRecommendations, setCheckedRecommendations] = useState<Record<string, boolean>>({});
  const [localValidationErrors, setLocalValidationErrors] = useState<{
    cv?: string;
    jobDescription?: string;
  }>({});

  // Browser PDF upload states
  const pdfInputRef = useRef<HTMLInputElement | null>(null);
  const pdfParseRequestIdRef = useRef(0);
  useEffect(() => () => { pdfParseRequestIdRef.current += 1; }, []);
  const [isParsingPdf, setIsParsingPdf] = useState(false);
  const [pdfNotice, setPdfNotice] = useState<string | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [uploadedPdfName, setUploadedPdfName] = useState<string | null>(null);

  // Reuse real judge-proof report data for the 30-second "Why this is different" comparison
  const judgeComparisonData = useMemo(() => {
    const demo = buildDeterministicJudgeDemoReport(communicationTone);
    const pass1Intercepted = demo.initialVerification.bullets.find((b) => b.id === 'demo_b2') || demo.initialVerification.bullets[1];
    const pass2Intercepted = demo.finalVerification.bullets.find((b) => b.id === 'demo_b1') || demo.finalVerification.bullets[0];
    return {
      pass1Intercepted,
      pass2Intercepted,
    };
  }, [communicationTone]);

  const plainSummary = useMemo(() => (report ? buildPlainLanguageSummary(report) : null), [report]);

  const handleLoadSample = () => {
    pdfParseRequestIdRef.current += 1;
    setIsParsingPdf(false);
    if (pdfInputRef.current) pdfInputRef.current.value = '';
    setUploadedPdfName(null);
    setCvText(SAMPLE_CV_TEXT);
    setJobDescriptionText(SAMPLE_JOB_DESCRIPTION_TEXT);
    setIsSampleLoaded(true);
    setLocalValidationErrors({});
    setPdfNotice(null);
    setPdfError(null);
    setUploadedPdfName(null);
  };

  const handleClearInputs = () => {
    pdfParseRequestIdRef.current += 1;
    setIsParsingPdf(false);
    if (pdfInputRef.current) pdfInputRef.current.value = '';
    setUploadedPdfName(null);
    setCvText('');
    setJobDescriptionText('');
    setIsSampleLoaded(false);
    setLocalValidationErrors({});
    setPdfNotice(null);
    setPdfError(null);
    setUploadedPdfName(null);
  };

  const handlePdfFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const requestId = ++pdfParseRequestIdRef.current;
    setIsParsingPdf(true);
    setPdfNotice(null);
    setPdfError(null);
    setUploadedPdfName(file.name);

    try {
      // PDF.js and its worker are loaded only when a candidate uploads a PDF.
      const { extractTextFromPdfFile } = await import('../utils/pdfParser.ts');
      const result = await extractTextFromPdfFile(file);
      // A newer upload, manual edit, sample load, clear, or unmount supersedes this parse.
      if (requestId !== pdfParseRequestIdRef.current) return;
      if (result.success) {
        setCvText(result.extractedText);
        setIsSampleLoaded(false);
        setPdfNotice(result.notice || 'PDF text extracted locally in your browser. Please check the extracted text below.');
        setLocalValidationErrors((prev) => ({ ...prev, cv: undefined }));
      } else {
        setPdfError(
          `${result.error || 'No selectable text found in this PDF. It may be a scanned image—please paste your CV text directly.'} Your existing CV text was left unchanged.`
        );
      }
    } catch {
      if (requestId === pdfParseRequestIdRef.current) {
        setPdfError('Could not parse this PDF in the browser. Your existing CV text was left unchanged; please paste your CV text directly if needed.');
      }
    } finally {
      if (requestId === pdfParseRequestIdRef.current) {
        setIsParsingPdf(false);
        if (pdfInputRef.current) {
          pdfInputRef.current.value = '';
        }
      }
    }
  };

  const handleValidateAndRun = () => {
    const check = validateAnalysisInputs(cvText, jobDescriptionText);
    if (!check.valid) {
      setLocalValidationErrors(check.errors);
      return;
    }
    setLocalValidationErrors({});
    onRunAnalysis();
  };

  const handleCopyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev));
      }, 2000);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopiedId(id);
      setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev));
      }, 2000);
    }
  };

  const toggleEvidence = (id: string) => {
    setExpandedEvidenceIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleExportTxt = () => {
    if (!report) return;
    const content = formatReportAsTxt(report);
    const safeCompany = report.jobAnalysis.companyName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    triggerTxtDownload(`internpilot-dossier-${safeCompany || 'report'}.txt`, content);
    setExportedFeedback(true);
    setTimeout(() => setExportedFeedback(false), 2500);
  };

  const handleExportDocx = async () => {
    if (!report) return;
    const safeCompany = report.jobAnalysis.companyName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    // The DOCX generator is loaded only when the user explicitly exports a Word dossier.
    const { triggerDocxDownload } = await import('../utils/exportDocx.ts');
    await triggerDocxDownload(`internpilot-dossier-${safeCompany || 'report'}.docx`, report);
    setExportedDocxFeedback(true);
    setTimeout(() => setExportedDocxFeedback(false), 2500);
  };

  const completedSteps = timeline.filter((t) => t.status === 'completed').length;
  const isCvReady = cvText.trim().length >= 80;
  const isJdReady = jobDescriptionText.trim().length >= 60;

  return (
    <div className="ip-analyze space-y-8 pb-16">
      {/* Header & Privacy Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100">
            Build your application with confidence
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Add your CV and a target role. Get an evidence-backed fit review and application materials.
          </p>
          <details className="mt-2 max-w-2xl text-xs text-slate-500 dark:text-slate-400">
            <summary className="inline-flex cursor-pointer items-center gap-1 font-medium text-blue-700 dark:text-blue-300 hover:underline">
              <ShieldCheck className="h-3.5 w-3.5" /> How your data is handled
            </summary>
            <p className="mt-2 rounded-lg border border-slate-200 bg-slate-50 p-3 leading-5 dark:border-slate-800 dark:bg-slate-950">
              PDFs are parsed in your browser. CV text and the job description are sent to the InternPilot server and configured Google Gemini model for analysis. The app does not save CV/JD text in browser storage. The Tracker separately stores application metadata (company, role, fit score, status and timestamps) in your browser's local storage.
            </p>
          </details>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowWhyDifferentDemo((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg border border-blue-300 dark:border-blue-800 bg-blue-50/80 dark:bg-blue-950/50 hover:bg-blue-100 dark:hover:bg-blue-900/60 text-xs font-medium text-blue-900 dark:text-blue-200 transition-colors whitespace-nowrap shrink-0 min-h-[44px]"
          >
            <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>{showWhyDifferentDemo ? 'Hide example' : 'See a verification example'}</span>
          </button>
          <button
            type="button"
            onClick={handleLoadSample}
            disabled={isRunning}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0 min-h-[44px] disabled:opacity-50"
          >
            <Sparkles className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            <span>Try sample</span>
          </button>
          <button
            type="button"
            onClick={handleClearInputs}
            disabled={isRunning || (!cvText && !jobDescriptionText)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-600 dark:text-slate-400 transition-colors whitespace-nowrap shrink-0 min-h-[44px] disabled:opacity-50"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Clear</span>
          </button>
          {isRunning && (
            <button
              type="button"
              onClick={onCancelAnalysis}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/40 hover:bg-red-100 dark:hover:bg-red-900/60 text-red-700 dark:text-red-300 text-sm font-medium transition-colors whitespace-nowrap shrink-0 min-h-[44px]"
              aria-label="Cancel current analysis"
            >
              <span aria-hidden="true">■</span>
              <span>Cancel Analysis</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleValidateAndRun}
            disabled={isRunning}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 min-h-[44px] disabled:opacity-60"
          >
            {isRunning ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Analyzing...</span>
              </>
            ) : (
              <>
                <Play className="w-4 h-4" />
                <span>Analyze my fit</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Three Clear Steps Progress Bar (Step 1: Add CV -> Step 2: Add Job -> Step 3: Results) */}
      <nav aria-label="Three-Step Analysis Workflow" className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <a
          href="#step-1-cv"
          className={`flex items-center justify-between p-3.5 rounded-xl border text-xs sm:text-sm font-medium transition-colors min-h-[48px] ${
            isCvReady
              ? 'bg-emerald-50/50 dark:bg-emerald-950/25 border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200'
          }`}
        >
          <span className="font-display font-semibold">Step 1: Add CV</span>
          <span className="font-mono text-xs">
            {isCvReady ? 'Ready (PDF or Paste)' : 'Paste or Upload PDF'}
          </span>
        </a>
        <a
          href="#step-2-job"
          className={`flex items-center justify-between p-3.5 rounded-xl border text-xs sm:text-sm font-medium transition-colors min-h-[48px] ${
            isJdReady
              ? 'bg-emerald-50/50 dark:bg-emerald-950/25 border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200'
          }`}
        >
          <span className="font-display font-semibold">Step 2: Add Job</span>
          <span className="font-mono text-xs">
            {isJdReady ? `Ready · ${communicationTone} Tone` : 'Paste JD & Pick Tone'}
          </span>
        </a>
        <a
          href="#step-3-results"
          className={`flex items-center justify-between p-3.5 rounded-xl border text-xs sm:text-sm font-medium transition-colors min-h-[48px] ${
            report
              ? 'bg-blue-50/70 dark:bg-blue-950/40 border-blue-300 dark:border-blue-800 text-blue-900 dark:text-blue-200'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400'
          }`}
        >
          <span className="font-display font-semibold">Step 3: Results</span>
          <span className="font-mono text-xs">
            {report ? `Fit Score ${report.fitScore.overallScore}/100` : isRunning ? 'Running...' : 'Awaiting Run'}
          </span>
        </a>
      </nav>

      {/* 30-Second "Why this is different" Demo Mode (Reuses real judge-proof data) */}
      {showWhyDifferentDemo && (
        <section
          aria-label="30-Second Why This Is Different Comparison"
          className="bg-white dark:bg-slate-900 border-2 border-blue-200 dark:border-blue-900/80 rounded-xl p-5 sm:p-6 space-y-4"
        >
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
            <div className="space-y-1">
              <div className="text-xs font-semibold text-blue-600 dark:text-blue-400 uppercase tracking-wider">
                A quick example · Synthetic demonstration
              </div>
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                See how unsupported claims are caught before export
              </h2>
            </div>
            {onLoadJudgeDemoProof && (
              <button
                type="button"
                onClick={onLoadJudgeDemoProof}
                disabled={isRunning}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0 min-h-[44px]"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>Open Full Judge Proof in Step 3 Results</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs sm:text-sm">
            {/* Normal AI Bullet with Invented Tool & Distorted Metric */}
            <div className="p-4 rounded-xl bg-red-50/60 dark:bg-red-950/25 border border-red-200 dark:border-red-900/70 space-y-2.5">
              <div className="flex items-center justify-between text-xs font-semibold text-red-700 dark:text-red-400">
                <span>1. Typical AI Resume Tool (Unverified Draft)</span>
                <span className="font-mono">Hallucinated Tool + Metric</span>
              </div>
              <p className="text-slate-900 dark:text-slate-100 font-medium leading-relaxed">
                &ldquo;{judgeComparisonData.pass1Intercepted.originalBulletText}&rdquo;
              </p>
              <div className="text-xs text-red-800 dark:text-red-300 space-y-1 pt-1 border-t border-red-200/70 dark:border-red-900/60">
                <div>
                  <strong>What went wrong:</strong> The job description asked for <code>Kubernetes</code>, and the candidate&apos;s CV contained the number <code>420</code> (from <code>420ms</code> query latency)—so a standard AI bullet invented <code>Kubernetes</code> and turned <code>420ms</code> into <code>420% enterprise revenue</code>.
                </div>
              </div>
            </div>

            {/* InternPilot AI Deterministic Verifier Catching It */}
            <div className="p-4 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-900/70 space-y-2.5">
              <div className="flex items-center justify-between text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                <span>2. InternPilot AI Verifier (Status: {judgeComparisonData.pass1Intercepted.status})</span>
                <span className="font-mono">Bound to Exact CV Line</span>
              </div>
              <p className="text-slate-900 dark:text-slate-100 font-medium leading-relaxed">
                &ldquo;{judgeComparisonData.pass1Intercepted.finalBulletText}&rdquo;
              </p>
              <div className="text-xs text-slate-700 dark:text-slate-300 space-y-1 pt-1 border-t border-emerald-200/70 dark:border-emerald-900/60">
                <div>
                  <strong className="text-amber-800 dark:text-amber-300">Caught & Stripped:</strong>{' '}
                  {judgeComparisonData.pass1Intercepted.unsupportedClaimsFound.join('; ')}
                </div>
                <div className="font-mono text-[11px] text-emerald-900 dark:text-emerald-200">
                  <strong>Exact CV Evidence Line:</strong> &ldquo;{judgeComparisonData.pass1Intercepted.supportingCvLines[0]}&rdquo;
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Clearly labeled SAMPLE banner when sample data is loaded */}
      {isSampleLoaded && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-lg bg-blue-50/80 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 text-xs text-blue-900 dark:text-blue-200"
        >
          <div className="flex items-center gap-2 font-medium">
            <FileText className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
            <span>{SAMPLE_LABEL}</span>
          </div>
          <span className="font-mono text-blue-700 dark:text-blue-300">
            Fictional Candidate: Aarav Sharma (IIIT Pune) → Veridian Cloud Systems India
          </span>
        </div>
      )}

      {/* Step 1 & Step 2 Dual Input Forms: CV Text (with Browser PDF Upload) & Job Description Text (with Tone Selector) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* STEP 1: ADD CV */}
        <div
          id="step-1-cv"
          className="ip-input-card bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-[11px] font-mono font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400 block">
                Step 1 · Add CV (Browser PDF or Paste)
              </span>
              <label
                htmlFor="cv-textarea"
                className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100"
              >
                1. Candidate CV / Resume Text{' '}
                {isSampleLoaded && (
                  <span className="text-blue-600 dark:text-blue-400 font-mono text-xs ml-1">[SAMPLE]</span>
                )}
              </label>
            </div>

            <div className="flex items-center gap-2">
              <input
                ref={pdfInputRef}
                type="file"
                accept=".pdf,application/pdf"
                onChange={handlePdfFileChange}
                className="hidden"
                aria-label="Upload CV as PDF (parsed locally in your browser)"
              />
              <button
                type="button"
                onClick={() => pdfInputRef.current?.click()}
                disabled={isRunning || isParsingPdf}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0 min-h-[44px] disabled:opacity-50"
              >
                {isParsingPdf ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600" />
                    <span>Reading PDF...</span>
                  </>
                ) : (
                  <>
                    <FileUp className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    <span>Upload CV PDF</span>
                  </>
                )}
              </button>
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                {cvText.trim().length} chars
              </span>
            </div>
          </div>

          {pdfNotice && (
            <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-900 dark:text-emerald-200">
              <strong className="font-semibold">
                {uploadedPdfName ? `PDF Loaded (${uploadedPdfName}): ` : 'PDF Loaded: '}
              </strong>
              <span>{pdfNotice}</span>
            </div>
          )}

          {pdfError && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2"
            >
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <span>{pdfError}</span>
            </div>
          )}

          <textarea
            id="cv-textarea"
            rows={11}
            value={cvText}
            onChange={(e) => {
              // Manual edits take precedence over any PDF extraction still in flight.
              pdfParseRequestIdRef.current += 1;
              setIsParsingPdf(false);
              setUploadedPdfName(null);
              if (pdfInputRef.current) pdfInputRef.current.value = '';
              setCvText(e.target.value);
              if (isSampleLoaded) setIsSampleLoaded(false);
              if (localValidationErrors.cv) {
                setLocalValidationErrors((prev) => ({ ...prev, cv: undefined }));
              }
            }}
            disabled={isRunning}
            placeholder="Upload a PDF above or paste your complete CV text here (Education, Technical Skills, Projects with metrics, Internships, Certifications)..."
            className="ip-textarea w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-3 text-xs sm:text-sm font-mono text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:opacity-60 leading-relaxed"
          />
          {localValidationErrors.cv && (
            <p className="text-xs text-red-600 dark:text-red-400 flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>{localValidationErrors.cv}</span>
            </p>
          )}
        </div>

        {/* STEP 2: ADD JOB & SELECT TONE */}
        <div
          id="step-2-job"
          className="ip-input-card bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-[11px] font-mono font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400 block">
                Step 2 · Add Job & Outreach Tone
              </span>
              <label
                htmlFor="jd-textarea"
                className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100"
              >
                2. Target Internship Job Description{' '}
                {isSampleLoaded && (
                  <span className="text-blue-600 dark:text-blue-400 font-mono text-xs ml-1">[SAMPLE]</span>
                )}
              </label>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                {jobDescriptionText.trim().length} chars
              </span>
            </div>
          </div>

          {/* Communication Tone Selector (Professional / Technical / Friendly) */}
          <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
            <div className="text-xs">
              <span className="font-semibold text-slate-800 dark:text-slate-200">Outreach Tone: </span>
              <span className="text-slate-500 dark:text-slate-400">
                Changes wording only — every sentence still passes CV verification
              </span>
            </div>
            <div className="flex items-center gap-1" role="group" aria-label="Communication Tone Selector">
              {TONE_OPTIONS.map((toneOption) => (
                <button
                  key={toneOption}
                  type="button"
                  onClick={() => onToneChange(toneOption)}
                  disabled={isRunning}
                  aria-pressed={communicationTone === toneOption}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors min-h-[36px] ${
                    communicationTone === toneOption
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {toneOption}
                </button>
              ))}
            </div>
          </div>

          <textarea
            id="jd-textarea"
            rows={10}
            value={jobDescriptionText}
            onChange={(e) => {
              setJobDescriptionText(e.target.value);
              if (isSampleLoaded) setIsSampleLoaded(false);
              if (localValidationErrors.jobDescription) {
                setLocalValidationErrors((prev) => ({ ...prev, jobDescription: undefined }));
              }
            }}
            disabled={isRunning}
            placeholder="Paste the internship job description here (Company, Role, Required Skills, Preferred Skills, Responsibilities)..."
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-3 text-xs sm:text-sm font-mono text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:opacity-60 leading-relaxed"
          />
          {localValidationErrors.jobDescription && (
            <p className="text-xs text-red-600 dark:text-red-400 flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>{localValidationErrors.jobDescription}</span>
            </p>
          )}
        </div>
      </div>

      {/* Render Free-Plan Cold-Start Waking State (> 5s initial wait) */}
      {isRunning && isServerWaking && (
        <div
          role="status"
          aria-live="polite"
          className="bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 rounded-xl p-4 flex items-center gap-3 text-xs sm:text-sm text-amber-900 dark:text-amber-200"
        >
          <Clock className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 animate-pulse" />
          <div>
            <strong className="font-semibold">Waking the server, this can take up to 60 s</strong>
            <span className="block text-xs text-amber-800 dark:text-amber-300 mt-0.5">
              The Render free-tier instance is spinning up from idle sleep. Your analysis will stream automatically as soon as the server is awake.
            </span>
          </div>
        </div>
      )}

      {/* Error Alert with Retry Option */}
      {error && (
        <div
          role="alert"
          className="bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-red-900 dark:text-red-200">
                Analysis Pipeline Interrupted
              </h3>
              <p className="text-xs text-red-800 dark:text-red-300 leading-relaxed">{error}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleValidateAndRun}
            disabled={isRunning}
            className="px-4 py-2.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-medium whitespace-nowrap shrink-0 min-h-[44px]"
          >
            Retry Analysis
          </button>
        </div>
      )}

      {/* Analysis progress */}
      {(isRunning || report || timeline.some((t) => t.status !== 'pending')) && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Eight-Agent Live Execution Timeline
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Live progress through extraction, scoring and evidence checks
              </p>
            </div>
            <div className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-400">
              {completedSteps} / {timeline.length} stages completed
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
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
        </section>
      )}

      {/* Empty State when no report is active */}
      {!report && !isRunning && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-4">
          <div className="max-w-lg mx-auto space-y-2">
            <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              Your results will appear here
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Add your CV and the job description, then start your analysis. Want to explore first? Load the sample data.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={handleLoadSample}
              disabled={isRunning}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-medium text-slate-900 dark:text-slate-100 transition-colors whitespace-nowrap shrink-0 min-h-[44px] disabled:opacity-50"
            >
              <Sparkles className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>Try sample data</span>
            </button>
            {onLoadJudgeDemoProof && (
              <button
                type="button"
                onClick={onLoadJudgeDemoProof}
                disabled={isRunning}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/60 text-xs font-medium text-blue-900 dark:text-blue-200 transition-colors whitespace-nowrap shrink-0 min-h-[44px]"
              >
                <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>Load 12-Point Judge Adversarial Proof</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* STEP 3: RESULTS DASHBOARD WITH PLAIN-LANGUAGE SUMMARY CARD & FOUR TABS */}
      {report && plainSummary && (
        <section id="step-3-results" className="space-y-6">
          {hasPendingRequirementChanges && (
            <div role="status" aria-live="polite" className="rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 px-4 py-3 text-sm text-amber-900 dark:text-amber-200">
              Requirement decisions changed. Run the analysis again to recalculate the fit score and refresh verified materials. Copying, exports, and tracker saving are disabled until the report is refreshed.
            </div>
          )}
          {/* Plain-Language Summary Card (Priority 2 Item 8) */}
          <div className="bg-blue-50/70 dark:bg-blue-950/35 border border-blue-200 dark:border-blue-900 rounded-xl p-5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-mono font-semibold uppercase tracking-wider text-blue-700 dark:text-blue-300">
                Step 3 · Plain-Language Verification Summary
              </span>
              <span className="text-xs font-mono text-slate-600 dark:text-slate-400">
                Outreach Tone: <strong>{report.communicationTone || communicationTone}</strong>
              </span>
            </div>
            <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100">
              {plainSummary.headline}
            </h2>
            <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
              {plainSummary.explanationSentence}
            </p>
          </div>

          {/* Job Description Evidence Ledger */}
          {report.jobRequirementLedger && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-semibold text-sm text-slate-900 dark:text-slate-100">Job Description Evidence Ledger</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Each proposed skill is checked against the original job-description text. Only accepted, source-verified skills enter the required/preferred skill components; project/experience and education dimensions are scored separately.
                  </p>
                </div>
                <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                  {report.jobRequirementLedger.verifiedCount} source-verified · {report.jobRequirementLedger.unverifiedCount} unverified · {report.jobRequirementLedger.scoringReadyCount} approved for scoring
                </div>
              </div>
              {report.jobRequirementLedger.requirements.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">No skill requirements were extracted for evidence review.</p>
              ) : (
                <div className="space-y-3">
                  {report.jobRequirementLedger.requirements.map((item) => {
                    const reviewKey = requirementDecisionKey(item.text, item.category);
                    const review = requirementReviews[reviewKey] ?? item.reviewStatus ?? 'PENDING';
                    const verified = item.sourceStatus === 'VERIFIED';
                    return (
                      <div key={item.id} className="rounded-lg border border-slate-200 dark:border-slate-700 p-3 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <strong className="text-sm text-slate-900 dark:text-slate-100">{item.text}</strong>
                            <span className="text-[10px] uppercase tracking-wide rounded-full px-2 py-1 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">{item.category}</span>
                          </div>
                          <span className={`text-[10px] font-semibold uppercase ${verified ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}`}>
                            {item.category === 'INFERRED' && verified ? `Exact JD text · inferred category · line ${item.sourceLine}` : verified ? `Source verified · line ${item.sourceLine}` : 'No exact source line'}
                          </span>
                        </div>
                        {item.sourceExcerpt ? (
                          <blockquote className="text-xs text-slate-600 dark:text-slate-300 border-l-2 border-emerald-400 pl-3">“{item.sourceExcerpt}”</blockquote>
                        ) : (
                          <p className="text-xs text-amber-700 dark:text-amber-400">The Job Analyst proposed this skill, but it could not be matched to an exact JD line. It is excluded from source-verified requirements.</p>
                        )}
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[10px] text-slate-500 dark:text-slate-400">Your review: {review}</span>
                          <button type="button" disabled={isRunning || !verified || item.category === 'INFERRED'} onClick={() => { setRequirementReviews((current) => ({ ...current, [reviewKey]: 'ACCEPTED' })); setHasPendingRequirementChanges(true); }} className="text-xs px-3 py-1.5 rounded-md border border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 disabled:opacity-40">Accept</button>
                          <button type="button" disabled={isRunning} onClick={() => { setRequirementReviews((current) => ({ ...current, [reviewKey]: 'REJECTED' })); setHasPendingRequirementChanges(true); }} className="text-xs px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300">Reject</button>
                          <button type="button" disabled={isRunning || review === 'PENDING'} onClick={() => { setRequirementReviews((current) => ({ ...current, [reviewKey]: 'PENDING' })); setHasPendingRequirementChanges(true); }} className="text-xs px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 disabled:opacity-40">Reset</button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 dark:border-slate-800 pt-4">
                <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">Only accepted, source-verified skills affect the required/preferred skill components. Inferred-category items cannot be accepted. Project/experience and education components remain separately scored. {report.isDeterministicDemo ? 'The synthetic Judge Demo recalculates its score locally with the same deterministic scoring function; other agent outputs remain the prepared sample.' : 'Recalculating reruns the full analysis pipeline.'}</p>
                <button type="button" disabled={isRunning || report.jobRequirementLedger.requirements.length === 0} onClick={() => report.isDeterministicDemo ? onRecalculateJudgeDemo(requirementReviews) : onRunAnalysis(requirementReviews)} className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold disabled:opacity-50">{report.isDeterministicDemo ? 'Recalculate sample score' : 'Recalculate using my reviews'}</button>
              </div>
            </div>
          )}

          {/* Action & Export Toolbar */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-2">
                <span>
                  Candidate: <strong className="text-slate-800 dark:text-slate-200">{report.cvExtraction.candidateName}</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Target: <strong className="text-slate-800 dark:text-slate-200">{report.jobAnalysis.roleTitle}</strong> at{' '}
                  <strong className="text-slate-800 dark:text-slate-200">{report.jobAnalysis.companyName}</strong>
                </span>
              </div>
              <div className="text-xs text-emerald-700 dark:text-emerald-400 font-medium flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  Pass 2 Post-Critic Fail-Closed Verification Complete ({report.finalVerification.verifiedClaimsCount} verified items, {report.finalVerification.rewrittenOrRemovedCount} auto-rewritten/removed)
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {savedSuccessMessage ? (
                <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400 px-3 py-2">
                  {savedSuccessMessage}
                </span>
              ) : (
                <button
                  type="button"
                  disabled={hasPendingRequirementChanges}
                  onClick={() =>
                    onSaveToTracker(
                      report.jobAnalysis.companyName,
                      report.jobAnalysis.roleTitle,
                      report.fitScore.overallScore
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0 min-h-[44px]"
                >
                  <BookmarkPlus className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <span>Save to Application Tracker</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleExportDocx}
                disabled={hasPendingRequirementChanges}
                aria-label="Export Verified Dossier as Word DOCX file"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0 min-h-[44px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                {exportedDocxFeedback ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-300" />
                    <span>Exported Verified Dossier (.DOCX)</span>
                  </>
                ) : (
                  <>
                    <FileSpreadsheet className="w-4 h-4" />
                    <span>Export Verified Dossier (.DOCX)</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleExportTxt}
                disabled={hasPendingRequirementChanges}
                aria-label="Export Verified Dossier as plain text file"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-slate-200 text-white dark:text-slate-900 text-xs font-medium transition-colors whitespace-nowrap shrink-0 min-h-[44px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                {exportedFeedback ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-400 dark:text-emerald-600" />
                    <span>Exported Verified Dossier (.TXT)</span>
                  </>
                ) : (
                  <>
                    <Download className="w-4 h-4" />
                    <span>Export Verified Dossier (.TXT)</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* 4 Segmented Result Tabs */}
          <div
            role="tablist"
            aria-label="Analysis Result Tabs"
            className="flex flex-wrap items-center gap-1.5 p-1.5 bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'fit_score'}
              onClick={() => setActiveTab('fit_score')}
              className={`px-4 py-2.5 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 min-h-[44px] ${
                activeTab === 'fit_score'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Fit Score ({report.fitScore.overallScore}/100)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'tailored_bullets'}
              onClick={() => setActiveTab('tailored_bullets')}
              className={`px-4 py-2.5 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 min-h-[44px] ${
                activeTab === 'tailored_bullets'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Tailored Bullets ({report.finalVerification.bullets.filter((b) => b.status !== 'REMOVED').length} Active)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'email_message'}
              onClick={() => setActiveTab('email_message')}
              className={`px-4 py-2.5 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 min-h-[44px] ${
                activeTab === 'email_message'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Email / Message ({report.communicationTone || communicationTone})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'checklist'}
              onClick={() => setActiveTab('checklist')}
              className={`px-4 py-2.5 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 min-h-[44px] ${
                activeTab === 'checklist'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Checklist (5 Recommendations)
            </button>
          </div>

          {/* TAB 1: FIT SCORE */}
          {activeTab === 'fit_score' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Score & Rubric Breakdown */}
                <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
                  <div className="flex items-baseline justify-between border-b border-slate-200 dark:border-slate-800 pb-4">
                    <div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        Deterministic Code-Calculated Rubric
                      </div>
                      <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                        Transparent Rubric Score
                      </h3>
                    </div>
                    <div className="font-display text-4xl font-bold font-mono tabular-nums text-blue-600 dark:text-blue-400">
                      {report.fitScore.overallScore}
                      <span className="text-lg text-slate-400 dark:text-slate-500">/100</span>
                    </div>
                  </div>

                  {/* Weighted Breakdown Bars */}
                  <div className="space-y-3 text-xs">
                    <div>
                      <div className="flex justify-between mb-1 font-medium">
                        <span>Required Skills Alignment</span>
                        <span className="font-mono tabular-nums">
                          {report.fitScore.scoreBreakdown.requiredSkillsScore} / 45 pts
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-blue-600 dark:bg-blue-500"
                          style={{
                            width: `${Math.min(100, (report.fitScore.scoreBreakdown.requiredSkillsScore / 45) * 100)}%`,
                          }}
                        />
                      </div>
                    </div>

                    <div>
                      <div className="flex justify-between mb-1 font-medium">
                        <span>Projects & Practical Experience Depth</span>
                        <span className="font-mono tabular-nums">
                          {report.fitScore.scoreBreakdown.projectsAndExperienceScore} / 25 pts
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-blue-600 dark:bg-blue-500"
                          style={{
                            width: `${Math.min(100, (report.fitScore.scoreBreakdown.projectsAndExperienceScore / 25) * 100)}%`,
                          }}
                        />
                      </div>
                    </div>

                    <div>
                      <div className="flex justify-between mb-1 font-medium">
                        <span>Preferred Skills Alignment</span>
                        <span className="font-mono tabular-nums">
                          {report.fitScore.scoreBreakdown.preferredSkillsScore} / 15 pts
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-blue-600 dark:bg-blue-500"
                          style={{
                            width: `${Math.min(100, (report.fitScore.scoreBreakdown.preferredSkillsScore / 15) * 100)}%`,
                          }}
                        />
                      </div>
                    </div>

                    <div>
                      <div className="flex justify-between mb-1 font-medium">
                        <span>Education & Foundations</span>
                        <span className="font-mono tabular-nums">
                          {report.fitScore.scoreBreakdown.educationAndFoundationsScore} / 15 pts
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-blue-600 dark:bg-blue-500"
                          style={{
                            width: `${Math.min(100, (report.fitScore.scoreBreakdown.educationAndFoundationsScore / 15) * 100)}%`,
                          }}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="rounded-lg border border-blue-200 dark:border-blue-900 bg-blue-50/60 dark:bg-blue-950/20 p-3 space-y-2 text-[11px] text-slate-700 dark:text-slate-300">
                    <div className="font-semibold text-blue-900 dark:text-blue-200">What is allowed to affect this score?</div>
                    {report.jobRequirementLedger ? (
                      <>
                        <p>
                          <strong>{report.jobRequirementLedger.scoringReadyCount}</strong> of{' '}
                          <strong>{report.jobRequirementLedger.requirements.length}</strong> extracted JD requirements are currently eligible for skill scoring
                          (source-verified, explicit required/preferred items that you accepted).
                        </p>
                        <p>
                          Pending, rejected, inferred, and source-unverified requirements are excluded from the required/preferred skill inputs.
                        </p>
                      </>
                    ) : (
                      <p>The requirement-review ledger is not available for this report, so the approved JD-skill input count cannot be displayed.</p>
                    )}
                    <p>
                      The <strong>45 required-skill points</strong> and <strong>15 preferred-skill points</strong> use those reviewed skill inputs.
                      <strong> Projects &amp; practical experience (25 points)</strong> and <strong>education &amp; foundations (15 points)</strong> are evaluated separately from CV evidence; they are not approved through the JD-skill review ledger.
                    </p>
                  </div>

                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed pt-2 border-t border-slate-200 dark:border-slate-800">
                    {report.fitScore.scoreExplanation}
                  </p>

                  {report.fitScore.awardedExplanations && report.fitScore.awardedExplanations.length > 0 && (
                    <div className="space-y-1.5 pt-2 border-t border-slate-200 dark:border-slate-800 text-xs">
                      <div className="font-semibold text-emerald-800 dark:text-emerald-300">
                        Transparent Awarded Points Log:
                      </div>
                      <ul className="list-disc list-inside space-y-1 text-slate-600 dark:text-slate-400 text-[11px]">
                        {report.fitScore.awardedExplanations.map((aw, idx) => (
                          <li key={idx}>{aw}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {report.fitScore.deductionExplanations && report.fitScore.deductionExplanations.length > 0 && (
                    <div className="space-y-1.5 pt-2 border-t border-slate-200 dark:border-slate-800 text-xs">
                      <div className="font-semibold text-slate-800 dark:text-slate-200">
                        Transparent Rubric Deduction Log:
                      </div>
                      <ul className="list-disc list-inside space-y-1 text-slate-600 dark:text-slate-400 text-[11px]">
                        {report.fitScore.deductionExplanations.map((ded, idx) => (
                          <li key={idx}>{ded}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
                    <strong>Methodology Notice:</strong> {report.fitScore.disclaimer}
                  </div>
                </div>

                {/* Strengths & Gaps */}
                <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-6">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-3">
                      <h3 className="font-display text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                        Verified Candidate Strengths ({report.fitScore.strengths.length})
                      </h3>
                      <ul className="space-y-2 text-xs text-slate-700 dark:text-slate-300">
                        {report.fitScore.strengths.map((str, i) => (
                          <li key={i} className="leading-relaxed border-b border-slate-100 dark:border-slate-800/70 pb-2">
                            {str}
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="space-y-3">
                      <h3 className="font-display text-sm font-semibold text-amber-700 dark:text-amber-400">
                        Genuine Requirement Gaps ({report.fitScore.gaps.length})
                      </h3>
                      <ul className="space-y-2 text-xs text-slate-700 dark:text-slate-300">
                        {report.fitScore.gaps.map((gap, i) => (
                          <li key={i} className="leading-relaxed border-b border-slate-100 dark:border-slate-800/70 pb-2">
                            {gap}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  {/* Skill Evidence Matrix */}
                  <div className="space-y-4 pt-4 border-t border-slate-200 dark:border-slate-800">
                    <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Skill-by-Skill Evidence Audit (Keywords vs. Demonstrated Project/Employment Proof)
                    </h3>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                      {/* Matched */}
                      <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2.5">
                        <div className="font-semibold text-emerald-700 dark:text-emerald-400">
                          Matched Skills ({report.fitScore.matchedSkills.length})
                        </div>
                        {report.fitScore.matchedSkills.length === 0 ? (
                          <p className="text-slate-400">None detected</p>
                        ) : (
                          <ul className="space-y-2">
                            {report.fitScore.matchedSkills.map((item, i) => (
                              <li key={i} className="space-y-0.5 border-b border-slate-200/70 dark:border-slate-800 pb-2 last:border-0">
                                <div className="font-semibold text-slate-900 dark:text-slate-100">
                                  {item.skill}
                                  {item.evidenceSource && (
                                    <span className="ml-1.5 font-mono text-[10px] text-emerald-700 dark:text-emerald-400">
                                      [{item.evidenceSource}]
                                    </span>
                                  )}
                                </div>
                                <div className="text-slate-600 dark:text-slate-400 text-[11px]">{item.rationale}</div>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>

                      {/* Partially Matched */}
                      <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2.5">
                        <div className="font-semibold text-amber-700 dark:text-amber-400">
                          Partially Matched ({report.fitScore.partiallyMatchedSkills.length})
                        </div>
                        {report.fitScore.partiallyMatchedSkills.length === 0 ? (
                          <p className="text-slate-400">None detected</p>
                        ) : (
                          <ul className="space-y-2">
                            {report.fitScore.partiallyMatchedSkills.map((item, i) => (
                              <li key={i} className="space-y-0.5 border-b border-slate-200/70 dark:border-slate-800 pb-2 last:border-0">
                                <div className="font-semibold text-slate-900 dark:text-slate-100">
                                  {item.skill}
                                  {item.evidenceSource && (
                                    <span className="ml-1.5 font-mono text-[10px] text-amber-700 dark:text-amber-400">
                                      [{item.evidenceSource}]
                                    </span>
                                  )}
                                </div>
                                <div className="text-slate-600 dark:text-slate-400 text-[11px]">{item.rationale}</div>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>

                      {/* Missing */}
                      <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2.5">
                        <div className="font-semibold text-red-700 dark:text-red-400">
                          Missing Skills ({report.fitScore.missingSkills.length})
                        </div>
                        {report.fitScore.missingSkills.length === 0 ? (
                          <p className="text-slate-400">None detected</p>
                        ) : (
                          <ul className="space-y-2">
                            {report.fitScore.missingSkills.map((item, i) => (
                              <li key={i} className="space-y-0.5 border-b border-slate-200/70 dark:border-slate-800 pb-2 last:border-0">
                                <div className="font-semibold text-slate-900 dark:text-slate-100">{item.skill}</div>
                                <div className="text-slate-600 dark:text-slate-400 text-[11px]">{item.rationale}</div>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: TAILORED BULLETS (With VERIFIED badges, Claim-Level Breakdown, Expandable Evidence, Critic Scores, Copy) */}
          {activeTab === 'tailored_bullets' && (
            <div className="space-y-6">
              {/* Critic Before/After Impact Banner */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
                  <div>
                    <div className="text-xs text-blue-600 dark:text-blue-400 font-medium">
                      Agent H (Critic) + Agent G (Pass 2 Post-Critic Fail-Closed Re-Verification)
                    </div>
                    <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                      Claim-Level Verified CV Bullets & Critic Quality Audit
                    </h3>
                  </div>

                  <div className="flex flex-wrap items-center gap-6 font-mono text-xs tabular-nums">
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 block">Critic Relevance</span>
                      <span className="text-base font-bold text-slate-900 dark:text-slate-100">
                        {report.criticEvaluation.relevanceScoreBefore} →{' '}
                        <span className="text-emerald-600 dark:text-emerald-400">
                          {report.criticEvaluation.relevanceScoreAfter}/100
                        </span>
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 block">Critic Clarity</span>
                      <span className="text-base font-bold text-slate-900 dark:text-slate-100">
                        {report.criticEvaluation.clarityScoreBefore} →{' '}
                        <span className="text-emerald-600 dark:text-emerald-400">
                          {report.criticEvaluation.clarityScoreAfter}/100
                        </span>
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyText(
                          'all_bullets',
                          report.finalVerification.bullets
                            .filter((b) => b.status !== 'REMOVED')
                            .map((b) => `• ${b.finalBulletText}`)
                            .join('\n')
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-sans font-medium transition-colors whitespace-nowrap shrink-0 min-h-[38px]"
                    >
                      {copiedId === 'all_bullets' ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Copied All Bullets</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy All Verified Bullets</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div>
                    <span className="font-semibold text-slate-800 dark:text-slate-200 block mb-1">
                      Weaknesses Identified by Critic (Before Revision):
                    </span>
                    <ul className="list-disc list-inside space-y-1 text-slate-600 dark:text-slate-400">
                      {report.criticEvaluation.weaknessesIdentified.map((w, i) => (
                        <li key={i}>{w}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <span className="font-semibold text-slate-800 dark:text-slate-200 block mb-1">
                      Single-Pass Revision & Pass 2 Re-Verification Summary:
                    </span>
                    <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                      {report.criticEvaluation.revisionSummary}
                    </p>
                    <button
                      type="button"
                      onClick={() => setShowPassComparison(!showPassComparison)}
                      className="mt-2 text-blue-600 dark:text-blue-400 hover:underline font-medium"
                    >
                      {showPassComparison
                        ? 'Hide Pass 1 (Pre-Critic) vs. Pass 2 (Post-Critic) Comparison'
                        : 'Compare Pass 1 (Pre-Critic) vs. Pass 2 (Post-Critic) Verification →'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Final Verified Bullets List */}
              <div className="space-y-4">
                {report.finalVerification.bullets.map((bullet: VerifiedBullet, idx: number) => {
                  const isExpanded = Boolean(expandedEvidenceIds[bullet.id]);
                  const pass1Match = report.initialVerification.bullets[idx];

                  return (
                    <div
                      key={bullet.id}
                      className="ip-input-card bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                            0{idx + 1}
                          </span>
                          {bullet.status === 'VERIFIED' && (
                            <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>VERIFIED AGAINST CV (PASS 2)</span>
                            </span>
                          )}
                          {bullet.status === 'REWRITTEN' && (
                            <span className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-400">
                              <ShieldCheck className="w-3.5 h-3.5" />
                              <span>REWRITTEN TO SUPPORTED CV FACTS (UNSUPPORTED DETAILS REMOVED)</span>
                            </span>
                          )}
                          {bullet.status === 'REMOVED' && (
                            <span className="inline-flex items-center gap-1 font-semibold text-red-700 dark:text-red-400">
                              <AlertTriangle className="w-3.5 h-3.5" />
                              <span>UNSUPPORTED CLAIM REMOVED</span>
                            </span>
                          )}
                          <span aria-hidden="true" className="text-slate-400">·</span>
                          <span className="text-slate-600 dark:text-slate-400">
                            Target Requirement: <strong className="text-slate-800 dark:text-slate-200">{bullet.targetRequirement}</strong>
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          {bullet.status !== 'REMOVED' && (
                            <button
                              type="button"
                              disabled={hasPendingRequirementChanges}
                              onClick={() => handleCopyText(bullet.id, bullet.finalBulletText)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300 transition-colors whitespace-nowrap shrink-0"
                            >
                              {copiedId === bullet.id ? (
                                <>
                                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                                  <span>Copied</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3.5 h-3.5" />
                                  <span>Copy Bullet</span>
                                </>
                              )}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => toggleEvidence(bullet.id)}
                            aria-expanded={isExpanded}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-blue-600 dark:text-blue-400 transition-colors whitespace-nowrap shrink-0"
                          >
                            <span>{isExpanded ? 'Hide CV Evidence' : 'Inspect CV Evidence'}</span>
                            {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      </div>

                      {bullet.status === 'REMOVED' ? (
                        <div className="text-sm text-red-700 dark:text-red-400 line-through">
                          {bullet.originalBulletText}
                        </div>
                      ) : (
                        <p className="text-sm sm:text-base font-medium text-slate-900 dark:text-slate-100 leading-relaxed">
                          • {bullet.finalBulletText}
                        </p>
                      )}

                      {/* Expandable Verbatim CV Evidence & 5-Part Atomic Claim Inspection Drawer */}
                      {isExpanded && (
                        <div className="mt-3 p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-semibold text-slate-800 dark:text-slate-200">
                              1. Exact Supporting Evidence Line(s) from Original CV:
                            </span>
                            {bullet.verificationMethod && (
                              <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                                Method: {bullet.verificationMethod}
                              </span>
                            )}
                          </div>
                          {bullet.supportingCvLines.length > 0 ? (
                            <ul className="space-y-1.5 font-mono text-slate-700 dark:text-slate-300">
                              {bullet.supportingCvLines.map((line, lIdx) => (
                                <li
                                  key={lIdx}
                                  className="p-2 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
                                >
                                  &quot;{line}&quot;
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <p className="text-red-600 dark:text-red-400">
                              No verbatim supporting line found in original CV.
                            </p>
                          )}

                          {/* 2. Generated Bullet Before Final Verification */}
                          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1">
                            <div className="font-semibold text-slate-800 dark:text-slate-200">
                              2. Generated / Submitted Bullet Under Audit:
                            </div>
                            <div className="p-2 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300">
                              {bullet.originalBulletText}
                            </div>
                          </div>

                          {/* 3. Atomic Claim-Level Decomposition Breakdown */}
                          {bullet.claimBreakdown && bullet.claimBreakdown.length > 0 && (
                            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
                              <div className="font-semibold text-slate-800 dark:text-slate-200">
                                3. Individual Atomic Claim Verification ({bullet.claimBreakdown.length} clause{bullet.claimBreakdown.length === 1 ? '' : 's'}):
                              </div>
                              <ul className="space-y-1.5">
                                {bullet.claimBreakdown.map((cb, cIdx) => (
                                  <li
                                    key={cIdx}
                                    className="p-2.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col gap-1"
                                  >
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <span className="font-mono text-[11px] text-slate-500">
                                        {cb.claimId || `claim_${cIdx + 1}`} [{cb.category || 'CLAIM'}]
                                        {cb.entityGroup ? ` · Entity: ${cb.entityGroup}` : ''}
                                        {cb.sourceCvLineIds && cb.sourceCvLineIds.length > 0
                                          ? ` · Line IDs: ${cb.sourceCvLineIds.join(', ')}`
                                          : ''}
                                      </span>
                                      <span
                                        className={`font-mono font-semibold text-[11px] ${
                                          cb.verificationStatus === 'VERIFIED'
                                            ? 'text-emerald-700 dark:text-emerald-400'
                                            : 'text-amber-700 dark:text-amber-400'
                                        }`}
                                      >
                                        {cb.verificationStatus}
                                      </span>
                                    </div>
                                    <div className="text-slate-800 dark:text-slate-200 font-medium">
                                      {cb.atomicClaimText || cb.claimText}
                                    </div>
                                    {cb.exactSourceSpan ? (
                                      <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                                        Matched CV Span: &quot;{cb.exactSourceSpan}&quot;
                                      </div>
                                    ) : (
                                      <div className="text-[11px] text-amber-700 dark:text-amber-400">
                                        No exact CV source span matched for this claim.
                                      </div>
                                    )}
                                    {cb.exactSupportingCvLines && cb.exactSupportingCvLines.length > 0 ? (
                                      <div className="space-y-1">
                                        <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">Claim-specific CV evidence:</div>
                                        <ul className="space-y-1">
                                          {cb.exactSupportingCvLines.map((sourceLine, sourceIdx) => (
                                            <li key={sourceIdx} className="rounded border border-emerald-200 dark:border-emerald-900 bg-emerald-50/50 dark:bg-emerald-950/20 p-2 font-mono text-[11px] text-slate-700 dark:text-slate-300">
                                              &quot;{sourceLine}&quot;
                                            </li>
                                          ))}
                                        </ul>
                                      </div>
                                    ) : (
                                      <div className="text-[11px] text-amber-700 dark:text-amber-400">
                                        No supporting CV lines retained for this claim.
                                      </div>
                                    )}
                                    {cb.unsupportedPortions && cb.unsupportedPortions.length > 0 && (
                                      <div className="rounded border border-amber-200 dark:border-amber-900 bg-amber-50/60 dark:bg-amber-950/20 p-2 space-y-1">
                                        <div className="font-semibold text-amber-800 dark:text-amber-300">Unsupported portions / reasons:</div>
                                        <ul className="list-disc list-inside text-amber-800 dark:text-amber-300">
                                          {cb.unsupportedPortions.map((portion, portionIdx) => <li key={portionIdx}>{portion}</li>)}
                                        </ul>
                                      </div>
                                    )}
                                    {cb.finalAcceptedText !== undefined && (
                                      <div className="text-[11px] text-slate-600 dark:text-slate-400">
                                        Accepted claim text: <span className="font-medium text-slate-800 dark:text-slate-200">{cb.finalAcceptedText || 'No portion retained'}</span>
                                      </div>
                                    )}
                                    {cb.extractedFactualTerms && cb.extractedFactualTerms.length > 0 && (
                                      <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                                        Extracted Factual Terms: {cb.extractedFactualTerms.join(', ')}
                                      </div>
                                    )}
                                    {cb.numericMentions && cb.numericMentions.length > 0 && (
                                      <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                                        Bound Numeric Mentions:{' '}
                                        {cb.numericMentions
                                          .map(
                                            (m) =>
                                              `${m.rawToken} (${m.unitCategory}${
                                                m.contextualSubjects.length > 0
                                                  ? ` -> ${m.contextualSubjects.join('/')}`
                                                  : ''
                                              })`
                                          )
                                          .join('; ')}
                                      </div>
                                    )}
                                    {(cb.reasonForRejection || cb.verificationReason) && (
                                      <div
                                        className={`text-[11px] ${
                                          cb.verificationStatus === 'VERIFIED'
                                            ? 'text-emerald-700 dark:text-emerald-400'
                                            : 'text-red-600 dark:text-red-400'
                                        }`}
                                      >
                                        Audit Reason: {cb.reasonForRejection || cb.verificationReason}
                                      </div>
                                    )}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}

                          {/* 4. Unsupported Details Removed */}
                          <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
                            <span className="font-semibold text-slate-800 dark:text-slate-200">
                              4. Unsupported Details Removed:{' '}
                            </span>
                            {bullet.unsupportedClaimsFound.length > 0 ? (
                              <span className="text-amber-800 dark:text-amber-300 font-medium">
                                {bullet.unsupportedClaimsFound.join('; ')}
                              </span>
                            ) : (
                              <span className="text-emerald-700 dark:text-emerald-400">
                                None (0 unsupported facts detected)
                              </span>
                            )}
                          </div>

                          {/* 5. Final Approved Version */}
                          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1">
                            <div className="font-semibold text-slate-800 dark:text-slate-200">
                              5. Final Approved Version:
                            </div>
                            <div className="p-2 rounded bg-emerald-50/50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-slate-900 dark:text-slate-100 font-medium">
                              {bullet.finalBulletText || '(Removed — no valid supporting CV evidence)'}
                            </div>
                          </div>

                          <div className="text-slate-500 dark:text-slate-400">
                            <strong>Verifier Audit Note:</strong> {bullet.verificationNote}
                          </div>

                          {showPassComparison && pass1Match && (
                            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 space-y-1">
                              <div>
                                <strong>Pass 1 (Pre-Critic Verified Draft [{pass1Match.status}]):</strong> {pass1Match.finalBulletText}
                              </div>
                              <div>
                                <strong>Pass 2 (Post-Critic Final Verified [{bullet.status}]):</strong> {bullet.finalBulletText}
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 3: EMAIL / LINKEDIN MESSAGE */}
          {activeTab === 'email_message' && (
            <div className="space-y-4">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs sm:text-sm">
                  <span className="font-semibold text-slate-900 dark:text-slate-100">Communication Tone: </span>
                  <span className="text-slate-600 dark:text-slate-400">
                    Choose <strong>Professional</strong>, <strong>Technical</strong>, or <strong>Friendly</strong>. Wording adapts while every factual sentence must still pass the deterministic CV verifier.
                  </span>
                </div>
                <div className="flex items-center gap-1.5" role="group" aria-label="Outreach Tab Tone Selector">
                  {TONE_OPTIONS.map((toneOption) => (
                    <button
                      key={toneOption}
                      type="button"
                      onClick={() => onToneChange(toneOption)}
                      disabled={isRunning}
                      aria-pressed={communicationTone === toneOption}
                      className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors min-h-[40px] ${
                        communicationTone === toneOption
                          ? 'bg-blue-600 text-white shadow-xs'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                      }`}
                    >
                      {toneOption}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Personalized Application Email */}
              <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-4">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-400 font-semibold">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>
                        {report.finalVerification.communication.status === 'VERIFIED'
                          ? 'SENTENCE-LEVEL VERIFIED APPLICATION EMAIL (PASS 2)'
                          : 'AUTO-SANITIZED & REWRITTEN APPLICATION EMAIL (PASS 2)'}
                      </span>
                    </div>
                    <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                      Personalized Internship Application Email ({report.communicationTone || communicationTone} Tone)
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      handleCopyText(
                        'email_copy',
                        `Subject: ${report.finalVerification.communication.emailSubject}\n\n${report.finalVerification.communication.finalEmailBody}`
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0 min-h-[44px]"
                  >
                    {copiedId === 'email_copy' ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Copied Email</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy Email</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="space-y-3 text-sm">
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                    <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 block">
                      Subject Line
                    </span>
                    <span className="font-medium text-slate-900 dark:text-slate-100">
                      {report.finalVerification.communication.emailSubject}
                    </span>
                  </div>

                  <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 whitespace-pre-line text-slate-800 dark:text-slate-200 leading-relaxed">
                    {report.finalVerification.communication.finalEmailBody}
                  </div>
                </div>

                {/* Sentence-Level Audit Log for Email */}
                {report.finalVerification.communication.emailSentenceAudits && (
                  <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2 text-xs">
                    <div className="font-semibold text-slate-800 dark:text-slate-200">
                      Sentence-by-Sentence Email Verification Log ({report.finalVerification.communication.emailSentenceAudits.length} sentences):
                    </div>
                    <div className="space-y-1.5">
                      {report.finalVerification.communication.emailSentenceAudits.map((sa, idx) => (
                        <div
                          key={idx}
                          className="p-2.5 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                            <span>Sentence {idx + 1}</span>
                            <span
                              className={
                                sa.status === 'VERIFIED'
                                  ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                                  : sa.status === 'NON_FACTUAL'
                                  ? 'text-slate-500'
                                  : 'text-amber-700 dark:text-amber-400 font-semibold'
                              }
                            >
                              {sa.status}
                            </span>
                          </div>
                          <div className="text-slate-700 dark:text-slate-300">{sa.finalSentenceText || sa.sentenceText}</div>
                          {sa.reasonForRejection && (
                            <div className="text-red-600 dark:text-red-400 text-[11px]">
                              Sanitized: {sa.reasonForRejection}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* LinkedIn Message & Supporting Evidence */}
              <div className="lg:col-span-5 space-y-6">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
                  <div className="flex items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
                    <div>
                      <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                        SENTENCE-VERIFIED LINKEDIN NOTE
                      </div>
                      <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                        Concise Recruiter / Engineering Outreach
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyText(
                          'linkedin_copy',
                          report.finalVerification.communication.finalLinkedinMessage
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0 min-h-[36px]"
                    >
                      {copiedId === 'linkedin_copy' ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy Note</span>
                        </>
                      )}
                    </button>
                  </div>

                  <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-line">
                    {report.finalVerification.communication.finalLinkedinMessage}
                  </div>

                  {/* Sentence-Level Audit Log for LinkedIn Message */}
                  {report.finalVerification.communication.linkedinSentenceAudits && (
                    <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2 text-xs">
                      <div className="font-semibold text-slate-800 dark:text-slate-200">
                        Sentence-by-Sentence LinkedIn Verification Log ({report.finalVerification.communication.linkedinSentenceAudits.length} sentences):
                      </div>
                      <div className="space-y-1.5">
                        {report.finalVerification.communication.linkedinSentenceAudits.map((sa, idx) => (
                          <div
                            key={idx}
                            className="p-2.5 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                              <span>Sentence {idx + 1}</span>
                              <span
                                className={
                                  sa.status === 'VERIFIED'
                                    ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                                    : sa.status === 'NON_FACTUAL'
                                    ? 'text-slate-500'
                                    : 'text-amber-700 dark:text-amber-400 font-semibold'
                                }
                              >
                                {sa.status}
                              </span>
                            </div>
                            <div className="text-slate-700 dark:text-slate-300">{sa.finalSentenceText || sa.sentenceText}</div>
                            {sa.reasonForRejection && (
                              <div className="text-red-600 dark:text-red-400 text-[11px]">
                                Sanitized: {sa.reasonForRejection}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Verbatim CV Evidence for Outreach */}
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3 text-xs">
                  <h4 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Outreach Verification Audit
                  </h4>
                  <p className="text-slate-600 dark:text-slate-400">
                    {report.finalVerification.communication.verificationNote}
                  </p>
                  {report.finalVerification.communication.unsupportedClaimsRemoved.length > 0 && (
                    <div className="p-2.5 rounded bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-amber-800 dark:text-amber-300">
                      <strong>Unsupported Outreach Claims Stripped:</strong>{' '}
                      {report.finalVerification.communication.unsupportedClaimsRemoved.join('; ')}
                    </div>
                  )}
                  <div className="space-y-1.5 pt-2">
                    <div className="font-semibold text-slate-700 dark:text-slate-300">
                      Supporting Verbatim CV Lines:
                    </div>
                    {report.finalVerification.communication.supportingCvLines.map((line, i) => (
                      <div
                        key={i}
                        className="p-2 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono text-slate-700 dark:text-slate-300"
                      >
                        &quot;{line}&quot;
                      </div>
                    ))}
                  </div>
                </div>
              </div>
              </div>
            </div>
          )}

          {/* TAB 4: CHECKLIST (EXACTLY 5 IMPROVEMENT RECOMMENDATIONS) */}
          {activeTab === 'checklist' && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
                <div>
                  <div className="text-xs text-blue-600 dark:text-blue-400 font-medium">
                    Agent F (Improvement Advisor) · Gap-Grounded Action Plan
                  </div>
                  <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                    Five Concrete Improvement Recommendations
                  </h3>
                </div>
                <div className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                  {Object.values(checkedRecommendations).filter(Boolean).length} / {report.improvements.length} completed
                </div>
              </div>

              <div className="space-y-4">
                {report.improvements.map((rec, idx) => {
                  const isChecked = Boolean(checkedRecommendations[rec.id]);
                  return (
                    <div
                      key={rec.id}
                      onClick={() =>
                        setCheckedRecommendations((prev) => ({
                          ...prev,
                          [rec.id]: !prev[rec.id],
                        }))
                      }
                      role="checkbox"
                      aria-checked={isChecked}
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setCheckedRecommendations((prev) => ({
                            ...prev,
                            [rec.id]: !prev[rec.id],
                          }));
                        }
                      }}
                      className={`p-5 rounded-xl border transition-colors cursor-pointer ${
                        isChecked
                          ? 'bg-emerald-50/40 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-900'
                          : 'bg-slate-50/60 dark:bg-slate-950/60 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-start gap-3.5">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => {}}
                          className="mt-1 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                        />
                        <div className="space-y-2 flex-1">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="font-mono font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                              RECOMMENDATION 0{idx + 1} · PRIORITY: {rec.priority}
                            </span>
                            <span className="text-slate-600 dark:text-slate-400">
                              Addresses Gap: <strong className="text-slate-900 dark:text-slate-100">{rec.gapAddressed}</strong>
                            </span>
                          </div>
                          <h4
                            className={`font-display text-base font-semibold ${
                              isChecked
                                ? 'line-through text-slate-500 dark:text-slate-500'
                                : 'text-slate-900 dark:text-slate-100'
                            }`}
                          >
                            {rec.recommendation}
                          </h4>
                          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                            <strong className="text-slate-800 dark:text-slate-200">Concrete Action:</strong>{' '}
                            {rec.concreteAction}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
};
