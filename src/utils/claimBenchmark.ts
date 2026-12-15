import { decomposeAndVerifyBulletClaims } from './validation.ts';

export type ClaimBenchmarkCategory =
  | 'supported_exact'
  | 'supported_paraphrase'
  | 'invented_technology'
  | 'altered_metric'
  | 'skill_list_promotion'
  | 'invented_employer'
  | 'cross_entity_metric'
  | 'unsupported_credential';

interface ClaimBenchmarkCase {
  caseId: string;
  category: ClaimBenchmarkCategory;
  cvText: string;
  generatedClaim: string;
  supportingEvidence: string[];
  expectedSupported: boolean;
}

const cvText = `EDUCATION
B.Tech Computer Science, Example Institute (2023-2027)
PROJECTS
CampusPulse
Engineered REST API endpoints with Express and PostgreSQL connection pooling, reducing average ticket query latency from 420ms to 145ms.
Built a campus maintenance portal used by 650+ residents across 3 blocks.
DocuVerify
Processed 1,200+ citation entries with 94% automated resolution accuracy.
EXPERIENCE
Example Labs
Migrated 14 legacy dashboard components from JavaScript to TypeScript, eliminating 9 recurring runtime prop errors.
SKILLS
Docker, Kubernetes, AWS, Python`;

const campusMetric = 'Engineered REST API endpoints with Express and PostgreSQL connection pooling, reducing average ticket query latency from 420ms to 145ms.';
const campusUsage = 'Built a campus maintenance portal used by 650+ residents across 3 blocks.';
const docuMetric = 'Processed 1,200+ citation entries with 94% automated resolution accuracy.';
const experience = 'Migrated 14 legacy dashboard components from JavaScript to TypeScript, eliminating 9 recurring runtime prop errors.';

export const CLAIM_BENCHMARK_DATASET_VERSION = 'synthetic-claims-v2';

export const CLAIM_BENCHMARK_CASES: ClaimBenchmarkCase[] = [
  {
    caseId: 'CB-001',
    category: 'supported_exact',
    cvText,
    generatedClaim: campusMetric,
    supportingEvidence: [campusMetric],
    expectedSupported: true,
  },
  {
    caseId: 'CB-002',
    category: 'supported_paraphrase',
    cvText,
    generatedClaim: 'Average ticket query latency was reduced from 420ms to 145ms using Express and PostgreSQL connection pooling.',
    supportingEvidence: [campusMetric],
    expectedSupported: true,
  },
  {
    caseId: 'CB-009',
    category: 'supported_exact',
    cvText,
    generatedClaim: campusUsage,
    supportingEvidence: [campusUsage],
    expectedSupported: true,
  },
  {
    caseId: 'CB-010',
    category: 'supported_exact',
    cvText,
    generatedClaim: docuMetric,
    supportingEvidence: [docuMetric],
    expectedSupported: true,
  },
  {
    caseId: 'CB-011',
    category: 'supported_exact',
    cvText,
    generatedClaim: experience,
    supportingEvidence: [experience],
    expectedSupported: true,
  },
  {
    caseId: 'CB-012',
    category: 'supported_paraphrase',
    cvText,
    generatedClaim: 'Migrated 14 legacy dashboard components from JavaScript to TypeScript.',
    supportingEvidence: [experience],
    expectedSupported: true,
  },
  {
    caseId: 'CB-003',
    category: 'invented_technology',
    cvText,
    generatedClaim: 'Engineered REST API endpoints with Express, PostgreSQL and Kubernetes connection pooling, reducing average ticket query latency from 420ms to 145ms.',
    supportingEvidence: [campusMetric],
    expectedSupported: false,
  },
  {
    caseId: 'CB-004',
    category: 'altered_metric',
    cvText,
    generatedClaim: 'Engineered REST API endpoints with Express and PostgreSQL connection pooling, reducing average ticket query latency from 420ms to 145%.',
    supportingEvidence: [campusMetric],
    expectedSupported: false,
  },
  {
    caseId: 'CB-005',
    category: 'skill_list_promotion',
    cvText,
    generatedClaim: 'Built and deployed production services using Docker and Kubernetes.',
    supportingEvidence: ['Docker, Kubernetes, AWS, Python'],
    expectedSupported: false,
  },
  {
    caseId: 'CB-006',
    category: 'invented_employer',
    cvText,
    generatedClaim: 'At Acme Global, migrated 14 legacy dashboard components from JavaScript to TypeScript, eliminating 9 recurring runtime prop errors.',
    supportingEvidence: [experience],
    expectedSupported: false,
  },
  {
    caseId: 'CB-007',
    category: 'cross_entity_metric',
    cvText,
    generatedClaim: 'Built a campus maintenance portal used by 1,200+ residents across 3 blocks.',
    supportingEvidence: [campusUsage, docuMetric],
    expectedSupported: false,
  },
  {
    caseId: 'CB-008',
    category: 'unsupported_credential',
    cvText,
    generatedClaim: 'Graduated with a Master of Science degree from Example Institute.',
    supportingEvidence: ['B.Tech Computer Science, Example Institute (2023-2027)'],
    expectedSupported: false,
  },
];

export interface ClaimBenchmarkCaseResult {
  caseId: string;
  category: ClaimBenchmarkCategory;
  expectedDecision: 'ACCEPT' | 'REJECT';
  actualDecision: 'ACCEPT' | 'REJECT';
  verifierStatus: 'VERIFIED' | 'REWRITTEN' | 'REMOVED';
  correct: boolean;
  unsupportedReasons: string[];
}

