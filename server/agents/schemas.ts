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
  KNOWN_TECH_AND_DOMAIN_TERMS,
  classifySkillEvidenceTier,
  decomposeAndVerifyBulletClaims,
  extractNumericMentionsWithContext,
  findUnsupportedTermsInText,
  findUnverifiedNumbersInText,
  normalizeForEvidenceCheck,
  parseCVLines,
  verifyCommunicationSentencesAgainstCV,
  verifyEmailSubjectAgainstCV,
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

export function validateCVExtractionRuntime(data: unknown, originalCvText?: string): CVExtractionResult {
  const d = data as CVExtractionResult;
  if (!d || typeof d !== 'object' || !Array.isArray(d.skills) || !Array.isArray(d.education)) {
    throw new Error('CV Extractor response failed runtime schema validation.');
  }
  return {
    candidateName: typeof d.candidateName === 'string' && d.candidateName.trim() ? d.candidateName.trim() : 'Candidate',
    skills: d.skills.map((s) => ({
      ...s,
      evidenceTier: originalCvText ? classifySkillEvidenceTier(s.skill, originalCvText).tier : s.evidenceTier,
    })),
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
 * Deterministically extracts required and preferred skills from raw jobDescriptionText
 * when jobAnalysis is omitted or empty, ensuring fit scoring is always grounded in actual JD text.
 */
export function extractSkillsDeterministicallyFromJD(jobDescriptionText: string): {
  requiredSkills: string[];
  preferredSkills: string[];
} {
  const trimmed = (jobDescriptionText || '').trim();
  if (!trimmed) {
    return { requiredSkills: [], preferredSkills: [] };
  }

  const lines = trimmed.split(/\r?\n/);
  let mode: 'REQUIRED' | 'PREFERRED' | 'GENERAL' = 'GENERAL';
  const reqTextParts: string[] = [];
  const prefTextParts: string[] = [];
  const generalParts: string[] = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    const upper = line.toUpperCase();
    if (upper.includes('REQUIRED') || upper.includes('MUST HAVE') || upper.includes('QUALIFICATIONS')) {
      mode = 'REQUIRED';
      continue;
    } else if (upper.includes('PREFERRED') || upper.includes('NICE TO HAVE') || upper.includes('BONUS')) {
      mode = 'PREFERRED';
      continue;
    } else if (upper.includes('RESPONSIBILITIES') || upper.includes('ABOUT THE ROLE') || upper.includes('WHAT YOU WILL DO')) {
      mode = 'GENERAL';
      continue;
    }
    if (mode === 'REQUIRED') reqTextParts.push(line);
    else if (mode === 'PREFERRED') prefTextParts.push(line);
    else generalParts.push(line);
  }

  const findKnownTermsInBlock = (block: string): string[] => {
    const normBlock = ` ${normalizeForEvidenceCheck(block)} `;
    const found: string[] = [];
    for (const term of KNOWN_TECH_AND_DOMAIN_TERMS) {
      if (term.length < 2) continue;
      if (term === 'apache' && /\bapache kafka\b/i.test(normBlock)) continue;
      const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(`(?<![a-z0-9])${escaped}(?![a-z0-9])`, 'i');
      if (regex.test(normBlock)) {
        found.push(term);
      }
    }
    if (/\bllm integrations?\b/i.test(block)) {
      found.push('LLM integrations');
    }
    return found;
  };

  let requiredSkills = findKnownTermsInBlock(reqTextParts.join(' '));
  const preferredSkills = findKnownTermsInBlock(prefTextParts.join(' '));

  if (requiredSkills.length === 0 && preferredSkills.length === 0) {
    requiredSkills = findKnownTermsInBlock(generalParts.join(' '));
  }

  return { requiredSkills, preferredSkills };
}

function canonicalSkillKey(rawSkill: string): string {
  const norm = normalizeForEvidenceCheck(rawSkill);
  if (norm === 'apache kafka' || norm === 'kafka') return 'kafka';
  if (norm === 'express.js' || norm === 'express') return 'express';
  if (norm === 'node.js' || norm === 'nodejs') return 'node.js';
  if (norm === 'next.js' || norm === 'nextjs') return 'next.js';
  if (norm === 'postgres' || norm === 'postgresql') return 'postgresql';
  if (norm === 'k8s' || norm === 'kubernetes') return 'kubernetes';
  return norm;
}

/**
 * Deterministic Fit Score Engine (Part 6).
 *
 * Rubric Weights:
 * - Required skills: 45 points
 * - Projects and practical experience: 25 points
 * - Preferred skills: 15 points
 * - Education and foundations: 15 points
 *
 * Guarantees:
 * 1. Required and preferred skills are extracted from the actual job description.
 * 2. Model-generated explanations cannot alter the deterministic score.
 * 3. Distinguishes exact (MATCHED: 1.0), partial (PARTIAL: 0.55 skills-list-only or 0.5 partial-token), and missing (MISSING: 0.0).
 * 4. Skills-list-only matches never receive project-experience credit.
 * 5. Repeated CV lines (keyed by normalizedLine) never generate duplicate credit.
 * 6. Project/employment credit requires meaningful technical supporting evidence.
 * 7. Explains every awarded point and every deduction.
 */
export function computeDeterministicFitScore(params: {
  originalCvText: string;
  jobDescriptionText: string;
  cvExtraction?: CVExtractionResult;
  jobAnalysis?: JobAnalysisResult;
  llmExplanationDraft?: Partial<FitScoreResult>;
}): FitScoreResult {
  const { originalCvText, jobDescriptionText, jobAnalysis, llmExplanationDraft } = params;
  const trimmedCv = (originalCvText || '').trim();
  const trimmedJd = (jobDescriptionText || '').trim();

  const DISCLAIMER =
    'This Fit Score is a deterministic 0–100 rubric calculated in application code measuring evidence-backed alignment with job requirements. It is NOT a hiring probability or automated rejection prediction.';

  // Edge Case 1: Empty CV
  if (!trimmedCv) {
    return {
      overallScore: 0,
      scoreBreakdown: {
        requiredSkillsScore: 0,
        preferredSkillsScore: 0,
        projectsAndExperienceScore: 0,
        educationAndFoundationsScore: 0,
      },
      matchedSkills: [],
      partiallyMatchedSkills: [],
      missingSkills: [],
      strengths: [],
      gaps: ['CV text is empty; no skills, projects, experience, or education evidence could be verified.'],
      awardedExplanations: [],
      deductionExplanations: [
        'Candidate CV is empty (-45 pts Required Skills, -25 pts Projects & Experience, -15 pts Preferred Skills, -15 pts Education).',
      ],
      scoreExplanation: 'Deterministic Rubric Score: 0/100. No CV text provided.',
      disclaimer: DISCLAIMER,
    };
  }

  const cvLines = parseCVLines(trimmedCv);
  const employmentLines = cvLines.filter((l) => l.section === 'EXPERIENCE');
  const projectLines = cvLines.filter((l) => l.section === 'PROJECTS');
  const skillSectionLines = cvLines.filter((l) => l.section === 'SKILLS');
  const educationLines = cvLines.filter((l) => l.section === 'EDUCATION');

  // Extract required and preferred skills from jobAnalysis OR deterministically from jobDescriptionText
  const fallbackFromJd = extractSkillsDeterministicallyFromJD(trimmedJd);
  const rawRequired =
    jobAnalysis && Array.isArray(jobAnalysis.requiredSkills)
      ? jobAnalysis.requiredSkills
      : fallbackFromJd.requiredSkills;
  const rawPreferred =
    jobAnalysis && Array.isArray(jobAnalysis.preferredSkills)
      ? jobAnalysis.preferredSkills
      : fallbackFromJd.preferredSkills;

  // Deduplicate skill lists case-insensitively and across canonical aliases while preserving order
  const dedupeSkills = (list: string[], excludeSet = new Set<string>()): string[] => {
    const out: string[] = [];
    for (const item of list) {
      const clean = (item || '').trim();
      if (!clean) continue;
      const key = canonicalSkillKey(clean);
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
  const awardedExplanations: string[] = [];
  const deductionExplanations: string[] = [];

  const isAccomplishmentVerbPresent = (normLine: string): boolean =>
    /\b(?:built|engineered|implemented|developed|processed|created|designed|migrated|wrote|collaborated|optimized|reduced|reducing|deployed|configured|integrated|verified|automated|architected|tested|refactored)\b/i.test(
      normLine
    );

  const isMeaningfulTechnicalEvidenceLine = (normLine: string): boolean => {
    const uniqueTokens = Array.from(new Set(normLine.split(' ').filter((t) => t.length > 2)));
    if (uniqueTokens.length < 4) return false;
    if (!isAccomplishmentVerbPresent(normLine)) return false;
    const hasTech = KNOWN_TECH_AND_DOMAIN_TERMS.some((term) => {
      if (term.length < 2) return false;
      const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return new RegExp(`(?<![a-z0-9])${escaped}(?![a-z0-9])`, 'i').test(` ${normLine} `);
    });
    const hasEngArtifact =
      /\b(?:api|endpoint|backend|frontend|service|database|pipeline|test|latency|deployment|algorithm|architecture|server|web|app|application|system|code|schema|query|component|dashboard|microservice|authentication)\b/i.test(
        normLine
      );
    return hasTech || hasEngArtifact;
  };

  // Identify which project and employment entityGroups actually contain at least one meaningful accomplishment bullet
  const validProjectEntityGroups = new Set(
    projectLines.filter((l) => isMeaningfulTechnicalEvidenceLine(l.normalizedLine)).map((l) => l.entityGroup)
  );
  const validEmploymentEntityGroups = new Set(
    employmentLines.filter((l) => isMeaningfulTechnicalEvidenceLine(l.normalizedLine)).map((l) => l.entityGroup)
  );

  const entityHasQuantifiedOutcome = (entityGroup: string): boolean =>
    cvLines
      .filter((l) => l.entityGroup === entityGroup && isMeaningfulTechnicalEvidenceLine(l.normalizedLine))
      .some((l) => extractNumericMentionsWithContext(l.cleanLine).some((m) => m.unitCategory !== 'YEAR_DATE'));

  function evaluateSkillAgainstCV(skillName: string, isRequired: boolean): { credit: number; detail: SkillMatchDetail } {
    const normSkill = normalizeForEvidenceCheck(skillName);
    const skillTokens = normSkill.split(' ').filter((t) => t.length >= 2 && t !== 'and' && t !== 'or' && t !== 'with');

    const matchesLineFull = (normLine: string): boolean => {
      if (normLine.includes(normSkill)) return true;
      if (normSkill.includes('test') && /\b(?:pytest|jest|unit test|regression)\b/.test(normLine)) return true;
      if (normSkill.includes('rest api') && /\b(?:rest|endpoint|api)\b/.test(normLine)) return true;
      if (normSkill.includes('ci/cd') && /\b(?:github actions|ci|pull request)\b/.test(normLine)) return true;
      if (skillTokens.length >= 2 && skillTokens.every((t) => normLine.includes(t))) return true;
      return false;
    };

    const matchesLinePartialTokens = (normLine: string): boolean => {
      if (skillTokens.length < 2) return false;
      const matchedCount = skillTokens.filter((t) => normLine.includes(t)).length;
      return matchedCount > 0 && matchedCount < skillTokens.length;
    };

    // 1. Check Employment Experience lines (only inside employment entities with real accomplishment evidence)
    const empMatch = employmentLines.find(
      (l) => validEmploymentEntityGroups.has(l.entityGroup) && matchesLineFull(l.normalizedLine)
    );
    if (empMatch) {
      const hasMetrics =
        extractNumericMentionsWithContext(empMatch.cleanLine).some((m) => m.unitCategory !== 'YEAR_DATE') ||
        entityHasQuantifiedOutcome(empMatch.entityGroup);
      const credit = hasMetrics ? 1.0 : 0.95;
      const tier = hasMetrics ? 'QUANTIFIED_EVIDENCE' : 'EMPLOYMENT_EVIDENCE';
      awardedExplanations.push(
        `Awarded ${Math.round(credit * 100)}% credit (${tier}) for ${isRequired ? 'required' : 'preferred'} skill "${skillName}" via employment evidence: "${empMatch.cleanLine}"`
      );
      if (!hasMetrics) {
        deductionExplanations.push(
          `${isRequired ? 'Required' : 'Preferred'} skill "${skillName}" is used in employment without a quantified outcome metric (awarded 95% employment credit, -5% vs quantified evidence).`
        );
      }
      return {
        credit,
        detail: {
          skill: skillName,
          status: 'MATCHED',
          evidenceSource: 'EMPLOYMENT',
          evidenceTier: tier,
          rationale: hasMetrics
            ? `Demonstrated in employment experience with measurable evidence: "${empMatch.cleanLine}"`
            : `Demonstrated in employment experience (unquantified): "${empMatch.cleanLine}"`,
          evidenceLine: empMatch.cleanLine,
        },
      };
    }

    // 2. Check Project lines (only inside project entities with real accomplishment evidence, never bare keyword headers)
    const projMatch = projectLines.find(
      (l) => validProjectEntityGroups.has(l.entityGroup) && matchesLineFull(l.normalizedLine)
    );
    if (projMatch) {
      const hasMetrics =
        extractNumericMentionsWithContext(projMatch.cleanLine).some((m) => m.unitCategory !== 'YEAR_DATE') ||
        entityHasQuantifiedOutcome(projMatch.entityGroup);
      const credit = hasMetrics ? 1.0 : 0.9;
      const tier = hasMetrics ? 'QUANTIFIED_EVIDENCE' : 'PROJECT_EVIDENCE';
      awardedExplanations.push(
        `Awarded ${Math.round(credit * 100)}% credit (${tier}) for ${isRequired ? 'required' : 'preferred'} skill "${skillName}" via project evidence: "${projMatch.cleanLine}"`
      );
      if (!hasMetrics) {
        deductionExplanations.push(
          `${isRequired ? 'Required' : 'Preferred'} skill "${skillName}" is used in a project without a quantified outcome metric (awarded 90% project credit, -10% vs quantified evidence).`
        );
      }
      return {
        credit,
        detail: {
          skill: skillName,
          status: 'MATCHED',
          evidenceSource: 'PROJECT',
          evidenceTier: tier,
          rationale: hasMetrics
            ? `Demonstrated in project evidence with measurable outcome: "${projMatch.cleanLine}"`
            : `Demonstrated in project evidence (unquantified): "${projMatch.cleanLine}"`,
          evidenceLine: projMatch.cleanLine,
        },
      };
    }

    // 3. Check Skills list only (or bare keyword mention without accomplishment evidence -> Partial credit 0.55)
    const skillListMatch =
      skillSectionLines.find((l) => matchesLineFull(l.normalizedLine)) ||
      cvLines.find((l) => matchesLineFull(l.normalizedLine));
    if (skillListMatch) {
      awardedExplanations.push(
        `Awarded partial credit (55%) for ${isRequired ? 'required' : 'preferred'} skill "${skillName}" (skills-list-only entry).`
      );
      deductionExplanations.push(
        `${isRequired ? 'Required' : 'Preferred'} skill "${skillName}" is listed as a keyword without a dedicated project or internship accomplishment bullet (awarded 55% partial skill credit, -45% deducted).`
      );
      return {
        credit: 0.55,
        detail: {
          skill: skillName,
          status: 'PARTIAL',
          evidenceSource: 'SKILLS_LIST_ONLY',
          evidenceTier: 'SKILLS_LIST_ONLY',
          rationale: `Listed as keyword without project/employment accomplishment proof: "${skillListMatch.cleanLine}"`,
          evidenceLine: skillListMatch.cleanLine,
        },
      };
    }

    // 4. Check composite partial-token match (e.g. "PostgreSQL and Redis" where CV has PostgreSQL)
    const partialTokenLine = [...employmentLines, ...projectLines, ...skillSectionLines].find((l) =>
      matchesLinePartialTokens(l.normalizedLine)
    );
    if (partialTokenLine) {
      awardedExplanations.push(
        `Awarded partial credit (50%) for composite requirement "${skillName}" partially matched in "${partialTokenLine.cleanLine}".`
      );
      deductionExplanations.push(
        `${isRequired ? 'Required' : 'Preferred'} requirement "${skillName}" is only partially matched in CV evidence (awarded 50% partial credit).`
      );
      return {
        credit: 0.5,
        detail: {
          skill: skillName,
          status: 'PARTIAL',
          evidenceSource: 'PARTIAL_TOKEN',
          rationale: `Partially matched composite requirement in CV line: "${partialTokenLine.cleanLine}"`,
          evidenceLine: partialTokenLine.cleanLine,
        },
      };
    }

    // 5. Absent from CV
    deductionExplanations.push(
      `${isRequired ? 'Required' : 'Preferred'} skill "${skillName}" has no supporting evidence in the CV (0 points awarded).`
    );
    return {
      credit: 0,
      detail: {
        skill: skillName,
        status: 'MISSING',
        evidenceSource: 'ABSENT',
        evidenceTier: 'ABSENT',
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
      : 0;
  if (requiredSkills.length === 0) {
    deductionExplanations.push('No required skills found in job description (0/45 points awarded for Required Skills).');
  } else {
    awardedExplanations.push(`Required Skills category: ${requiredSkillsScore}/45 points awarded across ${requiredSkills.length} unique requirement(s).`);
  }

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
      : 0;
  if (preferredSkills.length === 0) {
    deductionExplanations.push('No preferred skills found in job description (0/15 points awarded for Preferred Skills).');
  } else {
    awardedExplanations.push(`Preferred Skills category: ${preferredSkillsScore}/15 points awarded across ${preferredSkills.length} unique preferred skill(s).`);
  }

  // Category 3: Projects & Practical Experience Depth (25 points max)
  // Deduplicate by canonicalized unique token signature so duplicate CV lines or repeated keywords never inflate the score.
  const CONNECTOR_STOP_WORDS = new Set(['and', 'the', 'for', 'with', 'using', 'via', 'from', 'into']);
  const canonicalizeEvidenceSignature = (normLine: string): string =>
    Array.from(
      new Set(normLine.split(' ').filter((t) => t.length > 0 && !CONNECTOR_STOP_WORDS.has(t)))
    ).join(' ');

  const uniqueProjectEvidence = new Set(
    projectLines
      .filter((l) => isMeaningfulTechnicalEvidenceLine(l.normalizedLine))
      .map((l) => canonicalizeEvidenceSignature(l.normalizedLine))
  );
  const uniqueEmploymentEvidence = new Set(
    employmentLines
      .filter((l) => isMeaningfulTechnicalEvidenceLine(l.normalizedLine))
      .map((l) => canonicalizeEvidenceSignature(l.normalizedLine))
  );
  const uniqueMetricLines = new Set(
    cvLines
      .filter(
        (l) =>
          (l.section === 'PROJECTS' || l.section === 'EXPERIENCE') &&
          isMeaningfulTechnicalEvidenceLine(l.normalizedLine) &&
          extractNumericMentionsWithContext(l.cleanLine).some((m) => m.unitCategory !== 'YEAR_DATE')
      )
      .map((l) => canonicalizeEvidenceSignature(l.normalizedLine))
  );

  const projPts = Math.min(10, Math.round((Math.min(4, uniqueProjectEvidence.size) / 4) * 10));
  const empPts = Math.min(10, Math.round((Math.min(3, uniqueEmploymentEvidence.size) / 3) * 10));
  const metricPts = Math.min(5, Math.round((Math.min(2, uniqueMetricLines.size) / 2) * 5));
  const projectsAndExperienceScore = projPts + empPts + metricPts;

  if (projPts > 0) {
    awardedExplanations.push(`Project Evidence Depth: +${projPts}/10 pts from ${uniqueProjectEvidence.size} unique relevant technical project line(s).`);
  } else {
    deductionExplanations.push('No relevant technical project evidence lines detected (-10 pts from Projects & Experience).');
  }
  if (empPts > 0) {
    awardedExplanations.push(`Employment Experience Depth: +${empPts}/10 pts from ${uniqueEmploymentEvidence.size} unique relevant internship/employment line(s).`);
  } else {
    deductionExplanations.push('No prior internship or work experience section lines detected (-10 pts from Projects & Experience).');
  }
  if (metricPts > 0) {
    awardedExplanations.push(`Quantified Technical Outcomes: +${metricPts}/5 pts from ${uniqueMetricLines.size} unique metric-bearing project/experience line(s).`);
  } else {
    deductionExplanations.push('No quantified technical outcomes or latency/accuracy metrics detected in project/experience lines (-5 pts).');
  }

  // Category 4: Education & Technical Foundations (15 points max)
  let educationAndFoundationsScore = 0;
  const normEdu = educationLines.map((l) => l.normalizedLine).join(' ');
  if (educationLines.length > 0) {
    educationAndFoundationsScore += 7;
    awardedExplanations.push('Formal Education Entry: +7/7 pts for documented university degree entry.');
  } else {
    deductionExplanations.push('No formal education entry detected (-7 pts).');
  }
  if (/\b(?:computer science|information technology|software|engineering|b\.tech|b\.e|bachelor)\b/i.test(normEdu)) {
    educationAndFoundationsScore += 5;
    awardedExplanations.push('Degree Field Alignment: +5/5 pts for CS/Engineering degree alignment.');
  } else {
    deductionExplanations.push('CS/Engineering degree field alignment not explicitly confirmed in education section (-5 pts).');
  }
  if (
    /\b(?:data structures|algorithms|operating systems|database|networks|cgpa|leetcode)\b/i.test(
      normalizeForEvidenceCheck(trimmedCv)
    )
  ) {
    educationAndFoundationsScore += 3;
    awardedExplanations.push('CS Foundations & Coursework: +3/3 pts for verified core CS foundations/coursework.');
  } else {
    deductionExplanations.push('Core CS coursework or algorithmic foundation keywords not detected (-3 pts).');
  }

  const overallScore = Math.min(
    100,
    Math.max(0, requiredSkillsScore + preferredSkillsScore + projectsAndExperienceScore + educationAndFoundationsScore)
  );

  // Sanitize any LLM-drafted strengths/gaps so fabricated model explanations cannot leak unsupported metrics or technologies
  const sanitizeExplanationList = (items: string[] | undefined): string[] => {
    if (!Array.isArray(items)) return [];
    return items.filter((item) => {
      if (typeof item !== 'string' || !item.trim()) return false;
      const badNums = findUnverifiedNumbersInText(item, trimmedCv);
      const badTerms = findUnsupportedTermsInText(item, trimmedCv, {
        companyName: jobAnalysis?.companyName,
        roleTitle: jobAnalysis?.roleTitle,
      });
      return badNums.length === 0 && badTerms.length === 0;
    });
  };

  const safeLlmStrengths = sanitizeExplanationList(llmExplanationDraft?.strengths);
  const strengths =
    safeLlmStrengths.length > 0
      ? safeLlmStrengths
      : [
          `Demonstrated ${matchedSkills.length} target skills with direct project or internship evidence.`,
          `Verified ${uniqueProjectEvidence.size} unique project evidence lines and ${uniqueEmploymentEvidence.size} unique employment lines.`,
        ];

  const deterministicGaps = [
    ...missingSkills.map((m) => `Missing evidence for ${m.skill}.`),
    ...partiallyMatchedSkills.map((p) => `${p.skill} is only partially matched (${p.evidenceSource === 'SKILLS_LIST_ONLY' ? 'listed in skills without project/internship proof' : 'partial composite match'}).`),
  ];

  const safeLlmGaps = sanitizeExplanationList(llmExplanationDraft?.gaps);
  const gaps = Array.from(new Set([...deterministicGaps, ...safeLlmGaps])).slice(0, 8);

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
    awardedExplanations,
    deductionExplanations,
    scoreExplanation: `Deterministic Rubric Score: ${overallScore}/100 (Required Skills: ${requiredSkillsScore}/45, Projects & Experience: ${projectsAndExperienceScore}/25, Preferred Skills: ${preferredSkillsScore}/15, Education & Foundations: ${educationAndFoundationsScore}/15). Calculated directly from verified CV line evidence.`,
    disclaimer: DISCLAIMER,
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

  if (context && typeof context.originalCvText === 'string') {
    return computeDeterministicFitScore({
      originalCvText: context.originalCvText,
      jobDescriptionText: context.jobDescriptionText || '',
      cvExtraction: context.cvExtraction,
      jobAnalysis: context.jobAnalysis,
      llmExplanationDraft: d,
    });
  }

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
    awardedExplanations: Array.isArray(d.awardedExplanations) ? d.awardedExplanations : [],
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
 * FAIL-CLOSED Independent Verification Gate (Parts 3, 4, 5).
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

    const claimAudit = decomposeAndVerifyBulletClaims(candidateText, rawSupporting, originalCvText);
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

  // Sentence-Level & Subject-Level Verification for Application Email and LinkedIn Message
  const companyName = jobContext.companyName || 'Veridian Cloud Systems India';
  const roleTitle = jobContext.roleTitle || 'Software Engineering Intern — Full-Stack & Agentic Systems';

  const rawEmailSubject = (d.communication.emailSubject || `Application: ${roleTitle}`).trim();
  const rawEmailBody = (d.communication.finalEmailBody || d.communication.originalEmailBody || '').trim();
  const rawLinkedin = (d.communication.finalLinkedinMessage || d.communication.originalLinkedinMessage || '').trim();

  const subjectAudit = verifyEmailSubjectAgainstCV({
    emailSubject: rawEmailSubject,
    originalCvText,
    companyName,
    roleTitle,
  });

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
      ...subjectAudit.unsupportedClaims,
      ...emailAudit.unsupportedClaimsRemoved,
      ...linkedinAudit.unsupportedClaimsRemoved,
    ])
  );

  const commAllVerified =
    d.communication.status !== 'REWRITTEN' &&
    subjectAudit.verified &&
    emailAudit.allVerified &&
    linkedinAudit.allVerified &&
    commUnsupported.length === 0;

  const commStatus: 'VERIFIED' | 'REWRITTEN' = commAllVerified ? 'VERIFIED' : 'REWRITTEN';

  const verifiedCommItemsCount =
    (subjectAudit.verified && emailAudit.allVerified && commUnsupported.length === 0 ? 1 : 0) +
    (linkedinAudit.allVerified && commUnsupported.length === 0 ? 1 : 0);
  const rewrittenCommItemsCount = 2 - verifiedCommItemsCount;

  const totalClaimsChecked = processedBullets.length + 2;
  const totalVerifiedCount = verifiedBulletsCount + verifiedCommItemsCount;
  const totalRewrittenOrRemovedCount = rewrittenOrRemovedBulletsCount + rewrittenCommItemsCount;

  return {
    passNumber,
    bullets: processedBullets,
    communication: {
      originalEmailSubject: rawEmailSubject,
      emailSubject: subjectAudit.finalSubject,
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

  const normalizeScore = (value: number): number =>
    Number.isFinite(value) ? Math.min(100, Math.max(0, Math.round(value))) : 0;
  const usedBulletIds = new Set<string>();
  const revisedBullets = d.revisedBullets.map((b, i) => {
    const requestedId = typeof b?.id === 'string' ? b.id.trim() : '';
    let id = requestedId || `rev_bullet_${i + 1}`;
    if (usedBulletIds.has(id)) {
      id = `rev_bullet_${i + 1}`;
      let suffix = 2;
      while (usedBulletIds.has(id)) {
        id = `rev_bullet_${i + 1}_${suffix}`;
        suffix += 1;
      }
    }
    usedBulletIds.add(id);
    return {
      id,
      bulletText: String(b?.bulletText || '').trim(),
      targetRequirement: String(b?.targetRequirement || '').trim(),
      claimedEvidenceLine: String(b?.claimedEvidenceLine || '').trim(),
    };
  });

  return {
    relevanceScoreBefore: normalizeScore(d.relevanceScoreBefore),
    clarityScoreBefore: normalizeScore(d.clarityScoreBefore),
    relevanceScoreAfter: normalizeScore(d.relevanceScoreAfter),
    clarityScoreAfter: normalizeScore(d.clarityScoreAfter),
    weaknessesIdentified: Array.isArray(d.weaknessesIdentified) ? d.weaknessesIdentified : [],
    revisionSummary: String(d.revisionSummary || '').trim(),
    revisedBullets,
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
