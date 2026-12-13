import { type Schema, Type } from '@google/genai';
import { computeDeterministicFitScore } from '../../src/utils/fitScoring.ts';
import type {
  CVExtractionResult,
  JobAnalysisResult,
  FitScoreResult,
  SkillMatchDetail,
  TailoredBulletDraft,
  CommunicationDraft,
  ImprovementRecommendation,
  VerificationPassResult,
  CriticEvaluationResult,
  VerifiedBullet,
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
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('CV Extractor response failed runtime schema validation.');
  }

  const d = data as Record<string, unknown>;
  const readText = (value: unknown, field: string, maxLength: number, allowEmpty = true): string => {
    if (typeof value !== 'string') {
      throw new Error(`CV Extractor ${field} must be a string.`);
    }
    const clean = value.trim();
    if (!allowEmpty && !clean) {
      throw new Error(`CV Extractor ${field} must not be empty.`);
    }
    if (clean.length > maxLength) {
      throw new Error(`CV Extractor ${field} exceeds the ${maxLength}-character limit.`);
    }
    return clean;
  };
  const readRecord = (value: unknown, field: string): Record<string, unknown> => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new Error(`CV Extractor ${field} must be an object.`);
    }
    return value as Record<string, unknown>;
  };
  const readArray = (value: unknown, field: string, maxItems: number): unknown[] => {
    if (!Array.isArray(value)) {
      throw new Error(`CV Extractor ${field} must be an array.`);
    }
    if (value.length > maxItems) {
      throw new Error(`CV Extractor ${field} exceeds the ${maxItems}-item limit.`);
    }
    return value;
  };
  const readTextArray = (value: unknown, field: string, maxItems: number, maxLength: number): string[] =>
    readArray(value, field, maxItems).map((item, index) =>
      readText(item, `${field} item ${index + 1}`, maxLength, false)
    );

  const skills = readArray(d.skills, 'skills', 100).map((raw, index) => {
    const item = readRecord(raw, `skill ${index + 1}`);
    const skill = readText(item.skill, `skill ${index + 1} name`, 160, false);
    const category = readText(item.category, `skill ${index + 1} category`, 120);
    const evidenceLine = readText(item.evidenceLine, `skill ${index + 1} evidence line`, 4000);
    return {
      skill,
      category,
      evidenceLine,
      evidenceTier: originalCvText ? classifySkillEvidenceTier(skill, originalCvText).tier : item.evidenceTier as CVExtractionResult['skills'][number]['evidenceTier'],
    };
  });

  const education = readArray(d.education, 'education', 30).map((raw, index) => {
    const item = readRecord(raw, `education entry ${index + 1}`);
    return {
      institution: readText(item.institution, `education entry ${index + 1} institution`, 300),
      degree: readText(item.degree, `education entry ${index + 1} degree`, 240),
      duration: readText(item.duration, `education entry ${index + 1} duration`, 160),
      details: readText(item.details, `education entry ${index + 1} details`, 2000),
      evidenceLine: readText(item.evidenceLine, `education entry ${index + 1} evidence line`, 4000),
    };
  });

  const projects = readArray(d.projects ?? [], 'projects', 50).map((raw, index) => {
    const item = readRecord(raw, `project ${index + 1}`);
    return {
      name: readText(item.name, `project ${index + 1} name`, 240),
      technologies: readTextArray(item.technologies, `project ${index + 1} technologies`, 40, 120),
      summary: readText(item.summary, `project ${index + 1} summary`, 3000),
      metricsOrOutcomes: readTextArray(item.metricsOrOutcomes, `project ${index + 1} metrics`, 30, 500),
      evidenceLines: readTextArray(item.evidenceLines, `project ${index + 1} evidence lines`, 30, 4000),
    };
  });

  const experience = readArray(d.experience ?? [], 'experience', 50).map((raw, index) => {
    const item = readRecord(raw, `experience entry ${index + 1}`);
    return {
      organization: readText(item.organization, `experience entry ${index + 1} organization`, 240),
      role: readText(item.role, `experience entry ${index + 1} role`, 240),
      duration: readText(item.duration, `experience entry ${index + 1} duration`, 160),
      highlights: readTextArray(item.highlights, `experience entry ${index + 1} highlights`, 40, 2000),
      evidenceLines: readTextArray(item.evidenceLines, `experience entry ${index + 1} evidence lines`, 40, 4000),
    };
  });

  const certifications = readArray(d.certifications ?? [], 'certifications', 50).map((raw, index) => {
    const item = readRecord(raw, `certification ${index + 1}`);
    return {
      name: readText(item.name, `certification ${index + 1} name`, 240),
      issuer: readText(item.issuer, `certification ${index + 1} issuer`, 240),
      evidenceLine: readText(item.evidenceLine, `certification ${index + 1} evidence line`, 4000),
    };
  });

  const achievements = readArray(d.achievements ?? [], 'achievements', 50).map((raw, index) => {
    const item = readRecord(raw, `achievement ${index + 1}`);
    return {
      title: readText(item.title, `achievement ${index + 1} title`, 300),
      evidenceLine: readText(item.evidenceLine, `achievement ${index + 1} evidence line`, 4000),
    };
  });

  return {
    candidateName: typeof d.candidateName === 'string' && d.candidateName.trim()
      ? readText(d.candidateName, 'candidate name', 240, false)
      : 'Candidate',
    skills,
    education,
    projects,
    experience,
    certifications,
    achievements,
  };
}

