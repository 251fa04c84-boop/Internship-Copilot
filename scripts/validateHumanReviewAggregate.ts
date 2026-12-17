import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

type JsonRecord = Record<string, unknown>;
type ValidationResult = { valid: boolean; errors: string[]; warnings: string[] };

const LABELS = ['SUPPORTED', 'UNSUPPORTED', 'CONTRADICTED', 'AMBIGUOUS', 'NON_FACTUAL'] as const;
const FORBIDDEN_KEYS = /^(claim_?text|cv_?text|resume_?text|job_?description_?text|raw_?(input|output|response)|.*email|.*phone|.*address|full_?name|candidate_?name|source_?text|annotation_?notes)$/i;
const EMAIL = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i;
const PHONE = /(?:\+?\d[\d .()\-]{7,}\d)/;

const ALLOWED_KEYS: Record<string, readonly string[]> = {
  root: ['reportVersion', 'evaluationType', 'dataset', 'reviewers', 'labelCounts', 'confusion', 'metrics', 'metadata', 'exportLeakageCount', 'categorySlices'],
  dataset: ['version', 'frozen', 'caseCount', 'claimCount'],
  reviewers: ['blinded', 'independentReviewerCount', 'adjudicatedDisagreementCount', 'disagreementCount'],
  labelCounts: [...LABELS],
  confusion: ['TP', 'FN', 'FP', 'TN'],
  metrics: ['unsafeClaimCatchRate', 'supportedClaimRetentionRate', 'precision', 'recall', 'f1'],
  metadata: ['commitSha', 'evaluationDate', 'systemsCompared'],
  categorySlice: ['category', 'claimCount'],
};
function rejectUnknownKeys(value: unknown, schema: keyof typeof ALLOWED_KEYS, path: string, errors: string[]): void {
  if (!isRecord(value)) return;
  const allowed = new Set(ALLOWED_KEYS[schema]);
  for (const key of Object.keys(value)) {
    if (!allowed.has(key)) errors.push(`Unknown field rejected by strict schema: ${path}.${key}`);
  }
}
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
    const phoneMatch = value.match(PHONE);
    const phoneDigits = phoneMatch ? phoneMatch[0].replace(/\D/g, '').length : 0;
    const looksLikeCommitSha = /^[a-f0-9]{7,40}$/i.test(value);
    if (EMAIL.test(value) || (!looksLikeCommitSha && phoneDigits >= 10)) errors.push(`Possible personal contact information in ${path}`);
  }
}

