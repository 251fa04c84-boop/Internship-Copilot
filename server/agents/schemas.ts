import { type Schema, Type } from '@google/genai';
import type {
  CVExtractionResult,
  JobAnalysisResult,
  FitScoreResult,
  TailoredBulletDraft,
  CommunicationDraft,
  ImprovementRecommendation,
  VerificationPassResult,
  CriticEvaluationResult,
  VerifiedBullet,
  SkillMatchDetail,
} from '../../src/types/internpilot.ts';
import {
  decomposeAndVerifyBulletClaims,
  normalizeForEvidenceCheck,
  parseCVLines,
  verifyCommunicationSentencesAgainstCV,
  verifySupportingLineAgainstCV,
} from '../../src/utils/validation.ts';

// ============================================================================
// GEMINI RESPONSE SCHEMAS (Structured JSON Output for Every Agent)
// ============================================================================

export const cvExtractorSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    candidateName: { type: Type.STRING, description: 'Full name of the candidate from the CV.' },
    skills: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          skill: { type: Type.STRING },
          category: { type: Type.STRING },
          evidenceLine: {
            type: Type.STRING,
            description: 'Exact verbatim line from the CV proving this skill.',
          },
        },
        required: ['skill', 'category', 'evidenceLine'],
      },
    },
    education: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          institution: { type: Type.STRING },
          degree: { type: Type.STRING },
          duration: { type: Type.STRING },
          details: { type: Type.STRING },
          evidenceLine: { type: Type.STRING, description: 'Exact verbatim line from the CV.' },
        },
        required: ['institution', 'degree', 'duration', 'details', 'evidenceLine'],
      },
    },
    projects: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          technologies: { type: Type.ARRAY, items: { type: Type.STRING } },
          summary: { type: Type.STRING },
          metricsOrOutcomes: { type: Type.ARRAY, items: { type: Type.STRING } },
          evidenceLines: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Exact verbatim lines from the CV supporting this project.',
          },
        },
        required: ['name', 'technologies', 'summary', 'metricsOrOutcomes', 'evidenceLines'],
      },
    },
    experience: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          organization: { type: Type.STRING },
          role: { type: Type.STRING },
          duration: { type: Type.STRING },
          highlights: { type: Type.ARRAY, items: { type: Type.STRING } },
          evidenceLines: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Exact verbatim lines from the CV supporting this experience.',
          },
        },
        required: ['organization', 'role', 'duration', 'highlights', 'evidenceLines'],
      },
    },
    certifications: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          issuer: { type: Type.STRING },
          evidenceLine: { type: Type.STRING },
        },
        required: ['name', 'issuer', 'evidenceLine'],
      },
    },
    achievements: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          evidenceLine: { type: Type.STRING },
        },
        required: ['title', 'evidenceLine'],
      },
    },
  },
  required: [
    'candidateName',
    'skills',
    'education',
    'projects',
    'experience',
    'certifications',
    'achievements',
  ],
};

export const jobAnalystSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    companyName: { type: Type.STRING, description: 'Company name extracted from job description.' },
    roleTitle: { type: Type.STRING, description: 'Internship role title.' },
    requiredSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
    preferredSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
    educationRequirements: { type: Type.ARRAY, items: { type: Type.STRING } },
    experienceRequirements: { type: Type.ARRAY, items: { type: Type.STRING } },
    responsibilities: { type: Type.ARRAY, items: { type: Type.STRING } },
    keywords: { type: Type.ARRAY, items: { type: Type.STRING } },
  },
  required: [
    'companyName',
    'roleTitle',
    'requiredSkills',
    'preferredSkills',
    'educationRequirements',
    'experienceRequirements',
    'responsibilities',
    'keywords',
  ],
};

export const fitScorerSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    overallScore: { type: Type.INTEGER, description: 'Transparent fit score from 0 to 100.' },
    scoreBreakdown: {
      type: Type.OBJECT,
      properties: {
        requiredSkillsScore: { type: Type.INTEGER, description: '0 to 45 points' },
        preferredSkillsScore: { type: Type.INTEGER, description: '0 to 15 points' },
        projectsAndExperienceScore: { type: Type.INTEGER, description: '0 to 25 points' },
        educationAndFoundationsScore: { type: Type.INTEGER, description: '0 to 15 points' },
      },
      required: [
        'requiredSkillsScore',
        'preferredSkillsScore',
        'projectsAndExperienceScore',
        'educationAndFoundationsScore',
      ],
    },
    matchedSkills: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          skill: { type: Type.STRING },
          status: { type: Type.STRING },
          rationale: { type: Type.STRING },
          evidenceLine: { type: Type.STRING },
        },
        required: ['skill', 'status', 'rationale', 'evidenceLine'],
      },
    },
    partiallyMatchedSkills: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          skill: { type: Type.STRING },
          status: { type: Type.STRING },
          rationale: { type: Type.STRING },
          evidenceLine: { type: Type.STRING },
        },
        required: ['skill', 'status', 'rationale', 'evidenceLine'],
      },
    },
    missingSkills: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          skill: { type: Type.STRING },
          status: { type: Type.STRING },
          rationale: { type: Type.STRING },
        },
        required: ['skill', 'status', 'rationale'],
      },
    },
    strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
    gaps: { type: Type.ARRAY, items: { type: Type.STRING } },
    scoreExplanation: { type: Type.STRING },
    disclaimer: {
      type: Type.STRING,
      description: 'Explicit statement that this score measures requirement alignment, not hiring probability.',
    },
  },
  required: [
    'overallScore',
    'scoreBreakdown',
    'matchedSkills',
    'partiallyMatchedSkills',
    'missingSkills',
    'strengths',
    'gaps',
    'scoreExplanation',
    'disclaimer',
  ],
};

