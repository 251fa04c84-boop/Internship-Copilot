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
} from '../../src/types/internpilot.ts';
import {
  verifySupportingLineAgainstCV,
  findUnverifiedNumbersInText,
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
// RUNTIME VALIDATORS & DETERMINISTIC EVIDENCE ENFORCEMENT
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

export function validateFitScoreRuntime(data: unknown): FitScoreResult {
  const d = data as FitScoreResult;
  if (!d || typeof d !== 'object' || typeof d.overallScore !== 'number' || !d.scoreBreakdown) {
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
    scoreExplanation: typeof d.scoreExplanation === 'string' ? d.scoreExplanation : '',
    disclaimer:
      'This Fit Score is a transparent 0–100 rubric measuring evidence-backed alignment with job requirements. It is NOT a hiring probability or automated rejection prediction.',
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
 * Combines the LLM Independent Verifier output with a deterministic 0-token verbatim
 * and numeric check against the raw CV text. If a bullet cites non-existent CV lines
 * or introduces unverified numbers not in the CV, it is deterministically flagged and
 * rewritten or removed.
 */
export function enforceDeterministicVerificationGate(
  rawResult: unknown,
  originalCvText: string,
  passNumber: 1 | 2
): VerificationPassResult {
  const d = rawResult as Omit<VerificationPassResult, 'passNumber'>;
  if (!d || !Array.isArray(d.bullets) || !d.communication) {
    throw new Error(`Independent Verifier (Pass ${passNumber}) failed runtime schema validation.`);
  }

  let verifiedCount = 0;
  let rewrittenOrRemoved = 0;

  const processedBullets: VerifiedBullet[] = d.bullets.map((b, idx) => {
    const rawSupporting = Array.isArray(b.supportingCvLines) ? b.supportingCvLines : [];
    const matchedLines: string[] = [];

    for (const line of rawSupporting) {
      const check = verifySupportingLineAgainstCV(line, originalCvText);
      if (check.matched && check.exactCvLine) {
        matchedLines.push(check.exactCvLine);
      }
    }

    const candidateText = (b.finalBulletText || b.originalBulletText || '').trim();
    const unverifiedNumbers = findUnverifiedNumbersInText(candidateText, originalCvText);
    const unsupportedClaims = Array.isArray(b.unsupportedClaimsFound) ? [...b.unsupportedClaimsFound] : [];

    for (const num of unverifiedNumbers) {
      const msg = `Unverified metric "${num}" not present in original CV`;
      if (!unsupportedClaims.includes(msg)) {
        unsupportedClaims.push(msg);
      }
    }

    let status: 'VERIFIED' | 'REWRITTEN' | 'REMOVED' =
      b.status === 'REMOVED' ? 'REMOVED' : b.status === 'REWRITTEN' ? 'REWRITTEN' : 'VERIFIED';
    let finalBulletText = candidateText;
    let verificationNote = b.verificationNote || 'Verified against original CV evidence.';

    // If no supporting line matched the CV at all, mark REMOVED
    if (matchedLines.length === 0) {
      status = 'REMOVED';
      unsupportedClaims.push('No verbatim supporting CV line found in original CV.');
      verificationNote = 'Claim removed because no exact supporting evidence line exists in the original CV.';
    } else if (unverifiedNumbers.length > 0 && status === 'VERIFIED') {
      // Strip or rewrite unverified numeric claim to the exact CV evidence line
      status = 'REWRITTEN';
      finalBulletText = matchedLines[0];
      verificationNote = `Rewritten directly to verbatim CV evidence because unverified numbers (${unverifiedNumbers.join(', ')}) were detected.`;
    }

    if (status === 'VERIFIED') {
      verifiedCount += 1;
    } else {
      rewrittenOrRemoved += 1;
    }

    return {
      id: b.id || `v_bullet_${idx + 1}`,
      originalBulletText: b.originalBulletText || candidateText,
      finalBulletText,
      targetRequirement: b.targetRequirement || 'Role Requirement',
      status,
      supportingCvLines: matchedLines.length > 0 ? Array.from(new Set(matchedLines)) : rawSupporting,
      unsupportedClaimsFound: unsupportedClaims,
      verificationNote,
      verbatimQuoteMatched: matchedLines.length > 0,
    };
  });

  // Verify communication supporting lines
  const commLines: string[] = [];
  for (const line of d.communication.supportingCvLines || []) {
    const check = verifySupportingLineAgainstCV(line, originalCvText);
    if (check.matched && check.exactCvLine) {
      commLines.push(check.exactCvLine);
    }
  }

  return {
    passNumber,
    bullets: processedBullets,
    communication: {
      emailSubject: d.communication.emailSubject || 'Internship Application',
      originalEmailBody: d.communication.originalEmailBody || d.communication.finalEmailBody || '',
      finalEmailBody: d.communication.finalEmailBody || '',
      originalLinkedinMessage: d.communication.originalLinkedinMessage || d.communication.finalLinkedinMessage || '',
      finalLinkedinMessage: d.communication.finalLinkedinMessage || '',
      status: d.communication.status === 'REWRITTEN' ? 'REWRITTEN' : 'VERIFIED',
      supportingCvLines: commLines.length > 0 ? Array.from(new Set(commLines)) : d.communication.supportingCvLines || [],
      unsupportedClaimsRemoved: Array.isArray(d.communication.unsupportedClaimsRemoved)
        ? d.communication.unsupportedClaimsRemoved
        : [],
      verificationNote: d.communication.verificationNote || 'Verified against original CV.',
    },
    totalClaimsChecked: processedBullets.length + 2,
    verifiedClaimsCount: verifiedCount + (d.communication.status === 'REWRITTEN' ? 0 : 2),
    rewrittenOrRemovedCount: rewrittenOrRemoved + (d.communication.status === 'REWRITTEN' ? 1 : 0),
    summary:
      d.summary ||
      `Pass ${passNumber}: Checked ${processedBullets.length} bullets and outreach drafts against verbatim CV lines.`,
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