export function validateJobAnalysisRuntime(data: unknown): JobAnalysisResult {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('Job Analyst response failed runtime schema validation.');
  }
  const d = data as Record<string, unknown>;
  const readText = (value: unknown, field: string, maxLength: number): string => {
    if (typeof value !== 'string') {
      throw new Error(`Job Analyst ${field} must be a string.`);
    }
    const clean = value.trim();
    if (clean.length > maxLength) {
      throw new Error(`Job Analyst ${field} exceeds the ${maxLength}-character limit.`);
    }
    return clean;
  };
  const readStringArray = (value: unknown, field: string, maxItems: number, maxLength: number): string[] => {
    if (!Array.isArray(value)) {
      throw new Error(`Job Analyst ${field} must be an array.`);
    }
    if (value.length > maxItems) {
      throw new Error(`Job Analyst ${field} exceeds the ${maxItems}-item limit.`);
    }
    return value.map((item, index) => readText(item, `${field} item ${index + 1}`, maxLength));
  };
  if (!Array.isArray(d.requiredSkills)) {
    throw new Error('Job Analyst response failed runtime schema validation.');
  }
  return {
    companyName: typeof d.companyName === 'string' && d.companyName.trim()
      ? readText(d.companyName, 'company name', 240)
      : 'Target Company',
    roleTitle: typeof d.roleTitle === 'string' && d.roleTitle.trim()
      ? readText(d.roleTitle, 'role title', 240)
      : 'Internship Role',
    requiredSkills: readStringArray(d.requiredSkills, 'required skills', 100, 240),
    preferredSkills: d.preferredSkills === undefined ? [] : readStringArray(d.preferredSkills, 'preferred skills', 100, 240),
    educationRequirements: d.educationRequirements === undefined ? [] : readStringArray(d.educationRequirements, 'education requirements', 60, 500),
    experienceRequirements: d.experienceRequirements === undefined ? [] : readStringArray(d.experienceRequirements, 'experience requirements', 60, 500),
    responsibilities: d.responsibilities === undefined ? [] : readStringArray(d.responsibilities, 'responsibilities', 100, 1000),
    keywords: d.keywords === undefined ? [] : readStringArray(d.keywords, 'keywords', 150, 160),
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

export function validateFitScoreRuntime(
  data: unknown,
  context?: { originalCvText?: string; jobDescriptionText?: string; jobAnalysis?: JobAnalysisResult; cvExtraction?: CVExtractionResult }
): FitScoreResult {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('Fit Scorer response failed runtime schema validation.');
  }
  const d = data as Record<string, unknown>;
  if (context && typeof context.originalCvText === 'string') {
    return computeDeterministicFitScore({
      originalCvText: context.originalCvText,
      jobDescriptionText: context.jobDescriptionText || '',
      cvExtraction: context.cvExtraction,
      jobAnalysis: context.jobAnalysis,
      llmExplanationDraft: d as Partial<FitScoreResult>,
    });
  }
  const breakdown = d.scoreBreakdown;
  if (!Number.isFinite(d.overallScore) || typeof d.overallScore !== 'number' ||
      !breakdown || typeof breakdown !== 'object' || Array.isArray(breakdown)) {
    throw new Error('Fit Scorer response failed runtime schema validation.');
  }
  const scores = breakdown as Record<string, unknown>;
  const scoreFields = [
    ['requiredSkillsScore', 45],
    ['preferredSkillsScore', 15],
    ['projectsAndExperienceScore', 25],
    ['educationAndFoundationsScore', 15],
  ] as const;
  const normalizedScores = {} as Record<(typeof scoreFields)[number][0], number>;
  for (const [field, maximum] of scoreFields) {
    const value = scores[field];
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > maximum) {
      throw new Error(`Fit Scorer ${field} must be a finite number between 0 and ${maximum}.`);
    }
    normalizedScores[field] = Math.round(value);
  }
  if (d.overallScore < 0 || d.overallScore > 100) {
    throw new Error('Fit Scorer overallScore must be between 0 and 100.');
  }
  const readTextArray = (value: unknown, field: string, maxItems = 100, maxLength = 1200): string[] => {
    if (value === undefined) return [];
    if (!Array.isArray(value) || value.length > maxItems) {
      throw new Error(`Fit Scorer ${field} must be an array with at most ${maxItems} entries.`);
    }
    return value.map((item, index) => {
      if (typeof item !== 'string' || !item.trim() || item.length > maxLength) {
        throw new Error(`Fit Scorer ${field} entry ${index + 1} must be non-empty text within ${maxLength} characters.`);
      }
      return item.trim();
    });
  };
  const readSkillArray = (value: unknown, field: string, status: 'MATCHED' | 'PARTIAL' | 'MISSING'): SkillMatchDetail[] => {
    if (value === undefined) return [];
    if (!Array.isArray(value) || value.length > 100) {
      throw new Error(`Fit Scorer ${field} must be an array with at most 100 entries.`);
    }
    return value.map((raw, index) => {
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
        throw new Error(`Fit Scorer ${field} entry ${index + 1} must be an object.`);
      }
      const item = raw as Record<string, unknown>;
      if (typeof item.skill !== 'string' || !item.skill.trim() || item.skill.length > 160 ||
          typeof item.rationale !== 'string' || !item.rationale.trim() || item.rationale.length > 1200) {
        throw new Error(`Fit Scorer ${field} entry ${index + 1} has invalid skill or rationale text.`);
      }
      for (const optionalField of ['evidenceSource', 'evidenceTier', 'evidenceLine']) {
        if (item[optionalField] !== undefined && item[optionalField] !== null && typeof item[optionalField] !== 'string') {
          throw new Error(`Fit Scorer ${field} entry ${index + 1} ${optionalField} must be a string.`);
        }
      }
      if (typeof item.evidenceLine === 'string' && item.evidenceLine.length > 4000) {
        throw new Error(`Fit Scorer ${field} entry ${index + 1} evidenceLine exceeds the 4000-character limit.`);
      }
      return { ...item, skill: item.skill.trim(), rationale: item.rationale.trim(), status } as unknown as SkillMatchDetail;
    });
  };
  const computedSum = scoreFields.reduce((sum, [field]) => sum + normalizedScores[field], 0);
  return {
    overallScore: computedSum,
    scoreBreakdown: {
      requiredSkillsScore: normalizedScores.requiredSkillsScore,
      preferredSkillsScore: normalizedScores.preferredSkillsScore,
      projectsAndExperienceScore: normalizedScores.projectsAndExperienceScore,
      educationAndFoundationsScore: normalizedScores.educationAndFoundationsScore,
    },
    matchedSkills: readSkillArray(d.matchedSkills, 'matchedSkills', 'MATCHED'),
    partiallyMatchedSkills: readSkillArray(d.partiallyMatchedSkills, 'partiallyMatchedSkills', 'PARTIAL'),
    missingSkills: readSkillArray(d.missingSkills, 'missingSkills', 'MISSING'),
    strengths: readTextArray(d.strengths, 'strengths'),
    gaps: readTextArray(d.gaps, 'gaps'),
    awardedExplanations: readTextArray(d.awardedExplanations, 'awardedExplanations'),
    deductionExplanations: readTextArray(d.deductionExplanations, 'deductionExplanations'),
    scoreExplanation: typeof d.scoreExplanation === 'string' ? d.scoreExplanation.slice(0, 4000) : '',
    disclaimer:
      'This Fit Score is a deterministic 0–100 rubric calculated in application code measuring evidence-backed alignment with job requirements. It is NOT a hiring probability or automated rejection prediction.',
  };
}