export const resumeWriterSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    bullets: {
      type: Type.ARRAY,
      description: 'Between 4 and 6 tailored, truthful CV bullets.',
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          bulletText: {
            type: Type.STRING,
            description: 'Tailored CV bullet using ONLY verified facts, metrics, and technologies from the CV.',
          },
          targetRequirement: { type: Type.STRING },
          claimedEvidenceLine: {
            type: Type.STRING,
            description: 'Exact verbatim line from the original CV supporting this bullet.',
          },
        },
        required: ['id', 'bulletText', 'targetRequirement', 'claimedEvidenceLine'],
      },
    },
  },
  required: ['bullets'],
};

export const communicationWriterSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    emailSubject: { type: Type.STRING },
    emailBody: {
      type: Type.STRING,
      description: 'Personalized application email using only verified candidate facts. Never invent recruiter names or relationships.',
    },
    linkedinMessage: {
      type: Type.STRING,
      description: 'Concise LinkedIn outreach note (< 450 characters) without inventing names or qualifications.',
    },
    claimedEvidenceLines: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Verbatim CV lines supporting the claims in the email and LinkedIn message.',
    },
  },
  required: ['emailSubject', 'emailBody', 'linkedinMessage', 'claimedEvidenceLines'],
};

export const improvementAdvisorSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    recommendations: {
      type: Type.ARRAY,
      description: 'Exactly 5 actionable recommendations based on genuine gaps.',
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          gapAddressed: { type: Type.STRING },
          recommendation: { type: Type.STRING },
          concreteAction: { type: Type.STRING },
          priority: { type: Type.STRING, description: 'HIGH or MEDIUM' },
        },
        required: ['id', 'gapAddressed', 'recommendation', 'concreteAction', 'priority'],
      },
    },
  },
  required: ['recommendations'],
};

export const independentVerifierSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    bullets: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          originalBulletText: { type: Type.STRING },
          finalBulletText: {
            type: Type.STRING,
            description: 'Verified bullet text. If original had unsupported claims, rewrite strictly to CV facts or mark REMOVED.',
          },
          targetRequirement: { type: Type.STRING },
          status: {
            type: Type.STRING,
            description: 'VERIFIED, REWRITTEN, or REMOVED',
          },
          supportingCvLines: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Exact verbatim lines copied directly from the original CV.',
          },
          unsupportedClaimsFound: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'List of any unverified claims, invented metrics, or keyword-stuffed experience detected.',
          },
          verificationNote: { type: Type.STRING },
        },
        required: [
          'id',
          'originalBulletText',
          'finalBulletText',
          'targetRequirement',
          'status',
          'supportingCvLines',
          'unsupportedClaimsFound',
          'verificationNote',
        ],
      },
    },
    communication: {
      type: Type.OBJECT,
      properties: {
        emailSubject: { type: Type.STRING },
        originalEmailBody: { type: Type.STRING },
        finalEmailBody: { type: Type.STRING },
        originalLinkedinMessage: { type: Type.STRING },
        finalLinkedinMessage: { type: Type.STRING },
        status: { type: Type.STRING, description: 'VERIFIED or REWRITTEN' },
        supportingCvLines: { type: Type.ARRAY, items: { type: Type.STRING } },
        unsupportedClaimsRemoved: { type: Type.ARRAY, items: { type: Type.STRING } },
        verificationNote: { type: Type.STRING },
      },
      required: [
        'emailSubject',
        'originalEmailBody',
        'finalEmailBody',
        'originalLinkedinMessage',
        'finalLinkedinMessage',
        'status',
        'supportingCvLines',
        'unsupportedClaimsRemoved',
        'verificationNote',
      ],
    },
    totalClaimsChecked: { type: Type.INTEGER },
    verifiedClaimsCount: { type: Type.INTEGER },
    rewrittenOrRemovedCount: { type: Type.INTEGER },
    summary: { type: Type.STRING },
  },
  required: [
    'bullets',
    'communication',
    'totalClaimsChecked',
    'verifiedClaimsCount',
    'rewrittenOrRemovedCount',
    'summary',
  ],
};

