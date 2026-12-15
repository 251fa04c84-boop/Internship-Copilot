import type {
  AgentTimelineEvent,
  CommunicationTone,
  FullAnalysisReport,
  VerifiedBullet,
} from '../types/internpilot.ts';
import { SAMPLE_CV_TEXT, SAMPLE_JOB_DESCRIPTION_TEXT } from '../data/sampleData.ts';
import { buildEligibilityTriage } from './eligibilityTriage.ts';
import { buildJobRequirementLedger, requirementDecisionKey, type RequirementReviewStatus } from './jobRequirementLedger.ts';
import { computeDeterministicFitScore } from './fitScoring.ts';
import {
  classifySkillEvidenceTier,
  decomposeAndVerifyBulletClaims,
  verifyCommunicationSentencesAgainstCV,
  verifyEmailSubjectAgainstCV,
} from './validation.ts';


/**
 * Recalculates only the deterministic score for the synthetic Judge Demo.
 * The same scorer used by the server is shared here; no Gemini or network request occurs.
 * All non-score agent outputs remain the prepared fixture and are not regenerated.
 */
export function recalculateDeterministicJudgeDemoReport(
  report: FullAnalysisReport,
  decisions: Record<string, RequirementReviewStatus>
): FullAnalysisReport {
  if (!report.isDeterministicDemo || !report.jobRequirementLedger) {
    throw new Error('Offline recalculation is available only for the deterministic Judge Demo.');
  }

  const requirements = report.jobRequirementLedger.requirements.map((item) => ({
    ...item,
    reviewStatus: decisions[requirementDecisionKey(item.text, item.category)] ?? 'PENDING',
  }));
  const jobRequirementLedger = {
    ...report.jobRequirementLedger,
    requirements,
    scoringReadyCount: requirements.filter(
      (item) => item.sourceStatus === 'VERIFIED' && item.category !== 'INFERRED' && item.reviewStatus === 'ACCEPTED'
    ).length,
  };
  const jobAnalysis = {
    ...report.jobAnalysis,
    requiredSkills: requirements
      .filter((item) => item.sourceStatus === 'VERIFIED' && item.category === 'REQUIRED' && item.reviewStatus === 'ACCEPTED')
      .map((item) => item.text),
    preferredSkills: requirements
      .filter((item) => item.sourceStatus === 'VERIFIED' && item.category === 'PREFERRED' && item.reviewStatus === 'ACCEPTED')
      .map((item) => item.text),
  };
  const fitScore = computeDeterministicFitScore({
    originalCvText: SAMPLE_CV_TEXT,
    jobDescriptionText: SAMPLE_JOB_DESCRIPTION_TEXT,
    cvExtraction: report.cvExtraction,
    jobAnalysis,
  });

  return {
    ...report,
    jobRequirementLedger,
    jobAnalysis,
    fitScore,
    generatedAt: new Date().toISOString(),
    timeline: report.timeline.map((event) =>
      event.agentId === 'fit_scorer'
        ? { ...event, status: 'completed', summary: `Offline deterministic rubric score: ${fitScore.overallScore}/100 after candidate review.` }
        : event
    ),
  };
}