export function validateResumeBulletsRuntime(data: unknown): TailoredBulletDraft[] {
  const d = data as { bullets?: unknown[] } | null;
  if (!d || !Array.isArray(d.bullets) || d.bullets.length < 4 || d.bullets.length > 6) {
    throw new Error(
      `Resume Writer must generate between 4 and 6 bullets (received ${d && Array.isArray(d.bullets) ? d.bullets.length : 0}).`
    );
  }

  const readRequiredText = (value: unknown, field: string, maxLength: number): string => {
    if (typeof value !== 'string') {
      throw new Error(`Resume Writer bullet ${field} must be a string.`);
    }
    const clean = value.trim();
    if (!clean) throw new Error(`Resume Writer bullet ${field} must not be empty.`);
    if (clean.length > maxLength) {
      throw new Error(`Resume Writer bullet ${field} exceeds the ${maxLength}-character limit.`);
    }
    return clean;
  };

  const seenIds = new Set<string>();
  return d.bullets.map((rawBullet, idx) => {
    if (!rawBullet || typeof rawBullet !== 'object' || Array.isArray(rawBullet)) {
      throw new Error(`Resume Writer bullet ${idx + 1} must be an object.`);
    }
    const bullet = rawBullet as Record<string, unknown>;
    const id = bullet.id === undefined || bullet.id === null || bullet.id === ''
      ? `bullet_${idx + 1}`
      : readRequiredText(bullet.id, 'id', 128);
    if (seenIds.has(id)) {
      throw new Error(`Resume Writer bullet IDs must be unique (duplicate ID: ${id}).`);
    }
    seenIds.add(id);
    return {
      id,
      bulletText: readRequiredText(bullet.bulletText, 'text', 2000),
      targetRequirement: readRequiredText(bullet.targetRequirement, 'target requirement', 240),
      claimedEvidenceLine: readRequiredText(bullet.claimedEvidenceLine, 'claimed evidence line', 4000),
    };
  });
}