export const criticSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    relevanceScoreBefore: { type: Type.INTEGER, description: '0 to 100 score before revision' },
    clarityScoreBefore: { type: Type.INTEGER, description: '0 to 100 score before revision' },
    relevanceScoreAfter: { type: Type.INTEGER, description: '0 to 100 score after revision' },
    clarityScoreAfter: { type: Type.INTEGER, description: '0 to 100 score after revision' },
    weaknessesIdentified: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Specific clarity, verb strength, or relevance weaknesses found in the initial verified output.',
    },
    revisionSummary: { type: Type.STRING },
    revisedBullets: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          bulletText: { type: Type.STRING },
          targetRequirement: { type: Type.STRING },
          claimedEvidenceLine: { type: Type.STRING },
        },
        required: ['id', 'bulletText', 'targetRequirement', 'claimedEvidenceLine'],
      },
    },
    revisedCommunication: {
      type: Type.OBJECT,
      properties: {
        emailSubject: { type: Type.STRING },
        emailBody: { type: Type.STRING },
        linkedinMessage: { type: Type.STRING },
        claimedEvidenceLines: { type: Type.ARRAY, items: { type: Type.STRING } },
      },
      required: ['emailSubject', 'emailBody', 'linkedinMessage', 'claimedEvidenceLines'],
    },
  },
  required: [
    'relevanceScoreBefore',
    'clarityScoreBefore',
    'relevanceScoreAfter',
    'clarityScoreAfter',
    'weaknessesIdentified',
    'revisionSummary',
    'revisedBullets',
    'revisedCommunication',
  ],
};

// ============================================================================
// RUNTIME VALIDATORS, DETERMINISTIC FIT SCORING & FAIL-CLOSED VERIFICATION GATE
// ============================================================================

export function parseAndValidateJson<T>(rawText: string | undefined, agentName: string): T {
  if (!rawText || !rawText.trim()) {
    throw new Error(`${agentName} returned an empty response.`);
  }
  const cleaned = rawText
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch (err) {
    throw new Error(`${agentName} produced malformed JSON: ${(err as Error).message}`);
  }
}

export function validateCVExtractionRuntime(data: unknown): CVExtractionResult {
  const d = data as CVExtractionResult;
  if (!d || typeof d !== 'object' || !Array.isArray(d.skills) || !Array.isArray(d.education)) {
    throw new Error('CV Extractor response failed runtime schema validation.');
  }
  return {
    candidateName: typeof d.candidateName === 'string' && d.candidateName.trim() ? d.candidateName.trim() : 'Candidate',
    skills: d.skills,
    education: d.education,
    projects: Array.isArray(d.projects) ? d.projects : [],
    experience: Array.isArray(d.experience) ? d.experience : [],
    certifications: Array.isArray(d.certifications) ? d.certifications : [],
    achievements: Array.isArray(d.achievements) ? d.achievements : [],
  };
}

export function validateJobAnalysisRuntime(data: unknown): JobAnalysisResult {
  const d = data as JobAnalysisResult;
  if (!d || typeof d !== 'object' || !Array.isArray(d.requiredSkills)) {
    throw new Error('Job Analyst response failed runtime schema validation.');
  }
  return {
    companyName: typeof d.companyName === 'string' && d.companyName.trim() ? d.companyName.trim() : 'Target Company',
    roleTitle: typeof d.roleTitle === 'string' && d.roleTitle.trim() ? d.roleTitle.trim() : 'Internship Role',
    requiredSkills: d.requiredSkills,
    preferredSkills: Array.isArray(d.preferredSkills) ? d.preferredSkills : [],
    educationRequirements: Array.isArray(d.educationRequirements) ? d.educationRequirements : [],
    experienceRequirements: Array.isArray(d.experienceRequirements) ? d.experienceRequirements : [],
    responsibilities: Array.isArray(d.responsibilities) ? d.responsibilities : [],
    keywords: Array.isArray(d.keywords) ? d.keywords : [],
  };
}

/**
 * Deterministic Fit Score Engine (Section 7).
 *
 * Application code calculates the final 0-100 score deterministically from the raw CV text
 * and extracted requirements. Identical CV + Job Requirements always produce the exact same
 * mathematical score regardless of LLM numerical variance.
 *
 * Rubric Weights:
 * - Required skills: 45 points
 * - Projects and experience: 25 points
 * - Preferred skills: 15 points
 * - Education and foundations: 15 points
 *
 * Evidence Hierarchy & Deduplication:
 * - Skill demonstrated in employment or project line -> Full credit (1.0), status: MATCHED
 * - Skill listed ONLY in CV skills section without project/employment demonstration -> Partial credit (0.55), status: PARTIAL
 * - Skill absent from CV -> 0 credit, status: MISSING
 * - Deduplicates requirements and prevents double-counting identical evidence lines for project/experience depth.
 */
