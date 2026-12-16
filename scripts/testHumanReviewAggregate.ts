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
rejected('raw CV field', report => { report.sourceCvText = 'synthetic candidate text'; }, /sourceCvText/);
rejected('contact information', report => { report.metadata.coordinator = 'reviewer@example.com'; }, /contact information/);
rejected('unfrozen dataset', report => { report.dataset.frozen = false; }, /dataset\.frozen/);
rejected('label/confusion mismatch', report => { report.confusion.TP = 9; }, /TP \+ FN/);
rejected('export leakage', report => { report.exportLeakageCount = 1; }, /Export leakage/);

console.log('Human-review aggregate validator tests passed: 1 valid fixture + 6 rejected adversarial cases.');