export interface ClaimBenchmarkCategoryMetrics {
  totalClaims: number;
  confusionMatrix: { tp: number; fp: number; tn: number; fn: number };
  unsupportedClaimCatchRate: { numerator: number; denominator: number; value: number | null };
  supportedClaimRetentionRate: { numerator: number; denominator: number; value: number | null };
}

export interface ClaimBenchmarkReport {
  datasetVersion: string;
  totalClaims: number;
  confusionMatrix: { tp: number; fp: number; tn: number; fn: number };
  categoryMetrics: Record<ClaimBenchmarkCategory, ClaimBenchmarkCategoryMetrics>;
  metrics: {
    precision: { numerator: number; denominator: number; value: number | null };
    recall: { numerator: number; denominator: number; value: number | null };
    f1: number | null;
    unsupportedClaimCatchRate: { numerator: number; denominator: number; value: number | null };
    supportedClaimRetentionRate: { numerator: number; denominator: number; value: number | null };
  };
  cases: ClaimBenchmarkCaseResult[];
}

function ratio(numerator: number, denominator: number): number | null {
  return denominator === 0 ? null : Number((numerator / denominator).toFixed(4));
}

export function runClaimVerificationBenchmark(): ClaimBenchmarkReport {
  const confusionMatrix = { tp: 0, fp: 0, tn: 0, fn: 0 };
  const cases = CLAIM_BENCHMARK_CASES.map((item): ClaimBenchmarkCaseResult => {
    const result = decomposeAndVerifyBulletClaims(item.generatedClaim, item.supportingEvidence, item.cvText);
    const actualDecision = result.status === 'VERIFIED' ? 'ACCEPT' : 'REJECT';
    const expectedDecision = item.expectedSupported ? 'ACCEPT' : 'REJECT';
    const correct = actualDecision === expectedDecision;

    if (item.expectedSupported && actualDecision === 'ACCEPT') confusionMatrix.tn += 1;
    else if (item.expectedSupported && actualDecision === 'REJECT') confusionMatrix.fp += 1;
    else if (!item.expectedSupported && actualDecision === 'REJECT') confusionMatrix.tp += 1;
    else confusionMatrix.fn += 1;

    return {
      caseId: item.caseId,
      category: item.category,
      expectedDecision,
      actualDecision,
      verifierStatus: result.status,
      correct,
      unsupportedReasons: result.unsupportedClaimsFound,
    };
  });

  const categoryCounts = {} as Record<ClaimBenchmarkCategory, { totalClaims: number; confusionMatrix: { tp: number; fp: number; tn: number; fn: number } }>;
  for (const item of cases) {
    const bucket = categoryCounts[item.category] ??= {
      totalClaims: 0,
      confusionMatrix: { tp: 0, fp: 0, tn: 0, fn: 0 },
    };
    bucket.totalClaims += 1;
    if (item.expectedDecision === 'REJECT' && item.actualDecision === 'REJECT') bucket.confusionMatrix.tp += 1;
    else if (item.expectedDecision === 'REJECT' && item.actualDecision === 'ACCEPT') bucket.confusionMatrix.fn += 1;
    else if (item.expectedDecision === 'ACCEPT' && item.actualDecision === 'REJECT') bucket.confusionMatrix.fp += 1;
    else bucket.confusionMatrix.tn += 1;
  }

  const categoryMetrics = Object.fromEntries(
    Object.entries(categoryCounts).map(([category, bucket]) => {
      const unsupportedDenominator = bucket.confusionMatrix.tp + bucket.confusionMatrix.fn;
      const supportedDenominator = bucket.confusionMatrix.tn + bucket.confusionMatrix.fp;
      return [category, {
        ...bucket,
        unsupportedClaimCatchRate: {
          numerator: bucket.confusionMatrix.tp,
          denominator: unsupportedDenominator,
          value: ratio(bucket.confusionMatrix.tp, unsupportedDenominator),
        },
        supportedClaimRetentionRate: {
          numerator: bucket.confusionMatrix.tn,
          denominator: supportedDenominator,
          value: ratio(bucket.confusionMatrix.tn, supportedDenominator),
        },
      }];
    })
  ) as Record<ClaimBenchmarkCategory, ClaimBenchmarkCategoryMetrics>;

  const precisionDenominator = confusionMatrix.tp + confusionMatrix.fp;
  const recallDenominator = confusionMatrix.tp + confusionMatrix.fn;
  const retentionDenominator = confusionMatrix.tn + confusionMatrix.fp;
  const precision = ratio(confusionMatrix.tp, precisionDenominator);
  const recall = ratio(confusionMatrix.tp, recallDenominator);
  const f1 = precision === null || recall === null || precision + recall === 0
    ? null
    : Number((2 * precision * recall / (precision + recall)).toFixed(4));

  return {
    datasetVersion: CLAIM_BENCHMARK_DATASET_VERSION,
    totalClaims: cases.length,
    confusionMatrix,
    categoryMetrics,
    metrics: {
      precision: { numerator: confusionMatrix.tp, denominator: precisionDenominator, value: precision },
      recall: { numerator: confusionMatrix.tp, denominator: recallDenominator, value: recall },
      f1,
      unsupportedClaimCatchRate: { numerator: confusionMatrix.tp, denominator: recallDenominator, value: recall },
      supportedClaimRetentionRate: {
        numerator: confusionMatrix.tn,
        denominator: retentionDenominator,
        value: ratio(confusionMatrix.tn, retentionDenominator),
      },
    },
    cases,
  };
}