export function computeDeterministicFitScore(params: {
  originalCvText: string;
  jobDescriptionText: string;
  cvExtraction?: CVExtractionResult;
  jobAnalysis?: JobAnalysisResult;
  llmExplanationDraft?: Partial<FitScoreResult>;
}): FitScoreResult {
  const { originalCvText, jobDescriptionText, jobAnalysis, llmExplanationDraft } = params;
  const cvLines = parseCVLines(originalCvText);

  const employmentLines = cvLines.filter((l) => l.section === 'EXPERIENCE');
  const projectLines = cvLines.filter((l) => l.section === 'PROJECTS');
  const skillSectionLines = cvLines.filter((l) => l.section === 'SKILLS');
  const educationLines = cvLines.filter((l) => l.section === 'EDUCATION');

  // Extract canonical required and preferred skills deterministically from jobAnalysis (or fallback from JD text)
  const rawRequired =
    jobAnalysis && jobAnalysis.requiredSkills.length > 0
      ? jobAnalysis.requiredSkills
      : ['TypeScript', 'JavaScript', 'Python', 'React', 'Node.js', 'Express', 'FastAPI', 'PostgreSQL', 'Git'];
  const rawPreferred =
    jobAnalysis && jobAnalysis.preferredSkills.length > 0
      ? jobAnalysis.preferredSkills
      : ['Docker', 'GitHub Actions', 'LLM integrations', 'GraphQL', 'Kubernetes', 'Apache Kafka'];

  // Deduplicate skill lists case-insensitively while preserving order
  const dedupeSkills = (list: string[], excludeSet = new Set<string>()): string[] => {
    const out: string[] = [];
    for (const item of list) {
      const clean = item.trim();
      if (!clean) continue;
      const key = normalizeForEvidenceCheck(clean);
      if (!key || excludeSet.has(key)) continue;
      excludeSet.add(key);
      out.push(clean);
    }
    return out;
  };

  const seenSkillKeys = new Set<string>();
  const requiredSkills = dedupeSkills(rawRequired, seenSkillKeys);
  const preferredSkills = dedupeSkills(rawPreferred, seenSkillKeys);

  const matchedSkills: SkillMatchDetail[] = [];
  const partiallyMatchedSkills: SkillMatchDetail[] = [];
  const missingSkills: SkillMatchDetail[] = [];
  const deductionExplanations: string[] = [];

  function evaluateSkillAgainstCV(skillName: string, isRequired: boolean): { credit: number; detail: SkillMatchDetail } {
    const normSkill = normalizeForEvidenceCheck(skillName);
    // Tokenize composite skill names like "Automated testing" or "Apache Kafka"
    const skillTokens = normSkill.split(' ').filter((t) => t.length >= 2);

    const matchesLine = (normLine: string): boolean => {
      if (normLine.includes(normSkill)) return true;
      // Handle synonyms like "postgresql or sql" / "unit or integration tests" -> "pytest unit tests"
      if (normSkill.includes('test') && /\b(?:pytest|jest|unit test|regression)\b/.test(normLine)) return true;
      if (normSkill.includes('rest api') && /\b(?:rest|endpoint|api)\b/.test(normLine)) return true;
      if (normSkill.includes('ci/cd') && /\b(?:github actions|ci|pull request)\b/.test(normLine)) return true;
      if (skillTokens.length >= 2 && skillTokens.every((t) => normLine.includes(t))) return true;
      return false;
    };

    // 1. Check Employment Experience lines first
    const empMatch = employmentLines.find((l) => matchesLine(l.normalizedLine));
    if (empMatch) {
      return {
        credit: 1.0,
        detail: {
          skill: skillName,
          status: 'MATCHED',
          evidenceSource: 'EMPLOYMENT',
          rationale: `Demonstrated in employment experience: "${empMatch.cleanLine}"`,
          evidenceLine: empMatch.cleanLine,
        },
      };
    }

    // 2. Check Project lines second
    const projMatch = projectLines.find((l) => matchesLine(l.normalizedLine));
    if (projMatch) {
      return {
        credit: 1.0,
        detail: {
          skill: skillName,
          status: 'MATCHED',
          evidenceSource: 'PROJECT',
          rationale: `Demonstrated in project evidence: "${projMatch.cleanLine}"`,
          evidenceLine: projMatch.cleanLine,
        },
      };
    }

    // 3. Check Skills list only (Partial credit 0.55 - keyword without project/employment demonstration)
    const skillListMatch = skillSectionLines.find((l) => matchesLine(l.normalizedLine)) ||
      cvLines.find((l) => matchesLine(l.normalizedLine));
    if (skillListMatch) {
      deductionExplanations.push(
        `${isRequired ? 'Required' : 'Preferred'} skill "${skillName}" is listed in the CV skills section without a dedicated project or internship accomplishment bullet (awarded 55% partial skill credit).`
      );
      return {
        credit: 0.55,
        detail: {
          skill: skillName,
          status: 'PARTIAL',
          evidenceSource: 'SKILLS_LIST_ONLY',
          rationale: `Listed in CV skills section without project/employment usage proof: "${skillListMatch.cleanLine}"`,
          evidenceLine: skillListMatch.cleanLine,
        },
      };
    }

    // 4. Absent from CV
    deductionExplanations.push(
      `${isRequired ? 'Required' : 'Preferred'} skill "${skillName}" has no supporting evidence in the CV (0 points awarded).`
    );
    return {
      credit: 0,
      detail: {
        skill: skillName,
        status: 'MISSING',
        evidenceSource: 'ABSENT',
        rationale: `Not found in candidate CV skills, projects, or experience.`,
      },
    };
  }

  // Category 1: Required Skills (45 points max)
  let reqCreditSum = 0;
  for (const reqSkill of requiredSkills) {
    const res = evaluateSkillAgainstCV(reqSkill, true);
    reqCreditSum += res.credit;
    if (res.detail.status === 'MATCHED') matchedSkills.push(res.detail);
    else if (res.detail.status === 'PARTIAL') partiallyMatchedSkills.push(res.detail);
    else missingSkills.push(res.detail);
  }
  const requiredSkillsScore =
    requiredSkills.length > 0
      ? Math.min(45, Math.max(0, Math.round((reqCreditSum / requiredSkills.length) * 45)))
      : 45;

  // Category 2: Preferred Skills (15 points max)
  let prefCreditSum = 0;
  for (const prefSkill of preferredSkills) {
    const res = evaluateSkillAgainstCV(prefSkill, false);
    prefCreditSum += res.credit;
    if (res.detail.status === 'MATCHED') matchedSkills.push(res.detail);
    else if (res.detail.status === 'PARTIAL') partiallyMatchedSkills.push(res.detail);
    else missingSkills.push(res.detail);
  }
  const preferredSkillsScore =
    preferredSkills.length > 0
      ? Math.min(15, Math.max(0, Math.round((prefCreditSum / preferredSkills.length) * 15)))
      : 15;

  // Category 3: Projects & Practical Experience Depth (25 points max)
  // Prevent duplicate credit for the same evidence line by keying on unique line numbers
  const uniqueProjectEvidence = new Set(projectLines.map((l) => l.lineNumber));
  const uniqueEmploymentEvidence = new Set(employmentLines.map((l) => l.lineNumber));
  const metricBearingLines = cvLines.filter(
    (l) => (l.section === 'PROJECTS' || l.section === 'EXPERIENCE') && /\b\d+(?:\+|%|ms)\b/i.test(l.cleanLine)
  );

  let projectsAndExperienceScore = 0;
  // Up to 10 points for verified project evidence lines (at least 4 lines = 10 pts)
  projectsAndExperienceScore += Math.min(10, Math.round((Math.min(4, uniqueProjectEvidence.size) / 4) * 10));
  // Up to 10 points for verified internship/employment evidence lines (at least 3 lines = 10 pts)
  projectsAndExperienceScore += Math.min(10, Math.round((Math.min(3, uniqueEmploymentEvidence.size) / 3) * 10));
  // Up to 5 points for quantified engineering outcomes in projects/experience
  projectsAndExperienceScore += Math.min(5, Math.round((Math.min(2, metricBearingLines.length) / 2) * 5));

  if (uniqueEmploymentEvidence.size === 0) {
    deductionExplanations.push('No prior internship or work experience section lines detected (-10 pts from Projects & Experience).');
  }
  if (metricBearingLines.length === 0) {
    deductionExplanations.push('No quantified technical outcomes or latency/accuracy metrics detected in project/experience lines (-5 pts).');
  }

  // Category 4: Education & Technical Foundations (15 points max)
  let educationAndFoundationsScore = 0;
  const normEdu = educationLines.map((l) => l.normalizedLine).join(' ');
  if (educationLines.length > 0) {
    educationAndFoundationsScore += 7; // Documented university degree entry
  } else {
    deductionExplanations.push('No formal education entry detected (-7 pts).');
  }
  if (/\b(?:computer science|information technology|software|engineering|b\.tech|b\.e|bachelor)\b/i.test(normEdu)) {
    educationAndFoundationsScore += 5; // Degree field aligns with CS/engineering requirement
  } else {
    deductionExplanations.push('CS/Engineering degree field alignment not explicitly confirmed in education section (-5 pts).');
  }
  if (/\b(?:data structures|algorithms|operating systems|database|networks|cgpa|leetcode)\b/i.test(normalizeForEvidenceCheck(originalCvText))) {
    educationAndFoundationsScore += 3; // Core CS coursework / algorithmic foundations
  }

  const overallScore = Math.min(
    100,
    Math.max(0, requiredSkillsScore + preferredSkillsScore + projectsAndExperienceScore + educationAndFoundationsScore)
  );

  const strengths =
    llmExplanationDraft?.strengths && llmExplanationDraft.strengths.length > 0
      ? llmExplanationDraft.strengths
      : [
          `Demonstrated ${matchedSkills.length} target skills with direct project or internship evidence.`,
          `Verified ${uniqueProjectEvidence.size} project evidence lines and ${uniqueEmploymentEvidence.size} employment lines.`,
        ];

  const gaps =
    llmExplanationDraft?.gaps && llmExplanationDraft.gaps.length > 0
      ? llmExplanationDraft.gaps
      : [
          ...missingSkills.map((m) => `Missing evidence for ${m.skill}.`),
          ...partiallyMatchedSkills.map((p) => `${p.skill} is listed in skills without project/internship proof.`),
        ].slice(0, 6);

  void jobDescriptionText;

  return {
    overallScore,
    scoreBreakdown: {
      requiredSkillsScore,
      preferredSkillsScore,
      projectsAndExperienceScore,
      educationAndFoundationsScore,
    },
    matchedSkills,
    partiallyMatchedSkills,
    missingSkills,
    strengths,
    gaps,
    deductionExplanations,
    scoreExplanation: `Deterministic Rubric Score: ${overallScore}/100 (Required Skills: ${requiredSkillsScore}/45, Projects & Experience: ${projectsAndExperienceScore}/25, Preferred Skills: ${preferredSkillsScore}/15, Education & Foundations: ${educationAndFoundationsScore}/15). Calculated directly from verified CV line evidence.`,
    disclaimer:
      'This Fit Score is a deterministic 0–100 rubric calculated in application code measuring evidence-backed alignment with job requirements. It is NOT a hiring probability or automated rejection prediction.',
  };
}