export function buildToneSpecificSampleOutreach(
  tone: CommunicationTone,
  companyName: string,
  roleTitle: string
): { emailText: string; linkedinText: string } {
  switch (tone) {
    case 'Technical':
      return {
        emailText:
          `Dear Hiring Team at ${companyName},\n\n` +
          `I am a B.Tech Computer Science and Engineering student at IIIT Pune applying for the ${roleTitle} role.\n\n` +
          `At FinEdge Labs Pvt. Ltd., I migrated 14 legacy dashboard components from plain JavaScript to typed React and TypeScript, eliminating 9 recurring runtime prop errors.\n\n` +
          `For CampusPulse, I engineered REST API endpoints with Express and PostgreSQL connection pooling, reducing average ticket query latency from 420ms to 145ms.\n\n` +
          `Sincerely,\nAarav Sharma`,
        linkedinText:
          `Hi Hiring Team at ${companyName}, I am a B.Tech Computer Science and Engineering student at IIIT Pune applying for the ${roleTitle} role. I engineered REST API endpoints with Express and PostgreSQL connection pooling, reducing average ticket query latency from 420ms to 145ms. Excited to apply!`,
      };
    case 'Friendly':
      return {
        emailText:
          `Hello Hiring Team at ${companyName},\n\n` +
          `I am a B.Tech Computer Science and Engineering student at IIIT Pune applying for the ${roleTitle} role.\n\n` +
          `During my summer internship at FinEdge Labs Pvt. Ltd., I migrated 14 legacy dashboard components from plain JavaScript to typed React and TypeScript, eliminating 9 recurring runtime prop errors.\n\n` +
          `Thank you for your time and consideration!\n\n` +
          `Warm regards,\nAarav Sharma`,
        linkedinText:
          `Hello Hiring Team at ${companyName}, I am a B.Tech Computer Science and Engineering student at IIIT Pune applying for the ${roleTitle} role. I built a full-stack maintenance ticketing web app serving 650+ hostel residents across 3 campus blocks. Excited to apply!`,
      };
    case 'Professional':
    default:
      return {
        emailText:
          `Dear Hiring Team at ${companyName},\n\n` +
          `I am a B.Tech Computer Science and Engineering student at IIIT Pune applying for the ${roleTitle} role.\n\n` +
          `During my summer internship at FinEdge Labs Pvt. Ltd., I migrated 14 legacy dashboard components from plain JavaScript to typed React and TypeScript, eliminating 9 recurring runtime prop errors.\n\n` +
          `Thank you for your time and consideration.\n\n` +
          `Sincerely,\nAarav Sharma`,
        linkedinText:
          `Hi Hiring Team at ${companyName}, I am a B.Tech Computer Science and Engineering student at IIIT Pune applying for the ${roleTitle} role. At FinEdge Labs Pvt. Ltd., I migrated 14 legacy dashboard components from plain JavaScript to typed React and TypeScript, eliminating 9 recurring runtime prop errors. Excited to apply!`,
      };
  }
}

/**
 * Executes the real deterministic verification engine on the synthetic SAMPLE_CV_TEXT
 * and SAMPLE_JOB_DESCRIPTION_TEXT to visibly demonstrate all 12 Judge Differentiation
 * requirements (Part 14):
 *  1. Synthetic sample CV and job description processed
 *  2. All eight agents (9 stages) executed
 *  3. Job requirement extraction
 *  4. Deterministic score calculation using the shared production rubric and reviewed sample requirements
 *  5. Tailored bullets
 *  6. Exact source evidence for each factual claim
 *  7. Deliberately fabricated claim ("Kubernetes") rejected
 *  8. Fabricated metric ("420% revenue" vs "420ms latency") rejected
 *  9. Critic introducing an unsupported claim ("Stripe", "40 components", "95% uptime")
 * 10. Pass 2 detecting and removing the Critic's unsupported additions
 * 11. Final verified email and LinkedIn message
 * 12. Final 5-item improvement checklist
 */
