import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookmarkPlus,
  Check,
  CheckCircle2,
  Clock,
  ChevronDown,
  ChevronUp,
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
import { requirementDecisionKey, type RequirementReviewStatus } from '../utils/jobRequirementLedger.ts';
import type { EligibilityAssessmentState } from '../utils/eligibilityTriage.ts';
import { InputPanel, ResultsSummary, BulletsPanel, EmailPanel, AgentTimelinePanel } from './AnalysisPanels.tsx';
import { buildPlainLanguageSummary } from '../utils/plainLanguageSummary.ts';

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
  const [eligibilityReviews, setEligibilityReviews] = useState<Record<string, EligibilityAssessmentState>>({});
  const [hasPendingRequirementChanges, setHasPendingRequirementChanges] = useState(false);
  const [pendingAnalysisDecisions, setPendingAnalysisDecisions] = useState<Record<string, RequirementReviewStatus> | null>(null);
  const consentDialogRef = useRef<HTMLElement | null>(null);
  const consentTriggerRef = useRef<HTMLElement | null>(null);
  const isAuthenticationError = Boolean(error && /please sign in|sign-in is not configured|session is invalid|authentication is required/i.test(error));

  // Require a fresh, explicit confirmation before each real CV/JD transfer.
  const requestAnalysis = (decisions?: Record<string, RequirementReviewStatus>) => {
    consentTriggerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setPendingAnalysisDecisions(decisions ?? {});
  };

  // Keep keyboard users inside the consent dialog and restore focus when it closes.
  const isConsentOpen = pendingAnalysisDecisions !== null;
  useEffect(() => {
    if (!isConsentOpen) return;
    const dialog = consentDialogRef.current;
    const getFocusable = () => dialog
      ? Array.from(dialog.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )).filter((element) => element.getAttribute('aria-hidden') !== 'true')
      : [];
    const focusable = getFocusable();
    (focusable[0] ?? dialog)?.focus();

    const handleDialogKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setPendingAnalysisDecisions(null);
        return;
      }
      if (event.key !== 'Tab') return;
      const items = getFocusable();
      if (items.length === 0) {
        event.preventDefault();
        dialog?.focus();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && (document.activeElement === first || !dialog?.contains(document.activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !dialog?.contains(document.activeElement))) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleDialogKeyDown);
    return () => {
      document.removeEventListener('keydown', handleDialogKeyDown);
      consentTriggerRef.current?.focus();
      consentTriggerRef.current = null;
    };
  }, [isConsentOpen]);

  const confirmAnalysisTransfer = () => {
    if (pendingAnalysisDecisions === null) return;
    const decisions = pendingAnalysisDecisions;
    setPendingAnalysisDecisions(null);
    onRunAnalysis(Object.keys(decisions).length > 0 ? decisions : undefined);
  };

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

  // Eligibility review is separate from the skill-scoring review and never changes the fit score.
  useEffect(() => {
    setEligibilityReviews(
      Object.fromEntries(
        (report?.eligibilityTriage?.criteria ?? []).map((item) => [item.id, item.state])
      )
    );
  }, [report?.generatedAt]);

  const getReportWithEligibilityReviews = (source: FullAnalysisReport): FullAnalysisReport => {
    if (!source.eligibilityTriage) return source;
    return {
      ...source,
      eligibilityTriage: {
        ...source.eligibilityTriage,
        criteria: source.eligibilityTriage.criteria.map((item) => ({
          ...item,
          state: eligibilityReviews[item.id] ?? item.state,
        })),
      },
    };
  };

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
    requestAnalysis();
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

  const handleDownloadText = (filename: string, content: string) => {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  };

  const handleExportTxt = () => {
    if (!report) return;
    const content = formatReportAsTxt(getReportWithEligibilityReviews(report));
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
    await triggerDocxDownload(`internpilot-dossier-${safeCompany || 'report'}.docx`, getReportWithEligibilityReviews(report));
    setExportedDocxFeedback(true);
    setTimeout(() => setExportedDocxFeedback(false), 2500);
  };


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
              PDFs are parsed in your browser. CV text and the job description are sent to the InternPilot server and configured Google Gemini model for analysis. The app does not save CV/JD text in browser storage. The Tracker separately stores application metadata (company, role, fit score, status, optional deadline, follow-up date, job link and notes) in your browser's local storage.
            </p>
          </details>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onLoadJudgeDemoProof || handleLoadSample}
            disabled={isRunning}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0 min-h-[44px] disabled:opacity-50"
          >
            <Sparkles className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            <span>Try with a sample CV</span>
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

      {pendingAnalysisDecisions !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4" role="presentation">
          <section
            ref={consentDialogRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-labelledby="data-transfer-consent-title"
            className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-slate-900"
          >
            <div className="flex items-start gap-3">
              <ShieldAlert className="mt-0.5 h-6 w-6 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              <div>
                <h2 id="data-transfer-consent-title" className="text-lg font-semibold text-slate-900 dark:text-slate-100">Before you send your data</h2>
                <p className="mt-2 text-sm leading-6 text-slate-700 dark:text-slate-300">
                  Your CV and job-description text will be sent to the InternPilot server and configured Google Gemini model to generate this analysis. The analysis input fields are held in app memory and are not automatically saved to the Tracker or browser storage. Tracker entries can contain application details and optional notes that you choose to save. Hosting and AI providers may apply their own retention policies; InternPilot cannot guarantee provider-side deletion.
                </p>
                <p className="mt-2 text-sm leading-6 text-slate-700 dark:text-slate-300">
                  Continue only if you have the right to share these documents with these services. You can cancel without sending them.
                </p>
              </div>
            </div>
            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button type="button" onClick={() => setPendingAnalysisDecisions(null)} className="min-h-[44px] rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">Cancel</button>
              <button type="button" onClick={confirmAnalysisTransfer} className="min-h-[44px] rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700">Continue and send for analysis</button>
            </div>
          </section>
        </div>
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
        </div>
      )}

      {/* Step 1 & Step 2 Dual Input Forms: CV Text (with Browser PDF Upload) & Job Description Text (with Tone Selector) */}
      <InputPanel><div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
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
      </div></InputPanel>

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
                {isAuthenticationError ? 'Sign in to run your analysis' : 'Analysis Pipeline Interrupted'}
              </h3>
              <p className="text-xs text-red-800 dark:text-red-300 leading-relaxed">
                {isAuthenticationError
                  ? 'Use the email sign-in control at the top of the page, then return here and retry. Your CV and job description remain in this session.'
                  : error}
              </p>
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

      {/* Keep live progress visible before results; completed-run details live in the audit disclosure below. */}
      {!report && (isRunning || timeline.some((t) => t.status !== 'pending')) && (
        <AgentTimelinePanel timeline={timeline} isRunning={isRunning} />
      )}

      {/* Empty State when no report is active */}
      {!report && !isRunning && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-4">
          <div className="max-w-lg mx-auto space-y-2">
            <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              Your results will appear here
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Add your CV and job post, then start your analysis. Or use “Try with a sample CV” above to inspect a prepared example.
            </p>
          </div>

        </div>
      )}

      {/* STEP 3: RESULTS DASHBOARD WITH PLAIN-LANGUAGE SUMMARY CARD & FOUR TABS */}
      {report && plainSummary && (
        <section id="step-3-results" className="space-y-6">
          {report.isDeterministicDemo && (
            <div role="status" aria-live="polite" className="rounded-xl border border-blue-300 bg-blue-50 px-4 py-3 text-sm text-blue-900 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-200">
              <strong className="font-semibold">Sample result:</strong> a pre-written example, not generated from your CV.
            </div>
          )}
          {!report.isDeterministicDemo && typeof report.totalDurationMs === 'number' && (
            <div role="status" aria-live="polite" className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm dark:border-slate-800 dark:bg-slate-900">
              <span className="font-medium text-slate-700 dark:text-slate-300">Complete analysis time</span>
              <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                {(report.totalDurationMs / 1000).toFixed(1)}s
              </span>
            </div>
          )}
          <ResultsSummary report={report} />
          <details className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <summary className="cursor-pointer text-sm font-semibold text-slate-900 dark:text-slate-100">How this was checked</summary>
            <div className="mt-4"><AgentTimelinePanel timeline={timeline} isRunning={isRunning} /></div>
          </details>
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

          {/* Separate internship eligibility triage — never affects the fit score */}
          {report.eligibilityTriage && (
            <div className="rounded-xl border border-indigo-200 bg-white p-5 dark:border-indigo-900 dark:bg-slate-900 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-semibold text-sm text-slate-900 dark:text-slate-100">Internship Eligibility Triage</h3>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Separate from the 0–100 fit score. Review each original job-post line and the exact CV evidence, if found.</p>
                </div>
                <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                  {report.eligibilityTriage.hardGateCount} hard gates · {report.eligibilityTriage.preferredCount} preferred · {report.eligibilityTriage.unknownCount} unknown
                </div>
              </div>
              {report.eligibilityTriage.criteria.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">No explicit internship eligibility or logistics criteria were safely identified. This does not mean there are no employer requirements.</p>
              ) : (
                <div className="space-y-3">
                  {report.eligibilityTriage.criteria.map((item) => {
                    const state = eligibilityReviews[item.id] ?? item.state;
                    return (
                      <div key={item.id} className="rounded-lg border border-slate-200 p-3 dark:border-slate-700 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <strong className="text-sm text-slate-900 dark:text-slate-100">{item.text}</strong>
                          <span className="text-[10px] font-semibold uppercase tracking-wide rounded-full bg-slate-100 px-2 py-1 text-slate-700 dark:bg-slate-800 dark:text-slate-300">{item.type.replace('_', ' ')}</span>
                        </div>
                        <blockquote className="border-l-2 border-indigo-400 pl-3 text-xs text-slate-600 dark:text-slate-300">
                          JD source (line {item.sourceLine}): “{item.sourceExcerpt}”
                        </blockquote>
                        {item.cvEvidenceLine ? (
                          <p className="text-xs text-emerald-700 dark:text-emerald-400">Exact CV evidence: “{item.cvEvidenceLine}”</p>
                        ) : (
                          <p className="text-xs text-amber-700 dark:text-amber-400">Not found in supplied CV — unknown, not a disqualification.</p>
                        )}
                        <p className="text-xs text-slate-600 dark:text-slate-300">{item.rationale}</p>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[10px] font-semibold uppercase text-slate-500 dark:text-slate-400">Review: {state.replaceAll('_', ' ')}</span>
                          <button type="button" aria-pressed={state === 'CANDIDATE_CONFIRMED'} onClick={() => setEligibilityReviews((current) => ({ ...current, [item.id]: 'CANDIDATE_CONFIRMED' }))} className="rounded-md border border-emerald-300 px-2.5 py-1.5 text-[11px] text-emerald-700 dark:border-emerald-800 dark:text-emerald-300">Confirm (self-reported)</button>
                          <button type="button" aria-pressed={state === 'CANDIDATE_DISPUTED'} onClick={() => setEligibilityReviews((current) => ({ ...current, [item.id]: 'CANDIDATE_DISPUTED' }))} className="rounded-md border border-amber-300 px-2.5 py-1.5 text-[11px] text-amber-700 dark:border-amber-800 dark:text-amber-300">Dispute</button>
                          <button type="button" aria-pressed={state === 'NEEDS_CLARIFICATION'} onClick={() => setEligibilityReviews((current) => ({ ...current, [item.id]: 'NEEDS_CLARIFICATION' }))} className="rounded-md border border-slate-300 px-2.5 py-1.5 text-[11px] text-slate-600 dark:border-slate-700 dark:text-slate-300">Needs clarification</button>
                          <button type="button" disabled={state === item.state} onClick={() => setEligibilityReviews((current) => ({ ...current, [item.id]: item.state }))} className="rounded-md border border-slate-300 px-2.5 py-1.5 text-[11px] text-slate-600 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300">Reset</button>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">{item.nextAction}</p>
                        {(state === 'CANDIDATE_CONFIRMED') && <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">Candidate self-report — not independently verified by the CV.</p>}
                      </div>
                    );
                  })}
                </div>
              )}
              <p className="border-t border-slate-200 pt-3 text-[11px] leading-relaxed text-slate-500 dark:border-slate-800 dark:text-slate-400">{report.eligibilityTriage.disclaimer} Candidate review states are included in TXT/DOCX exports; they do not alter the fit score or trigger an application decision.</p>
            </div>
          )}

          {/* Job Description Evidence Ledger */}
          {report.jobRequirementLedger && (
            <details className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"><summary className="cursor-pointer text-sm font-semibold text-slate-900 dark:text-slate-100">Review job requirements and scoring decisions</summary><div className="mt-4 space-y-4">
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
                <button type="button" disabled={isRunning || report.jobRequirementLedger.requirements.length === 0} onClick={() => report.isDeterministicDemo ? onRecalculateJudgeDemo(requirementReviews) : requestAnalysis(requirementReviews)} className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold disabled:opacity-50">{report.isDeterministicDemo ? 'Recalculate sample score' : 'Recalculate using my reviews'}</button>
              </div>
            </div></details>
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
            <BulletsPanel><div className="space-y-6">
              {/* Critic Before/After Impact Banner */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
                  <div>
                    <div className="text-xs text-blue-600 dark:text-blue-400 font-medium">
                      Reviewed for relevance, then checked against your CV
                    </div>
                    <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                      Resume bullets checked against your CV
                    </h3>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                  <div className="max-w-sm text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    The draft is reviewed for relevance and clarity. Any unsupported detail is rewritten or removed, and the revised bullets are checked against the original CV before display.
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
                    <button type="button" disabled={hasPendingRequirementChanges}
                      onClick={() => handleDownloadText('internpilot-tailored-bullets.txt', report.finalVerification.bullets.filter((b) => b.status !== 'REMOVED').map((b) => `- ${b.finalBulletText}`).join('\n'))}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800">
                      <Download className="h-3.5 w-3.5" /> Download Bullets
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
            </div></BulletsPanel>
          )}

          {/* TAB 3: EMAIL / LINKEDIN MESSAGE */}
          {activeTab === 'email_message' && (
            <EmailPanel><div className="space-y-4">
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
                  <button type="button"
                    onClick={() => handleDownloadText('internpilot-application-email.txt', `Subject: ${report.finalVerification.communication.emailSubject}\n\n${report.finalVerification.communication.finalEmailBody}`)}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800">
                    <Download className="h-3.5 w-3.5" /> Download Email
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
            </div></EmailPanel>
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
