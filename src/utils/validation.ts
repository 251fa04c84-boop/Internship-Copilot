import type {
  ClaimCategory,
  SentenceVerificationAudit,
  SkillEvidenceTier,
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
  lineId: string;
  lineNumber: number;
  rawLine: string;
  cleanLine: string;
  normalizedLine: string;
  section: 'EDUCATION' | 'SKILLS' | 'PROJECTS' | 'EXPERIENCE' | 'CERTIFICATIONS_ACHIEVEMENTS' | 'GENERAL';
  entityGroup: string;
  isHeaderLine?: boolean;
}

/**
 * Parses original CV into indexed line records with section, lineId, and entityGroup tracking.
 * Entity groups prevent assembling unrelated facts across different projects, employers, or sections.
 */
export function parseCVLines(originalCvText: string): CVLineRecord[] {
  const rawLines = (originalCvText || '').split(/\r?\n/);
  let currentSection: CVLineRecord['section'] = 'GENERAL';
  let currentEntityGroup = 'GENERAL:0';
  let entityCounter = 0;
  const records: CVLineRecord[] = [];

  for (let i = 0; i < rawLines.length; i++) {
    const rawLine = rawLines[i].trim();
    if (!rawLine) continue;
    const isBulletLine = /^[-•*]\s+/.test(rawLine);
    const isNumberedHeader = /^\d+\.\s+/.test(rawLine);
    const cleanLine = rawLine.replace(/^[-•*]\s+/, '').replace(/^\d+\.\s+/, '').trim();
    if (!cleanLine) continue;

    const upper = cleanLine.toUpperCase();
    let isSectionHeader = false;
    if (upper === 'EDUCATION' || upper.startsWith('EDUCATION ')) {
      currentSection = 'EDUCATION';
      entityCounter += 1;
      currentEntityGroup = `EDUCATION:${entityCounter}`;
      isSectionHeader = cleanLine.length < 30;
    } else if (upper.includes('TECHNICAL SKILLS') || upper === 'SKILLS') {
      currentSection = 'SKILLS';
      entityCounter += 1;
      currentEntityGroup = `SKILLS:${entityCounter}`;
      isSectionHeader = cleanLine.length < 35;
    } else if (upper === 'PROJECTS' || upper.startsWith('PROJECTS ')) {
      currentSection = 'PROJECTS';
      entityCounter += 1;
      currentEntityGroup = `PROJECTS:${entityCounter}`;
      isSectionHeader = cleanLine.length < 30;
    } else if (upper === 'EXPERIENCE' || upper.includes('WORK EXPERIENCE') || upper.includes('INTERNSHIP')) {
      if (cleanLine.length < 35) {
        currentSection = 'EXPERIENCE';
        entityCounter += 1;
        currentEntityGroup = `EXPERIENCE:${entityCounter}`;
        isSectionHeader = true;
      }
    } else if (upper.includes('CERTIFICATION') || upper.includes('ACHIEVEMENT')) {
      if (cleanLine.length < 45) {
        currentSection = 'CERTIFICATIONS_ACHIEVEMENTS';
        entityCounter += 1;
        currentEntityGroup = `CERTIFICATIONS_ACHIEVEMENTS:${entityCounter}`;
        isSectionHeader = true;
      }
    }

    // Any non-bullet, non-section-header line inside PROJECTS or EXPERIENCE marks a distinct project or employer entity
    let isSubEntityHeader = false;
    if (!isSectionHeader && !isBulletLine) {
      if (currentSection === 'PROJECTS' || currentSection === 'EXPERIENCE') {
        entityCounter += 1;
        const labelSlug = cleanLine
          .split(/[|—–(-]/)[0]
          .trim()
          .replace(/[^A-Za-z0-9]+/g, '_')
          .replace(/^_+|_+$/g, '')
          .slice(0, 28);
        currentEntityGroup = `${currentSection}:${entityCounter}${labelSlug ? `:${labelSlug}` : ''}`;
        isSubEntityHeader = true;
      }
    } else if (!isSectionHeader && isNumberedHeader && currentSection === 'PROJECTS') {
      entityCounter += 1;
      const labelSlug = cleanLine
        .split(/[|—–(-]/)[0]
        .trim()
        .replace(/[^A-Za-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 28);
      currentEntityGroup = `PROJECTS:${entityCounter}${labelSlug ? `:${labelSlug}` : ''}`;
      isSubEntityHeader = true;
    }

    records.push({
      lineId: `CV-L${i + 1}`,
      lineNumber: i + 1,
      rawLine,
      cleanLine,
      normalizedLine: normalizeForEvidenceCheck(cleanLine),
      section: currentSection,
      entityGroup: currentEntityGroup,
      isHeaderLine: isSectionHeader || isSubEntityHeader,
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
  exactSourceSpan?: string;
  lineNumber?: number;
  section?: CVLineRecord['section'];
  entityGroup?: string;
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
        exactSourceSpan: rec.cleanLine,
        lineNumber: rec.lineNumber,
        section: rec.section,
        entityGroup: rec.entityGroup,
        method: 'EXACT_CV_LINE_QUOTE',
      };
    }
  }

  // 2. Authentic contiguous substring of a single CV line (forward direction ONLY: cvLine.includes(claim))
  // And the quote must cover a substantive factual span (>= 18 chars and >= 3 meaningful tokens).
  if (normalizedClaim.length >= 18 && meaningfulTokens.length >= 3) {
    for (const rec of cvRecords) {
      if (rec.normalizedLine.includes(normalizedClaim)) {
        return {
          matched: true,
          exactCvLine: rec.cleanLine,
          exactSourceSpan: cleanClaim,
          lineNumber: rec.lineNumber,
          section: rec.section,
          entityGroup: rec.entityGroup,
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

const SUBJECT_DOMAIN_NOUNS = new Set([
  'latency', 'revenue', 'uptime', 'accuracy', 'resident', 'student', 'team',
  'person', 'engineer', 'component', 'error', 'citation', 'entry', 'submission',
  'test', 'case', 'problem', 'block', 'cgpa', 'gpa', 'year', 'month', 'week',
  'day', 'request', 'query', 'ticket', 'server', 'cluster', 'node', 'user',
  'client', 'customer', 'cost', 'profit', 'speed', 'throughput', 'memory',
  'cpu', 'database', 'table', 'endpoint', 'api', 'dashboard', 'pull', 'project',
  'internship', 'intern', 'member', 'developer',
]);

export function extractNumericMentionsWithContext(text: string): NumericMention[] {
  if (!text || !text.trim()) return [];
  const mentions: NumericMention[] = [];

  // Match numbers with optional currency prefix, commas/decimals, and unit suffixes (including hyphenated suffixes like -person, -month, -year, -week, -day, -member)
  const regex =
    /(?:(\$|₹|€|£|inr|usd)\s*)?\b(\d+(?:,\d{3})*(?:\.\d+)?)(%|\+|(?:-(?:person|people|members?|engineers?|months?|weeks?|days?|years?|yrs?|hours?|hrs?)|ms|s|sec|seconds|mins?|hours?|hrs?|days?|weeks?|months?|years?|yrs?|x|k|m|b)\b)?(?!\.\d)/gi;

  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    const fullMatch = match[0].trim();
    const currencyPrefix = (match[1] || '').toLowerCase();
    const rawNum = match[2];
    const rawSuffix = (match[3] || '').toLowerCase();
    const matchIndex = match.index;

    // Ignore version numbers attached to technology names like "React 19", "ES6+", "HTML5", "CSS3", "Node 20", "Python 3"
    const beforeSlice = text.slice(Math.max(0, matchIndex - 20), matchIndex).toLowerCase();
    const afterSlice = text
      .slice(matchIndex + fullMatch.length, Math.min(text.length, matchIndex + fullMatch.length + 28))
      .toLowerCase();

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

    let numericValue = rawNum.replace(/,/g, '');
    const cleanSuffix = rawSuffix.replace(/^-/, '');
    if (cleanSuffix === 'k') {
      numericValue = String(Number(numericValue) * 1000);
    } else if (cleanSuffix === 'm') {
      numericValue = String(Number(numericValue) * 1000000);
    } else if (cleanSuffix === 'b') {
      numericValue = String(Number(numericValue) * 1000000000);
    }

    // Determine Unit Category
    let unitCategory: NumericUnitCategory = 'COUNT_METRIC';
    let unitSuffix = rawSuffix || currencyPrefix;

    if (rawSuffix === '%' || /^[\s-]*percent/i.test(afterSlice)) {
      unitCategory = 'PERCENTAGE';
      unitSuffix = '%';
    } else if (currencyPrefix || /^[\s-]*(?:usd|inr|dollars?|rupees?|crores?|lakhs?)\b/i.test(afterSlice)) {
      unitCategory = 'CURRENCY';
      unitSuffix = currencyPrefix || 'currency';
    } else if (
      cleanSuffix === 'ms' ||
      cleanSuffix === 's' ||
      cleanSuffix === 'sec' ||
      cleanSuffix === 'seconds' ||
      /^[\s-]*(?:milliseconds?|seconds?)\b/i.test(afterSlice)
    ) {
      unitCategory = 'LATENCY_TIME';
      unitSuffix = cleanSuffix || 'time';
    } else if (/cgpa|gpa/i.test(beforeSlice) || /^[\s-]*(?:cgpa|gpa|\/\s*10)/i.test(afterSlice)) {
      unitCategory = 'CGPA_SCORE';
      unitSuffix = 'cgpa';
    } else if (/^(?:19|20)\d{2}$/.test(numericValue) && !rawSuffix) {
      unitCategory = 'YEAR_DATE';
      unitSuffix = 'year';
    } else if (
      ['days', 'day', 'weeks', 'week', 'months', 'month', 'years', 'year', 'yrs', 'yr', 'hrs', 'hours', 'hr', 'hour'].includes(cleanSuffix) ||
      /^[\s-]*(?:days?|weeks?|months?|years?|yrs?|semesters?|hours?|hrs?)\b/i.test(afterSlice)
    ) {
      unitCategory = 'DURATION';
      unitSuffix = 'duration';
    } else if (
      ['person', 'people', 'member', 'members', 'engineer', 'engineers'].includes(cleanSuffix) ||
      /^[\s-]*(?:person|people|members?|engineers?\s+team|team\s+members?|interns?\s+team|developers?\s+team)\b/i.test(afterSlice) ||
      /\bteam\s+of\s*$/i.test(beforeSlice.trim())
    ) {
      unitCategory = 'TEAM_SIZE';
      unitSuffix = 'team';
    } else if (/top\s*$/i.test(beforeSlice.trim()) || /^[\s-]*out\s+of\b/i.test(afterSlice)) {
      unitCategory = 'RANKING';
      unitSuffix = 'ranking';
    }

    // Ignore trivial single digits 1-2 only if they are plain counts without +, %, ms, team, duration
    if (
      numericValue.length === 1 &&
      Number(numericValue) <= 2 &&
      unitCategory === 'COUNT_METRIC' &&
      !rawSuffix
    ) {
      continue;
    }

    // Extract local window within the same sentence/clause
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
    const isBeforeTransition =
      /\b(?:from|between)\s*$/i.test(immediateBefore) ||
      /^\s*(?:->|→|\bto\b|\bdown\s+to\b|\bup\s+to\b)/i.test(afterSlice);
    const isAfterTransition =
      /\bto\s*$/i.test(immediateBefore) ||
      /(?:->|→)\s*$/i.test(beforeSlice.trim());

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

  return mentions;
}

/**
 * Context-Aware Numeric Verification (Part 3.3).
 *
 * Ensures that every numeric claim in `generatedText` matches a numeric mention in `originalCvText`
 * across:
 * 1. Exact numeric value (`numericValue` — e.g. 650 != 6500)
 * 2. Exact unit category (`PERCENTAGE`, `LATENCY_TIME`, `CURRENCY`, `CGPA_SCORE`, `YEAR_DATE`, `DURATION`, `TEAM_SIZE`, `RANKING`, `COUNT_METRIC` — e.g. 420ms != 420%, 14 components != 14-person team, 9 runtime errors != 9-month internship)
 * 3. Directional before/after consistency (e.g. "from 420ms to 145ms" != "from 145ms to 420ms" or "145ms -> 420ms")
 * 4. Subject / domain context association.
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
        // 1. Numeric value must match exactly (650 != 6500)
        if (cvM.numericValue !== genM.numericValue) continue;

        // 2. Unit category must match (420ms != 420%, 14 components != 14-person team, 9 errors != 9-month internship)
        if (cvM.unitCategory !== genM.unitCategory) continue;

        // 3. Before/After transition direction check (from 420ms to 145ms != from 145ms to 420ms)
        if (genM.isBeforeTransition && cvM.isAfterTransition) continue;
        if (genM.isAfterTransition && cvM.isBeforeTransition) continue;

        // 4. Subject / Context association check
        const sharedTokens = genM.contextTokens.filter((t) => cvM.contextTokens.includes(t));
        const genDomainNouns = genM.contextTokens.filter((t) => SUBJECT_DOMAIN_NOUNS.has(t));
        const sharedDomainNouns = sharedTokens.filter((t) => SUBJECT_DOMAIN_NOUNS.has(t));

        if (sharedTokens.length === 0) {
          continue;
        }

        if (genDomainNouns.length > 0 && sharedDomainNouns.length === 0) {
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
// SKILLS-LIST RESTRICTIONS & EVIDENCE TIER CLASSIFIER (PART 3.4)
// ============================================================================

export const KNOWN_TECH_AND_DOMAIN_TERMS: string[] = [
  'typescript', 'javascript', 'python', 'java', 'c++', 'c#', 'golang', 'rust', 'ruby', 'php', 'swift', 'kotlin', 'scala', 'r',
  'react', 'next.js', 'nextjs', 'vue', 'angular', 'svelte', 'tailwind', 'html5', 'css3', 'redux', 'graphql', 'webpack', 'vite',
  'node.js', 'nodejs', 'express', 'express.js', 'fastapi', 'django', 'flask', 'spring', 'springboot', 'laravel', 'rails', '.net',
  'postgresql', 'postgres', 'mysql', 'sqlite', 'mongodb', 'redis', 'cassandra', 'dynamodb', 'elasticsearch', 'neo4j', 'oracle',
  'docker', 'kubernetes', 'k8s', 'terraform', 'ansible', 'jenkins', 'github actions', 'gitlab ci', 'circleci', 'argo', 'helm',
  'aws', 'gcp', 'azure', 'heroku', 'vercel', 'cloudflare', 'linux', 'nginx', 'apache',
  'kafka', 'apache kafka', 'rabbitmq', 'celery', 'grpc', 'websocket', 'websockets', 'microservices', 'serverless',
  'pytest', 'jest', 'cypress', 'playwright', 'selenium', 'junit', 'mocha', 'vitest',
  'tensorflow', 'pytorch', 'scikit-learn', 'pandas', 'numpy', 'langchain', 'llamaindex', 'openai', 'rag',
  'jwt', 'oauth', 'oauth2', 'saml', 'rbac', 'crossref', 'postman', 'git', 'figma', 'jira', 'faiss',
];

const RESTRICTED_UNVERIFIED_CLAIM_TERMS: string[] = [
  'revenue', 'profit', 'arr', 'mrr', 'roi', 'sales', 'monetization', 'billing',
  'uptime', 'sla', '99.9%', '99.99%', 'zero-downtime', 'multi-region', 'global scale',
  'production cluster', 'enterprise clients', 'fortune 500', 'million users', 'billion',
  'patented', 'published paper', 'research paper', 'publication', 'ieee', 'springer', 'neurips', 'acl', 'keynote',
  'promoted', 'led a team', 'managed a team', 'supervised', 'mentored', 'spearheaded', 'owned end-to-end',
  'architected enterprise', 'head of', 'vp', 'director', 'principal engineer', 'senior engineer', 'staff engineer',
  'founded', 'co-founded', 'president',
  'ph.d', 'phd', 'm.tech', 'mtech', 'mba', 'masters', 'b.sc', 'm.sc', 'b.ca', 'm.ca', 'postgraduate',
  'stanford', 'mit', 'iit bombay', 'iit delhi', 'harvard', 'oxford', 'cambridge', 'valedictorian', 'gold medalist',
  'cka', 'ckad', 'cissp', 'comptia', 'pmp', 'scrum master', 'solutions architect', 'certified kubernetes',
  'relocate', 'relocation', 'visa', 'h1b', 'sponsorship', 'passport', 'immediate joiner',
  'stripe', 'razorpay', 'flipkart', 'google', 'amazon', 'microsoft', 'meta', 'netflix', 'uber', 'infosys', 'tcs', 'wipro',
];

/**
 * Classifies how a skill or technology is supported in the CV (Part 3.4):
 * - QUANTIFIED_EVIDENCE: supported by a project or employment line with quantified outcomes
 * - EMPLOYMENT_EVIDENCE: supported by an employment experience line
 * - PROJECT_EVIDENCE: supported by a project line
 * - SKILLS_LIST_ONLY: present only in the CV skills list
 * - ABSENT: not in the CV
 */
export function classifySkillEvidenceTier(skillOrTech: string, originalCvText: string): {
  tier: SkillEvidenceTier;
  supportingLines: string[];
} {
  const cvLines = parseCVLines(originalCvText);
  const normSkill = normalizeForEvidenceCheck(skillOrTech);
  if (!normSkill) return { tier: 'ABSENT', supportingLines: [] };

  const escaped = normSkill.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`(?<![a-z0-9])${escaped}(?![a-z0-9])`, 'i');

  const matchingEmployment = cvLines.filter((l) => l.section === 'EXPERIENCE' && regex.test(l.normalizedLine));
  const matchingProjects = cvLines.filter((l) => l.section === 'PROJECTS' && regex.test(l.normalizedLine));
  const matchingSkillsList = cvLines.filter((l) => l.section === 'SKILLS' && regex.test(l.normalizedLine));

  const expOrProj = [...matchingEmployment, ...matchingProjects];
  if (expOrProj.length > 0) {
    const hasQuantified = expOrProj.some((l) => extractNumericMentionsWithContext(l.cleanLine).length > 0);
    if (hasQuantified) {
      return {
        tier: 'QUANTIFIED_EVIDENCE',
        supportingLines: expOrProj.map((l) => l.cleanLine),
      };
    }
    if (matchingEmployment.length > 0) {
      return {
        tier: 'EMPLOYMENT_EVIDENCE',
        supportingLines: matchingEmployment.map((l) => l.cleanLine),
      };
    }
    return {
      tier: 'PROJECT_EVIDENCE',
      supportingLines: matchingProjects.map((l) => l.cleanLine),
    };
  }

  if (matchingSkillsList.length > 0) {
    return {
      tier: 'SKILLS_LIST_ONLY',
      supportingLines: matchingSkillsList.map((l) => l.cleanLine),
    };
  }

  return { tier: 'ABSENT', supportingLines: [] };
}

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
    if (regex.test(normGen) && !regex.test(normCv) && !regex.test(normAllowedMeta)) {
      unsupported.push(`Unsupported claim/outcome: "${term}"`);
    }
  }

  return Array.from(new Set(unsupported));
}

/**
 * Finds the best contiguous source span from the supporting CV line that grounds a verified claim clause.
 */
function findExactSourceSpan(clause: string, supportingLines: CVLineRecord[]): string {
  if (supportingLines.length === 0) return '';
  const normClause = normalizeForEvidenceCheck(clause);
  for (const rec of supportingLines) {
    if (rec.normalizedLine.includes(normClause)) {
      return clause.trim();
    }
  }
  const clauseTokens = normClause.split(' ').filter((t) => t.length > 2 && !STOP_WORDS.has(t));
  let bestLine = supportingLines[0].cleanLine;
  let bestScore = -1;
  for (const rec of supportingLines) {
    const score = clauseTokens.filter((t) => rec.normalizedLine.includes(t)).length;
    if (score > bestScore) {
      bestScore = score;
      bestLine = rec.cleanLine;
    }
  }
  return bestLine;
}

/**
 * Splits a resume bullet into atomic factual claim clauses and verifies each clause
 * independently against the CV lines using the strict evidence-binding model.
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
      const rec = cvRecords.find((r) => r.cleanLine === check.exactCvLine);
      if (rec) {
        validSupportingLines.push(rec);
      }
    } else if (rawClaimedLine && rawClaimedLine.trim()) {
      unsupportedClaimsFound.push(`Unverified CV quote rejected: "${rawClaimedLine.trim()}"`);
    }
  }

  const uniqueValidLines = Array.from(new Map(validSupportingLines.map((r) => [r.cleanLine, r])).values());
  const nonSkillLines = uniqueValidLines.filter((r) => r.section !== 'SKILLS');

  if (uniqueValidLines.length === 0) {
    return {
      allVerified: false,
      verifiedSupportingCvLines: [],
      claimBreakdown: [
        {
          claimId: 'claim_1',
          originalGeneratedText: bulletText,
          atomicClaimText: bulletText,
          claimText: bulletText,
          sourceCvLineIds: [],
          entityGroup: 'UNBOUND',
          extractedFactualTerms: [],
          numericMentions: [],
          category: 'ACTION',
          verificationStatus: 'REMOVED',
          exactSupportingCvLine: '',
          exactSupportingCvLines: [],
          exactSourceSpan: '',
          unsupportedPortions: ['No authentic supporting CV line exists in the original CV.'],
          verificationReason: 'Claimed supporting evidence line was fabricated, paraphrased, or absent from the CV.',
          reasonForRejection: 'Claimed supporting evidence line was fabricated, paraphrased, or absent from the CV.',
          finalAcceptedText: '',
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
          claimId: 'claim_1',
          originalGeneratedText: bulletText,
          atomicClaimText: bulletText,
          claimText: bulletText,
          sourceCvLineIds: uniqueValidLines.map((r) => r.lineId),
          entityGroup: uniqueValidLines[0]?.entityGroup || 'SKILLS',
          extractedFactualTerms: [],
          numericMentions: [],
          category: 'TECHNOLOGY',
          verificationStatus: 'REMOVED',
          exactSupportingCvLine: uniqueValidLines[0]?.cleanLine || '',
          exactSupportingCvLines: uniqueValidLines.map((r) => r.cleanLine),
          exactSourceSpan: uniqueValidLines[0]?.cleanLine || '',
          unsupportedPortions: ['Bare skills-list entry cannot prove hands-on project or work experience.'],
          verificationReason: 'Evidence came exclusively from the CV skills list rather than a project or experience entry.',
          reasonForRejection: 'Evidence came exclusively from the CV skills list rather than a project or experience entry.',
          finalAcceptedText: '',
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

  // Step 1b: Bind strictly to the primary cited entityGroup so evidence from Project A or Employer A
  // can NEVER substantiate a claim about Project B, Employer B, or Education.
  const primaryEntityGroup = nonSkillLines[0].entityGroup;
  const distinctEntityGroupsCited = Array.from(new Set(nonSkillLines.map((r) => r.entityGroup)));
  if (distinctEntityGroupsCited.length > 1) {
    unsupportedClaimsFound.push(
      `Cross-section/cross-entity claim splice detected: cited lines belong to distinct CV entities (${distinctEntityGroupsCited.join(' + ')})`
    );
  }

  const sameEntityLines = cvRecords.filter((r) => r.entityGroup === primaryEntityGroup);
  const sameEntityCorpusText = sameEntityLines.map((r) => r.cleanLine).join('\n');
  const normSameEntityCorpus = ` ${normalizeForEvidenceCheck(sameEntityLines.map((r) => r.cleanLine).join(' '))} `;
  const normOtherEntities = cvRecords.filter(
    (r) => r.section !== 'SKILLS' && r.section !== 'GENERAL' && r.entityGroup !== primaryEntityGroup
  );

  // Check if a technology in the bullet exists ONLY in the SKILLS section or in a DIFFERENT project/experience entity
  const normBullet = ` ${normalizeForEvidenceCheck(bulletText)} `;
  for (const tech of KNOWN_TECH_AND_DOMAIN_TERMS) {
    if (tech.length < 2) continue;
    const escaped = tech.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`(?<![a-z0-9])${escaped}(?![a-z0-9])`, 'i');
    if (regex.test(normBullet) && !regex.test(normSameEntityCorpus)) {
      const skillTier = classifySkillEvidenceTier(tech, originalCvText);
      if (skillTier.tier === 'SKILLS_LIST_ONLY') {
        unsupportedClaimsFound.push(
          `Skills-list-only restriction: "${tech}" appears only in the CV skills list and is not supported by the cited project/employment evidence`
        );
      } else if (skillTier.tier !== 'ABSENT') {
        unsupportedClaimsFound.push(
          `Cross-entity fact splice: "${tech}" belongs to a different CV project/experience entry than the cited evidence`
        );
      }
    }
  }

  // Check if numbers in the bullet come from a DIFFERENT CV project/experience/education entity than the cited one
  const bulletMentions = extractNumericMentionsWithContext(bulletText);
  const sameEntityNumberValues = new Set(
    extractNumericMentionsWithContext(sameEntityLines.map((r) => r.cleanLine).join(' ')).map((m) => m.numericValue)
  );
  for (const bm of bulletMentions) {
    if (!sameEntityNumberValues.has(bm.numericValue)) {
      const existsInOtherEntity = normOtherEntities.some((otherLine) =>
        extractNumericMentionsWithContext(otherLine.cleanLine).some((om) => om.numericValue === bm.numericValue)
      );
      if (existsInOtherEntity) {
        unsupportedClaimsFound.push(
          `Cross-entity metric splice: metric "${bm.rawToken}" belongs to a different CV section/project than the cited evidence`
        );
      }
    }
  }

  // Step 2: Decompose the bullet into atomic factual clauses
  const rawClauses = bulletText
    .split(
      /,\s+(?=(?:reducing|eliminating|achieving|increasing|improving|cutting|serving|processing|covering|resulting|leading|driving|boosting|with|using|by|across|while|and)\b)|;\s+/i
    )
    .map((c) => c.trim())
    .filter((c) => c.length > 0);

  const clauses = rawClauses.length > 0 ? rawClauses : [bulletText.trim()];

  const combinedSupportedText = nonSkillLines.map((r) => r.cleanLine).join(' ');
  const normCombinedSupported = normalizeForEvidenceCheck(combinedSupportedText);

  const claimBreakdown: StructuredClaimVerificationResult[] = [];

  // Verify numeric mentions against the cited entity corpus AND the full CV
  const wholeBulletUnverifiedNums = Array.from(
    new Set([
      ...findUnverifiedNumbersInText(bulletText, originalCvText),
      ...findUnverifiedNumbersInText(bulletText, sameEntityCorpusText),
    ])
  );
  const wholeBulletUnsupportedTerms = findUnsupportedTermsInText(bulletText, originalCvText);

  for (const num of wholeBulletUnverifiedNums) {
    unsupportedClaimsFound.push(`Unverified numeric claim or mismatched unit/context: "${num}"`);
  }
  for (const term of wholeBulletUnsupportedTerms) {
    unsupportedClaimsFound.push(term);
  }

  const ALLOWED_STYLISTIC_VERBS_AND_CONNECTORS = new Set([
    'engineered', 'built', 'developed', 'created', 'migrated', 'wrote', 'collaborated',
    'processed', 'implemented', 'designed', 'achieved', 'reduced', 'reducing', 'cut',
    'cutting', 'eliminated', 'eliminating', 'automated', 'automating', 'maintained',
    'configured', 'integrated', 'integrating', 'verified', 'verifying', 'delivering',
    'delivered', 'supporting', 'supported', 'during', 'internship', 'project', 'system',
    'application', 'platform', 'tool', 'service', 'workflow', 'workflows', 'pipeline',
    'pipelines', 'feature', 'features', 'code', 'team', 'using', 'with', 'across',
    'through', 'for', 'and', 'the', 'from', 'into', 'over', 'that', 'which', 'while',
    'app', 'web', 'api', 'ran', 'run', 'use',
  ]);

  for (let idx = 0; idx < clauses.length; idx++) {
    const clause = clauses[idx];
    const clauseUnverifiedNums = Array.from(
      new Set([
        ...findUnverifiedNumbersInText(clause, originalCvText),
        ...findUnverifiedNumbersInText(clause, sameEntityCorpusText),
      ])
    );
    const clauseUnsupportedTerms = findUnsupportedTermsInText(clause, originalCvText);
    const clauseNumericMentions = extractNumericMentionsWithContext(clause).map((m) => ({
      rawToken: m.rawToken,
      numericValue: m.numericValue,
      unitCategory: m.unitCategory,
      unitSuffix: m.unitSuffix,
      contextualSubjects: m.contextTokens.filter((t) => SUBJECT_DOMAIN_NOUNS.has(t)),
    }));

    // Check that every concrete factual token (>= 3 chars) in this clause exists within the cited entity's CV lines
    const clauseTokens = normalizeForEvidenceCheck(clause)
      .split(' ')
      .map((t) => t.replace(/^[.-]+|[.-]+$/g, ''))
      .filter((t) => t.length >= 3 && !STOP_WORDS.has(t) && !/^\d/.test(t));

    const extractedFactualTerms: string[] = [];
    const ungroundedTokens: string[] = [];
    for (const tok of clauseTokens) {
      if (ALLOWED_STYLISTIC_VERBS_AND_CONNECTORS.has(tok)) continue;
      const stem = stemSimple(tok);
      if (ALLOWED_STYLISTIC_VERBS_AND_CONNECTORS.has(stem)) continue;

      extractedFactualTerms.push(tok);
      if (!normSameEntityCorpus.includes(tok) && (stem.length < 4 || !normSameEntityCorpus.includes(stem))) {
        ungroundedTokens.push(tok);
      }
    }

    const clauseUnsupported: string[] = [
      ...clauseUnverifiedNums.map((n) => `Unverified metric "${n}"`),
      ...clauseUnsupportedTerms,
      ...ungroundedTokens.map((t) => `Unsupported or cross-entity factual term "${t}" not in cited CV evidence`),
    ];

    let category: ClaimCategory = 'ACTION';
    if (/\bfrom\s+\d+.*\bto\s+\d+|->|→/i.test(clause)) category = 'BEFORE_AFTER_METRIC';
    else if (/\d/.test(clause)) category = 'NUMERIC_RESULT';
    else if (KNOWN_TECH_AND_DOMAIN_TERMS.some((t) => t.length >= 2 && clause.toLowerCase().includes(t))) category = 'TECHNOLOGY';

    const sourceSpan = findExactSourceSpan(clause, nonSkillLines);
    const sourceCvLineIds = nonSkillLines.map((r) => r.lineId);

    if (clauseUnsupported.length === 0) {
      claimBreakdown.push({
        claimId: `claim_${idx + 1}`,
        originalGeneratedText: bulletText,
        atomicClaimText: clause,
        claimText: clause,
        sourceCvLineIds,
        entityGroup: primaryEntityGroup,
        extractedFactualTerms: Array.from(new Set(extractedFactualTerms)),
        numericMentions: clauseNumericMentions,
        category,
        verificationStatus: 'VERIFIED',
        exactSupportingCvLine: nonSkillLines[0].cleanLine,
        exactSupportingCvLines: nonSkillLines.map((r) => r.cleanLine),
        exactSourceSpan: sourceSpan,
        unsupportedPortions: [],
        verificationReason: 'Atomic claim clause verified against exact supporting CV line, entity group, and numeric context.',
        finalAcceptedText: clause,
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
      const rejectionReason = `Clause contained unsupported additions (${clauseUnsupported.join(', ')}) not present in the cited CV evidence (${primaryEntityGroup}).`;
      claimBreakdown.push({
        claimId: `claim_${idx + 1}`,
        originalGeneratedText: bulletText,
        atomicClaimText: clause,
        claimText: clause,
        sourceCvLineIds,
        entityGroup: primaryEntityGroup,
        extractedFactualTerms: Array.from(new Set(extractedFactualTerms)),
        numericMentions: clauseNumericMentions,
        category,
        verificationStatus: 'REWRITTEN',
        exactSupportingCvLine: nonSkillLines[0].cleanLine,
        exactSupportingCvLines: nonSkillLines.map((r) => r.cleanLine),
        exactSourceSpan: sourceSpan,
        unsupportedPortions: clauseUnsupported,
        verificationReason: rejectionReason,
        reasonForRejection: rejectionReason,
        finalAcceptedText: nonSkillLines[0].cleanLine,
        verificationMethod: 'CLAIM_DECOMPOSITION_AND_NUMERIC_CONTEXT',
      });
    }
  }

  const dedupedUnsupported = Array.from(new Set(unsupportedClaimsFound));

  if (dedupedUnsupported.length === 0 && claimBreakdown.every((c) => c.verificationStatus === 'VERIFIED')) {
    return {
      allVerified: true,
      verifiedSupportingCvLines: nonSkillLines.map((r) => r.cleanLine),
      claimBreakdown,
      unsupportedClaimsFound: [],
      reconstructedTruthfulBullet: bulletText.trim(),
      status: 'VERIFIED',
      verificationNote: `All ${claimBreakdown.length} atomic factual claim clause(s) and numeric contexts independently verified against verbatim CV lines (${primaryEntityGroup}).`,
      verificationMethod:
        normCombinedSupported === normalizeForEvidenceCheck(bulletText)
          ? 'EXACT_CV_LINE_QUOTE'
          : 'CLAIM_DECOMPOSITION_AND_NUMERIC_CONTEXT',
    };
  }

  // Reconstruct strictly from the primary authentic CV line so zero unsupported claims survive
  const primarySafeLines = nonSkillLines.filter((r) => r.entityGroup === primaryEntityGroup);
  const reconstructed = (primarySafeLines.length > 0 ? primarySafeLines : [nonSkillLines[0]])
    .map((r) => r.cleanLine)
    .join(' ');

  return {
    allVerified: false,
    verifiedSupportingCvLines: (primarySafeLines.length > 0 ? primarySafeLines : [nonSkillLines[0]]).map(
      (r) => r.cleanLine
    ),
    claimBreakdown,
    unsupportedClaimsFound: dedupedUnsupported,
    reconstructedTruthfulBullet: reconstructed,
    status: 'REWRITTEN',
    verificationNote: `Unsupported details (${dedupedUnsupported.join('; ')}) were stripped and the bullet was rewritten strictly to verbatim CV evidence.`,
    verificationMethod: 'CLAIM_DECOMPOSITION_AND_NUMERIC_CONTEXT',
  };
}

// ============================================================================
// SENTENCE-LEVEL COMMUNICATION VERIFICATION (EMAIL SUBJECT, EMAIL BODY & LINKEDIN)
// ============================================================================

const NON_FACTUAL_PATTERNS: RegExp[] = [
  /^(?:dear|hi|hello|greetings)\b/i,
  /^(?:sincerely|best regards|warm regards|regards|thank you|thanks)\b/i,
  /^thank you for (?:your time|reviewing|considering)/i,
  /^i would (?:love|welcome) (?:to connect|the opportunity)/i,
  /^excited to apply!?$/i,
  /^would love to connect!?$/i,
];

const PURE_COURTESY_WORDS = new Set([
  'dear', 'hi', 'hello', 'greetings', 'hiring', 'team', 'recruiter', 'manager',
  'committee', 'at', 'to', 'the', 'of', 'for', 'in', 'and', 'sincerely', 'best',
  'warm', 'kind', 'regards', 'thank', 'thanks', 'you', 'your', 'time', 'reviewing',
  'considering', 'consideration', 'my', 'application', 'candidacy', 'i', 'would',
  'love', 'welcome', 'like', 'connect', 'discuss', 'opportunity', 'further',
  'excited', 'apply', 'looking', 'forward', 'hearing', 'from', 'soon', 'role',
  'position', 'intern', 'internship', 'with',
]);

/**
 * Greetings and polite closings may remain non-factual ONLY when they contain pure courtesy words
 * and target job title/company tokens. If a greeting or closing embeds any factual claim, metric,
 * employer, qualification, or availability claim, it returns false so full factual checks execute.
 */
function isPurelyNonFactualGreetingOrClosing(sentence: string, normAllowedJob = ''): boolean {
  const trimmed = sentence.trim();
  if (!trimmed) return true;
  if (trimmed.length < 110 && NON_FACTUAL_PATTERNS.some((p) => p.test(trimmed))) {
    if (/\d/.test(trimmed)) return false;
    const tokens = normalizeForEvidenceCheck(trimmed)
      .split(' ')
      .map((t) => t.replace(/[^a-z0-9]/g, ''))
      .filter((t) => t.length > 0);
    for (const tok of tokens) {
      if (PURE_COURTESY_WORDS.has(tok)) continue;
      if (normAllowedJob && normAllowedJob.includes(tok)) continue;
      return false;
    }
    return true;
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
    const protectedPara = para
      .replace(/\bB\.Tech/g, 'B__TECH')
      .replace(/\bM\.Tech/g, 'M__TECH')
      .replace(/\bPh\.D/g, 'PH__D')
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
          .replace(/PH__D/g, 'Ph.D')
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
 * Verifies an email subject line against the CV and target job metadata so the Critic or Writer
 * cannot inject fabricated employers, metrics, or skills into the email subject (Part 4 & Part 5).
 */
export function verifyEmailSubjectAgainstCV(params: {
  emailSubject: string;
  originalCvText: string;
  companyName: string;
  roleTitle: string;
}): {
  verified: boolean;
  finalSubject: string;
  unsupportedClaims: string[];
} {
  const { emailSubject, originalCvText, companyName, roleTitle } = params;
  const trimmed = (emailSubject || '').trim();
  if (!trimmed) {
    return {
      verified: true,
      finalSubject: `Application for ${roleTitle} — ${companyName}`,
      unsupportedClaims: [],
    };
  }

  const badNums = findUnverifiedNumbersInText(trimmed, originalCvText);
  const badTerms = findUnsupportedTermsInText(trimmed, originalCvText, { companyName, roleTitle });
  const unsupported: string[] = [
    ...badNums.map((n) => `Unverified metric in email subject: "${n}"`),
    ...badTerms.map((t) => `${t} (in email subject)`),
  ];

  // Also check if any token in the subject is an unknown proper noun/claim not in CV or target job
  const normFullCv = normalizeForEvidenceCheck(originalCvText);
  const normAllowedJob = normalizeForEvidenceCheck(`${companyName} ${roleTitle} application for role intern internship summer candidate`);
  const subjectTokens = normalizeForEvidenceCheck(trimmed)
    .split(' ')
    .map((t) => t.replace(/^[.-]+|[.-]+$/g, ''))
    .filter((t) => t.length >= 3 && !STOP_WORDS.has(t) && !/^\d/.test(t));

  for (const tok of subjectTokens) {
    if (normAllowedJob.includes(tok)) continue;
    const stem = stemSimple(tok);
    if (!normFullCv.includes(tok) && (stem.length < 4 || !normFullCv.includes(stem))) {
      unsupported.push(`Unsupported term "${tok}" in email subject`);
    }
  }

  if (unsupported.length === 0) {
    return {
      verified: true,
      finalSubject: trimmed,
      unsupportedClaims: [],
    };
  }

  const cvLines = parseCVLines(originalCvText);
  const candidateHeader = cvLines[0]?.cleanLine.split(/[|—–-]/)[0]?.trim() || 'Candidate';
  return {
    verified: false,
    finalSubject: `Application for ${roleTitle} — ${candidateHeader}`,
    unsupportedClaims: Array.from(new Set(unsupported)),
  };
}

/**
 * Verifies every sentence in an application email or LinkedIn message independently against the CV (Part 4).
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
    'the', 'that', 'from', 'app', 'web', 'api', 'ran', 'run',
  ]);

  for (const sentence of sentences) {
    if (isPurelyNonFactualGreetingOrClosing(sentence, normAllowedJob)) {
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

    // 4. Check proper-noun / employer / institution / degree / leadership / publication / availability fidelity
    const normSentence = normalizeForEvidenceCheck(sentence);
    const sentenceTokens = normSentence
      .split(' ')
      .map((t) => t.replace(/^[.-]+|[.-]+$/g, ''))
      .filter((t) => t.length >= 3 && !STOP_WORDS.has(t) && !/^\d/.test(t));

    for (const tok of sentenceTokens) {
      if (ALLOWED_OUTREACH_WORDS.has(tok) || ALLOWED_OUTREACH_WORDS.has(stemSimple(tok))) continue;
      if (normAllowedJob.includes(tok)) continue;
      const stem = stemSimple(tok);
      if (!normFullCv.includes(tok) && (stem.length < 4 || !normFullCv.includes(stem))) {
        unsupportedInSentence.push(`Unsupported factual term "${tok}" not present in CV`);
      }
    }

    // 5. Map sentence to exact supporting CV line(s) (requiring substantive factual overlap, not bare skills-list lines)
    const matchedCvRecordsForSentence: CVLineRecord[] = [];
    for (const rec of cvRecords) {
      if (rec.section === 'SKILLS') continue;
      const recTokens = rec.normalizedLine
        .split(' ')
        .filter((t) => t.length > 3 && !STOP_WORDS.has(t));
      const overlap = recTokens.filter((t) => normSentence.includes(t));
      if (overlap.length >= 2) {
        matchedCvRecordsForSentence.push(rec);
      }
    }

    // 5b. Prevent cross-project or cross-employer fact/metric splicing within a single communication sentence
    const expProjRecords = cvRecords.filter((r) => r.section === 'PROJECTS' || r.section === 'EXPERIENCE');
    const allExpProjGroups = Array.from(new Set(expProjRecords.map((r) => r.entityGroup)));

    const GENERIC_HEADER_DESCRIPTOR_WORDS = new Set([
      'software', 'engineering', 'engineer', 'virtual', 'summer', 'winter', 'intern',
      'internship', 'developer', 'student', 'research', 'assistant', 'full', 'stack',
      'frontend', 'backend', 'real', 'time', 'academic', 'campus', 'hostel', 'issue',
      'tracker', 'note', 'citation', 'checker', 'document', 'verifier', 'event',
      'attendance', 'system', 'platform', 'application', 'project', 'labs', 'pvt',
      'ltd', 'inc', 'corp', 'india', 'remote', 'bengaluru', 'pune', 'chennai', 'mumbai',
      'hyderabad', 'delhi', 'may', 'june', 'july', 'aug', 'sep', 'oct', 'nov', 'dec',
      'jan', 'feb', 'mar', 'apr', 'assisted',
    ]);

    // Identify which project/employer entities are explicitly named by their distinctive title token (e.g., "campuspulse", "docuverify", "finedge", "infosys")
    const explicitlyNamedGroups = allExpProjGroups.filter((group) => {
      const groupLines = expProjRecords.filter((r) => r.entityGroup === group);
      const headerLine = groupLines[0]?.normalizedLine || '';
      const distinctiveTokens = headerLine
        .split(' ')
        .map((t) => t.replace(/[^a-z0-9]/g, ''))
        .filter(
          (t) =>
            t.length >= 4 &&
            !STOP_WORDS.has(t) &&
            !/^\d+$/.test(t) &&
            !GENERIC_HEADER_DESCRIPTOR_WORDS.has(t) &&
            !ALLOWED_OUTREACH_WORDS.has(t) &&
            !KNOWN_TECH_AND_DOMAIN_TERMS.includes(t)
        )
        .slice(0, 2);
      return distinctiveTokens.some((lt) =>
        new RegExp(`(?<![a-z0-9])${lt.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![a-z0-9])`, 'i').test(normSentence)
      );
    });

    if (explicitlyNamedGroups.length > 1) {
      unsupportedInSentence.push(
        `Cross-entity claim splice in communication sentence: mixes multiple named CV entities (${explicitlyNamedGroups.join(' + ')})`
      );
    } else if (explicitlyNamedGroups.length === 1) {
      const namedGroup = explicitlyNamedGroups[0];
      const namedCorpus = cvRecords
        .filter((r) => r.entityGroup === namedGroup)
        .map((r) => r.cleanLine)
        .join('\n');
      const unverifiedInNamedEntity = findUnverifiedNumbersInText(sentence, namedCorpus);
      for (const num of unverifiedInNamedEntity) {
        unsupportedInSentence.push(
          `Cross-entity metric splice in communication sentence: "${num}" does not belong to ${namedGroup}`
        );
      }
    } else if (matchedCvRecordsForSentence.length > 0 && extractNumericMentionsWithContext(sentence).length > 0) {
      // Ensure at least one matched entityGroup independently substantiates all numeric mentions in the sentence
      const candidateGroups = Array.from(new Set(matchedCvRecordsForSentence.map((r) => r.entityGroup)));
      const anyGroupVerifiesAllNumbers = candidateGroups.some((group) => {
        const groupCorpus = cvRecords
          .filter((r) => r.entityGroup === group)
          .map((r) => r.cleanLine)
          .join('\n');
        return findUnverifiedNumbersInText(sentence, groupCorpus).length === 0;
      });
      if (!anyGroupVerifiesAllNumbers) {
        unsupportedInSentence.push(
          'Cross-entity metric splice in communication sentence: numbers come from different CV entities'
        );
      }
    }

    // 6. If sentence mentions a technology and claims project/internship usage, ensure it is not skills-list-only
    for (const tech of KNOWN_TECH_AND_DOMAIN_TERMS) {
      if (tech.length < 2) continue;
      const escaped = tech.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(`(?<![a-z0-9])${escaped}(?![a-z0-9])`, 'i');
      if (regex.test(` ${normSentence} `) && !regex.test(` ${normAllowedJob} `)) {
        const tier = classifySkillEvidenceTier(tech, originalCvText);
        if (tier.tier === 'SKILLS_LIST_ONLY' && /\b(?:built|migrated|engineered|developed|deployed|intern|internship|project)\b/i.test(sentence)) {
          unsupportedInSentence.push(
            `Skills-list-only restriction: "${tech}" is listed only in the CV skills section and cannot be claimed as project/employment experience`
          );
        }
      }
    }

    const matchedCvLinesForSentence = matchedCvRecordsForSentence.map((r) => r.cleanLine);

    if (unsupportedInSentence.length === 0 && matchedCvLinesForSentence.length > 0) {
      matchedCvLinesForSentence.forEach((l) => allSupportingLines.add(l));
      sentenceAudits.push({
        sentenceText: sentence,
        finalSentenceText: sentence,
        isFactual: true,
        status: 'VERIFIED',
        exactSupportingCvLines: matchedCvLinesForSentence,
        exactSourceSpan: matchedCvLinesForSentence[0],
        unsupportedPortions: [],
        verificationMethod: 'SENTENCE_LEVEL_FACT_CHECK',
      });
      verifiedSentences.push(sentence);
    } else {
      const reasons =
        unsupportedInSentence.length > 0
          ? Array.from(new Set(unsupportedInSentence))
          : ['Factual sentence could not be grounded to any specific CV education, project, or experience line.'];
      reasons.forEach((r) => allUnsupported.add(r));

      if (matchedCvLinesForSentence.length > 0) {
        const fallbackFact = matchedCvLinesForSentence[0];
        matchedCvLinesForSentence.forEach((l) => allSupportingLines.add(l));
        const rewrittenSentence = `In my prior work documented in my CV: ${fallbackFact.endsWith('.') ? fallbackFact : `${fallbackFact}.`}`;
        sentenceAudits.push({
          sentenceText: sentence,
          finalSentenceText: rewrittenSentence,
          isFactual: true,
          status: 'REWRITTEN',
          exactSupportingCvLines: [fallbackFact],
          exactSourceSpan: fallbackFact,
          unsupportedPortions: reasons,
          reasonForRejection: reasons.join('; '),
          verificationMethod: 'SENTENCE_LEVEL_FACT_CHECK',
        });
        verifiedSentences.push(rewrittenSentence);
      } else {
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

  if (verifiedSentences.filter((s) => !isPurelyNonFactualGreetingOrClosing(s, normAllowedJob)).length === 0 && cvRecords.length > 0) {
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