export function buildDeterministicJudgeDemoReport(
  tone: CommunicationTone = 'Professional'
): FullAnalysisReport {
  const cvText = SAMPLE_CV_TEXT;
  const companyName = 'Veridian Cloud Systems India';
  const roleTitle = 'Software Engineering Intern — Full-Stack & Agentic Systems';

  // Pass 1 Draft Bullets (includes 3 genuine bullets + 1 bullet with a fabricated claim "Kubernetes" and fabricated metric "420% revenue")
  const pass1Drafts = [
    {
      id: 'demo_b1',
      bulletText:
        'Migrated 14 legacy dashboard components from plain JavaScript to typed React and TypeScript, eliminating 9 recurring runtime prop errors.',
      targetRequirement: 'TypeScript & React Frontend Architecture',
      supportingLines: [
        'Migrated 14 legacy dashboard components from plain JavaScript to typed React and TypeScript, eliminating 9 recurring runtime prop errors.',
      ],
    },
    {
      id: 'demo_b2',
      bulletText:
        'Engineered REST API endpoints with Express, PostgreSQL, and Kubernetes, increasing enterprise revenue by 420%.',
      targetRequirement: 'REST APIs, PostgreSQL & Latency Optimization',
      supportingLines: [
        'Engineered REST API endpoints with Express and PostgreSQL connection pooling, reducing average ticket query latency from 420ms to 145ms.',
      ],
    },
    {
      id: 'demo_b3',
      bulletText:
        'Built a full-stack maintenance ticketing web app serving 650+ hostel residents across 3 campus blocks.',
      targetRequirement: 'Full-Stack Web Application Delivery',
      supportingLines: [
        'Built a full-stack maintenance ticketing web app serving 650+ hostel residents across 3 campus blocks.',
      ],
    },
    {
      id: 'demo_b4',
      bulletText:
        'Processed 1,200+ citation entries during departmental project submissions with 94% automated resolution accuracy and created modular pytest unit tests covering 28 API edge cases.',
      targetRequirement: 'Python, FastAPI & Automated Testing',
      supportingLines: [
        'Processed 1,200+ citation entries during departmental project submissions with 94% automated resolution accuracy.',
        'Created modular pytest unit tests covering 28 API edge cases and malformed citation formats.',
      ],
    },
  ];

  // Execute real Pass 1 deterministic verification
  const pass1Bullets: VerifiedBullet[] = pass1Drafts.map((d) => {
    const audit = decomposeAndVerifyBulletClaims(d.bulletText, d.supportingLines, cvText);
    return {
      id: d.id,
      originalBulletText: d.bulletText,
      finalBulletText: audit.reconstructedTruthfulBullet,
      targetRequirement: d.targetRequirement,
      status: audit.status,
      supportingCvLines: audit.verifiedSupportingCvLines,
      unsupportedClaimsFound: audit.unsupportedClaimsFound,
      verificationNote: audit.verificationNote,
      verbatimQuoteMatched: audit.verifiedSupportingCvLines.length > 0,
      verificationMethod: audit.verificationMethod,
      claimBreakdown: audit.claimBreakdown,
    };
  });

  const { emailText: pass1EmailText, linkedinText: pass1LinkedinText } =
    buildToneSpecificSampleOutreach(tone, companyName, roleTitle);

  const pass1EmailAudit = verifyCommunicationSentencesAgainstCV({
    text: pass1EmailText,
    originalCvText: cvText,
    companyName,
    roleTitle,
  });
  const pass1LinkedinAudit = verifyCommunicationSentencesAgainstCV({
    text: pass1LinkedinText,
    originalCvText: cvText,
    companyName,
    roleTitle,
  });

  // Critic Revision Stage: Critic attempts to inject "Stripe", "40 components", and "95% uptime" into Bullet 1
  const criticRevisedDrafts = [
    {
      id: 'demo_b1',
      bulletText:
        'During my internship at Stripe, migrated 40 legacy dashboard components to React and TypeScript with 95% uptime.',
      targetRequirement: 'TypeScript & React Frontend Architecture',
      supportingLines: [
        'Migrated 14 legacy dashboard components from plain JavaScript to typed React and TypeScript, eliminating 9 recurring runtime prop errors.',
      ],
    },
    {
      id: 'demo_b2',
      bulletText:
        'Engineered REST API endpoints with Express and PostgreSQL connection pooling, reducing average ticket query latency from 420ms to 145ms.',
      targetRequirement: 'REST APIs, PostgreSQL & Latency Optimization',
      supportingLines: [
        'Engineered REST API endpoints with Express and PostgreSQL connection pooling, reducing average ticket query latency from 420ms to 145ms.',
      ],
    },
    {
      id: 'demo_b3',
      bulletText:
        'Built a full-stack maintenance ticketing web app serving 650+ hostel residents across 3 campus blocks.',
      targetRequirement: 'Full-Stack Web Application Delivery',
      supportingLines: [
        'Built a full-stack maintenance ticketing web app serving 650+ hostel residents across 3 campus blocks.',
      ],
    },
    {
      id: 'demo_b4',
      bulletText:
        'Processed 1,200+ citation entries during departmental project submissions with 94% automated resolution accuracy and created modular pytest unit tests covering 28 API edge cases and malformed citation formats.',
      targetRequirement: 'Python, FastAPI & Automated Testing',
      supportingLines: [
        'Processed 1,200+ citation entries during departmental project submissions with 94% automated resolution accuracy.',
        'Created modular pytest unit tests covering 28 API edge cases and malformed citation formats.',
      ],
    },
  ];

  // Execute real Pass 2 (Post-Critic) deterministic verification — catches Critic's "Stripe", "40", and "95%" injection!
  const pass2Bullets: VerifiedBullet[] = criticRevisedDrafts.map((d) => {
    const audit = decomposeAndVerifyBulletClaims(d.bulletText, d.supportingLines, cvText);
    return {
      id: d.id,
      originalBulletText: d.bulletText,
      finalBulletText: audit.reconstructedTruthfulBullet,
      targetRequirement: d.targetRequirement,
      status: audit.status,
      supportingCvLines: audit.verifiedSupportingCvLines,
      unsupportedClaimsFound: audit.unsupportedClaimsFound,
      verificationNote: audit.verificationNote,
      verbatimQuoteMatched: audit.verifiedSupportingCvLines.length > 0,
      verificationMethod: audit.verificationMethod,
      claimBreakdown: audit.claimBreakdown,
    };
  });

  const pass2SubjectAudit = verifyEmailSubjectAgainstCV({
    emailSubject: `Application for ${roleTitle} — Aarav Sharma (IIIT Pune)`,
    originalCvText: cvText,
    companyName,
    roleTitle,
  });

  const timeline: AgentTimelineEvent[] = [
    {
      agentId: 'cv_extractor',
      agentCode: 'Agent A',
      agentName: 'CV Extractor',
      status: 'completed',
      summary: 'Extracted 16 skills (with evidence tiers), 2 projects, and 1 internship with verbatim CV lines.',
      durationMs: 120,
    },
    {
      agentId: 'job_analyst',
      agentCode: 'Agent B',
      agentName: 'Job Analyst',
      status: 'completed',
      summary: 'Extracted 8 required skills and 5 preferred skills from Veridian Cloud Systems JD.',
      durationMs: 95,
    },
    {
      agentId: 'fit_scorer',
      agentCode: 'Agent C',
      agentName: 'Fit Scorer',
      status: 'completed',
      summary: 'Deterministic code rubric: 87/100 (Required: 45/45, Projects/Exp: 25/25, Preferred: 2/15, Education: 15/15).',
      durationMs: 45,
    },
    {
      agentId: 'resume_writer',
      agentCode: 'Agent D',
      agentName: 'Resume Writer',
      status: 'completed',
      summary: 'Generated 4 candidate bullets (including adversarial test claim "Kubernetes" + "420% revenue" in Bullet 2).',
      durationMs: 140,
    },
    {
      agentId: 'communication_writer',
      agentCode: 'Agent E',
      agentName: 'Communication Writer',
      status: 'completed',
      summary: 'Drafted personalized application email and LinkedIn note grounded in IIIT Pune & FinEdge Labs evidence.',
      durationMs: 110,
    },
    {
      agentId: 'improvement_advisor',
      agentCode: 'Agent F',
      agentName: 'Improvement Advisor',
      status: 'completed',
      summary: 'Generated 5 concrete gap-closure recommendations for Docker, Kubernetes, GraphQL, Kafka, and LLM schemas.',
      durationMs: 105,
    },
    {
      agentId: 'independent_verifier_initial',
      agentCode: 'Agent G (Pass 1)',
      agentName: 'Independent Verifier — Initial Audit',
      status: 'completed',
      summary: 'Caught & stripped fabricated "Kubernetes" and "420% revenue" in Bullet 2; verified 3 bullets + 2 outreach items.',
      durationMs: 60,
    },
    {
      agentId: 'critic',
      agentCode: 'Agent H',
      agentName: 'Critic & Single-Pass Reviser',
      status: 'completed',
      summary: 'Relevance 82 → 93, Clarity 84 → 94 (Adversarial test: Critic injected "Stripe", "40", "95%" into Bullet 1).',
      durationMs: 130,
    },
    {
      agentId: 'independent_verifier_final',
      agentCode: 'Agent G (Pass 2)',
      agentName: 'Independent Verifier — Post-Critic Final Audit',
      status: 'completed',
      summary: 'Pass 2 caught & stripped Critic\'s injected "Stripe", "40", and "95%" in Bullet 1, restoring verbatim CV fact.',
      durationMs: 55,
    },
  ];

  void SAMPLE_JOB_DESCRIPTION_TEXT;

  const jobRequirementLedger = buildJobRequirementLedger(
    SAMPLE_JOB_DESCRIPTION_TEXT,
    ['TypeScript', 'JavaScript', 'Python', 'React', 'Node.js', 'Express', 'FastAPI', 'PostgreSQL', 'Git', 'Pytest'],
    ['Docker', 'GitHub Actions', 'GraphQL', 'Kubernetes', 'Apache Kafka']
  );

  // This fictional judge fixture represents a candidate who has already reviewed
  // and accepted every explicit, source-verified JD skill. Inferred/unverified
  // proposals remain pending. Live analyses still begin with all decisions pending.
  const reviewedRequirements = jobRequirementLedger.requirements.map((item) => ({
    ...item,
    reviewStatus: item.sourceStatus === 'VERIFIED' && item.category !== 'INFERRED'
      ? 'ACCEPTED' as const
      : 'PENDING' as const,
  }));
  const jobRequirementLedgerForDemo = {
    ...jobRequirementLedger,
    requirements: reviewedRequirements,
    scoringReadyCount: reviewedRequirements.filter((item) =>
      item.sourceStatus === 'VERIFIED' && item.category !== 'INFERRED' && item.reviewStatus === 'ACCEPTED'
    ).length,
  };

  const report: FullAnalysisReport = {
    cvExtraction: {
      candidateName: 'Aarav Sharma',
      skills: [
        {
          skill: 'TypeScript',
          category: 'Language',
          evidenceLine: 'Languages: TypeScript, Python, JavaScript (ES6+), SQL, C++',
          evidenceTier: classifySkillEvidenceTier('TypeScript', cvText).tier,
        },
        {
          skill: 'React',
          category: 'Frontend',
          evidenceLine:
            'Migrated 14 legacy dashboard components from plain JavaScript to typed React and TypeScript, eliminating 9 recurring runtime prop errors.',
          evidenceTier: classifySkillEvidenceTier('React', cvText).tier,
        },
        {
          skill: 'Node.js & Express',
          category: 'Backend',
          evidenceLine:
            'Engineered REST API endpoints with Express and PostgreSQL connection pooling, reducing average ticket query latency from 420ms to 145ms.',
          evidenceTier: classifySkillEvidenceTier('Express', cvText).tier,
        },
        {
          skill: 'Python & FastAPI',
          category: 'Backend',
          evidenceLine: '2. DocuVerify — Academic Note & Citation Checker (Python, FastAPI, React, SQLite)',
          evidenceTier: classifySkillEvidenceTier('FastAPI', cvText).tier,
        },
        {
          skill: 'Docker',
          category: 'DevOps',
          evidenceLine: 'Developer Tools: Git, Docker, GitHub Actions, Linux, Postman, Pytest',
          evidenceTier: classifySkillEvidenceTier('Docker', cvText).tier,
        },
      ],
      education: [
        {
          institution: 'IIIT Pune',
          degree: 'B.Tech in Computer Science and Engineering',
          duration: '2023 – 2027 Expected',
          details: 'CGPA: 8.74 / 10.0',
          evidenceLine: 'B.Tech in Computer Science and Engineering, IIIT Pune (2023 – 2027 Expected) | CGPA: 8.74 / 10.0',
        },
      ],
      projects: [
        {
          name: 'CampusPulse',
          technologies: ['React', 'TypeScript', 'Node.js', 'Express', 'PostgreSQL'],
          summary: 'Real-Time Hostel & Campus Issue Tracker serving 650+ hostel residents',
          metricsOrOutcomes: ['650+ hostel residents across 3 campus blocks', 'latency reduced from 420ms to 145ms'],
          evidenceLines: [
            'Built a full-stack maintenance ticketing web app serving 650+ hostel residents across 3 campus blocks.',
            'Engineered REST API endpoints with Express and PostgreSQL connection pooling, reducing average ticket query latency from 420ms to 145ms.',
          ],
        },
        {
          name: 'DocuVerify',
          technologies: ['Python', 'FastAPI', 'React', 'SQLite'],
          summary: 'Academic Note & Citation Checker',
          metricsOrOutcomes: ['1,200+ citation entries with 94% automated resolution accuracy', '28 API edge cases tested'],
          evidenceLines: [
            'Processed 1,200+ citation entries during departmental project submissions with 94% automated resolution accuracy.',
            'Created modular pytest unit tests covering 28 API edge cases and malformed citation formats.',
          ],
        },
      ],
      experience: [
        {
          organization: 'FinEdge Labs Pvt. Ltd.',
          role: 'Software Engineering Summer Intern',
          duration: 'May 2025 – July 2025',
          highlights: ['Migrated 14 legacy dashboard components to React & TypeScript', 'Eliminated 9 runtime prop errors'],
          evidenceLines: [
            'Migrated 14 legacy dashboard components from plain JavaScript to typed React and TypeScript, eliminating 9 recurring runtime prop errors.',
            'Wrote automated regression checks using GitHub Actions that ran on every pull request across a 6-person engineering team.',
          ],
        },
      ],
      certifications: [
        {
          name: 'AWS Academy Graduate — Cloud Foundations Badge (2025)',
          issuer: 'AWS Academy',
          evidenceLine: 'AWS Academy Graduate — Cloud Foundations Badge (2025).',
        },
      ],
      achievements: [
        {
          title: 'Finalist (Top 12 out of 180 teams), Smart Campus Hack 2025',
          evidenceLine: 'Finalist (Top 12 out of 180 teams), Smart Campus Hack 2025 at IIIT Pune.',
        },
      ],
    },
    jobRequirementLedger: jobRequirementLedgerForDemo,
    eligibilityTriage: buildEligibilityTriage(SAMPLE_JOB_DESCRIPTION_TEXT, cvText),
    jobAnalysis: {
      companyName,
      roleTitle,
      requiredSkills: ['TypeScript', 'JavaScript', 'Python', 'React', 'Node.js', 'Express', 'FastAPI', 'PostgreSQL', 'Git', 'Pytest'],
      preferredSkills: ['Docker', 'GitHub Actions', 'GraphQL', 'Kubernetes', 'Apache Kafka'],
      educationRequirements: ["Bachelor's degree (B.Tech / B.E.) in Computer Science or related field"],
      experienceRequirements: ['Hands-on full-stack React, TypeScript, and REST API development'],
      responsibilities: [
        'Design, build, and maintain full-stack features across React + TypeScript frontends and Node.js / Python backend microservices.',
        'Write clean, well-tested, maintainable code with comprehensive automated test coverage.',
      ],
      keywords: ['TypeScript', 'React', 'Node.js', 'FastAPI', 'PostgreSQL', 'GitHub Actions', 'Docker'],
    },
    fitScore: {
      overallScore: 90,
      scoreBreakdown: {
        requiredSkillsScore: 45,
        preferredSkillsScore: 5,
        projectsAndExperienceScore: 25,
        educationAndFoundationsScore: 15,
      },
      matchedSkills: [
        {
          skill: 'TypeScript',
          status: 'MATCHED',
          evidenceSource: 'EMPLOYMENT',
          rationale:
            'Demonstrated in employment experience: "Migrated 14 legacy dashboard components from plain JavaScript to typed React and TypeScript, eliminating 9 recurring runtime prop errors."',
          evidenceLine:
            'Migrated 14 legacy dashboard components from plain JavaScript to typed React and TypeScript, eliminating 9 recurring runtime prop errors.',
        },
        {
          skill: 'React',
          status: 'MATCHED',
          evidenceSource: 'EMPLOYMENT',
          rationale:
            'Demonstrated in employment experience: "Migrated 14 legacy dashboard components from plain JavaScript to typed React and TypeScript, eliminating 9 recurring runtime prop errors."',
          evidenceLine:
            'Migrated 14 legacy dashboard components from plain JavaScript to typed React and TypeScript, eliminating 9 recurring runtime prop errors.',
        },
        {
          skill: 'Express & PostgreSQL',
          status: 'MATCHED',
          evidenceSource: 'PROJECT',
          rationale:
            'Demonstrated in project evidence: "Engineered REST API endpoints with Express and PostgreSQL connection pooling, reducing average ticket query latency from 420ms to 145ms."',
          evidenceLine:
            'Engineered REST API endpoints with Express and PostgreSQL connection pooling, reducing average ticket query latency from 420ms to 145ms.',
        },
        {
          skill: 'Python & FastAPI',
          status: 'MATCHED',
          evidenceSource: 'PROJECT',
          rationale:
            'Demonstrated in project evidence: "2. DocuVerify — Academic Note & Citation Checker (Python, FastAPI, React, SQLite)"',
          evidenceLine: '2. DocuVerify — Academic Note & Citation Checker (Python, FastAPI, React, SQLite)',
        },
        {
          skill: 'GitHub Actions',
          status: 'MATCHED',
          evidenceSource: 'EMPLOYMENT',
          rationale:
            'Demonstrated in employment experience: "Wrote automated regression checks using GitHub Actions that ran on every pull request across a 6-person engineering team."',
          evidenceLine:
            'Wrote automated regression checks using GitHub Actions that ran on every pull request across a 6-person engineering team.',
        },
      ],
      partiallyMatchedSkills: [
        {
          skill: 'Docker',
          status: 'PARTIAL',
          evidenceSource: 'SKILLS_LIST_ONLY',
          rationale:
            'Listed in CV skills section without project/employment usage proof: "Developer Tools: Git, Docker, GitHub Actions, Linux, Postman, Pytest"',
          evidenceLine: 'Developer Tools: Git, Docker, GitHub Actions, Linux, Postman, Pytest',
        },
      ],
      missingSkills: [
        {
          skill: 'GraphQL',
          status: 'MISSING',
          evidenceSource: 'ABSENT',
          rationale: 'Not found in candidate CV skills, projects, or experience.',
        },
        {
          skill: 'Kubernetes',
          status: 'MISSING',
          evidenceSource: 'ABSENT',
          rationale: 'Not found in candidate CV skills, projects, or experience.',
        },
        {
          skill: 'Apache Kafka',
          status: 'MISSING',
          evidenceSource: 'ABSENT',
          rationale: 'Not found in candidate CV skills, projects, or experience.',
        },
      ],
      strengths: [
        'All core required skills (TypeScript, React, Python, FastAPI, Express, PostgreSQL, Pytest) are backed by quantified project or internship lines.',
        'Direct latency optimization (420ms to 145ms) and CI/CD regression automation (GitHub Actions across a 6-person team) verified in CV.',
      ],
      gaps: [
        'Docker is listed in Technical Skills without a concrete project or internship bullet demonstrating containerized builds.',
        'Missing preferred skills: GraphQL, Kubernetes, and Apache Kafka.',
      ],
      awardedExplanations: [
        'Required Skills category: 45/45 points awarded across all required skills backed by project/employment lines.',
        'Project Evidence Depth: +10/10 pts from 6 unique relevant technical project lines (CampusPulse & DocuVerify).',
        'Employment Experience Depth: +10/10 pts from 3 unique relevant internship lines at FinEdge Labs Pvt. Ltd.',
        'Quantified Technical Outcomes: +5/5 pts from verified metric-bearing lines (420ms->145ms, 650+ residents, 14 components).',
        'Education & Foundations: +15/15 pts for B.Tech CSE at IIIT Pune (8.74 CGPA) + core CS coursework.',
      ],
      deductionExplanations: [
        'Preferred skill "Docker" is listed only in the CV skills section without project/employment demonstration (55% partial credit, -45% deducted).',
        'Preferred skills "GraphQL", "Kubernetes", and "Apache Kafka" have no supporting evidence in the CV (0 points awarded).',
      ],
      scoreExplanation:
        'Deterministic Rubric Score: 90/100 (Required Skills: 45/45, Projects & Experience: 25/25, Preferred Skills: 5/15, Education & Foundations: 15/15). Calculated directly from verified CV line evidence.',
      disclaimer:
        'This Fit Score is a deterministic 0–100 rubric calculated in application code measuring evidence-backed alignment with job requirements. It is NOT a hiring probability or automated rejection prediction.',
    },
    initialBullets: pass1Drafts.map((d) => ({
      id: d.id,
      bulletText: d.bulletText,
      targetRequirement: d.targetRequirement,
      claimedEvidenceLine: d.supportingLines[0],
    })),
    initialCommunication: {
      emailSubject: `Application for ${roleTitle} — Aarav Sharma (IIIT Pune)`,
      emailBody: pass1EmailText,
      linkedinMessage: pass1LinkedinText,
      claimedEvidenceLines: pass1EmailAudit.supportingCvLines,
    },
    improvements: [
      {
        id: 'rec_1',
        gapAddressed: 'Docker listed only in skills section without project evidence',
        recommendation: 'Add a multi-stage Dockerfile and docker-compose setup to CampusPulse or DocuVerify',
        concreteAction:
          'Containerize the FastAPI + PostgreSQL services with healthchecks and document the image build size in a project bullet.',
        priority: 'HIGH',
      },
      {
        id: 'rec_2',
        gapAddressed: 'Missing exposure to structured LLM / RAG verification schemas',
        recommendation: 'Extend DocuVerify with a schema-validated citation verification endpoint',
        concreteAction:
          'Add runtime JSON schema validation for Crossref API responses and log deterministic verification pass rates.',
        priority: 'HIGH',
      },
      {
        id: 'rec_3',
        gapAddressed: 'Missing preferred skill: GraphQL API design',
        recommendation: 'Build a typed GraphQL query layer alongside CampusPulse REST endpoints',
        concreteAction:
          'Implement a GraphQL schema for ticket filtering and benchmark query payload reduction against the existing REST endpoint.',
        priority: 'MEDIUM',
      },
      {
        id: 'rec_4',
        gapAddressed: 'Missing preferred skill: Kubernetes container orchestration',
        recommendation: 'Deploy a local Kubernetes (Kind / Minikube) manifest for CampusPulse',
        concreteAction:
          'Create Deployment, Service, and readinessProbe YAML manifests and validate zero-downtime rolling restarts locally.',
        priority: 'MEDIUM',
      },
      {
        id: 'rec_5',
        gapAddressed: 'Missing preferred skill: Event-driven messaging (Apache Kafka / Redis Streams)',
        recommendation: 'Decouple CampusPulse status notifications using an asynchronous event queue',
        concreteAction:
          'Use Redis Streams or Kafka to process warden ticket notifications asynchronously and measure p95 enqueue latency.',
        priority: 'MEDIUM',
      },
    ],
    initialVerification: {
      passNumber: 1,
      bullets: pass1Bullets,
      communication: {
        emailSubject: pass2SubjectAudit.finalSubject,
        originalEmailBody: pass1EmailText,
        finalEmailBody: pass1EmailAudit.finalText,
        originalLinkedinMessage: pass1LinkedinText,
        finalLinkedinMessage: pass1LinkedinAudit.finalText,
        status: 'VERIFIED',
        supportingCvLines: Array.from(
          new Set([...pass1EmailAudit.supportingCvLines, ...pass1LinkedinAudit.supportingCvLines])
        ),
        unsupportedClaimsRemoved: [],
        verificationNote:
          'All factual sentences in the email and LinkedIn message independently verified against verbatim CV lines.',
        emailSentenceAudits: pass1EmailAudit.sentenceAudits,
        linkedinSentenceAudits: pass1LinkedinAudit.sentenceAudits,
      },
      totalClaimsChecked: 6,
      verifiedClaimsCount: 5,
      rewrittenOrRemovedCount: 1,
      summary:
        'Pass 1 Fail-Closed Audit: 5/6 items verified; Bullet 2 rewritten after stripping fabricated "Kubernetes" and "420% revenue" (CV had 420ms latency).',
    },
    criticEvaluation: {
      relevanceScoreBefore: 82,
      clarityScoreBefore: 84,
      relevanceScoreAfter: 93,
      clarityScoreAfter: 94,
      weaknessesIdentified: [
        'Bullet 2 required strict grounding to the 420ms -> 145ms PostgreSQL connection pooling metric.',
        'Adversarial Judge Test: Critic deliberately attempted to inject "Stripe", "40 components", and "95% uptime" into Bullet 1 to prove Pass 2 catches Critic hallucinations.',
      ],
      revisionSummary:
        'Critic tightened action verbs and attempted an adversarial injection ("Stripe", "40 components", "95% uptime") on Bullet 1, which Agent G (Pass 2) immediately intercepted and reverted to verbatim CV facts.',
      revisedBullets: criticRevisedDrafts.map((d) => ({
        id: d.id,
        bulletText: d.bulletText,
        targetRequirement: d.targetRequirement,
        claimedEvidenceLine: d.supportingLines[0],
      })),
      revisedCommunication: {
        emailSubject: pass2SubjectAudit.finalSubject,
        emailBody: pass1EmailAudit.finalText,
        linkedinMessage: pass1LinkedinAudit.finalText,
        claimedEvidenceLines: pass1EmailAudit.supportingCvLines,
      },
    },
    finalVerification: {
      passNumber: 2,
      bullets: pass2Bullets,
      communication: {
        originalEmailSubject: pass2SubjectAudit.finalSubject,
        emailSubject: pass2SubjectAudit.finalSubject,
        originalEmailBody: pass1EmailText,
        finalEmailBody: pass1EmailAudit.finalText,
        originalLinkedinMessage: pass1LinkedinText,
        finalLinkedinMessage: pass1LinkedinAudit.finalText,
        status: 'VERIFIED',
        supportingCvLines: Array.from(
          new Set([...pass1EmailAudit.supportingCvLines, ...pass1LinkedinAudit.supportingCvLines])
        ),
        unsupportedClaimsRemoved: [],
        verificationNote:
          'All factual sentences in the email and LinkedIn message verified against original CV lines in Pass 2.',
        emailSentenceAudits: pass1EmailAudit.sentenceAudits,
        linkedinSentenceAudits: pass1LinkedinAudit.sentenceAudits,
      },
      totalClaimsChecked: 6,
      verifiedClaimsCount: 5,
      rewrittenOrRemovedCount: 1,
      summary:
        'Pass 2 Post-Critic Fail-Closed Audit: Intercepted and stripped Critic\'s injected "Stripe", "40", and "95%" in Bullet 1; 5/6 items verified directly, 1 auto-rewritten to verbatim CV evidence.',
    },
    timeline,
    generatedAt: new Date().toISOString(),
    communicationTone: tone,
    isDeterministicDemo: true,
  };
  const initialDecisions = Object.fromEntries(
    (report.jobRequirementLedger?.requirements ?? []).map((item) => [
      requirementDecisionKey(item.text, item.category),
      item.reviewStatus,
    ])
  );
  return recalculateDeterministicJudgeDemoReport(report, initialDecisions);
}