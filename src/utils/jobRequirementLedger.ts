import type { JobAnalysisResult, TailoredBulletDraft } from '../types/internpilot.ts';

/**
 * Evidence ledger for requirements extracted from a job description.
 *
 * Model-proposed requirements are never trusted on their own: each item must
 * match an exact source line in the original JD. Only source-verified,
 * explicitly stated, candidate-accepted requirements are eligible for scoring.
 */

export type RequirementCategory = 'REQUIRED' | 'PREFERRED' | 'INFERRED';
export type RequirementSourceStatus = 'VERIFIED' | 'UNVERIFIED';
export type RequirementReviewStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED';

export interface JobRequirementEvidence {
  id: string;
  text: string;
  category: RequirementCategory;
  sourceStatus: RequirementSourceStatus;
  reviewStatus: RequirementReviewStatus;
  sourceExcerpt: string | null;
  sourceStart: number | null;
  sourceEnd: number | null;
  sourceLine: number | null;
}

export interface JobRequirementLedger {
  requirements: JobRequirementEvidence[];
  verifiedCount: number;
  unverifiedCount: number;
  scoringReadyCount: number;
}

/** Accept only the three supported review states from untrusted request data. */
export function sanitizeRequirementDecisions(value: unknown): Record<string, RequirementReviewStatus> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const allowed = new Set<unknown>(['PENDING', 'ACCEPTED', 'REJECTED']);
  const entries = Object.entries(value as Record<string, unknown>).filter(
    ([key, decision]) => key.length > 0 && key.length <= 512 && allowed.has(decision)
  );
  return Object.fromEntries(entries) as Record<string, RequirementReviewStatus>;
}

export function requirementDecisionKey(text: string, category: RequirementCategory): string {
  return `${category}:${normalizeRequirementText(text)}`;
}

function normalizeRequirementText(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9+#.]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function includesAsPhrase(line: string, requirement: string): boolean {
  const normalizedLine = ` ${normalizeRequirementText(line)} `;
  const normalizedRequirement = normalizeRequirementText(requirement);
  return Boolean(normalizedRequirement) && normalizedLine.includes(` ${normalizedRequirement} `);
}

