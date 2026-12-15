import { runAdversarialClaimBenchmark } from '../src/utils/adversarialClaimBenchmark.ts';

const report = runAdversarialClaimBenchmark();
console.log(JSON.stringify(report, null, 2));
if (report.totals.incorrect > 0) {
  console.error('Adversarial claim benchmark regression detected.');
  process.exit(1);
}