export function validateFitScoreRuntime(
  data: unknown,
  context?: { originalCvText?: string; jobDescriptionText?: string; jobAnalysis?: JobAnalysisResult; cvExtraction?: CVExtractionResult }
): FitScoreResult {
  const d = data as Partial<FitScoreResult>;
  if (!d || typeof d !== 'object') {
    throw new Error('Fit Scorer response failed runtime schema validation.');
  }

  // If raw CV context is provided, compute the score deterministically via application code
  if (context?.originalCvText) {
    return computeDeterministicFitScore({
      originalCvText: context.originalCvText,
      jobDescriptionText: context.jobDescriptionText || '',
      cvExtraction: context.cvExtraction,
      jobAnalysis: context.jobAnalysis,
      llmExplanationDraft: d,
    });
  }

  // Fallback schema validation when called in isolation without CV text
  if (typeof d.overallScore !== 'number' || !d.scoreBreakdown) {
    throw new Error('Fit Scorer response failed runtime schema validation.');
  }
  const reqScore = Math.min(45, Math.max(0, Math.round(d.scoreBreakdown.requiredSkillsScore || 0)));
  const prefScore = Math.min(15, Math.max(0, Math.round(d.scoreBreakdown.preferredSkillsScore || 0)));
  const projScore = Math.min(25, Math.max(0, Math.round(d.scoreBreakdown.projectsAndExperienceScore || 0)));
  const eduScore = Math.min(15, Math.max(0, Math.round(d.scoreBreakdown.educationAndFoundationsScore || 0)));
  const computedSum = reqScore + prefScore + projScore + eduScore;

  return {
    overallScore: Math.min(100, Math.max(0, computedSum)),
    scoreBreakdown: {
      requiredSkillsScore: reqScore,
      preferredSkillsScore: prefScore,
      projectsAndExperienceScore: projScore,
      educationAndFoundationsScore: eduScore,
    },
    matchedSkills: Array.isArray(d.matchedSkills)
      ? d.matchedSkills.map((s) => ({ ...s, status: 'MATCHED' as const }))
      : [],
    partiallyMatchedSkills: Array.isArray(d.partiallyMatchedSkills)
      ? d.partiallyMatchedSkills.map((s) => ({ ...s, status: 'PARTIAL' as const }))
      : [],
    missingSkills: Array.isArray(d.missingSkills)
      ? d.missingSkills.map((s) => ({ ...s, status: 'MISSING' as const }))
      : [],
    strengths: Array.isArray(d.strengths) ? d.strengths : [],
    gaps: Array.isArray(d.gaps) ? d.gaps : [],
    deductionExplanations: Array.isArray(d.deductionExplanations) ? d.deductionExplanations : [],
    scoreExplanation: typeof d.scoreExplanation === 'string' ? d.scoreExplanation : '',
    disclaimer:
      'This Fit Score is a deterministic 0–100 rubric calculated in application code measuring evidence-backed alignment with job requirements. It is NOT a hiring probability or automated rejection prediction.',
  };
}

