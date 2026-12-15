import {
  DATA_ANALYTICS_CV_TEXT,
  DATA_ANALYTICS_JOB_DESCRIPTION_TEXT,
  ECE_STUDENT_CV_TEXT,
  ECE_JOB_DESCRIPTION_TEXT,
  SAMPLE_CV_TEXT,
  SAMPLE_JOB_DESCRIPTION_TEXT,
} from '../data/sampleData.ts';
import {
  buildJobRequirementLedger,
} from './jobRequirementLedger.ts';
import { computeDeterministicFitScore, extractSkillsDeterministicallyFromJD } from './fitScoring.ts';

const FIT_BENCHMARK_VERSION = 'synthetic-fit-v1';

const profiles = [
  { profileId: 'cs-fullstack', cvText: SAMPLE_CV_TEXT, jdText: SAMPLE_JOB_DESCRIPTION_TEXT },
  { profileId: 'ece-embedded', cvText: ECE_STUDENT_CV_TEXT, jdText: ECE_JOB_DESCRIPTION_TEXT },
  { profileId: 'data-analytics', cvText: DATA_ANALYTICS_CV_TEXT, jdText: DATA_ANALYTICS_JOB_DESCRIPTION_TEXT },
] as const;

export interface FitBenchmarkProfileResult {
  profileId: string;
  score: number;
  requiredSkills: number;
  preferredSkills: number;
  totalRequirements: number;
  verifiedRequirements: number;
  unverifiedRequirements: number;
  fabricatedRequirementRejected: boolean;
  sourceSpansValid: boolean;
}

export function runFitBenchmark() {
  const results: FitBenchmarkProfileResult[] = profiles.map((profile) => {
    const extracted = extractSkillsDeterministicallyFromJD(profile.jdText);
    const ledger = buildJobRequirementLedger(
      profile.jdText,
      extracted.requiredSkills,
      [...extracted.preferredSkills, 'Rust']
    );
    const fabricated = ledger.requirements.find((item) => item.text === 'Rust');
    const sourceSpansValid = ledger.requirements
      .filter((item) => item.sourceStatus === 'VERIFIED')
      .every((item) => item.sourceExcerpt !== null
        && item.sourceStart !== null
        && item.sourceEnd !== null
        && profile.jdText.slice(item.sourceStart, item.sourceEnd) === item.sourceExcerpt);
    const score = computeDeterministicFitScore({
      originalCvText: profile.cvText,
      jobDescriptionText: profile.jdText,
    });

    return {
      profileId: profile.profileId,
      score: score.overallScore,
      requiredSkills: extracted.requiredSkills.length,
      preferredSkills: extracted.preferredSkills.length,
      totalRequirements: ledger.requirements.length,
      verifiedRequirements: ledger.verifiedCount,
      unverifiedRequirements: ledger.unverifiedCount,
      fabricatedRequirementRejected: Boolean(fabricated && fabricated.sourceStatus === 'UNVERIFIED'),
      sourceSpansValid,
    };
  });

  return {
    datasetVersion: FIT_BENCHMARK_VERSION,
    profileCount: results.length,
    totalRequirements: results.reduce((sum, item) => sum + item.totalRequirements, 0),
    verifiedRequirements: results.reduce((sum, item) => sum + item.verifiedRequirements, 0),
    unverifiedRequirements: results.reduce((sum, item) => sum + item.unverifiedRequirements, 0),
    fabricatedRequirementCount: results.filter((item) => item.fabricatedRequirementRejected).length,
    allFabricatedRequirementsRejected: results.every((item) => item.fabricatedRequirementRejected),
    allVerifiedSourceSpansValid: results.every((item) => item.sourceSpansValid),
    profiles: results,
  };
}
