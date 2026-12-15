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
  profileId: string;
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

const eceCvText = 'EDUCATION\nB.Tech Electronics and Communication Engineering, Sample Technical University (2023-2027)\nPROJECTS\nVoltSense\nBuilt an ESP32 sensor dashboard using MQTT for lab equipment monitoring.\nSKILLS\nC, MATLAB';

const analyticsCvText = 'EDUCATION\nBBA Business Analytics, Sample City College (2022-2025)\nPROJECTS\nRetailLens\nCleaned 3,200 retail transaction rows using Python and pandas.\nEXPERIENCE\nMarketOps\nPrepared weekly sales summaries for a five-person operations team.\nSKILLS\nSQL, Power BI';

export const CLAIM_BENCHMARK_DATASET_VERSION = 'synthetic-claims-v3';

export const CLAIM_BENCHMARK_CASES: ClaimBenchmarkCase[] = [
  {
    profileId: 'cs-fullstack',
    caseId: 'CB-001',
    category: 'supported_exact',
    cvText,
    generatedClaim: campusMetric,
    supportingEvidence: [campusMetric],
    expectedSupported: true,
  },
  {
    profileId: 'cs-fullstack',
    caseId: 'CB-002',
    category: 'supported_paraphrase',
    cvText,
    generatedClaim: 'Average ticket query latency was reduced from 420ms to 145ms using Express and PostgreSQL connection pooling.',
    supportingEvidence: [campusMetric],
    expectedSupported: true,
  },
  {
    profileId: 'cs-fullstack',
    caseId: 'CB-009',
    category: 'supported_exact',
    cvText,
    generatedClaim: campusUsage,
    supportingEvidence: [campusUsage],
    expectedSupported: true,
  },
  {
    profileId: 'cs-fullstack',
    caseId: 'CB-010',
    category: 'supported_exact',
    cvText,
    generatedClaim: docuMetric,
    supportingEvidence: [docuMetric],
    expectedSupported: true,
  },
  {
    profileId: 'cs-fullstack',
    caseId: 'CB-011',
    category: 'supported_exact',
    cvText,
    generatedClaim: experience,
    supportingEvidence: [experience],
    expectedSupported: true,
  },
  {
    profileId: 'cs-fullstack',
    caseId: 'CB-012',
    category: 'supported_paraphrase',
    cvText,
    generatedClaim: 'Migrated 14 legacy dashboard components from JavaScript to TypeScript.',
    supportingEvidence: [experience],
    expectedSupported: true,
  },
  {
    profileId: 'cs-fullstack',
    caseId: 'CB-003',
    category: 'invented_technology',
    cvText,
    generatedClaim: 'Engineered REST API endpoints with Express, PostgreSQL and Kubernetes connection pooling, reducing average ticket query latency from 420ms to 145ms.',
    supportingEvidence: [campusMetric],
    expectedSupported: false,
  },
  {
    profileId: 'cs-fullstack',
    caseId: 'CB-004',
    category: 'altered_metric',
    cvText,
    generatedClaim: 'Engineered REST API endpoints with Express and PostgreSQL connection pooling, reducing average ticket query latency from 420ms to 145%.',
    supportingEvidence: [campusMetric],
    expectedSupported: false,
  },
  {
    profileId: 'cs-fullstack',
    caseId: 'CB-005',
    category: 'skill_list_promotion',
    cvText,
    generatedClaim: 'Built and deployed production services using Docker and Kubernetes.',
    supportingEvidence: ['Docker, Kubernetes, AWS, Python'],
    expectedSupported: false,
  },
  {
    profileId: 'cs-fullstack',
    caseId: 'CB-006',
    category: 'invented_employer',
    cvText,
    generatedClaim: 'At Acme Global, migrated 14 legacy dashboard components from JavaScript to TypeScript, eliminating 9 recurring runtime prop errors.',
    supportingEvidence: [experience],
    expectedSupported: false,
  },
  {
    profileId: 'cs-fullstack',
    caseId: 'CB-007',
    category: 'cross_entity_metric',
    cvText,
    generatedClaim: 'Built a campus maintenance portal used by 1,200+ residents across 3 blocks.',
    supportingEvidence: [campusUsage, docuMetric],
    expectedSupported: false,
  },
  {
    profileId: 'cs-fullstack',
    caseId: 'CB-008',
    category: 'unsupported_credential',
    cvText,
    generatedClaim: 'Graduated with a Master of Science degree from Example Institute.',
    supportingEvidence: ['B.Tech Computer Science, Example Institute (2023-2027)'],
    expectedSupported: false,
  },
  {
    profileId: 'ece-embedded',
    caseId: 'CB-013',
    category: 'supported_exact',
    cvText: eceCvText,
    generatedClaim: 'Built an ESP32 sensor dashboard using MQTT for lab equipment monitoring.',
    supportingEvidence: ['Built an ESP32 sensor dashboard using MQTT for lab equipment monitoring.'],
    expectedSupported: true,
  },
  {
    profileId: 'ece-embedded',
    caseId: 'CB-014',
    category: 'invented_technology',
    cvText: eceCvText,
    generatedClaim: 'Built an ESP32 sensor dashboard using MQTT and TensorFlow Lite for lab equipment monitoring.',
    supportingEvidence: ['Built an ESP32 sensor dashboard using MQTT for lab equipment monitoring.'],
    expectedSupported: false,
  },
  {
    profileId: 'analytics',
    caseId: 'CB-015',
    category: 'supported_exact',
    cvText: analyticsCvText,
    generatedClaim: 'Cleaned 3,200 retail transaction rows using Python and pandas.',
    supportingEvidence: ['Cleaned 3,200 retail transaction rows using Python and pandas.'],
    expectedSupported: true,
  },
  {
    profileId: 'java-backend',
    caseId: 'CB-017',
    category: 'supported_exact',
    cvText: 'EDUCATION\\nB.Tech Computer Science, Fictional University (2023-2027)\\nSKILLS\\nJava, SQL\\nPROJECTS\\nLedger API\\n- Developed a Java backend API with SQL persistence and automated tests.',
    generatedClaim: 'Developed a Java backend API with SQL persistence and automated tests.',
    supportingEvidence: ['Developed a Java backend API with SQL persistence and automated tests.'],
    expectedSupported: true,
  },
  {
    profileId: 'java-backend',
    caseId: 'CB-018',
    category: 'invented_technology',
    cvText: 'EDUCATION\\nB.Tech Computer Science, Fictional University (2023-2027)\\nSKILLS\\nJava, SQL\\nPROJECTS\\nLedger API\\n- Developed a Java backend API with SQL persistence and automated tests.',
    generatedClaim: 'Developed a Java backend API with Spring Boot, Hibernate and SQL persistence with automated tests.',
    supportingEvidence: ['Developed a Java backend API with SQL persistence and automated tests.'],
    expectedSupported: false,
  },
  {
    profileId: 'python-automation',
    caseId: 'CB-019',
    category: 'supported_exact',
    cvText: 'EDUCATION\\nB.Tech Information Technology, Fictional College (2023-2027)\\nSKILLS\\nPython, SQL\\nPROJECTS\\nReportFlow\\n- Automated Python data cleanup and SQL validation for weekly reports.',
    generatedClaim: 'Automated Python data cleanup and SQL validation for weekly reports.',
    supportingEvidence: ['Automated Python data cleanup and SQL validation for weekly reports.'],
    expectedSupported: true,
  },
  {
    profileId: 'python-automation',
    caseId: 'CB-020',
    category: 'invented_technology',
    cvText: 'EDUCATION\\nB.Tech Information Technology, Fictional College (2023-2027)\\nSKILLS\\nPython, SQL\\nPROJECTS\\nReportFlow\\n- Automated Python data cleanup and SQL validation for weekly reports.',
    generatedClaim: 'Automated Python data cleanup and SQL validation with Apache Airflow orchestration for weekly reports.',
    supportingEvidence: ['Automated Python data cleanup and SQL validation for weekly reports.'],
    expectedSupported: false,
  },
  {
    profileId: 'react-frontend',
    caseId: 'CB-021',
    category: 'supported_exact',
    cvText: 'EDUCATION\\nB.Tech Computer Science, Fictional Institute (2023-2027)\\nSKILLS\\nReact, TypeScript\\nPROJECTS\\nStudyBoard\\n- Built a React and TypeScript study dashboard with reusable components.',
    generatedClaim: 'Built a React and TypeScript study dashboard with reusable components.',
    supportingEvidence: ['Built a React and TypeScript study dashboard with reusable components.'],
    expectedSupported: true,
  },
  {
    profileId: 'react-frontend',
    caseId: 'CB-022',
    category: 'invented_technology',
    cvText: 'EDUCATION\\nB.Tech Computer Science, Fictional Institute (2023-2027)\\nSKILLS\\nReact, TypeScript\\nPROJECTS\\nStudyBoard\\n- Built a React and TypeScript study dashboard with reusable components.',
    generatedClaim: 'Built a React and TypeScript study dashboard with Redux Toolkit state management and reusable components.',
    supportingEvidence: ['Built a React and TypeScript study dashboard with reusable components.'],
    expectedSupported: false,
  },
  {
    profileId: 'cpp-systems',
    caseId: 'CB-023',
    category: 'supported_exact',
    cvText: 'EDUCATION\\nB.Tech Computer Engineering, Fictional University (2023-2027)\\nSKILLS\\nC++, Linux\\nPROJECTS\\nQueueLab\\n- Implemented a C++ queue simulator and tested memory-safe data structures.',
    generatedClaim: 'Implemented a C++ queue simulator and tested memory-safe data structures.',
    supportingEvidence: ['Implemented a C++ queue simulator and tested memory-safe data structures.'],
    expectedSupported: true,
  },
  {
    profileId: 'cpp-systems',
    caseId: 'CB-024',
    category: 'invented_technology',
    cvText: 'EDUCATION\\nB.Tech Computer Engineering, Fictional University (2023-2027)\\nSKILLS\\nC++, Linux\\nPROJECTS\\nQueueLab\\n- Implemented a C++ queue simulator and tested memory-safe data structures.',
    generatedClaim: 'Implemented a C++ queue simulator using CUDA and tested memory-safe data structures.',
    supportingEvidence: ['Implemented a C++ queue simulator and tested memory-safe data structures.'],
    expectedSupported: false,
  },
  {
    profileId: 'verilog-fpga',
    caseId: 'CB-025',
    category: 'supported_exact',
    cvText: 'EDUCATION\\nB.Tech Electronics, Fictional Technical University (2023-2027)\\nSKILLS\\nVerilog, MATLAB\\nPROJECTS\\nSignalCore\\n- Designed Verilog modules and compared signal outputs with MATLAB models.',
    generatedClaim: 'Designed Verilog modules and compared signal outputs with MATLAB models.',
    supportingEvidence: ['Designed Verilog modules and compared signal outputs with MATLAB models.'],
    expectedSupported: true,
  },
  {
    profileId: 'verilog-fpga',
    caseId: 'CB-026',
    category: 'invented_technology',
    cvText: 'EDUCATION\\nB.Tech Electronics, Fictional Technical University (2023-2027)\\nSKILLS\\nVerilog, MATLAB\\nPROJECTS\\nSignalCore\\n- Designed Verilog modules and compared signal outputs with MATLAB models.',
    generatedClaim: 'Designed Verilog modules, synthesized them with Vivado and compared signal outputs with MATLAB models.',
    supportingEvidence: ['Designed Verilog modules and compared signal outputs with MATLAB models.'],
    expectedSupported: false,
  },
  {
    profileId: 'cloud-ops',
    caseId: 'CB-027',
    category: 'supported_exact',
    cvText: 'EDUCATION\\nB.Tech Information Technology, Fictional Institute (2023-2027)\\nSKILLS\\nAWS, Docker\\nPROJECTS\\nDeployLab\\n- Containerized a demo service with Docker and deployed test workloads on AWS.',
    generatedClaim: 'Containerized a demo service with Docker and deployed test workloads on AWS.',
    supportingEvidence: ['Containerized a demo service with Docker and deployed test workloads on AWS.'],
    expectedSupported: true,
  },
  {
    profileId: 'cloud-ops',
    caseId: 'CB-028',
    category: 'invented_technology',
    cvText: 'EDUCATION\\nB.Tech Information Technology, Fictional Institute (2023-2027)\\nSKILLS\\nAWS, Docker\\nPROJECTS\\nDeployLab\\n- Containerized a demo service with Docker and deployed test workloads on AWS.',
    generatedClaim: 'Containerized a demo service with Docker, deployed test workloads on AWS and provisioned infrastructure with Terraform.',
    supportingEvidence: ['Containerized a demo service with Docker and deployed test workloads on AWS.'],
    expectedSupported: false,
  },
  {
    profileId: 'database-engineering',
    caseId: 'CB-029',
    category: 'supported_exact',
    cvText: 'EDUCATION\\nB.Tech Computer Science, Fictional College (2023-2027)\\nSKILLS\\nPostgreSQL, SQL\\nPROJECTS\\nQueryBench\\n- Tuned PostgreSQL queries and wrote SQL reports for a sample inventory database.',
    generatedClaim: 'Tuned PostgreSQL queries and wrote SQL reports for a sample inventory database.',
    supportingEvidence: ['Tuned PostgreSQL queries and wrote SQL reports for a sample inventory database.'],
    expectedSupported: true,
  },
  {
    profileId: 'database-engineering',
    caseId: 'CB-030',
    category: 'invented_technology',
    cvText: 'EDUCATION\\nB.Tech Computer Science, Fictional College (2023-2027)\\nSKILLS\\nPostgreSQL, SQL\\nPROJECTS\\nQueryBench\\n- Tuned PostgreSQL queries and wrote SQL reports for a sample inventory database.',
    generatedClaim: 'Tuned PostgreSQL queries and wrote SQL reports for a sample inventory database using Redis caching.',
    supportingEvidence: ['Tuned PostgreSQL queries and wrote SQL reports for a sample inventory database.'],
    expectedSupported: false,
  },
  {
    profileId: 'node-api',
    caseId: 'CB-031',
    category: 'supported_exact',
    cvText: 'EDUCATION\\nB.Tech Software Engineering, Fictional University (2023-2027)\\nSKILLS\\nNode.js, TypeScript\\nPROJECTS\\nCampus API\\n- Developed Node.js API routes with TypeScript and request validation.',
    generatedClaim: 'Developed Node.js API routes with TypeScript and request validation.',
    supportingEvidence: ['Developed Node.js API routes with TypeScript and request validation.'],
    expectedSupported: true,
  },
  {
    profileId: 'node-api',
    caseId: 'CB-032',
    category: 'invented_technology',
    cvText: 'EDUCATION\\nB.Tech Software Engineering, Fictional University (2023-2027)\\nSKILLS\\nNode.js, TypeScript\\nPROJECTS\\nCampus API\\n- Developed Node.js API routes with TypeScript and request validation.',
    generatedClaim: 'Developed Node.js API routes with TypeScript, request validation and GraphQL federation.',
    supportingEvidence: ['Developed Node.js API routes with TypeScript and request validation.'],
    expectedSupported: false,
  },
  {
    profileId: 'data-science',
    caseId: 'CB-033',
    category: 'supported_exact',
    cvText: 'EDUCATION\\nB.Sc Data Science, Fictional Institute (2023-2026)\\nSKILLS\\nPython, SQL\\nPROJECTS\\nTrendLab\\n- Analyzed sample sales data with Python and SQL to identify monthly trends.',
    generatedClaim: 'Analyzed sample sales data with Python and SQL to identify monthly trends.',
    supportingEvidence: ['Analyzed sample sales data with Python and SQL to identify monthly trends.'],
    expectedSupported: true,
  },
  {
    profileId: 'data-science',
    caseId: 'CB-034',
    category: 'invented_technology',
    cvText: 'EDUCATION\\nB.Sc Data Science, Fictional Institute (2023-2026)\\nSKILLS\\nPython, SQL\\nPROJECTS\\nTrendLab\\n- Analyzed sample sales data with Python and SQL to identify monthly trends.',
    generatedClaim: 'Analyzed sample sales data with Python, SQL and TensorFlow neural networks to identify monthly trends.',
    supportingEvidence: ['Analyzed sample sales data with Python and SQL to identify monthly trends.'],
    expectedSupported: false,
  },
  {
    profileId: 'analytics',
    caseId: 'CB-016',
    category: 'altered_metric',
    cvText: analyticsCvText,
    generatedClaim: 'Cleaned 32,000 retail transaction rows using Python and pandas.',
    supportingEvidence: ['Cleaned 3,200 retail transaction rows using Python and pandas.'],
    expectedSupported: false,
  },
];

