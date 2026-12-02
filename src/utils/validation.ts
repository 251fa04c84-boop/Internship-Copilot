import type {
  ClaimCategory,
  SentenceVerificationAudit,
  StructuredClaimVerificationResult,
  VerificationMethod,
} from '../types/internpilot.ts';

export interface InputValidationResult {
  valid: boolean;
  errors: {
    cv?: string;
    jobDescription?: string;
  };
}

export const MIN_CV_LENGTH = 80;
export const MIN_JD_LENGTH = 60;
export const MAX_INPUT_LENGTH = 35000;

export function validateAnalysisInputs(cvText: string, jobDescriptionText: string): InputValidationResult {
  const errors: { cv?: string; jobDescription?: string } = {};
  const trimmedCv = (cvText || '').trim();
  const trimmedJd = (jobDescriptionText || '').trim();

  if (!trimmedCv) {
    errors.cv = 'CV text is required. Paste your CV or load the sample data.';
  } else if (trimmedCv.length < MIN_CV_LENGTH) {
    errors.cv = `CV text is too short (${trimmedCv.length} characters). Provide at least ${MIN_CV_LENGTH} characters including skills, education, or projects.`;
  } else if (trimmedCv.length > MAX_INPUT_LENGTH) {
    errors.cv = `CV text exceeds the maximum length of ${MAX_INPUT_LENGTH} characters.`;
  }

  if (!trimmedJd) {
    errors.jobDescription = 'Internship job description text is required.';
  } else if (trimmedJd.length < MIN_JD_LENGTH) {
    errors.jobDescription = `Job description is too short (${trimmedJd.length} characters). Provide at least ${MIN_JD_LENGTH} characters of requirements and responsibilities.`;
  } else if (trimmedJd.length > MAX_INPUT_LENGTH) {
    errors.jobDescription = `Job description exceeds the maximum length of ${MAX_INPUT_LENGTH} characters.`;
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

/**
 * Normalizes whitespace, punctuation, and formatting consistently while preserving
 * technical tokens (e.g., c++, c#, node.js, .net, percentages, decimals, +).
 */
export function normalizeForEvidenceCheck(text: string): string {
  return (text || '')
    .toLowerCase()
    .replace(/[\u2013\u2014\u2212]/g, '-')
    .replace(/[\r\n]+/g, ' ')
    .replace(/[^\w\s.%+#/-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface CVLineRecord {
  lineNumber: number;
  rawLine: string;
  cleanLine: string;
  normalizedLine: string;
  section: 'EDUCATION' | 'SKILLS' | 'PROJECTS' | 'EXPERIENCE' | 'CERTIFICATIONS_ACHIEVEMENTS' | 'GENERAL';
}

/**
 * Parses original CV into indexed line records with section tracking.
 */
export function parseCVLines(originalCvText: string): CVLineRecord[] {
  const rawLines = (originalCvText || '').split(/\r?\n/);
  let currentSection: CVLineRecord['section'] = 'GENERAL';
  const records: CVLineRecord[] = [];

  for (let i = 0; i < rawLines.length; i++) {
    const rawLine = rawLines[i].trim();
    if (!rawLine) continue;
    const cleanLine = rawLine.replace(/^[-•*]\s+/, '').replace(/^\d+\.\s+/, '').trim();
    if (!cleanLine) continue;

    const upper = cleanLine.toUpperCase();
    if (upper === 'EDUCATION' || upper.startsWith('EDUCATION ')) {
      currentSection = 'EDUCATION';
    } else if (upper.includes('TECHNICAL SKILLS') || upper === 'SKILLS') {
      currentSection = 'SKILLS';
    } else if (upper === 'PROJECTS' || upper.startsWith('PROJECTS ')) {
      currentSection = 'PROJECTS';
    } else if (upper === 'EXPERIENCE' || upper.includes('WORK EXPERIENCE') || upper.includes('INTERNSHIP')) {
      if (cleanLine.length < 35) {
        currentSection = 'EXPERIENCE';
      }
    } else if (upper.includes('CERTIFICATION') || upper.includes('ACHIEVEMENT')) {
      if (cleanLine.length < 45) {
        currentSection = 'CERTIFICATIONS_ACHIEVEMENTS';
      }
    }

    records.push({
      lineNumber: i + 1,
      rawLine,
      cleanLine,
      normalizedLine: normalizeForEvidenceCheck(cleanLine),
      section: currentSection,
    });
  }

  return records;
}

/**
 * FAIL-CLOSED Verbatim Supporting Line Matcher.
 *
 * Security & Integrity Guarantees:
 * 1. NEVER uses reverse-substring matching (`claimedLine.includes(cvLine)` is strictly BANNED).
 * 2. NEVER uses fuzzy token-overlap approval.
 * 3. Rejects short/ambiguous evidence lines (< 12 normalized chars or < 2 meaningful tokens).
 * 4. Requires the claimed evidence quote to be an authentic contiguous substring of a real CV line
 *    (or exact normalized match of a real CV line).
 */
export function verifySupportingLineAgainstCV(
  claimedLine: string,
  originalCvText: string
): {
  matched: boolean;
  exactCvLine: string;
  lineNumber?: number;
  section?: CVLineRecord['section'];
  method: VerificationMethod;
  reason?: string;
} {
  const cvRecords = parseCVLines(originalCvText);
  if (!claimedLine || !claimedLine.trim() || cvRecords.length === 0) {
    return {
      matched: false,
      exactCvLine: '',
      method: 'FAIL_CLOSED_REJECTION',
      reason: 'Empty claimed evidence line or empty CV.',
    };
  }

  const cleanClaim = claimedLine.trim().replace(/^[-•*]\s+/, '').replace(/^["']|["']$/g, '').trim();
  const normalizedClaim = normalizeForEvidenceCheck(cleanClaim);
  const meaningfulTokens = normalizedClaim.split(' ').filter((t) => t.length > 2);

  // Reject short ambiguous evidence
  if (normalizedClaim.length < 12 || meaningfulTokens.length < 2) {
    return {
      matched: false,
      exactCvLine: '',
      method: 'FAIL_CLOSED_REJECTION',
      reason: `Claimed evidence "${cleanClaim}" is too short or ambiguous to serve as verifiable proof.`,
    };
  }

  // 1. Exact full CV line match
  for (const rec of cvRecords) {
    if (rec.normalizedLine === normalizedClaim) {
      return {
        matched: true,
        exactCvLine: rec.cleanLine,
        lineNumber: rec.lineNumber,
        section: rec.section,
        method: 'EXACT_CV_LINE_QUOTE',
      };
    }
  }

  // 2. Authentic contiguous substring of a single CV line (forward direction ONLY: cvLine.includes(claim))
  // And the quote must cover a substantive factual span (>= 18 chars or >= 4 tokens).
  if (normalizedClaim.length >= 18 && meaningfulTokens.length >= 3) {
    for (const rec of cvRecords) {
      if (rec.normalizedLine.includes(normalizedClaim)) {
        return {
          matched: true,
          exactCvLine: rec.cleanLine,
          lineNumber: rec.lineNumber,
          section: rec.section,
          method: 'CONTIGUOUS_CV_SUBSTRING',
        };
      }
    }
  }

  return {
    matched: false,
    exactCvLine: '',
    method: 'FAIL_CLOSED_REJECTION',
    reason: 'Claimed evidence line is not an exact or contiguous verbatim quote from any line in the original CV.',
  };
}

// ============================================================================
// CONTEXT-AWARE NUMERIC VERIFICATION ENGINE
// ============================================================================

export type NumericUnitCategory =
  | 'PERCENTAGE'
  | 'LATENCY_TIME'
  | 'CURRENCY'
  | 'CGPA_SCORE'
  | 'YEAR_DATE'
  | 'DURATION'
  | 'TEAM_SIZE'
  | 'RANKING'
  | 'COUNT_METRIC';

export interface NumericMention {
  rawToken: string;
  numericValue: string;
  unitCategory: NumericUnitCategory;
  unitSuffix: string;
  contextTokens: string[];
  surroundingSnippet: string;
  isAfterTransition: boolean; // e.g., "to 145ms" vs "from 420ms"
  isBeforeTransition: boolean; // e.g., "from 420ms"
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'over', 'under',
  'across', 'during', 'using', 'built', 'created', 'developed', 'engineered',
  'wrote', 'worked', 'helped', 'used', 'our', 'their', 'your', 'are', 'was',
  'were', 'been', 'have', 'has', 'had', 'not', 'but', 'all', 'any', 'can',
  'will', 'just', 'more', 'most', 'other', 'some', 'such', 'than', 'too', 'very',
  'via', 'per', 'out', 'top',
]);

function stemSimple(word: string): string {
  const w = word.toLowerCase().replace(/[^a-z0-9+#.]/g, '');
  if (w.length <= 4) return w;
  if (w.endsWith('ing')) return w.slice(0, -3);
  if (w.endsWith('ies')) return w.slice(0, -3) + 'y';
  if (w.endsWith('ed')) return w.slice(0, -2);
  if (w.endsWith('es')) return w.slice(0, -2);
  if (w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1);
  return w;
}

// Concept equivalence groups for subject association (e.g., "residents" <-> "users" is NOT assumed unless same domain,
// while "reducing" <-> "cut" or "latency" <-> "latency" is preserved).
const SUBJECT_DOMAIN_NOUNS = new Set([
  'latency', 'revenue', 'uptime', 'accuracy', 'resident', 'student', 'team',
  'person', 'engineer', 'component', 'error', 'citation', 'entry', 'submission',
  'test', 'case', 'problem', 'block', 'cgpa', 'gpa', 'year', 'month', 'week',
  'day', 'request', 'query', 'ticket', 'server', 'cluster', 'node', 'user',
  'client', 'customer', 'cost', 'profit', 'speed', 'throughput', 'memory',
  'cpu', 'database', 'table', 'endpoint', 'api', 'dashboard', 'pull', 'project',
]);

export function extractNumericMentionsWithContext(text: string): NumericMention[] {
  if (!text || !text.trim()) return [];
  const mentions: NumericMention[] = [];

  // Match numbers with optional currency prefix, commas/decimals, and unit suffixes (note: % and + are non-word chars so \b must only apply to alphabetic unit suffixes)
  const regex = /(?:(\$|₹|€|£|inr|usd)\s*)?\b(\d+(?:,\d{3})*(?:\.\d+)?)(%|\+|(?:-person|ms|s|sec|seconds|mins?|hours?|hrs?|days?|weeks?|months?|years?|yrs?|x|k|m|b)\b)?(?!\.\d)/gi;

  const words = text.split(/\s+/);
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    const fullMatch = match[0].trim();
    const currencyPrefix = (match[1] || '').toLowerCase();
    const rawNum = match[2];
    const rawSuffix = (match[3] || '').toLowerCase();
    const matchIndex = match.index;

    // Ignore version numbers attached to technology names like "React 19", "ES6+", "HTML5", "CSS3", "Node 20", "Python 3"
    const beforeSlice = text.slice(Math.max(0, matchIndex - 20), matchIndex).toLowerCase();
    const afterSlice = text.slice(matchIndex + fullMatch.length, Math.min(text.length, matchIndex + fullMatch.length + 25)).toLowerCase();

    if (/(?:react|es|html|css|python|node|nextjs|next|tailwind|v|version|tier|pass|step|phase|agent)\s*$/i.test(beforeSlice.trim())) {
      continue;
    }
    // Ignore ordinal academic year markers like "3rd-year", "3rd year", "1st-year" (handled by ACADEMIC_YEAR_CLAIMS)
    if (/^(?:st|nd|rd|th)\b/i.test(afterSlice)) {
      continue;
    }
    // Ignore ordinal list markers at start of line like "1. CampusPulse", "2. DocuVerify"
    const lineStartCheck = text.slice(Math.max(0, matchIndex - 3), matchIndex + fullMatch.length + 2);
    if (/^\s*\d+\.\s/.test(lineStartCheck)) {
      continue;
    }
    // Ignore denominator of CGPA "/ 10.0" or "/ 10" or "/100" when preceded by "/"
    if (/\/\s*$/.test(beforeSlice)) {
      continue;
    }

    const numericValue = rawNum.replace(/,/g, '');

    // Determine Unit Category
    let unitCategory: NumericUnitCategory = 'COUNT_METRIC';
    let unitSuffix = rawSuffix || currencyPrefix;

    if (rawSuffix === '%' || /^\s*percent/i.test(afterSlice)) {
      unitCategory = 'PERCENTAGE';
      unitSuffix = '%';
    } else if (currencyPrefix || /^\s*(?:usd|inr|dollars?|rupees?|crores?|lakhs?)\b/i.test(afterSlice)) {
      unitCategory = 'CURRENCY';
      unitSuffix = currencyPrefix || 'currency';
    } else if (rawSuffix === 'ms' || rawSuffix === 's' || rawSuffix === 'sec' || rawSuffix === 'seconds' || /^\s*(?:milliseconds?|seconds?)\b/i.test(afterSlice)) {
      unitCategory = 'LATENCY_TIME';
      unitSuffix = rawSuffix || 'time';
    } else if (/cgpa|gpa/i.test(beforeSlice) || /^\s*(?:cgpa|gpa|\/\s*10)/i.test(afterSlice)) {
      unitCategory = 'CGPA_SCORE';
      unitSuffix = 'cgpa';
    } else if (/^(?:19|20)\d{2}$/.test(numericValue) && !rawSuffix) {
      unitCategory = 'YEAR_DATE';
      unitSuffix = 'year';
    } else if (
      ['days', 'day', 'weeks', 'week', 'months', 'month', 'years', 'year', 'yrs', 'yr', 'hrs', 'hours'].includes(rawSuffix) ||
      /^\s*(?:days?|weeks?|months?|years?|yrs?|semesters?)\b/i.test(afterSlice)
    ) {
      unitCategory = 'DURATION';
      unitSuffix = 'duration';
    } else if (
      rawSuffix === '-person' ||
      /^\s*(?:-person|person|people|member|engineers?\s+team|team\s+members?)\b/i.test(afterSlice)
    ) {
      unitCategory = 'TEAM_SIZE';
      unitSuffix = 'team';
    } else if (/top\s*$/i.test(beforeSlice.trim()) || /^\s*out\s+of\b/i.test(afterSlice)) {
      unitCategory = 'RANKING';
      unitSuffix = 'ranking';
    }

    // Ignore trivial single digits 1-3 only if they are plain counts without +, %, ms, team, duration, or concrete noun
    if (
      numericValue.length === 1 &&
      Number(numericValue) <= 2 &&
      unitCategory === 'COUNT_METRIC' &&
      !rawSuffix
    ) {
      continue;
    }

    // Extract local window of ~55 chars before and ~55 chars after within the same sentence/clause
    const clauseStart = Math.max(0, text.lastIndexOf('.', matchIndex) + 1, matchIndex - 65);
    const nextDot = text.indexOf('.', matchIndex + fullMatch.length);
    const clauseEnd = Math.min(
      text.length,
      nextDot === -1 ? text.length : nextDot,
      matchIndex + fullMatch.length + 65
    );
    const snippet = text.slice(clauseStart, clauseEnd).trim();

    const contextTokens = normalizeForEvidenceCheck(snippet)
      .split(' ')
      .filter((tok) => tok.length > 2 && !STOP_WORDS.has(tok) && !/^\d/.test(tok))
      .map(stemSimple);

    const immediateBefore = beforeSlice.trim().split(/\s+/).slice(-2).join(' ');
    const isBeforeTransition = /\b(?:from|between)\s*$/i.test(immediateBefore);
    const isAfterTransition = /\bto\s*$/i.test(immediateBefore);

    mentions.push({
      rawToken: fullMatch,
      numericValue,
      unitCategory,
      unitSuffix,
      contextTokens: Array.from(new Set(contextTokens)),
      surroundingSnippet: snippet,
      isAfterTransition,
      isBeforeTransition,
    });
  }

  void words;
  return mentions;
}

/**
 * Context-Aware Numeric Verification.
 *
 * Ensures that every numeric claim in `generatedText` matches a numeric mention in `originalCvText`
 * across:
 * 1. Exact numeric value (`numericValue`)
 * 2. Exact unit category (`PERCENTAGE`, `LATENCY_TIME`, `CURRENCY`, `CGPA_SCORE`, `YEAR_DATE`, `DURATION`, `TEAM_SIZE`, `RANKING`, `COUNT_METRIC`)
 * 3. Directional before/after consistency (e.g., if CV says "from 420ms to 145ms", generated text cannot swap them to "from 145ms to 420ms")
 * 4. Subject / domain context association (must share at least one concrete domain/subject token from the CV line where that number appeared).
 */
export function findUnverifiedNumbersInText(generatedText: string, originalCvText: string): string[] {
  const genMentions = extractNumericMentionsWithContext(generatedText);
  if (genMentions.length === 0) return [];

  const cvLines = parseCVLines(originalCvText);
  const cvMentionsByLine = cvLines.map((line) => ({
    line,
    mentions: extractNumericMentionsWithContext(line.cleanLine),
  }));

  const unverifiedTokens: string[] = [];

  for (const genM of genMentions) {
    let matchedWithContext = false;

    for (const { mentions } of cvMentionsByLine) {
      for (const cvM of mentions) {
        // 1. Numeric value must match exactly
        if (cvM.numericValue !== genM.numericValue) continue;

        // 2. Unit category must match (e.g. 420ms != 420% and 14 components != 14 months)
        if (cvM.unitCategory !== genM.unitCategory) continue;

        // 3. Before/After transition direction check (prevents swapping "from 420ms to 145ms" -> "from 145ms to 420ms")
        if (genM.isBeforeTransition && cvM.isAfterTransition) continue;
        if (genM.isAfterTransition && cvM.isBeforeTransition) continue;

        // 4. Subject / Context association check
        // For YEAR_DATE or CGPA_SCORE, require at least 1 shared context token (e.g. iiit, pune, b.tech, aws, hack, cgpa)
        const sharedTokens = genM.contextTokens.filter((t) => cvM.contextTokens.includes(t));
        const genDomainNouns = genM.contextTokens.filter((t) => SUBJECT_DOMAIN_NOUNS.has(t));
        const sharedDomainNouns = sharedTokens.filter((t) => SUBJECT_DOMAIN_NOUNS.has(t));

        // If the generated claim attaches a specific domain subject noun (like "revenue", "uptime", "servers", "latency"),
        // at least one domain subject noun or >= 1 context token from that CV clause must match, AND no conflicting subject noun
        if (sharedTokens.length === 0) {
          continue;
        }

        if (genDomainNouns.length > 0 && sharedDomainNouns.length === 0) {
          // Generated text used a domain noun (e.g. "revenue") that did not appear near this number in the CV
          continue;
        }

        matchedWithContext = true;
        break;
      }
      if (matchedWithContext) break;
    }

    if (!matchedWithContext) {
      unverifiedTokens.push(genM.rawToken);
    }
  }

  return Array.from(new Set(unverifiedTokens));
}

// ============================================================================
// CLAIM-LEVEL DECOMPOSITION & FAIL-CLOSED VERIFICATION FOR RESUME BULLETS
// ============================================================================

/**
 * Curated dictionary of technical tools, languages, frameworks, platforms, and methodologies.
 * Any technology mentioned in a generated bullet or message that is NOT present in the original CV
 * is deterministically flagged as an unsupported technology addition.
 */
const KNOWN_TECH_AND_DOMAIN_TERMS: string[] = [
  'typescript', 'javascript', 'python', 'java', 'c++', 'c#', 'golang', 'rust', 'ruby', 'php', 'swift', 'kotlin', 'scala', 'r',
  'react', 'next.js', 'nextjs', 'vue', 'angular', 'svelte', 'tailwind', 'html5', 'css3', 'redux', 'graphql', 'webpack', 'vite',
  'node.js', 'nodejs', 'express', 'express.js', 'fastapi', 'django', 'flask', 'spring', 'springboot', 'laravel', 'rails', '.net',
  'postgresql', 'postgres', 'mysql', 'sqlite', 'mongodb', 'redis', 'cassandra', 'dynamodb', 'elasticsearch', 'neo4j', 'oracle',
  'docker', 'kubernetes', 'k8s', 'terraform', 'ansible', 'jenkins', 'github actions', 'gitlab ci', 'circleci', 'argo', 'helm',
  'aws', 'gcp', 'azure', 'heroku', 'vercel', 'cloudflare', 'linux', 'nginx', 'apache',
  'kafka', 'apache kafka', 'rabbitmq', 'celery', 'grpc', 'websocket', 'websockets', 'microservices', 'serverless',
  'pytest', 'jest', 'cypress', 'playwright', 'selenium', 'junit', 'mocha', 'vitest',
  'tensorflow', 'pytorch', 'scikit-learn', 'pandas', 'numpy', 'langchain', 'llamaindex', 'openai', 'rag',
  'jwt', 'oauth', 'oauth2', 'saml', 'rbac', 'crossref', 'postman', 'git', 'figma', 'jira',
];

/**
 * High-stakes unsupported impact / scale / seniority nouns and qualifiers.
 * If a generated bullet or sentence introduces these terms when they do NOT appear anywhere in the CV,
 * the claim is flagged as an unsupported addition.
 */
const RESTRICTED_UNVERIFIED_CLAIM_TERMS: string[] = [
  'revenue', 'profit', 'arr', 'mrr', 'roi', 'sales', 'monetization', 'billing',
  'uptime', 'sla', '99.9%', '99.99%', 'zero-downtime', 'multi-region', 'global scale',
  'production cluster', 'enterprise clients', 'fortune 500', 'million users', 'billion',
  'patented', 'published paper', 'ieee', 'springer', 'keynote', 'promoted', 'led a team',
  'managed a team', 'mentored', 'architected enterprise', 'head of', 'vp', 'director',
  'ph.d', 'phd', 'm.tech', 'mtech', 'mba', 'masters', 'stanford', 'mit', 'iit bombay', 'iit delhi',
];

export function findUnsupportedTermsInText(
  generatedText: string,
  originalCvText: string,
  allowedTargetMeta: { companyName?: string; roleTitle?: string } = {}
): string[] {
  const normGen = ` ${normalizeForEvidenceCheck(generatedText)} `;
  const normCv = ` ${normalizeForEvidenceCheck(originalCvText)} `;
  const normAllowedMeta = ` ${normalizeForEvidenceCheck(
    `${allowedTargetMeta.companyName || ''} ${allowedTargetMeta.roleTitle || ''}`
  )} `;

  const unsupported: string[] = [];

  for (const tech of KNOWN_TECH_AND_DOMAIN_TERMS) {
    const escaped = tech.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`(?<![a-z0-9])${escaped}(?![a-z0-9])`, 'i');
    if (regex.test(normGen) && !regex.test(normCv) && !regex.test(normAllowedMeta)) {
      unsupported.push(`Unsupported technology/tool: "${tech}"`);
    }
  }

  for (const term of RESTRICTED_UNVERIFIED_CLAIM_TERMS) {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`(?<![a-z0-9])${escaped}(?![a-z0-9])`, 'i');
    if (regex.test(normGen) && !regex.test(normCv)) {
      unsupported.push(`Unsupported claim/outcome: "${term}"`);
    }
  }

  return Array.from(new Set(unsupported));
}

/**
 * Splits a resume bullet into atomic factual claim clauses (e.g. action clause, technology/method clause,
 * outcome/metric clause) and verifies each clause independently against the CV lines.
 */
export function decomposeAndVerifyBulletClaims(
  bulletText: string,
  claimedSupportingLines: string[],
  originalCvText: string
): {
  allVerified: boolean;
  verifiedSupportingCvLines: string[];
  claimBreakdown: StructuredClaimVerificationResult[];
  unsupportedClaimsFound: string[];
  reconstructedTruthfulBullet: string;
  status: 'VERIFIED' | 'REWRITTEN' | 'REMOVED';
  verificationNote: string;
  verificationMethod: VerificationMethod;
} {
  const cvRecords = parseCVLines(originalCvText);
  const validSupportingLines: CVLineRecord[] = [];
  const unsupportedClaimsFound: string[] = [];

  // Step 1: Independently verify every claimed supporting CV line against the original CV
  for (const rawClaimedLine of claimedSupportingLines) {
    const check = verifySupportingLineAgainstCV(rawClaimedLine, originalCvText);
    if (check.matched && check.exactCvLine) {
      // Do NOT allow bare SKILLS section lines to serve as sole proof of project/employment accomplishments
      const rec = cvRecords.find((r) => r.cleanLine === check.exactCvLine);
      if (rec) {
        validSupportingLines.push(rec);
      }
    } else if (rawClaimedLine && rawClaimedLine.trim()) {
      unsupportedClaimsFound.push(`Unverified CV quote rejected: "${rawClaimedLine.trim()}"`);
    }
  }

  // Also check if the bullet naturally matches a CV project/experience line by high factual grounding
  // only if no claimed lines matched or to supplement multi-line project bullets
  const uniqueValidLines = Array.from(new Map(validSupportingLines.map((r) => [r.cleanLine, r])).values());

  // If the only supporting lines come from the SKILLS list, reject as proof of project/experience accomplishment
  const nonSkillLines = uniqueValidLines.filter((r) => r.section !== 'SKILLS');

  if (uniqueValidLines.length === 0) {
    return {
      allVerified: false,
      verifiedSupportingCvLines: [],
      claimBreakdown: [
        {
          claimText: bulletText,
          category: 'ACTION',
          verificationStatus: 'REMOVED',
          exactSupportingCvLines: [],
          unsupportedPortions: ['No authentic supporting CV line exists in the original CV.'],
          reasonForRejection: 'Claimed supporting evidence line was fabricated, paraphrased, or absent from the CV.',
          verificationMethod: 'FAIL_CLOSED_REJECTION',
        },
      ],
      unsupportedClaimsFound:
        unsupportedClaimsFound.length > 0
          ? unsupportedClaimsFound
          : ['No verbatim supporting CV line found in original CV.'],
      reconstructedTruthfulBullet: '',
      status: 'REMOVED',
      verificationNote: 'Fail-closed rejection: No authentic supporting CV line matched the original CV.',
      verificationMethod: 'FAIL_CLOSED_REJECTION',
    };
  }

  if (nonSkillLines.length === 0) {
    return {
      allVerified: false,
      verifiedSupportingCvLines: uniqueValidLines.map((r) => r.cleanLine),
      claimBreakdown: [
        {
          claimText: bulletText,
          category: 'TECHNOLOGY',
          verificationStatus: 'REMOVED',
          exactSupportingCvLines: uniqueValidLines.map((r) => r.cleanLine),
          unsupportedPortions: ['Bare skills-list entry cannot prove hands-on project or work experience.'],
          reasonForRejection: 'Evidence came exclusively from the CV skills list rather than a project or experience entry.',
          verificationMethod: 'FAIL_CLOSED_REJECTION',
        },
      ],
      unsupportedClaimsFound: [
        ...unsupportedClaimsFound,
        'Bare keyword in skills section cannot be used to fabricate an experience bullet.',
      ],
      reconstructedTruthfulBullet: '',
      status: 'REMOVED',
      verificationNote: 'Rejected: Skills-list keyword cited without supporting project or employment evidence.',
      verificationMethod: 'FAIL_CLOSED_REJECTION',
    };
  }

  // Step 2: Decompose the bullet into factual clauses (by comma/conjunction/participle boundaries)
  const rawClauses = bulletText
    .split(/,\s+(?=(?:reducing|eliminating|achieving|increasing|improving|cutting|serving|processing|covering|with|using|by|across|while|and)\b)|;\s+/i)
    .map((c) => c.trim())
    .filter((c) => c.length > 0);

  const clauses = rawClauses.length > 0 ? rawClauses : [bulletText.trim()];

  // Corpus of combined verified CV evidence for this bullet (plus project/experience header context in the CV)
  const combinedSupportedText = nonSkillLines.map((r) => r.cleanLine).join(' ');
  const normCombinedSupported = normalizeForEvidenceCheck(combinedSupportedText);
  const normFullCv = normalizeForEvidenceCheck(originalCvText);

  const claimBreakdown: StructuredClaimVerificationResult[] = [];
  const verifiedClauses: string[] = [];

  // Check whole-bullet numeric and technology fidelity first
  const wholeBulletUnverifiedNums = findUnverifiedNumbersInText(bulletText, originalCvText);
  const wholeBulletUnsupportedTerms = findUnsupportedTermsInText(bulletText, originalCvText);

  for (const num of wholeBulletUnverifiedNums) {
    unsupportedClaimsFound.push(`Unverified numeric claim or mismatched unit/context: "${num}"`);
  }
  for (const term of wholeBulletUnsupportedTerms) {
    unsupportedClaimsFound.push(term);
  }

  // Content word grounding check: every concrete content token in the clause (excluding common stylistic action verbs)
  // must trace to the original CV so that "reverse-substring" additions (appending a fake achievement onto a real CV line) are caught!
  const ALLOWED_STYLISTIC_VERBS_AND_CONNECTORS = new Set([
    'engineered', 'built', 'developed', 'created', 'migrated', 'wrote', 'collaborated',
    'processed', 'implemented', 'designed', 'achieved', 'reduced', 'reducing', 'cut',
    'cutting', 'eliminated', 'eliminating', 'automated', 'automating', 'maintained',
    'configured', 'integrated', 'integrating', 'verified', 'verifying', 'delivering',
    'delivered', 'supporting', 'supported', 'during', 'internship', 'project', 'system',
    'application', 'platform', 'tool', 'service', 'workflow', 'workflows', 'pipeline',
    'pipelines', 'feature', 'features', 'code', 'team', 'using', 'with', 'across',
    'through', 'for', 'and', 'the', 'from', 'into', 'over', 'that', 'which', 'while',
  ]);

  for (const clause of clauses) {
    const clauseUnverifiedNums = findUnverifiedNumbersInText(clause, originalCvText);
    const clauseUnsupportedTerms = findUnsupportedTermsInText(clause, originalCvText);

    // Check for ungrounded factual words in this clause that do not exist anywhere in the CV
    const clauseTokens = normalizeForEvidenceCheck(clause)
      .split(' ')
      .filter((t) => t.length > 3 && !STOP_WORDS.has(t) && !/^\d/.test(t));

    const ungroundedTokens: string[] = [];
    for (const tok of clauseTokens) {
      if (ALLOWED_STYLISTIC_VERBS_AND_CONNECTORS.has(tok)) continue;
      const stem = stemSimple(tok);
      if (ALLOWED_STYLISTIC_VERBS_AND_CONNECTORS.has(stem)) continue;

      // Token or its stem must appear in the CV
      if (!normFullCv.includes(tok) && (stem.length < 4 || !normFullCv.includes(stem))) {
        ungroundedTokens.push(tok);
      }
    }

    const clauseUnsupported: string[] = [
      ...clauseUnverifiedNums.map((n) => `Unverified metric "${n}"`),
      ...clauseUnsupportedTerms,
      ...ungroundedTokens.map((t) => `Unsupported factual term "${t}" not in CV`),
    ];

    let category: ClaimCategory = 'ACTION';
    if (/\d/.test(clause)) category = 'NUMERIC_RESULT';
    else if (KNOWN_TECH_AND_DOMAIN_TERMS.some((t) => clause.toLowerCase().includes(t))) category = 'TECHNOLOGY';

    if (clauseUnsupported.length === 0) {
      verifiedClauses.push(clause);
      claimBreakdown.push({
        claimText: clause,
        category,
        verificationStatus: 'VERIFIED',
        exactSupportingCvLines: nonSkillLines.map((r) => r.cleanLine),
        unsupportedPortions: [],
        verificationMethod:
          normCombinedSupported === normalizeForEvidenceCheck(bulletText)
            ? 'EXACT_CV_LINE_QUOTE'
            : 'CLAIM_DECOMPOSITION_AND_NUMERIC_CONTEXT',
      });
    } else {
      for (const u of clauseUnsupported) {
        if (!unsupportedClaimsFound.includes(u)) {
          unsupportedClaimsFound.push(u);
        }
      }
      claimBreakdown.push({
        claimText: clause,
        category,
        verificationStatus: 'REWRITTEN',
        exactSupportingCvLines: nonSkillLines.map((r) => r.cleanLine),
        unsupportedPortions: clauseUnsupported,
        reasonForRejection: `Clause contained unsupported additions (${clauseUnsupported.join(', ')}) not present in the original CV.`,
        verificationMethod: 'CLAIM_DECOMPOSITION_AND_NUMERIC_CONTEXT',
      });
    }
  }

  const dedupedUnsupported = Array.from(new Set(unsupportedClaimsFound));

  // If zero unsupported claims were found across all clauses and all supporting CV lines were authentic:
  if (dedupedUnsupported.length === 0 && claimBreakdown.every((c) => c.verificationStatus === 'VERIFIED')) {
    return {
      allVerified: true,
      verifiedSupportingCvLines: nonSkillLines.map((r) => r.cleanLine),
      claimBreakdown,
      unsupportedClaimsFound: [],
      reconstructedTruthfulBullet: bulletText.trim(),
      status: 'VERIFIED',
      verificationNote: `All ${claimBreakdown.length} factual claim clause(s) and numeric contexts independently verified against verbatim CV lines.`,
      verificationMethod:
        normCombinedSupported === normalizeForEvidenceCheck(bulletText)
          ? 'EXACT_CV_LINE_QUOTE'
          : 'CLAIM_DECOMPOSITION_AND_NUMERIC_CONTEXT',
    };
  }

  // Otherwise, a bullet containing 3 supported facts and 1 unsupported fact MUST NOT receive VERIFIED.
  // Reconstruct the bullet strictly from the authentic verbatim CV line(s) so only 100% supported facts remain.
  const reconstructed = nonSkillLines.map((r) => r.cleanLine).join(' ');

  return {
    allVerified: false,
    verifiedSupportingCvLines: nonSkillLines.map((r) => r.cleanLine),
    claimBreakdown,
    unsupportedClaimsFound: dedupedUnsupported,
    reconstructedTruthfulBullet: reconstructed,
    status: 'REWRITTEN',
    verificationNote: `Unsupported details (${dedupedUnsupported.join('; ')}) were stripped and the bullet was rewritten strictly to verbatim CV evidence.`,
    verificationMethod: 'CLAIM_DECOMPOSITION_AND_NUMERIC_CONTEXT',
  };
}

// ============================================================================
// SENTENCE-LEVEL COMMUNICATION VERIFICATION (EMAIL & LINKEDIN)
// ============================================================================

const NON_FACTUAL_PATTERNS: RegExp[] = [
  /^(?:dear|hi|hello|greetings)\b/i,
  /^(?:sincerely|best regards|warm regards|regards|thank you|thanks)\b/i,
  /^thank you for (?:your time|reviewing|considering)/i,
  /^i would (?:love|welcome) (?:to connect|the opportunity)/i,
  /^excited to apply!?$/i,
  /^would love to connect!?$/i,
];

function isPurelyNonFactualGreetingOrClosing(sentence: string): boolean {
  const trimmed = sentence.trim();
  if (!trimmed) return true;
  if (trimmed.length < 95 && NON_FACTUAL_PATTERNS.some((p) => p.test(trimmed))) {
    // Still verify it does not sneak in numbers or technologies
    const hasNums = extractNumericMentionsWithContext(trimmed).length > 0;
    const hasTech = KNOWN_TECH_AND_DOMAIN_TERMS.some((t) =>
      new RegExp(`(?<![a-z0-9])${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![a-z0-9])`, 'i').test(trimmed)
    );
    if (!hasNums && !hasTech) {
      return true;
    }
  }
  return false;
}

export function splitIntoSentencesPreservingParagraphs(text: string): string[] {
  const paragraphs = (text || '')
    .split(/\n+/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0);

  const sentences: string[] = [];
  for (const para of paragraphs) {
    // Do not split inside abbreviations like "B.Tech", "M.Tech", "Pvt.", "Ltd.", "8.74", "Node.js", "Express.js"
    const protectedPara = para
      .replace(/\bB\.Tech/g, 'B__TECH')
      .replace(/\bM\.Tech/g, 'M__TECH')
      .replace(/\bPvt\./g, 'PVT__')
      .replace(/\bLtd\./g, 'LTD__')
      .replace(/\bNode\.js/gi, 'NODE__JS')
      .replace(/\bExpress\.js/gi, 'EXPRESS__JS')
      .replace(/\bNext\.js/gi, 'NEXT__JS');

    const parts = protectedPara
      .split(/(?<=[.!?])\s+(?=[A-Z])/)
      .map((s) =>
        s
          .replace(/B__TECH/g, 'B.Tech')
          .replace(/M__TECH/g, 'M.Tech')
          .replace(/PVT__/g, 'Pvt.')
          .replace(/LTD__/g, 'Ltd.')
          .replace(/NODE__JS/g, 'Node.js')
          .replace(/EXPRESS__JS/g, 'Express.js')
          .replace(/NEXT__JS/g, 'Next.js')
          .trim()
      )
      .filter((s) => s.length > 0);

    sentences.push(...parts);
  }
  return sentences;
}

/**
 * Verifies every sentence in an application email or LinkedIn message independently against the CV.
 * Checks:
 * - Academic year ("first-year", "second-year", "third-year", "3rd-year", "fourth-year", "final-year")
 * - Degree claims ("B.Tech", "M.Tech", "Ph.D", "MBA", "Master's")
 * - Institution and employer names
 * - Technologies and project outcomes
 * - Context-aware numeric claims
 */
export function verifyCommunicationSentencesAgainstCV(params: {
  text: string;
  originalCvText: string;
  companyName: string;
  roleTitle: string;
}): {
  allVerified: boolean;
  finalText: string;
  sentenceAudits: SentenceVerificationAudit[];
  supportingCvLines: string[];
  unsupportedClaimsRemoved: string[];
} {
  const { text, originalCvText, companyName, roleTitle } = params;
  const cvRecords = parseCVLines(originalCvText);
  const normFullCv = normalizeForEvidenceCheck(originalCvText);
  const normAllowedJob = normalizeForEvidenceCheck(`${companyName} ${roleTitle} hiring team intern internship role application`);

  const sentences = splitIntoSentencesPreservingParagraphs(text);
  const sentenceAudits: SentenceVerificationAudit[] = [];
  const verifiedSentences: string[] = [];
  const allSupportingLines = new Set<string>();
  const allUnsupported = new Set<string>();

  // Check academic year consistency against CV
  const cvHas3rdYear = /3rd\s*year|third[- ]year/i.test(originalCvText);
  const ACADEMIC_YEAR_CLAIMS: Array<{ regex: RegExp; label: string; validInCv: boolean }> = [
    { regex: /\b(?:1st[- ]year|first[- ]year|freshman)\b/i, label: '1st-year / freshman academic claim', validInCv: /1st\s*year|first[- ]year/i.test(originalCvText) },
    { regex: /\b(?:2nd[- ]year|second[- ]year|sophomore)\b/i, label: '2nd-year / sophomore academic claim', validInCv: /2nd\s*year|second[- ]year/i.test(originalCvText) },
    { regex: /\b(?:3rd[- ]year|third[- ]year)\b/i, label: '3rd-year academic claim', validInCv: cvHas3rdYear },
    { regex: /\b(?:4th[- ]year|fourth[- ]year|final[- ]year|senior[- ]year)\b/i, label: '4th-year / final-year academic claim', validInCv: /4th\s*year|fourth[- ]year|final[- ]year/i.test(originalCvText) },
    { regex: /\b(?:graduated|alumni|master'?s student|phd candidate)\b/i, label: 'graduated / postgraduate claim', validInCv: /master|phd/i.test(originalCvText) },
  ];

  const ALLOWED_OUTREACH_WORDS = new Set([
    'dear', 'hiring', 'team', 'applying', 'application', 'role', 'position', 'intern',
    'internship', 'student', 'undergraduate', 'pursuing', 'third', 'year', '3rd',
    'third-year', '3rd-year', 'computer', 'science', 'engineering', 'during', 'summer',
    'migrated', 'eliminating', 'configured', 'built', 'engineered', 'developed',
    'processed', 'created', 'reduced', 'reducing', 'cut', 'cutting', 'projects',
    'project', 'experience', 'hands', 'bring', 'excited', 'apply', 'would', 'love',
    'connect', 'thank', 'you', 'time', 'reviewing', 'consideration', 'sincerely',
    'regards', 'best', 'additionally', 'where', 'with', 'across', 'our', 'for', 'and',
    'the', 'that', 'from',
  ]);

  for (const sentence of sentences) {
    if (isPurelyNonFactualGreetingOrClosing(sentence)) {
      sentenceAudits.push({
        sentenceText: sentence,
        finalSentenceText: sentence,
        isFactual: false,
        status: 'NON_FACTUAL',
        exactSupportingCvLines: [],
        unsupportedPortions: [],
        verificationMethod: 'NON_FACTUAL_GREETING_OR_CLOSING',
      });
      verifiedSentences.push(sentence);
      continue;
    }

    const unsupportedInSentence: string[] = [];

    // 1. Check context-aware numbers
    const badNums = findUnverifiedNumbersInText(sentence, originalCvText);
    for (const n of badNums) {
      unsupportedInSentence.push(`Unverified metric or number: "${n}"`);
    }

    // 2. Check unsupported technologies and restricted terms
    const badTerms = findUnsupportedTermsInText(sentence, originalCvText, { companyName, roleTitle });
    for (const t of badTerms) {
      unsupportedInSentence.push(t);
    }

    // 3. Check academic year claims
    for (const yrCheck of ACADEMIC_YEAR_CLAIMS) {
      if (yrCheck.regex.test(sentence) && !yrCheck.validInCv) {
        unsupportedInSentence.push(`Unsupported academic year/status: "${yrCheck.label}"`);
      }
    }

    // 4. Check proper-noun / employer / institution / degree fidelity:
    // Any capitalized word or content token not in the CV, candidate name, or target company/role is checked.
    const normSentence = normalizeForEvidenceCheck(sentence);
    const sentenceTokens = normSentence
      .split(' ')
      .map((t) => t.replace(/^[.-]+|[.-]+$/g, ''))
      .filter((t) => t.length > 3 && !STOP_WORDS.has(t) && !/^\d/.test(t));

    for (const tok of sentenceTokens) {
      if (ALLOWED_OUTREACH_WORDS.has(tok) || ALLOWED_OUTREACH_WORDS.has(stemSimple(tok))) continue;
      if (normAllowedJob.includes(tok)) continue;
      const stem = stemSimple(tok);
      if (!normFullCv.includes(tok) && (stem.length < 4 || !normFullCv.includes(stem))) {
        unsupportedInSentence.push(`Unsupported factual term "${tok}" not present in CV`);
      }
    }

    // 5. Map sentence to exact supporting CV line(s)
    const matchedCvLinesForSentence: string[] = [];
    for (const rec of cvRecords) {
      if (rec.section === 'SKILLS') continue;
      const recTokens = rec.normalizedLine
        .split(' ')
        .filter((t) => t.length > 3 && !STOP_WORDS.has(t));
      const overlap = recTokens.filter((t) => normSentence.includes(t));
      if (overlap.length >= 2) {
        matchedCvLinesForSentence.push(rec.cleanLine);
      }
    }

    if (unsupportedInSentence.length === 0 && matchedCvLinesForSentence.length > 0) {
      matchedCvLinesForSentence.forEach((l) => allSupportingLines.add(l));
      sentenceAudits.push({
        sentenceText: sentence,
        finalSentenceText: sentence,
        isFactual: true,
        status: 'VERIFIED',
        exactSupportingCvLines: matchedCvLinesForSentence,
        unsupportedPortions: [],
        verificationMethod: 'SENTENCE_LEVEL_FACT_CHECK',
      });
      verifiedSentences.push(sentence);
    } else {
      const reasons =
        unsupportedInSentence.length > 0
          ? unsupportedInSentence
          : ['Factual sentence could not be grounded to any specific CV education, project, or experience line.'];
      reasons.forEach((r) => allUnsupported.add(r));

      if (matchedCvLinesForSentence.length > 0) {
        // Rewrite the sentence using ONLY the supported CV evidence line
        const fallbackFact = matchedCvLinesForSentence[0];
        matchedCvLinesForSentence.forEach((l) => allSupportingLines.add(l));
        const rewrittenSentence = `In my prior work documented in my CV: ${fallbackFact.endsWith('.') ? fallbackFact : `${fallbackFact}.`}`;
        sentenceAudits.push({
          sentenceText: sentence,
          finalSentenceText: rewrittenSentence,
          isFactual: true,
          status: 'REWRITTEN',
          exactSupportingCvLines: [fallbackFact],
          unsupportedPortions: reasons,
          reasonForRejection: reasons.join('; '),
          verificationMethod: 'SENTENCE_LEVEL_FACT_CHECK',
        });
        verifiedSentences.push(rewrittenSentence);
      } else {
        // Remove completely ungrounded factual sentence
        sentenceAudits.push({
          sentenceText: sentence,
          finalSentenceText: '',
          isFactual: true,
          status: 'REMOVED',
          exactSupportingCvLines: [],
          unsupportedPortions: reasons,
          reasonForRejection: reasons.join('; '),
          verificationMethod: 'FAIL_CLOSED_REJECTION',
        });
      }
    }
  }

  // Fallback if all factual sentences were removed: insert a strictly verified summary line from the first CV education/project line
  if (verifiedSentences.filter((s) => !isPurelyNonFactualGreetingOrClosing(s)).length === 0 && cvRecords.length > 0) {
    const safeRec = cvRecords.find((r) => r.section === 'EDUCATION' || r.section === 'PROJECTS') || cvRecords[0];
    allSupportingLines.add(safeRec.cleanLine);
    verifiedSentences.unshift(`I am applying for the ${roleTitle} role at ${companyName} (${safeRec.cleanLine}).`);
  }

  return {
    allVerified: allUnsupported.size === 0,
    finalText: verifiedSentences.join('\n\n'),
    sentenceAudits,
    supportingCvLines: Array.from(allSupportingLines),
    unsupportedClaimsRemoved: Array.from(allUnsupported),
  };
}
