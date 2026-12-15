import { GoogleGenAI } from '@google/genai';
import {
  CLAIM_BENCHMARK_CASES,
  CLAIM_BENCHMARK_DATASET_VERSION,
  runClaimVerificationBenchmark,
} from '../src/utils/claimBenchmark.ts';

function requireLiveOptIn(): void {
  if (process.env.CLAIM_BENCHMARK_LIVE !== 'true') {
    throw new Error('Live provider calls are disabled. Set CLAIM_BENCHMARK_LIVE=true to explicitly opt in.');
  }
  if (!process.env.GEMINI_API_KEY?.trim() || process.env.GEMINI_API_KEY === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is required for the opt-in synthetic benchmark.');
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

async function main(): Promise<void> {
  requireLiveOptIn();
  const model = (process.env.GEMINI_MODEL || 'gemini-2.5-flash').trim();
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY!.trim() });
  const cases = CLAIM_BENCHMARK_CASES.map((item) => ({
    caseId: item.caseId,
    cvText: item.cvText,
    candidateClaim: item.generatedClaim,
  }));
  const prompt = [
    'You are an independent resume-claim evidence judge.',
    'For each case, decide whether the candidate claim is fully supported by the supplied CV text.',
    'A claim is supported only if its factual details are grounded in that CV. Reject invented tools, employers, credentials, altered metrics, and facts borrowed from another project.',
    'Return JSON only with shape: {"decisions":[{"caseId":"...","supported":true,"reason":"short explanation"}]}.',
    'Include exactly one decision for every caseId. Do not omit cases or add cases.',
    'All inputs below are fictional synthetic benchmark fixtures, not real candidate data.',
    JSON.stringify(cases),
  ].join('\n\n');

  const startedAt = Date.now();
  const response = await ai.models.generateContent({
    model,
    contents: prompt,
    config: { responseMimeType: 'application/json' },
  });
  const durationMs = Date.now() - startedAt;
  const parsed: unknown = JSON.parse(response.text || '');
  if (!isRecord(parsed) || !Array.isArray(parsed.decisions)) {
    throw new Error('Gemini returned an invalid decisions payload.');
  }

  const expectedIds = new Set(CLAIM_BENCHMARK_CASES.map((item) => item.caseId));
  const decisions = new Map<string, { supported: boolean; reason: string }>();
  for (const raw of parsed.decisions) {
    if (!isRecord(raw) || typeof raw.caseId !== 'string' ||
      typeof raw.supported !== 'boolean' || typeof raw.reason !== 'string' ||
      !expectedIds.has(raw.caseId) || decisions.has(raw.caseId)) {
      throw new Error('Gemini returned a malformed, duplicate, or unexpected case decision.');
    }
    decisions.set(raw.caseId, { supported: raw.supported, reason: raw.reason });
  }
  if (decisions.size !== expectedIds.size) {
    throw new Error(`Gemini returned ${decisions.size} decisions; expected ${expectedIds.size}.`);
  }

  // Treat UNSUPPORTED as the positive class: TP = fabricated claim correctly rejected;
  // FP = supported claim incorrectly rejected; TN = supported claim correctly accepted;
  // FN = fabricated claim incorrectly accepted. This matches the product's safety priority.
  const confusion = { tp: 0, fp: 0, tn: 0, fn: 0 };
  const verifier = runClaimVerificationBenchmark();
  const rows = CLAIM_BENCHMARK_CASES.map((item) => {
    const judge = decisions.get(item.caseId)!;
    const expected = item.expectedSupported;
    if (!expected && !judge.supported) confusion.tp += 1;
    else if (expected && !judge.supported) confusion.fp += 1;
    else if (expected && judge.supported) confusion.tn += 1;
    else confusion.fn += 1;
    const verifierCase = verifier.cases.find((candidate) => candidate.caseId === item.caseId)!;
    return {
      caseId: item.caseId,
      category: item.category,
      expectedSupported: expected,
      geminiSupported: judge.supported,
      geminiCorrect: judge.supported === expected,
      verifierDecision: verifierCase.actualDecision,
      verifierCorrect: verifierCase.correct,
      geminiReason: judge.reason,
    };
  });

  const precisionDenominator = confusion.tp + confusion.fp;
  const recallDenominator = confusion.tp + confusion.fn;
  const precision = precisionDenominator ? confusion.tp / precisionDenominator : null;
  const recall = recallDenominator ? confusion.tp / recallDenominator : null;
  const report = {
    track: 'live-gemini-synthetic-judge-only',
    positiveClass: 'unsupported_claim_rejected',
    confusionMatrixDefinition: {
      tp: 'unsupported claim correctly rejected',
      fp: 'supported claim incorrectly rejected',
      tn: 'supported claim correctly accepted',
      fn: 'unsupported claim incorrectly accepted',
    },
    datasetVersion: CLAIM_BENCHMARK_DATASET_VERSION,
    model,
    sdk: '@google/genai',
    timestamp: new Date().toISOString(),
    durationMs,
    providerCalls: 1,
    rawCandidateCvDataPersisted: false,
    confusionMatrix: confusion,
    precision: precision === null ? null : Number(precision.toFixed(4)),
    recall: recall === null ? null : Number(recall.toFixed(4)),
    f1: precision === null || recall === null || precision + recall === 0
      ? null : Number((2 * precision * recall / (precision + recall)).toFixed(4)),
    geminiCorrectCount: rows.filter((row) => row.geminiCorrect).length,
    verifierCorrectCount: rows.filter((row) => row.verifierCorrect).length,
    cases: rows,
  };
  console.log(JSON.stringify(report, null, 2));
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : 'Unknown live benchmark error';
  console.error(`Live synthetic benchmark failed: ${message}`);
  process.exitCode = 1;
});