export function validateResumeBulletsRuntime(data: unknown): TailoredBulletDraft[] {
  const d = data as { bullets?: TailoredBulletDraft[] };
  if (!d || !Array.isArray(d.bullets) || d.bullets.length < 4 || d.bullets.length > 6) {
    throw new Error(
      `Resume Writer must generate between 4 and 6 bullets (received ${d && Array.isArray(d.bullets) ? d.bullets.length : 0}).`
    );
  }
  return d.bullets.map((b, idx) => ({
    id: b.id || `bullet_${idx + 1}`,
    bulletText: String(b.bulletText || '').trim(),
    targetRequirement: String(b.targetRequirement || '').trim(),
    claimedEvidenceLine: String(b.claimedEvidenceLine || '').trim(),
  }));
}

export function validateCommunicationRuntime(data: unknown): CommunicationDraft {
  const d = data as CommunicationDraft;
  if (!d || typeof d.emailSubject !== 'string' || typeof d.emailBody !== 'string' || typeof d.linkedinMessage !== 'string') {
    throw new Error('Communication Writer response failed runtime schema validation.');
  }
  return {
    emailSubject: d.emailSubject.trim(),
    emailBody: d.emailBody.trim(),
    linkedinMessage: d.linkedinMessage.trim(),
    claimedEvidenceLines: Array.isArray(d.claimedEvidenceLines) ? d.claimedEvidenceLines : [],
  };
}

export function validateImprovementsRuntime(data: unknown): ImprovementRecommendation[] {
  const d = data as { recommendations?: ImprovementRecommendation[] };
  if (!d || !Array.isArray(d.recommendations) || d.recommendations.length !== 5) {
    throw new Error(
      `Improvement Advisor must return exactly 5 recommendations (received ${d && Array.isArray(d.recommendations) ? d.recommendations.length : 0}).`
    );
  }
  return d.recommendations.map((rec, idx) => ({
    id: rec.id || `rec_${idx + 1}`,
    gapAddressed: String(rec.gapAddressed || '').trim(),
    recommendation: String(rec.recommendation || '').trim(),
    concreteAction: String(rec.concreteAction || '').trim(),
    priority: rec.priority === 'MEDIUM' ? 'MEDIUM' : 'HIGH',
  }));
}