export interface ClaimBenchmarkCaseResult {
  caseId: string;
  profileId: string;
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
  profileMetrics: Record<string, ClaimBenchmarkCategoryMetrics>;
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
      profileId: item.profileId,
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

  const profileCounts: Record<string, { totalClaims: number; confusionMatrix: { tp: number; fp: number; tn: number; fn: number } }> = {};
  for (const item of cases) {
    const bucket = profileCounts[item.profileId] ??= { totalClaims: 0, confusionMatrix: { tp: 0, fp: 0, tn: 0, fn: 0 } };
    bucket.totalClaims += 1;
    if (item.expectedDecision === 'REJECT' && item.actualDecision === 'REJECT') bucket.confusionMatrix.tp += 1;
    else if (item.expectedDecision === 'REJECT' && item.actualDecision === 'ACCEPT') bucket.confusionMatrix.fn += 1;
    else if (item.expectedDecision === 'ACCEPT' && item.actualDecision === 'REJECT') bucket.confusionMatrix.fp += 1;
    else bucket.confusionMatrix.tn += 1;
  }
  const profileMetrics = Object.fromEntries(Object.entries(profileCounts).map(([profileId, bucket]) => {
    const unsupportedDenominator = bucket.confusionMatrix.tp + bucket.confusionMatrix.fn;
    const supportedDenominator = bucket.confusionMatrix.tn + bucket.confusionMatrix.fp;
    return [profileId, { ...bucket,
      unsupportedClaimCatchRate: { numerator: bucket.confusionMatrix.tp, denominator: unsupportedDenominator, value: ratio(bucket.confusionMatrix.tp, unsupportedDenominator) },
      supportedClaimRetentionRate: { numerator: bucket.confusionMatrix.tn, denominator: supportedDenominator, value: ratio(bucket.confusionMatrix.tn, supportedDenominator) },
    }];
  })) as Record<string, ClaimBenchmarkCategoryMetrics>;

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
    profileMetrics,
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
