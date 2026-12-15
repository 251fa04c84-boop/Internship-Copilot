import { runClaimVerificationBenchmark } from '../src/utils/claimBenchmark.ts';

const report = runClaimVerificationBenchmark();
console.log(JSON.stringify(report, null, 2));
if (report.cases.some((item) => !item.correct)) {
  console.error('Synthetic claim benchmark contains regression failures.');
  process.exitCode = 1;
}
