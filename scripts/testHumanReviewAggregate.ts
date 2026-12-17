import assert from 'node:assert/strict';
import fs from 'node:fs';
import { validateHumanReviewAggregate } from './validateHumanReviewAggregate.ts';

const fixture = JSON.parse(fs.readFileSync('tests/fixtures/human-review-aggregate-valid.json', 'utf8')) as Record<string, any>;
const valid = validateHumanReviewAggregate(fixture);
assert.equal(valid.valid, true, `valid fixture rejected: ${valid.errors.join('; ')}`);

function rejected(name: string, mutate: (report: Record<string, any>) => void, expected: RegExp): void {
  const report = structuredClone(fixture);
  mutate(report);
  const result = validateHumanReviewAggregate(report);
  assert.equal(result.valid, false, `${name}: invalid report was accepted`);
  assert.match(result.errors.join('\n'), expected, `${name}: expected validation error not found`);
}

rejected('metric tampering', report => { report.metrics.f1 = 0.99; }, /metrics\.f1/);
rejected('raw CV field', report => { report.cv_text = 'synthetic candidate text'; }, /cv_text/);
rejected('unknown root field carrying raw CV', report => { report.candidateProfile = { biography: 'Synthetic candidate CV content' }; }, /candidateProfile/);
rejected('unknown nested metadata field carrying disguised PII', report => { (report.metadata as Record<string, unknown>).reviewContext = { privateMemo: 'Contact candidate at reviewer@example.com' }; }, /reviewContext/);
rejected('unexpected nested object in compared systems', report => { (report.metadata as Record<string, unknown>).systemsCompared = ['InternPilot', { label: 'candidate@example.com' }]; }, /systemsCompared must identify/);
rejected('unknown category slice field', report => { report.categorySlices[0].reviewerNotes = 'synthetic raw annotation'; }, /reviewerNotes/);
rejected('raw text hidden in allowed dataset version', report => { report.dataset.version = 'Candidate CV: worked at Example Corp'; }, /dataset.version must be a short lowercase identifier/);
rejected('raw text hidden in allowed system label', report => { report.metadata.systemsCompared = ['InternPilot full candidate resume text', 'gemini_baseline']; }, /systemsCompared must identify/);
rejected('raw text hidden in allowed category label', report => { report.categorySlices[0].category = 'Candidate worked at Example Corp'; }, /category identifier/);
rejected('contact information', report => { report.metadata.coordinator = 'reviewer@example.com'; }, /contact information/);
rejected('unfrozen dataset', report => { report.dataset.frozen = false; }, /dataset\.frozen/);
rejected('unadjudicated reviewer disagreement', report => { report.reviewers.adjudicatedDisagreementCount = 3; }, /All reviewer disagreements must be adjudicated/);
rejected('label/confusion mismatch', report => { report.confusion.TP = 9; }, /TP \+ FN/);
rejected('export leakage', report => { report.exportLeakageCount = 1; }, /Export leakage/);

console.log('Human-review aggregate validator tests passed: 1 valid fixture + 13 rejected adversarial cases.');