export function validateCommunicationRuntime(data: unknown): CommunicationDraft {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('Communication Writer response failed runtime schema validation.');
  }
  const d = data as Record<string, unknown>;
  const readText = (value: unknown, field: string, maxLength: number): string => {
    if (typeof value !== 'string') throw new Error(`Communication Writer ${field} must be a string.`);
    const clean = value.trim();
    if (!clean) throw new Error(`Communication Writer ${field} must not be empty.`);
    if (clean.length > maxLength) throw new Error(`Communication Writer ${field} exceeds the ${maxLength}-character limit.`);
    return clean;
  };
  const claimedEvidenceLines = d.claimedEvidenceLines === undefined
    ? []
    : (() => {
        if (!Array.isArray(d.claimedEvidenceLines) || d.claimedEvidenceLines.length > 50) {
          throw new Error('Communication Writer claimedEvidenceLines must be an array of at most 50 items.');
        }
        return d.claimedEvidenceLines.map((line, index) =>
          readText(line, `claimedEvidenceLines item ${index + 1}`, 4000)
        );
      })();
  return {
    emailSubject: readText(d.emailSubject, 'emailSubject', 500),
    emailBody: readText(d.emailBody, 'emailBody', 12000),
    linkedinMessage: readText(d.linkedinMessage, 'linkedinMessage', 2000),
    claimedEvidenceLines,
  };
}

