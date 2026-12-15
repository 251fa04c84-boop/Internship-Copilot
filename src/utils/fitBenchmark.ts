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

  { profileId: 'java-backend', cvText: 'EDUCATION\nB.Tech Computer Science, Fictional University (2023-2027)\nSKILLS\nJava, SQL\nPROJECTS\nLedger API\n- Developed a Java backend API with SQL persistence and automated tests.', jdText: 'ROLE: Java Backend Intern\nREQUIRED SKILLS & QUALIFICATIONS:\n- Proficiency in Java and SQL.\nPREFERRED SKILLS:\n- Docker experience.' },
  { profileId: 'python-automation', cvText: 'EDUCATION\nB.Tech Information Technology, Fictional College (2023-2027)\nSKILLS\nPython, SQL\nPROJECTS\nReportFlow\n- Automated Python data cleanup and SQL validation for weekly reports.', jdText: 'ROLE: Automation Intern\nREQUIRED SKILLS & QUALIFICATIONS:\n- Proficiency in Python and SQL.\nPREFERRED SKILLS:\n- AWS experience.' },
  { profileId: 'react-frontend', cvText: 'EDUCATION\nB.Tech Computer Science, Fictional Institute (2023-2027)\nSKILLS\nReact, TypeScript\nPROJECTS\nStudyBoard\n- Built a React and TypeScript study dashboard with reusable components.', jdText: 'ROLE: Frontend Intern\nREQUIRED SKILLS & QUALIFICATIONS:\n- Experience with React and TypeScript.\nPREFERRED SKILLS:\n- Node.js experience.' },
  { profileId: 'cpp-systems', cvText: 'EDUCATION\nB.Tech Computer Engineering, Fictional University (2023-2027)\nSKILLS\nC++, Linux\nPROJECTS\nQueueLab\n- Implemented a C++ queue simulator and tested memory-safe data structures.', jdText: 'ROLE: Systems Intern\nREQUIRED SKILLS & QUALIFICATIONS:\n- Proficiency in C++ and Linux.\nPREFERRED SKILLS:\n- Python experience.' },
  { profileId: 'verilog-fpga', cvText: 'EDUCATION\nB.Tech Electronics, Fictional Technical University (2023-2027)\nSKILLS\nVerilog, MATLAB\nPROJECTS\nSignalCore\n- Designed Verilog modules and compared signal outputs with MATLAB models.', jdText: 'ROLE: FPGA Intern\nREQUIRED SKILLS & QUALIFICATIONS:\n- Knowledge of Verilog and MATLAB.\nPREFERRED SKILLS:\n- C++ experience.' },
  { profileId: 'cloud-ops', cvText: 'EDUCATION\nB.Tech Information Technology, Fictional Institute (2023-2027)\nSKILLS\nAWS, Docker\nPROJECTS\nDeployLab\n- Containerized a demo service with Docker and deployed test workloads on AWS.', jdText: 'ROLE: Cloud Operations Intern\nREQUIRED SKILLS & QUALIFICATIONS:\n- Hands-on AWS and Docker knowledge.\nPREFERRED SKILLS:\n- Python experience.' },
  { profileId: 'database-engineering', cvText: 'EDUCATION\nB.Tech Computer Science, Fictional College (2023-2027)\nSKILLS\nPostgreSQL, SQL\nPROJECTS\nQueryBench\n- Tuned PostgreSQL queries and wrote SQL reports for a sample inventory database.', jdText: 'ROLE: Database Intern\nREQUIRED SKILLS & QUALIFICATIONS:\n- Working knowledge of PostgreSQL and SQL.\nPREFERRED SKILLS:\n- Python experience.' },
  { profileId: 'node-api', cvText: 'EDUCATION\nB.Tech Software Engineering, Fictional University (2023-2027)\nSKILLS\nNode.js, TypeScript\nPROJECTS\nCampus API\n- Developed Node.js API routes with TypeScript and request validation.', jdText: 'ROLE: API Engineering Intern\nREQUIRED SKILLS & QUALIFICATIONS:\n- Experience with Node.js and TypeScript.\nPREFERRED SKILLS:\n- PostgreSQL experience.' },
  { profileId: 'data-science', cvText: 'EDUCATION\nB.Sc Data Science, Fictional Institute (2023-2026)\nSKILLS\nPython, SQL\nPROJECTS\nTrendLab\n- Analyzed sample sales data with Python and SQL to identify monthly trends.', jdText: 'ROLE: Data Science Intern\nREQUIRED SKILLS & QUALIFICATIONS:\n- Strong Python and SQL skills.\nPREFERRED SKILLS:\n- MATLAB experience.' },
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
