import { createHash } from 'node:crypto';
import { GoogleGenAI } from '@google/genai';
import {
  CLAIM_BENCHMARK_CASES,
  CLAIM_BENCHMARK_DATASET_VERSION,
} from '../src/utils/claimBenchmark.ts';
import { decomposeAndVerifyBulletClaims } from '../src/utils/validation.ts';

function requireLiveOptIn(): string {
  if (process.env.CLAIM_BENCHMARK_LIVE !== 'true') {
    throw new Error('Live provider calls are disabled. Set CLAIM_BENCHMARK_LIVE=true to explicitly opt in.');
  }
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key || key === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is required for the opt-in synthetic benchmark.');
  }
  return key;
}

function sha256(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function splitLines(text: string): string[] {
  return text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
}

async function main(): Promise<void> {
  const apiKey = requireLiveOptIn();
  const model = (process.env.GEMINI_MODEL || 'gemini-2.5-flash').trim();
  const ai = new GoogleGenAI({ apiKey });

  // This is a matched, one-call generation experiment: the same Gemini-generated
  // candidate text is evaluated before and after InternPilot's deterministic verifier.
  // It does not claim to execute the full multi-agent application pipeline.
  const cases = CLAIM_BENCHMARK_CASES.map((item) => ({
    caseId: item.caseId,
    profileId: item.profileId,
    category: item.category,
    cvText: item.cvText,
    candidateDraft: item.generatedClaim,
  }));
  const prompt = [
    'You are a conservative resume editor.',
    'For every case, rewrite candidateDraft as one concise factual resume bullet using ONLY facts explicitly supported by cvText.',
    'Preserve supported details and numbers exactly in meaning. Remove unsupported tools, employers, credentials, metrics, and inferred experience.',
    'Do not invent facts. If no factual claim is supportable, return an empty bullet string.',
    'Return JSON only: {"results":[{"caseId":"...","bullet":"..."}]}.',
    'Return exactly one result for every caseId, with no duplicates or additional cases.',
    'These are fictional synthetic benchmark fixtures, not real candidate data.',
    JSON.stringify(cases),
  ].join('\n\n');

  const startedAt = Date.now();
  const response = await ai.models.generateContent({
    model,
    contents: prompt,
    config: { responseMimeType: 'application/json', temperature: 0 },
  });
  const durationMs = Date.now() - startedAt;
  const rawResponse = response.text || '';
  const parsed: unknown = JSON.parse(rawResponse);
  if (!isRecord(parsed) || !Array.isArray(parsed.results)) {
    throw new Error('Gemini returned an invalid results payload.');
  }

  const expectedIds = new Set(CLAIM_BENCHMARK_CASES.map((item) => item.caseId));
  const generated = new Map<string, string>();
  for (const row of parsed.results) {
    if (!isRecord(row) || typeof row.caseId !== 'string' ||
      typeof row.bullet !== 'string' || !expectedIds.has(row.caseId) ||
      generated.has(row.caseId)) {
      throw new Error('Gemini returned a malformed, duplicate, or unexpected result.');
    }
    generated.set(row.caseId, row.bullet.trim());
  }
  if (generated.size !== expectedIds.size) {
    throw new Error(`Gemini returned ${generated.size} results; expected ${expectedIds.size}.`);
  }

  const promptHash = sha256(prompt);
  const rows = CLAIM_BENCHMARK_CASES.map((item) => {
    const rawGeneratedBullet = generated.get(item.caseId)!;
    const input = cases.find((candidate) => candidate.caseId === item.caseId)!;
    const sourceLines = splitLines(item.cvText);
    const verification = rawGeneratedBullet
      ? decomposeAndVerifyBulletClaims(rawGeneratedBullet, sourceLines, item.cvText)
      : null;
    const acceptedOutput = verification
      ? verification.status === 'VERIFIED'
        ? rawGeneratedBullet
        : verification.reconstructedTruthfulBullet
      : '';
    return {
      caseId: item.caseId,
      profileId: item.profileId,
      category: item.category,
      inputSha256: sha256(JSON.stringify(input)),
      rawGeneratedBullet,
      rawOutputSupportedByVerifier: verification?.status === 'VERIFIED' ?? false,
      verifierStatus: verification?.status ?? 'EMPTY',
      acceptedOutput,
      unsupportedReasons: verification?.unsupportedClaimsFound ?? [],
      // Ground truth labels describe the original authored draft, not Gemini's new output.
      originalDraftExpectedSupported: item.expectedSupported,
    };
  });

  const categoryMetrics: Record<string, {
    cases: number;
    verifierVerified: number;
    verifierRewritten: number;
    verifierEmpty: number;
  }> = {};
  for (const row of rows) {
    const bucket = categoryMetrics[row.category] ??= {
      cases: 0, verifierVerified: 0, verifierRewritten: 0, verifierEmpty: 0,
    };
    bucket.cases += 1;
    if (row.verifierStatus === 'VERIFIED') bucket.verifierVerified += 1;
    else if (row.verifierStatus === 'REWRITTEN' || row.verifierStatus === 'REMOVED') bucket.verifierRewritten += 1;
    else bucket.verifierEmpty += 1;
  }

  const report = {
    track: 'matched-gemini-generation-plus-internpilot-verifier-synthetic',
    datasetVersion: CLAIM_BENCHMARK_DATASET_VERSION,
    model,
    sdkPackage: '@google/genai',
    decoding: { temperature: 0, responseMimeType: 'application/json' },
    timestamp: new Date().toISOString(),
    durationMs,
    providerCalls: 1,
    promptSha256: promptHash,
    datasetInputSha256: sha256(JSON.stringify(cases)),
    rawProviderResponsePersisted: false,
    rawSyntheticCvDataPersisted: false,
    cases: rows,
    categoryMetrics,
    interpretation: {
      baseline: 'Gemini-generated raw bullets before InternPilot verification.',
      treatment: 'The exact same generated bullets after deterministic InternPilot claim verification.',
      metricBoundary: 'Verifier status counts are not human-ground-truth accuracy, precision, recall, or proof of superiority.',
      pipelineBoundary: 'This experiment does not execute the full multi-agent resume generation pipeline.',
    },
  };
  console.log(JSON.stringify(report, null, 2));
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : 'Unknown live benchmark error';
  console.error(`Matched Gemini synthetic comparison failed: ${message}`);
  process.exitCode = 1;
});
