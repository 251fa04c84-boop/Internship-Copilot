import { runFitBenchmark } from '../src/utils/fitBenchmark.ts';

const report = runFitBenchmark();
console.log(JSON.stringify(report, null, 2));

if (
  report.profileCount !== 12
  || report.fabricatedRequirementCount !== 12
  || !report.allFabricatedRequirementsRejected
  || !report.allVerifiedSourceSpansValid
  || report.profiles.some((profile) => profile.score < 0 || profile.score > 100)
) {
  console.error('Synthetic CV/JD fit benchmark failed its evidence and scoring invariants.');
  process.exitCode = 1;
}