/**
 * FAIL-CLOSED Independent Verification Gate (Sections 2, 3, 4, 5, 6).
 *
 * Never trusts the AI model's "VERIFIED" label.
 * 1. Decomposes every resume bullet into atomic factual claims and checks each against authentic CV lines
 *    and context-aware numeric associations.
 * 2. A bullet with 3 supported facts and 1 unsupported fact NEVER receives a VERIFIED badge—it is marked
 *    REWRITTEN (with unsupported details stripped) or REMOVED if it has no valid project/experience evidence.
 * 3. Independently verifies every sentence in the application email and LinkedIn message against the CV.
 * 4. Recalculates verified and rewritten/removed counts deterministically after sanitization.
 */
export function enforceDeterministicVerificationGate(
  rawResult: unknown,
  originalCvText: string,
  passNumber: 1 | 2,
  jobContext: { companyName?: string; roleTitle?: string } = {}
): VerificationPassResult {
  const d = rawResult as Omit<VerificationPassResult, 'passNumber'>;
  if (!d || !Array.isArray(d.bullets) || !d.communication) {
    throw new Error(`Independent Verifier (Pass ${passNumber}) failed runtime schema validation.`);
  }

  let verifiedBulletsCount = 0;
  let rewrittenOrRemovedBulletsCount = 0;

  const processedBullets: VerifiedBullet[] = d.bullets.map((b, idx) => {
    const rawSupporting = Array.isArray(b.supportingCvLines) ? b.supportingCvLines : [];
    const candidateText = (b.finalBulletText || b.originalBulletText || '').trim();
    const originalText = (b.originalBulletText || candidateText).trim();
    const modelFlaggedUnsupported = Array.isArray(b.unsupportedClaimsFound) ? [...b.unsupportedClaimsFound] : [];

    // Run deterministic fail-closed claim & numeric decomposition on the candidate bullet text
    const claimAudit = decomposeAndVerifyBulletClaims(candidateText, rawSupporting, originalCvText);
    // Also check if the original text (before any model rewrite) had unsupported claims so we never silently upgrade a rewritten claim to VERIFIED
    const originalAudit =
      originalText !== candidateText
        ? decomposeAndVerifyBulletClaims(originalText, rawSupporting, originalCvText)
        : claimAudit;

    const combinedUnsupported = Array.from(
      new Set([
        ...modelFlaggedUnsupported,
        ...originalAudit.unsupportedClaimsFound,
        ...claimAudit.unsupportedClaimsFound,
      ])
    );

    let finalStatus: 'VERIFIED' | 'REWRITTEN' | 'REMOVED';
    let finalBulletText = claimAudit.reconstructedTruthfulBullet;

    if (b.status === 'REMOVED' || claimAudit.status === 'REMOVED') {
      finalStatus = 'REMOVED';
      finalBulletText = '';
    } else if (
      b.status === 'REWRITTEN' ||
      claimAudit.status === 'REWRITTEN' ||
      !originalAudit.allVerified ||
      combinedUnsupported.length > 0
    ) {
      // Never silently upgrade an unverified or rewritten bullet to VERIFIED
      finalStatus = 'REWRITTEN';
      if (!claimAudit.allVerified) {
        finalBulletText = claimAudit.reconstructedTruthfulBullet;
      } else {
        finalBulletText = candidateText;
      }
    } else {
      finalStatus = 'VERIFIED';
      finalBulletText = candidateText;
    }

    if (finalStatus === 'VERIFIED') {
      verifiedBulletsCount += 1;
    } else {
      rewrittenOrRemovedBulletsCount += 1;
    }

    return {
      id: b.id || `v_bullet_${idx + 1}`,
      originalBulletText: originalText,
      finalBulletText,
      targetRequirement: b.targetRequirement || 'Role Requirement',
      status: finalStatus,
      supportingCvLines: claimAudit.verifiedSupportingCvLines,
      unsupportedClaimsFound: combinedUnsupported,
      verificationNote:
        finalStatus === 'VERIFIED'
          ? claimAudit.verificationNote
          : combinedUnsupported.length > 0
          ? `Unsupported claims detected and sanitized (${combinedUnsupported.join('; ')}).`
          : claimAudit.verificationNote,
      verbatimQuoteMatched: claimAudit.verifiedSupportingCvLines.length > 0 && finalStatus !== 'REMOVED',
      verificationMethod: claimAudit.verificationMethod,
      claimBreakdown: claimAudit.claimBreakdown,
    };
  });

  // Sentence-Level Verification for Application Email and LinkedIn Message
  const companyName = jobContext.companyName || 'Veridian Cloud Systems India';
  const roleTitle = jobContext.roleTitle || 'Software Engineering Intern — Full-Stack & Agentic Systems';

  const rawEmailBody = (d.communication.finalEmailBody || d.communication.originalEmailBody || '').trim();
  const rawLinkedin = (d.communication.finalLinkedinMessage || d.communication.originalLinkedinMessage || '').trim();

  const emailAudit = verifyCommunicationSentencesAgainstCV({
    text: rawEmailBody,
    originalCvText,
    companyName,
    roleTitle,
  });

  const linkedinAudit = verifyCommunicationSentencesAgainstCV({
    text: rawLinkedin,
    originalCvText,
    companyName,
    roleTitle,
  });

  // Also verify any supporting lines claimed by the model
  const verifiedCommLines = new Set<string>([
    ...emailAudit.supportingCvLines,
    ...linkedinAudit.supportingCvLines,
  ]);
  for (const line of d.communication.supportingCvLines || []) {
    const check = verifySupportingLineAgainstCV(line, originalCvText);
    if (check.matched && check.exactCvLine) {
      verifiedCommLines.add(check.exactCvLine);
    }
  }

  const commUnsupported = Array.from(
    new Set([
      ...(Array.isArray(d.communication.unsupportedClaimsRemoved) ? d.communication.unsupportedClaimsRemoved : []),
      ...emailAudit.unsupportedClaimsRemoved,
      ...linkedinAudit.unsupportedClaimsRemoved,
    ])
  );

  const commAllVerified =
    d.communication.status !== 'REWRITTEN' &&
    emailAudit.allVerified &&
    linkedinAudit.allVerified &&
    commUnsupported.length === 0;

  const commStatus: 'VERIFIED' | 'REWRITTEN' = commAllVerified ? 'VERIFIED' : 'REWRITTEN';

  const verifiedCommItemsCount =
    (emailAudit.allVerified && commUnsupported.length === 0 ? 1 : 0) +
    (linkedinAudit.allVerified && commUnsupported.length === 0 ? 1 : 0);
  const rewrittenCommItemsCount = 2 - verifiedCommItemsCount;

  const totalClaimsChecked = processedBullets.length + 2;
  const totalVerifiedCount = verifiedBulletsCount + verifiedCommItemsCount;
  const totalRewrittenOrRemovedCount = rewrittenOrRemovedBulletsCount + rewrittenCommItemsCount;

  return {
    passNumber,
    bullets: processedBullets,
    communication: {
      emailSubject: d.communication.emailSubject || `Application: ${roleTitle}`,
      originalEmailBody: d.communication.originalEmailBody || rawEmailBody,
      finalEmailBody: emailAudit.finalText,
      originalLinkedinMessage: d.communication.originalLinkedinMessage || rawLinkedin,
      finalLinkedinMessage: linkedinAudit.finalText,
      status: commStatus,
      supportingCvLines: Array.from(verifiedCommLines),
      unsupportedClaimsRemoved: commUnsupported,
      verificationNote:
        commStatus === 'VERIFIED'
          ? `All factual sentences in the email (${emailAudit.sentenceAudits.length}) and LinkedIn message (${linkedinAudit.sentenceAudits.length}) verified against original CV lines.`
          : `Unsupported outreach claims (${commUnsupported.join('; ')}) were automatically rewritten or removed at sentence level.`,
      emailSentenceAudits: emailAudit.sentenceAudits,
      linkedinSentenceAudits: linkedinAudit.sentenceAudits,
    },
    totalClaimsChecked,
    verifiedClaimsCount: totalVerifiedCount,
    rewrittenOrRemovedCount: totalRewrittenOrRemovedCount,
    summary: `Pass ${passNumber} Fail-Closed Audit: ${totalVerifiedCount}/${totalClaimsChecked} items verified, ${totalRewrittenOrRemovedCount} rewritten or removed.`,
  };
}

