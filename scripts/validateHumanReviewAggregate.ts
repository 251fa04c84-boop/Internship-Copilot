import fs from 'node:fs';

type JsonRecord = Record<string, unknown>;
type ValidationResult = { valid: boolean; errors: string[]; warnings: string[] };

const LABELS = ['SUPPORTED', 'UNSUPPORTED', 'CONTRADICTED', 'AMBIGUOUS', 'NON_FACTUAL'] as const;
const FORBIDDEN_KEYS = /^(claim_?text|cv_?text|resume_?text|job_?description_?text|raw_?(input|output|response)|email|phone|address|full_?name|candidate_?name|source_?text|annotation_?notes)$/i;
const EMAIL = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i;
const PHONE = /(?:\+?\d[\d .()\-]{7,}\d)/;

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function finiteCount(value: unknown): value is number {
  return Number.isSafeInteger(value) && (value as number) >= 0;
}
function ratio(numerator: number, denominator: number): number | null {
  return denominator === 0 ? null : Number((numerator / denominator).toFixed(6));
}
function near(a: unknown, b: number | null): boolean {
  if (b === null) return a === null;
  return typeof a === 'number' && Number.isFinite(a) && Math.abs(a - b) <= 0.000001;
}
function inspectPrivacy(value: unknown, path: string, errors: string[]): void {
  if (Array.isArray(value)) {
    value.forEach((item, index) => inspectPrivacy(item, `${path}[${index}]`, errors));
    return;
  }
  if (isRecord(value)) {
    for (const [key, child] of Object.entries(value)) {
      if (FORBIDDEN_KEYS.test(key)) errors.push(`Forbidden potentially identifying/raw-data field: ${path}.${key}`);
      inspectPrivacy(child, `${path}.${key}`, errors);
    }
    return;
  }
  if (typeof value === 'string') {
    // Commit identifiers and ISO dates are metadata, not personal contact details.
    const isNonContactMetadata = path === '$.metadata.commitSha' || path === '$.metadata.evaluationDate';
    const phoneMatch = isNonContactMetadata ? null : value.match(PHONE);
    const phoneDigits = phoneMatch ? phoneMatch[0].replace(/[^0-9]/g, '').length : 0;
    if (!isNonContactMetadata && (EMAIL.test(value) || phoneDigits >= 10)) {
      errors.push(`Possible personal contact information in ${path}`);
    }
  }
}

function main(): void {
  const file = process.argv[2];
  if (!file) {
    console.error('Usage: npm run validate:human-review -- <aggregate-report.json>');
    process.exitCode = 2;
    return;
  }
  let parsed: unknown;
  try { parsed = JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch (error) {
    console.error(`Cannot read valid JSON from ${file}: ${error instanceof Error ? error.message : 'unknown error'}`);
    process.exitCode = 2;
    return;
  }
  const result = validateHumanReviewAggregate(parsed);
  console.log(JSON.stringify(result, null, 2));
  if (!result.valid) process.exitCode = 1;
}
main();