export function validateImprovementsRuntime(data: unknown): ImprovementRecommendation[] {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('Improvement Advisor response failed runtime schema validation.');
  }
  const d = data as Record<string, unknown>;
  if (!Array.isArray(d.recommendations) || d.recommendations.length !== 5) {
    throw new Error(
      `Improvement Advisor must return exactly 5 recommendations (received ${Array.isArray(d.recommendations) ? d.recommendations.length : 0}).`
    );
  }
  const readText = (value: unknown, field: string, maxLength: number): string => {
    if (typeof value !== 'string') throw new Error(`Improvement Advisor ${field} must be a string.`);
    const clean = value.trim();
    if (!clean) throw new Error(`Improvement Advisor ${field} must not be empty.`);
    if (clean.length > maxLength) throw new Error(`Improvement Advisor ${field} exceeds the ${maxLength}-character limit.`);
    return clean;
  };
  const seenIds = new Set<string>();
  return d.recommendations.map((raw, idx) => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      throw new Error(`Improvement Advisor recommendation ${idx + 1} must be an object.`);
    }
    const rec = raw as Record<string, unknown>;
    const id = rec.id === undefined || rec.id === null || rec.id === ''
      ? `rec_${idx + 1}`
      : readText(rec.id, `recommendation ${idx + 1} id`, 128);
    if (seenIds.has(id)) throw new Error(`Improvement Advisor recommendation IDs must be unique (duplicate ID: ${id}).`);
    seenIds.add(id);
    if (rec.priority !== 'HIGH' && rec.priority !== 'MEDIUM') {
      throw new Error(`Improvement Advisor recommendation ${idx + 1} priority must be HIGH or MEDIUM.`);
    }
    return {
      id,
      gapAddressed: readText(rec.gapAddressed, `recommendation ${idx + 1} gapAddressed`, 500),
      recommendation: readText(rec.recommendation, `recommendation ${idx + 1} recommendation`, 2000),
      concreteAction: readText(rec.concreteAction, `recommendation ${idx + 1} concreteAction`, 2000),
      priority: rec.priority as 'HIGH' | 'MEDIUM',
    };
  });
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
  if (!d || typeof d !== 'object' || !Array.isArray(d.bullets) || d.bullets.length > 20) {
    throw new Error(`Independent Verifier (Pass ${passNumber}) failed runtime schema validation: bullets must be an array of at most 20 items.`);
  }

  const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value);
  const optionalTextFields = [
    'id', 'originalBulletText', 'finalBulletText', 'targetRequirement',
    'status', 'verificationNote',
  ];
  d.bullets.forEach((bullet, index) => {
    if (!isRecord(bullet)) {
      throw new Error(`Independent Verifier bullet ${index + 1} must be an object.`);
    }
    for (const field of optionalTextFields) {
      if (bullet[field] !== undefined && bullet[field] !== null && typeof bullet[field] !== 'string') {
        throw new Error(`Independent Verifier bullet ${index + 1} field "${field}" must be text.`);
      }
    }
    if (bullet.supportingCvLines !== undefined &&
        (!Array.isArray(bullet.supportingCvLines) || bullet.supportingCvLines.length > 20 ||
         bullet.supportingCvLines.some((line: unknown) => typeof line !== 'string' || line.length > 4000))) {
      throw new Error(`Independent Verifier bullet ${index + 1} supportingCvLines must contain only text lines up to 4000 characters.`);
    }
    if (bullet.unsupportedClaimsFound !== undefined &&
        (!Array.isArray(bullet.unsupportedClaimsFound) || bullet.unsupportedClaimsFound.length > 50 ||
         bullet.unsupportedClaimsFound.some((claim: unknown) => typeof claim !== 'string' || claim.length > 2000))) {
      throw new Error(`Independent Verifier bullet ${index + 1} unsupportedClaimsFound must contain only text up to 2000 characters.`);
    }
  });
  if (!isRecord(d.communication)) {
    throw new Error('Independent Verifier communication must be an object.');
  }
  const communicationTextFields = [
    'emailSubject', 'originalEmailBody', 'finalEmailBody',
    'originalLinkedinMessage', 'finalLinkedinMessage', 'status', 'verificationNote',
  ];
  for (const field of communicationTextFields) {
    const value = d.communication[field];
    if (value !== undefined && value !== null && typeof value !== 'string') {
      throw new Error(`Independent Verifier communication field "${field}" must be text.`);
    }
  }
  if (d.communication.supportingCvLines !== undefined &&
      (!Array.isArray(d.communication.supportingCvLines) || d.communication.supportingCvLines.length > 20 ||
       d.communication.supportingCvLines.some((line: unknown) => typeof line !== 'string' || line.length > 4000))) {
    throw new Error('Independent Verifier communication supportingCvLines must contain only text lines up to 4000 characters.');
  }
  if (d.communication.unsupportedClaimsRemoved !== undefined &&
      (!Array.isArray(d.communication.unsupportedClaimsRemoved) || d.communication.unsupportedClaimsRemoved.length > 50 ||
       d.communication.unsupportedClaimsRemoved.some((claim: unknown) => typeof claim !== 'string' || claim.length > 2000))) {
    throw new Error('Independent Verifier communication unsupportedClaimsRemoved must contain only text up to 2000 characters.');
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
  // Communication evidence is sourced only from sentence audits. A model-supplied
  // exact CV line is not proof that the line supports any claim in the message.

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

  const modelMarkedCommunicationRewritten = d.communication.status === 'REWRITTEN';
  const verifiedCommItemsCount =
    (!modelMarkedCommunicationRewritten && subjectAudit.verified && emailAudit.allVerified && commUnsupported.length === 0 ? 1 : 0) +
    (!modelMarkedCommunicationRewritten && linkedinAudit.allVerified && commUnsupported.length === 0 ? 1 : 0);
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
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('Critic response failed runtime schema validation.');
  }
  const d = data as Record<string, unknown>;
  const readText = (value: unknown, field: string, maxLength: number, allowEmpty = true): string => {
    if (typeof value !== 'string') throw new Error(`Critic ${field} must be a string.`);
    const clean = value.trim();
    if (!allowEmpty && !clean) throw new Error(`Critic ${field} must not be empty.`);
    if (clean.length > maxLength) throw new Error(`Critic ${field} exceeds the ${maxLength}-character limit.`);
    return clean;
  };
  const readTextArray = (value: unknown, field: string, maxItems: number, maxLength: number): string[] => {
    if (!Array.isArray(value) || value.length > maxItems) {
      throw new Error(`Critic ${field} must be an array of at most ${maxItems} items.`);
    }
    return value.map((item, index) => readText(item, `${field} item ${index + 1}`, maxLength, false));
  };
  const scoreFields = ['relevanceScoreBefore', 'clarityScoreBefore', 'relevanceScoreAfter', 'clarityScoreAfter'];
  for (const field of scoreFields) {
    if (typeof d[field] !== 'number') throw new Error(`Critic ${field} must be a number.`);
  }
  if (!Array.isArray(d.revisedBullets) || d.revisedBullets.length > 20) {
    throw new Error('Critic revisedBullets must be an array of at most 20 items.');
  }
  if (!d.revisedCommunication || typeof d.revisedCommunication !== 'object' || Array.isArray(d.revisedCommunication)) {
    throw new Error('Critic revisedCommunication must be an object.');
  }
  const communication = d.revisedCommunication as Record<string, unknown>;
  const weaknessesIdentified = readTextArray(d.weaknessesIdentified, 'weaknessesIdentified', 50, 1000);
  const revisionSummary = readText(d.revisionSummary, 'revisionSummary', 4000);
  const normalizeScore = (value: number): number =>
    Number.isFinite(value) ? Math.min(100, Math.max(0, Math.round(value))) : 0;
  const usedBulletIds = new Set<string>();
  const revisedBullets = d.revisedBullets.map((raw, i) => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      throw new Error(`Critic revised bullet ${i + 1} must be an object.`);
    }
    const bullet = raw as Record<string, unknown>;
    const requestedId = bullet.id === undefined || bullet.id === null ? '' : readText(bullet.id, `revised bullet ${i + 1} id`, 128);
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
      bulletText: readText(bullet.bulletText, `revised bullet ${i + 1} text`, 2000),
      targetRequirement: readText(bullet.targetRequirement, `revised bullet ${i + 1} target requirement`, 240),
      claimedEvidenceLine: readText(bullet.claimedEvidenceLine, `revised bullet ${i + 1} claimed evidence line`, 4000),
    };
  });
  const revisedCommunication = {
    emailSubject: readText(communication.emailSubject, 'revised communication email subject', 500),
    emailBody: readText(communication.emailBody, 'revised communication email body', 12000),
    linkedinMessage: readText(communication.linkedinMessage, 'revised communication LinkedIn message', 2000),
    claimedEvidenceLines: communication.claimedEvidenceLines === undefined
      ? []
      : readTextArray(communication.claimedEvidenceLines, 'revised communication claimedEvidenceLines', 50, 4000),
  };
  return {
    relevanceScoreBefore: normalizeScore(d.relevanceScoreBefore as number),
    clarityScoreBefore: normalizeScore(d.clarityScoreBefore as number),
    relevanceScoreAfter: normalizeScore(d.relevanceScoreAfter as number),
    clarityScoreAfter: normalizeScore(d.clarityScoreAfter as number),
    weaknessesIdentified,
    revisionSummary,
    revisedBullets,
    revisedCommunication,
  };
}