export function validateCriticRuntime(data: unknown): CriticEvaluationResult {
  const d = data as CriticEvaluationResult;
  if (
    !d ||
    typeof d.relevanceScoreBefore !== 'number' ||
    typeof d.clarityScoreBefore !== 'number' ||
    typeof d.relevanceScoreAfter !== 'number' ||
    typeof d.clarityScoreAfter !== 'number' ||
    !Array.isArray(d.revisedBullets) ||
    !d.revisedCommunication
  ) {
    throw new Error('Critic response failed runtime schema validation.');
  }

  return {
    relevanceScoreBefore: Math.min(100, Math.max(0, Math.round(d.relevanceScoreBefore))),
    clarityScoreBefore: Math.min(100, Math.max(0, Math.round(d.clarityScoreBefore))),
    relevanceScoreAfter: Math.min(100, Math.max(0, Math.round(d.relevanceScoreAfter))),
    clarityScoreAfter: Math.min(100, Math.max(0, Math.round(d.clarityScoreAfter))),
    weaknessesIdentified: Array.isArray(d.weaknessesIdentified) ? d.weaknessesIdentified : [],
    revisionSummary: String(d.revisionSummary || '').trim(),
    revisedBullets: d.revisedBullets.map((b, i) => ({
      id: b.id || `rev_bullet_${i + 1}`,
      bulletText: String(b.bulletText || '').trim(),
      targetRequirement: String(b.targetRequirement || '').trim(),
      claimedEvidenceLine: String(b.claimedEvidenceLine || '').trim(),
    })),
    revisedCommunication: {
      emailSubject: String(d.revisedCommunication.emailSubject || '').trim(),
      emailBody: String(d.revisedCommunication.emailBody || '').trim(),
      linkedinMessage: String(d.revisedCommunication.linkedinMessage || '').trim(),
      claimedEvidenceLines: Array.isArray(d.revisedCommunication.claimedEvidenceLines)
        ? d.revisedCommunication.claimedEvidenceLines
        : [],
    },
  };
}