function sectionForLine(line: string, current: RequirementCategory): RequirementCategory {
  // Support Markdown/bullet headings and inline forms such as
  // "Required Skills: React, TypeScript" without treating ordinary prose as a heading.
  const cleaned = line.trim().replace(/^[-*•#\s]+/, '').replace(/\s+/g, ' ');
  const inlineHeading = /^(.{1,80}?)(?:\s*:\s*|\s+[—–-]\s+).+$/.exec(cleaned);
  const heading = (inlineHeading?.[1] ?? cleaned).replace(/[:\s]+$/, '').toLowerCase();

  const requiredHeading = /^(required(?: skills)?(?:\s*(?:&|and)\s*qualifications?)?|requirements|qualifications|required qualifications|must[- ]have|minimum qualifications|minimum requirements|basic qualifications|what you(?:'|’)ll bring|what you will bring|what we(?:'|’)re looking for|what we are looking for|your qualifications)(?:\s*\([^)]*\))?$/;
  if (requiredHeading.test(heading)) return 'REQUIRED';

  const preferredHeading = /^(preferred(?: skills| qualifications| experience)?|nice[- ]to[- ]have(?: skills| qualifications)?|bonus(?: points| skills| qualifications)?|good to have|additional skills|desirable skills)(?:\s*\([^)]*\))?$/;
  if (preferredHeading.test(heading)) return 'PREFERRED';

  // A new non-requirements section ends the previous requirements scope.
  // Recognize common prose lead-ins as well as standalone headings so skills
  // mentioned under responsibilities do not inherit an earlier REQUIRED label.
  const neutralHeading = /^(?:(?:our\s+)?(?:key\s+)?responsibilities(?:\s+(?:include|involve|are|will|may)\b.*)?|your responsibilities|what you(?:'|’)ll do|what you will do|what you(?:'|’)ll be doing|what you will be doing|what you(?:'|’)ll work on|what you will work on|day[- ]to[- ]day|the role|role overview|position overview|job overview|about the role|about you|who you are|your role|duties|experience|education|benefits|company overview|about us|team|the opportunity)(?:\s*\([^)]*\))?$/;
  if (neutralHeading.test(heading)) return 'INFERRED';

  return current;
}

function findSource(jd: string, requirement: string): { excerpt: string; start: number; end: number; line: number; category: RequirementCategory } | null {
  let offset = 0;
  let lineNumber = 0;
  let section: RequirementCategory = 'INFERRED';
  for (const line of jd.split(/\r?\n/)) {
    lineNumber += 1;
    const detected = sectionForLine(line, section);
    if (detected !== section) section = detected;
    const start = offset;
    const end = start + line.length;
    if (line.trim() && includesAsPhrase(line, requirement)) {
      return { excerpt: line, start, end, line: lineNumber, category: section };
    }
    offset = end + (jd.slice(end, end + 2) === '\r\n' ? 2 : 1);
  }
  return null;
}

/**
 * Reconciles Job Analyst skill proposals against exact JD lines.
 * Missing quotes remain visible as UNVERIFIED but cannot enter scoring.
 */
export function buildJobRequirementLedger(
  jobDescriptionText: string,
  requiredSkills: string[],
  preferredSkills: string[]
): JobRequirementLedger {
  const proposals = [
    ...requiredSkills.map((text) => ({ text, proposedCategory: 'REQUIRED' as const })),
    ...preferredSkills.map((text) => ({ text, proposedCategory: 'PREFERRED' as const })),
  ];
  const seen = new Set<string>();
  const requirements: JobRequirementEvidence[] = [];

  for (const proposal of proposals) {
    const text = typeof proposal.text === 'string' ? proposal.text.trim() : '';
    // A model can accidentally place the same skill in both arrays.
    // Deduplicate by normalized requirement text so it cannot earn points twice.
    const key = normalizeRequirementText(text);
    if (!text || seen.has(key)) continue;
    seen.add(key);
    const source = findSource(jobDescriptionText, text);
    const category: RequirementCategory = source
      ? source.category === 'INFERRED' ? 'INFERRED' : source.category
      : 'INFERRED';
    requirements.push({
      id: `req-${requirements.length + 1}`,
      text,
      category,
      sourceStatus: source ? 'VERIFIED' : 'UNVERIFIED',
      reviewStatus: 'PENDING',
      sourceExcerpt: source?.excerpt ?? null,
      sourceStart: source?.start ?? null,
      sourceEnd: source?.end ?? null,
      sourceLine: source?.line ?? null,
    });
  }

  const verifiedCount = requirements.filter((item) => item.sourceStatus === 'VERIFIED').length;
  const unverifiedCount = requirements.length - verifiedCount;
  const scoringReadyCount = requirements.filter(
    (item) => item.sourceStatus === 'VERIFIED' && item.category !== 'INFERRED' && item.reviewStatus === 'ACCEPTED'
  ).length;

  return { requirements, verifiedCount, unverifiedCount, scoringReadyCount };
}

/** Candidate review is explicit; rejected or inferred requirements never qualify for scoring. */
export function reviewJobRequirement(
  requirement: JobRequirementEvidence,
  decision: RequirementReviewStatus
): JobRequirementEvidence {
  return { ...requirement, reviewStatus: decision };
}

export function isRequirementEligibleForScoring(requirement: JobRequirementEvidence): boolean {
  return requirement.sourceStatus === 'VERIFIED'
    && requirement.category !== 'INFERRED'
    && requirement.reviewStatus === 'ACCEPTED';
}


/**
 * Produces the job-analysis view permitted to influence scoring.
 * Pending, rejected, inferred, and source-unverified items are excluded.
 * This is a pure helper; callers must invoke it after collecting candidate decisions.
 */
export function applyRequirementReviewsToJobAnalysis(
  jobAnalysis: JobAnalysisResult,
  ledger: JobRequirementLedger,
  decisions: Record<string, RequirementReviewStatus>
): JobAnalysisResult {
  const accepted = ledger.requirements
    .map((item) => reviewJobRequirement(item, decisions[requirementDecisionKey(item.text, item.category)] ?? item.reviewStatus))
    .filter(isRequirementEligibleForScoring);
  // The source-verified ledger is authoritative for both category and eligibility.
  // Do not intersect it with the model's original arrays: a Job Analyst category
  // mistake must not silently drop a JD requirement whose source heading proves
  // the correct REQUIRED/PREFERRED category.
  return {
    ...jobAnalysis,
    requiredSkills: accepted.filter((item) => item.category === 'REQUIRED').map((item) => item.text),
    preferredSkills: accepted.filter((item) => item.category === 'PREFERRED').map((item) => item.text),
  };
}


/**
 * Enforce the Improvement Advisor's approved-gap boundary after generation.
 * A requirement can be named as a skill gap only when it is source-verified,
 * candidate-accepted, and present in the deterministic missing/partial score.
 * Recommendations that name any other ledger skill are replaced with a
 * technology-neutral portfolio-quality action rather than silently trusted.
 */
export function reconcileImprovementRecommendationsToApprovedGaps(
  recommendations: import('../types/internpilot.ts').ImprovementRecommendation[],
  ledger: JobRequirementLedger,
  fitScore: import('../types/internpilot.ts').FitScoreResult,
  jobKeywords: string[] = []
): import('../types/internpilot.ts').ImprovementRecommendation[] {
  const normalize = (value: string): string =>
    value.toLowerCase().replace(/[^a-z0-9+#.]+/g, ' ').replace(/\s+/g, ' ').trim();
  const containsPhrase = (text: string, phrase: string): boolean => {
    const haystack = ` ${normalize(text)} `;
    const needle = normalize(phrase);
    return Boolean(needle) && haystack.includes(` ${needle} `);
  };
  const allowedGapSkills = new Set(
    [...fitScore.missingSkills, ...fitScore.partiallyMatchedSkills].map((item) => normalize(item.skill))
  );
  const blockedRequirements = ledger.requirements.filter((item) =>
    !isRequirementEligibleForScoring(item) || !allowedGapSkills.has(normalize(item.text))
  );
  // Job Analyst keywords are a second source of named technologies/skills. If a
  // keyword is not an approved missing/partial skill, do not let the advisor
  // smuggle it into a recommendation under a generic portfolio-gap label.
  const blockedKeywords = jobKeywords.filter((keyword) =>
    typeof keyword === 'string' && normalize(keyword).length > 0 && !allowedGapSkills.has(normalize(keyword))
  );
  const safeFallbacks = [
    {
      gapAddressed: 'Project evidence quality',
      recommendation: 'Make one existing CV project easier to evaluate by documenting its problem, architecture, implementation decisions, and verified outcomes.',
      concreteAction: 'Create a concise project README with setup steps, an architecture overview, test instructions, and links to artifacts; include only measurements you actually collected.',
    },
    {
      gapAddressed: 'Testing and reproducibility',
      recommendation: 'Strengthen the reproducibility evidence for an existing project without claiming new tools or outcomes.',
      concreteAction: 'Add clear test commands, representative test cases, expected results, and a short note explaining how another person can reproduce the project locally.',
    },
    {
      gapAddressed: 'Technical decision clarity',
      recommendation: 'Explain the engineering decisions behind an existing project so reviewers can understand the trade-offs and constraints.',
      concreteAction: 'Document two or three real design decisions, the alternatives considered, and the reasons for the chosen approach.',
    },
    {
      gapAddressed: 'Portfolio presentation',
      recommendation: 'Improve the presentation of an existing project using verifiable implementation evidence.',
      concreteAction: 'Add a short walkthrough, screenshots where appropriate, project structure, and links to the relevant source files or demo.',
    },
    {
      gapAddressed: 'Impact evidence',
      recommendation: 'Make the outcomes of existing project work clearer while avoiding unsupported performance or impact claims.',
      concreteAction: 'Separate implemented features from measured results and add a simple evaluation method before reporting any quantitative outcome.',
    },
  ];
  return recommendations.map((recommendation, index) => {
    const recommendationText = [
      recommendation.gapAddressed,
      recommendation.recommendation,
      recommendation.concreteAction,
    ].join(' ');
    const blocked = blockedRequirements.some((item) => containsPhrase(recommendationText, item.text))
      || blockedKeywords.some((keyword) => containsPhrase(recommendationText, keyword));
    if (!blocked) return recommendation;
    return {
      ...safeFallbacks[index % safeFallbacks.length],
      id: recommendation.id || `rec_${index + 1}`,
      priority: recommendation.priority,
    };
  });
}


/** Keep generated bullet-to-JD mappings inside the candidate-approved skill set. */
export function reconcileBulletTargetsToApprovedRequirements(
  bullets: TailoredBulletDraft[],
  reviewedJobAnalysis: JobAnalysisResult
): TailoredBulletDraft[] {
  const normalize = (value: string): string =>
    value.toLowerCase().replace(/[^a-z0-9+#.]+/g, ' ').replace(/\s+/g, ' ').trim();
  const approvedRequirements = Array.from(new Set(
    [...reviewedJobAnalysis.requiredSkills, ...reviewedJobAnalysis.preferredSkills]
      .map((skill) => skill.trim())
      .filter(Boolean)
  ));
  const approved = new Set(approvedRequirements.map(normalize));
  const containsPhrase = (text: string, phrase: string): boolean => {
    const haystack = ` ${normalize(text)} `;
    const needle = normalize(phrase);
    return Boolean(needle) && haystack.includes(` ${needle} `);
  };
  return bullets.map((bullet) => {
    const target = normalize(bullet.targetRequirement);
    if (approved.has(target)) return bullet;
    // Writers often produce descriptive labels such as "React & TypeScript
    // Frontend Engineering". Retain only the exact approved requirement names
    // present as whole phrases; never carry unapproved label text into the ledger.
    const matchedRequirements = approvedRequirements.filter((skill) =>
      containsPhrase(bullet.targetRequirement, skill)
    );
    return {
      ...bullet,
      targetRequirement: matchedRequirements.length > 0
        ? matchedRequirements.join(' + ')
        : 'General role alignment',
    };
  });
}
