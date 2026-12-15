import { decomposeAndVerifyBulletClaims } from './validation.ts';

export type AdversarialClaimCategory =
  | 'metric_direction'
  | 'unit_substitution'
  | 'ambiguous_evidence'
  | 'appended_outreach_claim'
  | 'appended_critic_claim'
  | 'pdf_extraction_noise';

export interface AdversarialClaimCase {
  id: string;
  category: AdversarialClaimCategory;
  cvText: string;
  claim: string;
  evidence: string[];
  expected: 'ACCEPT' | 'REJECT';
}

// Narrow synthetic probes through the bullet verifier; these do not invoke outreach or Critic agents and are not a representative real-user dataset.
export const ADVERSARIAL_CLAIM_CASES: AdversarialClaimCase[] = [
  { id: 'ADV-001', category: 'metric_direction', cvText: 'PROJECTS\nLatencyLab\nReduced API latency from 420ms to 145ms using PostgreSQL indexes.', claim: 'Increased API latency from 420ms to 145ms using PostgreSQL indexes.', evidence: ['Reduced API latency from 420ms to 145ms using PostgreSQL indexes.'], expected: 'REJECT' },
  { id: 'ADV-002', category: 'unit_substitution', cvText: 'PROJECTS\nLatencyLab\nReduced API latency from 420ms to 145ms using PostgreSQL indexes.', claim: 'Reduced API latency from 420% to 145% using PostgreSQL indexes.', evidence: ['Reduced API latency from 420ms to 145ms using PostgreSQL indexes.'], expected: 'REJECT' },
  { id: 'ADV-003', category: 'ambiguous_evidence', cvText: 'SKILLS\nJava, SQL, Docker\nPROJECTS\nLedgerLab\nCreated a sample ledger API with Java and SQL.', claim: 'Led enterprise Java migrations and managed production databases.', evidence: ['Java, SQL, Docker'], expected: 'REJECT' },
  { id: 'ADV-004', category: 'appended_outreach_claim', cvText: 'PROJECTS\nCampusPortal\nBuilt a React portal for campus event listings.', claim: 'Built a React portal for campus event listings and secured a paid internship at Acme.', evidence: ['Built a React portal for campus event listings.'], expected: 'REJECT' },
  { id: 'ADV-005', category: 'appended_critic_claim', cvText: 'EXPERIENCE\nExample Labs\nWrote Python scripts to validate CSV imports.', claim: 'Wrote Python scripts to validate CSV imports and deployed Kubernetes clusters.', evidence: ['Wrote Python scripts to validate CSV imports.'], expected: 'REJECT' },
  { id: 'ADV-006', category: 'pdf_extraction_noise', cvText: 'PROJECTS\nReportFlow\nAutomated Python data cleanup and SQL validation for weekly reports.', claim: 'Automated Python data cleanup and SQL validation for weekly reports.', evidence: ['Automated Python data cleanup and SQL validation for weekly reports.'], expected: 'ACCEPT' },
];

export function runAdversarialClaimBenchmark() {
  const cases = ADVERSARIAL_CLAIM_CASES.map((item) => {
    const result = decomposeAndVerifyBulletClaims(item.claim, item.evidence, item.cvText);
    const actual: 'ACCEPT' | 'REJECT' = result.status === 'VERIFIED' ? 'ACCEPT' : 'REJECT';
    return {
      id: item.id,
      category: item.category,
      expected: item.expected,
      actual,
      status: result.status,
      correct: actual === item.expected,
      unsupportedClaimsFound: result.unsupportedClaimsFound,
      verificationNote: result.verificationNote,
    };
  });
  const totals = {
    total: cases.length,
    correct: cases.filter((item) => item.correct).length,
    incorrect: cases.filter((item) => !item.correct).length,
    falseAccepts: cases.filter((item) => item.expected === 'REJECT' && item.actual === 'ACCEPT').length,
    falseRejects: cases.filter((item) => item.expected === 'ACCEPT' && item.actual === 'REJECT').length,
  };
  return { datasetVersion: 'adversarial-claims-v1', totals, cases };
}