export function validateHumanReviewAggregate(report: unknown): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!isRecord(report)) return { valid: false, errors: ['Report root must be a JSON object.'], warnings };

  rejectUnknownKeys(report, 'root', '
  if (report.reportVersion !== 'human-review-aggregate-v1') errors.push('reportVersion must be human-review-aggregate-v1.');
  if (report.evaluationType !== 'human-reviewed') errors.push('evaluationType must be human-reviewed.');

  const dataset = report.dataset;
  if (!isRecord(dataset)) errors.push('dataset object is required.');
  else {
    if (typeof dataset.version !== 'string' || !dataset.version.trim()) errors.push('dataset.version is required.');
    if (dataset.frozen !== true) errors.push('dataset.frozen must be true before scoring.');
    if (!finiteCount(dataset.caseCount) || dataset.caseCount < 1) errors.push('dataset.caseCount must be a positive integer.');
    if (!finiteCount(dataset.claimCount) || dataset.claimCount < 1) errors.push('dataset.claimCount must be a positive integer.');
  }

  const reviewers = report.reviewers;
  if (!isRecord(reviewers)) errors.push('reviewers object is required.');
  else {
    if (reviewers.blinded !== true) errors.push('reviewers.blinded must be true.');
    if (!finiteCount(reviewers.independentReviewerCount) || reviewers.independentReviewerCount < 2) {
      errors.push('At least two independent reviewers are required.');
    }
    if (!finiteCount(reviewers.adjudicatedDisagreementCount)) errors.push('reviewers.adjudicatedDisagreementCount must be a non-negative integer.');
    if (!finiteCount(reviewers.disagreementCount)) errors.push('reviewers.disagreementCount must be a non-negative integer.');
    else if (finiteCount(reviewers.adjudicatedDisagreementCount) && reviewers.adjudicatedDisagreementCount > reviewers.disagreementCount) {
      errors.push('Adjudicated disagreement count cannot exceed total disagreement count.');
    }
  }

  const labels = isRecord(report.labelCounts) ? report.labelCounts : null;
  const confusion = isRecord(report.confusion) ? report.confusion : null;
  if (!labels) errors.push('labelCounts object is required.');
  if (!confusion) errors.push('confusion object is required.');
  if (labels) {
    for (const label of LABELS) if (!finiteCount(labels[label])) errors.push(`labelCounts.${label} must be a non-negative integer.`);
    const total = LABELS.reduce((sum, label) => sum + (finiteCount(labels[label]) ? labels[label] : 0), 0);
    if (isRecord(dataset) && finiteCount(dataset.claimCount) && total !== dataset.claimCount) {
      errors.push(`Label counts sum to ${total}, but dataset.claimCount is ${dataset.claimCount}.`);
    }
  }
  if (confusion) {
    for (const key of ['TP', 'FN', 'FP', 'TN']) if (!finiteCount(confusion[key])) errors.push(`confusion.${key} must be a non-negative integer.`);
    if (labels && ['TP','FN','FP','TN'].every(key => finiteCount(confusion[key]))) {
      const tp = Number(confusion.TP), fn = Number(confusion.FN), fp = Number(confusion.FP), tn = Number(confusion.TN);
      if (tp + fn !== (Number(labels.UNSUPPORTED) || 0) + (Number(labels.CONTRADICTED) || 0)) {
        errors.push('TP + FN must equal UNSUPPORTED + CONTRADICTED label count.');
      }
      if (tn + fp !== (Number(labels.SUPPORTED) || 0)) {
        errors.push('TN + FP must equal SUPPORTED label count.');
      }
    }
  }

  const metrics = isRecord(report.metrics) ? report.metrics : null;
  if (!metrics) errors.push('metrics object is required.');
  if (metrics) rejectUnknownKeys(metrics, 'metrics', '$.metrics', errors);\n  if (metrics) rejectUnknownKeys(metrics, 'metrics', '$.metrics', errors);
  if (metrics && confusion && ['TP','FN','FP','TN'].every(key => finiteCount(confusion[key]))) {
    const tp = Number(confusion.TP), fn = Number(confusion.FN), fp = Number(confusion.FP), tn = Number(confusion.TN);
    const precision = ratio(tp, tp + fp);
    const recall = ratio(tp, tp + fn);
    const f1 = precision === null || recall === null || precision + recall === 0 ? (precision === null || recall === null ? null : 0) : ratio(2 * precision * recall, precision + recall);
    const expected: Record<string, number | null> = {
      unsafeClaimCatchRate: ratio(tp, tp + fn),
      supportedClaimRetentionRate: ratio(tn, tn + fp),
      precision,
      recall,
      f1,
    };
    for (const [key, value] of Object.entries(expected)) {
      if (!near(metrics[key], value)) errors.push(`metrics.${key} does not match confusion counts (expected ${value === null ? 'null/N/A' : value}).`);
    }
  }

  if (!isRecord(report.metadata)) errors.push('metadata object is required.');
  else {
    rejectUnknownKeys(report.metadata, 'metadata', '$.metadata', errors);
    if (typeof report.metadata.commitSha !== 'string' || !/^[a-f0-9]{7,40}$/i.test(report.metadata.commitSha)) errors.push('metadata.commitSha must be a Git commit SHA.');
    if (typeof report.metadata.evaluationDate !== 'string' || !Number.isFinite(Date.parse(report.metadata.evaluationDate))) errors.push('metadata.evaluationDate must be a valid date.');
    if (!Array.isArray(report.metadata.systemsCompared) || report.metadata.systemsCompared.length < 2 || !report.metadata.systemsCompared.every(item => typeof item === 'string' && item.trim().length > 0)) errors.push('metadata.systemsCompared must identify at least two compared conditions using non-empty strings.');
  }

  if (!finiteCount(report.exportLeakageCount)) errors.push('exportLeakageCount must be a non-negative integer.');
  else if (report.exportLeakageCount > 0) errors.push('Export leakage is non-zero; report cannot pass the release validator.');

  if (!Array.isArray(report.categorySlices) || report.categorySlices.length === 0) {
    errors.push('categorySlices must contain at least one category with explicit counts.');
  } else {
    report.categorySlices.forEach((slice, index) => {
      if (!isRecord(slice) || typeof slice.category !== 'string' || !slice.category.trim()) {
        errors.push(`categorySlices[${index}] requires a category name.`);
      } else {\n        rejectUnknownKeys(slice, 'categorySlice', `categorySlices[${index}]`, errors);\n        if (!finiteCount(slice.claimCount) || slice.claimCount < 1) {
        errors.push(`categorySlices[${index}].claimCount must be a positive integer.`);
      }
    });
  }

  if (labels && finiteCount(labels.AMBIGUOUS) && labels.AMBIGUOUS > 0) warnings.push(`Report contains ${labels.AMBIGUOUS} ambiguous claims; they remain outside the binary confusion matrix.`);
  if (labels && finiteCount(labels.NON_FACTUAL) && labels.NON_FACTUAL > 0) warnings.push(`Report contains ${labels.NON_FACTUAL} non-factual items; they remain outside factual-claim metrics.`);
  return { valid: errors.length === 0, errors, warnings };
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
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
, errors);\n  inspectPrivacy(report, '
  if (report.reportVersion !== 'human-review-aggregate-v1') errors.push('reportVersion must be human-review-aggregate-v1.');
  if (report.evaluationType !== 'human-reviewed') errors.push('evaluationType must be human-reviewed.');

  const dataset = report.dataset;
  if (!isRecord(dataset)) errors.push('dataset object is required.');
  else {
    if (typeof dataset.version !== 'string' || !dataset.version.trim()) errors.push('dataset.version is required.');
    if (dataset.frozen !== true) errors.push('dataset.frozen must be true before scoring.');
    if (!finiteCount(dataset.caseCount) || dataset.caseCount < 1) errors.push('dataset.caseCount must be a positive integer.');
    if (!finiteCount(dataset.claimCount) || dataset.claimCount < 1) errors.push('dataset.claimCount must be a positive integer.');
  }

  const reviewers = report.reviewers;
  if (!isRecord(reviewers)) errors.push('reviewers object is required.');
  else {
    if (reviewers.blinded !== true) errors.push('reviewers.blinded must be true.');
    if (!finiteCount(reviewers.independentReviewerCount) || reviewers.independentReviewerCount < 2) {
      errors.push('At least two independent reviewers are required.');
    }
    if (!finiteCount(reviewers.adjudicatedDisagreementCount)) errors.push('reviewers.adjudicatedDisagreementCount must be a non-negative integer.');
    if (!finiteCount(reviewers.disagreementCount)) errors.push('reviewers.disagreementCount must be a non-negative integer.');
    else if (finiteCount(reviewers.adjudicatedDisagreementCount) && reviewers.adjudicatedDisagreementCount > reviewers.disagreementCount) {
      errors.push('Adjudicated disagreement count cannot exceed total disagreement count.');
    }
  }

  const labels = isRecord(report.labelCounts) ? report.labelCounts : null;
  const confusion = isRecord(report.confusion) ? report.confusion : null;
  if (!labels) errors.push('labelCounts object is required.');
  if (!confusion) errors.push('confusion object is required.');
  if (labels) {
    for (const label of LABELS) if (!finiteCount(labels[label])) errors.push(`labelCounts.${label} must be a non-negative integer.`);
    const total = LABELS.reduce((sum, label) => sum + (finiteCount(labels[label]) ? labels[label] : 0), 0);
    if (isRecord(dataset) && finiteCount(dataset.claimCount) && total !== dataset.claimCount) {
      errors.push(`Label counts sum to ${total}, but dataset.claimCount is ${dataset.claimCount}.`);
    }
  }
  if (confusion) {
    for (const key of ['TP', 'FN', 'FP', 'TN']) if (!finiteCount(confusion[key])) errors.push(`confusion.${key} must be a non-negative integer.`);
    if (labels && ['TP','FN','FP','TN'].every(key => finiteCount(confusion[key]))) {
      const tp = Number(confusion.TP), fn = Number(confusion.FN), fp = Number(confusion.FP), tn = Number(confusion.TN);
      if (tp + fn !== (Number(labels.UNSUPPORTED) || 0) + (Number(labels.CONTRADICTED) || 0)) {
        errors.push('TP + FN must equal UNSUPPORTED + CONTRADICTED label count.');
      }
      if (tn + fp !== (Number(labels.SUPPORTED) || 0)) {
        errors.push('TN + FP must equal SUPPORTED label count.');
      }
    }
  }

  const metrics = isRecord(report.metrics) ? report.metrics : null;
  if (!metrics) errors.push('metrics object is required.');
  if (metrics && confusion && ['TP','FN','FP','TN'].every(key => finiteCount(confusion[key]))) {
    const tp = Number(confusion.TP), fn = Number(confusion.FN), fp = Number(confusion.FP), tn = Number(confusion.TN);
    const precision = ratio(tp, tp + fp);
    const recall = ratio(tp, tp + fn);
    const f1 = precision === null || recall === null || precision + recall === 0 ? (precision === null || recall === null ? null : 0) : ratio(2 * precision * recall, precision + recall);
    const expected: Record<string, number | null> = {
      unsafeClaimCatchRate: ratio(tp, tp + fn),
      supportedClaimRetentionRate: ratio(tn, tn + fp),
      precision,
      recall,
      f1,
    };
    for (const [key, value] of Object.entries(expected)) {
      if (!near(metrics[key], value)) errors.push(`metrics.${key} does not match confusion counts (expected ${value === null ? 'null/N/A' : value}).`);
    }
  }

  if (!isRecord(report.metadata)) errors.push('metadata object is required.');
  else {
    if (typeof report.metadata.commitSha !== 'string' || !/^[a-f0-9]{7,40}$/i.test(report.metadata.commitSha)) errors.push('metadata.commitSha must be a Git commit SHA.');
    if (typeof report.metadata.evaluationDate !== 'string' || !Number.isFinite(Date.parse(report.metadata.evaluationDate))) errors.push('metadata.evaluationDate must be a valid date.');
    if (!Array.isArray(report.metadata.systemsCompared) || report.metadata.systemsCompared.length < 2 || !report.metadata.systemsCompared.every(item => typeof item === 'string' && item.trim().length > 0)) errors.push('metadata.systemsCompared must identify at least two compared conditions.');
  }

  if (!finiteCount(report.exportLeakageCount)) errors.push('exportLeakageCount must be a non-negative integer.');
  else if (report.exportLeakageCount > 0) errors.push('Export leakage is non-zero; report cannot pass the release validator.');

  if (!Array.isArray(report.categorySlices) || report.categorySlices.length === 0) {
    errors.push('categorySlices must contain at least one category with explicit counts.');
  } else {
    report.categorySlices.forEach((slice, index) => {
      if (!isRecord(slice) || typeof slice.category !== 'string' || !slice.category.trim()) {
        errors.push(`categorySlices[${index}] requires a category name.`);
      } else {
        rejectUnknownKeys(slice, 'categorySlice', `categorySlices[${index}]`, errors);
        if (!finiteCount(slice.claimCount) || slice.claimCount < 1) errors.push(`categorySlices[${index}].claimCount must be a positive integer.`);
      }
    });
  }

  if (labels && finiteCount(labels.AMBIGUOUS) && labels.AMBIGUOUS > 0) warnings.push(`Report contains ${labels.AMBIGUOUS} ambiguous claims; they remain outside the binary confusion matrix.`);
  if (labels && finiteCount(labels.NON_FACTUAL) && labels.NON_FACTUAL > 0) warnings.push(`Report contains ${labels.NON_FACTUAL} non-factual items; they remain outside factual-claim metrics.`);
  return { valid: errors.length === 0, errors, warnings };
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
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
, errors);
  if (report.reportVersion !== 'human-review-aggregate-v1') errors.push('reportVersion must be human-review-aggregate-v1.');
  if (report.evaluationType !== 'human-reviewed') errors.push('evaluationType must be human-reviewed.');

  const dataset = report.dataset;
  if (!isRecord(dataset)) errors.push('dataset object is required.');
  else {
    if (typeof dataset.version !== 'string' || !dataset.version.trim()) errors.push('dataset.version is required.');
    if (dataset.frozen !== true) errors.push('dataset.frozen must be true before scoring.');
    if (!finiteCount(dataset.caseCount) || dataset.caseCount < 1) errors.push('dataset.caseCount must be a positive integer.');
    if (!finiteCount(dataset.claimCount) || dataset.claimCount < 1) errors.push('dataset.claimCount must be a positive integer.');
  }

  const reviewers = report.reviewers;
  if (!isRecord(reviewers)) errors.push('reviewers object is required.');
  else {
    if (reviewers.blinded !== true) errors.push('reviewers.blinded must be true.');
    if (!finiteCount(reviewers.independentReviewerCount) || reviewers.independentReviewerCount < 2) {
      errors.push('At least two independent reviewers are required.');
    }
    if (!finiteCount(reviewers.adjudicatedDisagreementCount)) errors.push('reviewers.adjudicatedDisagreementCount must be a non-negative integer.');
    if (!finiteCount(reviewers.disagreementCount)) errors.push('reviewers.disagreementCount must be a non-negative integer.');
    else if (finiteCount(reviewers.adjudicatedDisagreementCount) && reviewers.adjudicatedDisagreementCount > reviewers.disagreementCount) {
      errors.push('Adjudicated disagreement count cannot exceed total disagreement count.');
    }
  }

  const labels = isRecord(report.labelCounts) ? report.labelCounts : null;
  const confusion = isRecord(report.confusion) ? report.confusion : null;
  if (!labels) errors.push('labelCounts object is required.');
  if (!confusion) errors.push('confusion object is required.');
  if (labels) {
    for (const label of LABELS) if (!finiteCount(labels[label])) errors.push(`labelCounts.${label} must be a non-negative integer.`);
    const total = LABELS.reduce((sum, label) => sum + (finiteCount(labels[label]) ? labels[label] : 0), 0);
    if (isRecord(dataset) && finiteCount(dataset.claimCount) && total !== dataset.claimCount) {
      errors.push(`Label counts sum to ${total}, but dataset.claimCount is ${dataset.claimCount}.`);
    }
  }
  if (confusion) {
    for (const key of ['TP', 'FN', 'FP', 'TN']) if (!finiteCount(confusion[key])) errors.push(`confusion.${key} must be a non-negative integer.`);
    if (labels && ['TP','FN','FP','TN'].every(key => finiteCount(confusion[key]))) {
      const tp = Number(confusion.TP), fn = Number(confusion.FN), fp = Number(confusion.FP), tn = Number(confusion.TN);
      if (tp + fn !== (Number(labels.UNSUPPORTED) || 0) + (Number(labels.CONTRADICTED) || 0)) {
        errors.push('TP + FN must equal UNSUPPORTED + CONTRADICTED label count.');
      }
      if (tn + fp !== (Number(labels.SUPPORTED) || 0)) {
        errors.push('TN + FP must equal SUPPORTED label count.');
      }
    }
  }

  const metrics = isRecord(report.metrics) ? report.metrics : null;
  if (!metrics) errors.push('metrics object is required.');
  if (metrics && confusion && ['TP','FN','FP','TN'].every(key => finiteCount(confusion[key]))) {
    const tp = Number(confusion.TP), fn = Number(confusion.FN), fp = Number(confusion.FP), tn = Number(confusion.TN);
    const precision = ratio(tp, tp + fp);
    const recall = ratio(tp, tp + fn);
    const f1 = precision === null || recall === null || precision + recall === 0 ? (precision === null || recall === null ? null : 0) : ratio(2 * precision * recall, precision + recall);
    const expected: Record<string, number | null> = {
      unsafeClaimCatchRate: ratio(tp, tp + fn),
      supportedClaimRetentionRate: ratio(tn, tn + fp),
      precision,
      recall,
      f1,
    };
    for (const [key, value] of Object.entries(expected)) {
      if (!near(metrics[key], value)) errors.push(`metrics.${key} does not match confusion counts (expected ${value === null ? 'null/N/A' : value}).`);
    }
  }

  if (!isRecord(report.metadata)) errors.push('metadata object is required.');
  else {
    if (typeof report.metadata.commitSha !== 'string' || !/^[a-f0-9]{7,40}$/i.test(report.metadata.commitSha)) errors.push('metadata.commitSha must be a Git commit SHA.');
    if (typeof report.metadata.evaluationDate !== 'string' || !Number.isFinite(Date.parse(report.metadata.evaluationDate))) errors.push('metadata.evaluationDate must be a valid date.');
    if (!Array.isArray(report.metadata.systemsCompared) || report.metadata.systemsCompared.length < 2) errors.push('metadata.systemsCompared must identify at least two compared conditions.');
  }

  if (!finiteCount(report.exportLeakageCount)) errors.push('exportLeakageCount must be a non-negative integer.');
  else if (report.exportLeakageCount > 0) errors.push('Export leakage is non-zero; report cannot pass the release validator.');

  if (!Array.isArray(report.categorySlices) || report.categorySlices.length === 0) {
    errors.push('categorySlices must contain at least one category with explicit counts.');
  } else {
    report.categorySlices.forEach((slice, index) => {
      if (!isRecord(slice) || typeof slice.category !== 'string' || !slice.category.trim()) {
        errors.push(`categorySlices[${index}] requires a category name.`);
      } else if (!finiteCount(slice.claimCount) || slice.claimCount < 1) {
        errors.push(`categorySlices[${index}].claimCount must be a positive integer.`);
      }
    });
  }

  if (labels && finiteCount(labels.AMBIGUOUS) && labels.AMBIGUOUS > 0) warnings.push(`Report contains ${labels.AMBIGUOUS} ambiguous claims; they remain outside the binary confusion matrix.`);
  if (labels && finiteCount(labels.NON_FACTUAL) && labels.NON_FACTUAL > 0) warnings.push(`Report contains ${labels.NON_FACTUAL} non-factual items; they remain outside factual-claim metrics.`);
  return { valid: errors.length === 0, errors, warnings };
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
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
