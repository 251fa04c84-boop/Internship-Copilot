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
  lineId?: string;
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
        lineId: rec.lineId,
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
        const exactSpan = findExactSourceSpan(cleanClaim, [rec]) || cleanClaim;
        return {
          matched: true,
          exactCvLine: rec.cleanLine,
          exactSourceSpan: exactSpan,
          lineId: rec.lineId,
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

const INVARIANT_S_TOKENS = new Set([
  'postgres',
  'nextjs',
  'nodejs',
  'expressjs',
  'kubernetes',
  'jenkins',
  'statsmodels',
  'series',
  'species',
  'always',
  'towards',
  'besides',
]);

const PROTECTED_EXACT_TECH_ROOTS = new Set([
  'react',
  'java',
  'sql',
  'nosql',
  'javascript',
  'typescript',
  'python',
  'rust',
  'ruby',
  'swift',
  'kotlin',
  'scala',
  'golang',
  'docker',
  'redis',
  'kafka',
  'spark',
  'airflow',
  'tableau',
  'verilog',
  'vivado',
  'matlab',
  'simulink',
  'kicad',
  'stm32',
  'freertos',
]);

export function singularizeToken(word: string): string {
  const w = word.toLowerCase().trim().replace(/^[.-]+|[.-]+$/g, '');
  if (w.length < 4 || /[^a-z]/.test(w) || INVARIANT_S_TOKENS.has(w)) return w;
  if (w === 'apis' || w === 'kpis' || w === 'uris' || w === 'clis' || w === 'guis') {
    return w.slice(0, -1);
  }
  if (w.endsWith('ies') && w.length >= 4) {
    return `${w.slice(0, -3)}y`;
  }
  if (/(?:s|sh|ch|x|z)es$/.test(w) && w.length >= 5) {
    return w.slice(0, -2);
  }
  if (
    w.endsWith('s') &&
    !w.endsWith('ss') &&
    !w.endsWith('us') &&
    !w.endsWith('is') &&
    !w.endsWith('as') &&
    !w.endsWith('os')
  ) {
    return w.slice(0, -1);
  }
  return w;
}

export function extractBoundaryTokens(normalizedText: string): string[] {
  if (!normalizedText) return [];
  const rawTokens = normalizedText.split(/\s+/).filter(Boolean);
  const result = new Set<string>();
  for (const raw of rawTokens) {
    result.add(raw);
    const trimmed = raw.replace(/^[.-]+|[.-]+$/g, '');
    if (trimmed) {
      result.add(trimmed);
      if (trimmed.includes('/') || trimmed.includes('-')) {
        for (const sub of trimmed.split(/[/-]+/)) {
          const cleanSub = sub.replace(/^[.-]+|[.-]+$/g, '');
          if (cleanSub) {
            result.add(cleanSub);
          }
        }
      }
    }
  }
  return Array.from(result);
}

/**
 * Token-boundary-aware factual token matcher.
 * - Prevents false-positive substring matches ("art" in "departmental", "sql" in "nosql",
 *   "java" in "javascript", "react" in "reactive").
 * - Preserves punctuation normalization and technical tokens ("c++", "c#", "node.js", ".net").
 * - Preserves intentional singular/plural matching ("component"/"components", "entry"/"entries",
 *   "batch"/"batches", "api"/"apis", "query"/"queries") on whole boundary-delimited tokens.
 */
export function lineSupportsFactualToken(recOrLine: CVLineRecord | string, tok: string): boolean {
  const normalizedLine =
    typeof recOrLine === 'string' ? normalizeForEvidenceCheck(recOrLine) : recOrLine.normalizedLine;
  const rawClaimTok = normalizeForEvidenceCheck(tok);
  const cleanClaimTok = rawClaimTok.replace(/^[.-]+|[.-]+$/g, '');
  if (!cleanClaimTok && !rawClaimTok) return false;

  if (rawClaimTok.includes(' ')) {
    const escaped = rawClaimTok.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const phraseRegex = new RegExp(`(?<![a-z0-9+#.])${escaped}(?![a-z0-9+#.])`, 'i');
    return phraseRegex.test(normalizedLine);
  }

  const lineTokens = extractBoundaryTokens(normalizedLine);
  const targetTok = cleanClaimTok || rawClaimTok;
  const targetSingular = singularizeToken(targetTok);
  const targetStem = stemSimple(targetTok);
  const isProtectedTech =
    PROTECTED_EXACT_TECH_ROOTS.has(targetTok) || PROTECTED_EXACT_TECH_ROOTS.has(targetSingular);

  for (const lineTok of lineTokens) {
    // 1. Exact token match (including technical tokens like c++, c#, node.js, .net)
    if (lineTok === rawClaimTok || lineTok === targetTok) {
      return true;
    }

    // 2. Intentional singular/plural match on boundary-delimited tokens
    const lineSingular = singularizeToken(lineTok);
    if (lineSingular === targetSingular && targetSingular.length >= 2) {
      return true;
    }

    // 3. Regular inflection stem match on whole tokens (excluded for protected tech roots like "react" vs "reactive")
    if (
      !isProtectedTech &&
      !PROTECTED_EXACT_TECH_ROOTS.has(lineTok) &&
      !PROTECTED_EXACT_TECH_ROOTS.has(lineSingular)
    ) {
      const lineStem = stemSimple(lineTok);
      if (targetStem.length >= 4 && lineStem.length >= 4 && lineStem === targetStem) {
        return true;
      }
    }
  }

  return false;
}

const NON_SUBJECT_VERBS_AND_MODIFIERS = new Set(
  [
    // Action verbs & participles
    'migrated', 'migrate', 'eliminating', 'eliminate', 'engineered', 'engineer',
    'reducing', 'reduce', 'reduced', 'built', 'build', 'serving', 'serve',
    'processed', 'process', 'processing', 'created', 'create', 'covering', 'cover',
    'developed', 'develop', 'collaborated', 'collaborate', 'wrote', 'write',
    'implemented', 'implement', 'designed', 'design', 'achieved', 'achieve',
    'achieving', 'increasing', 'increase', 'increased', 'improving', 'improve',
    'improved', 'cutting', 'cut', 'resulting', 'leading', 'led', 'driving',
    'boosting', 'automated', 'automating', 'configured', 'integrated', 'integrating',
    'verified', 'verifying', 'deployed', 'deploying', 'analyzed', 'analyzing',
    'simulated', 'simulating', 'synthesized', 'synthesizing', 'calibrated',
    'calibrating', 'measured', 'measuring', 'tested', 'testing', 'validated',
    'validating', 'queried', 'querying', 'aggregated', 'aggregating', 'cleaned',
    'cleaning', 'modeled', 'modeling', 'forecasted', 'forecasting', 'visualized',
    'visualizing', 'interfaced', 'interfacing', 'programmed', 'programming',
    'benchmarked', 'benchmarking', 'optimized', 'optimizing', 'sampled', 'sampling',
    'ran', 'run', 'running', 'worked', 'working', 'solved', 'solving', 'applied',
    // Generic adjectives, quantifiers, and prepositional modifiers
    'legacy', 'recurring', 'automated', 'average', 'modular', 'real', 'time',
    'full', 'stack', 'departmental', 'plain', 'typed', 'every', 'across',
    'during', 'between', 'total', 'overall', 'daily', 'weekly', 'monthly',
    'annual', 'various', 'multiple', 'distinct', 'active', 'internal', 'external',
    'local', 'remote', 'hybrid', 'modern', 'custom', 'core', 'key', 'main',
    'high', 'low', 'fast', 'new', 'old', 'first', 'second', 'third', 'fourth',
  ].map(stemSimple)
);

/**
 * Domain-agnostic contextual subject detector:
 * Instead of relying on a static list of sample-CV nouns, any concrete non-stopword,
 * non-verb, non-generic-modifier token in a numeric mention's local sub-clause
 * acts as a contextual subject noun (e.g. "latency", "revenue", "components", "errors",
 * "residents", "blocks", "channels", "cohorts", "dashboards", "sensors", "packets").
 */
export function isContextualSubjectToken(stemmedToken: string): boolean {
  if (!stemmedToken || stemmedToken.length < 3) return false;
  if (/^\d+$/.test(stemmedToken)) return false;
  if (STOP_WORDS.has(stemmedToken)) return false;
  if (NON_SUBJECT_VERBS_AND_MODIFIERS.has(stemmedToken)) return false;
  return true;
}

export function extractNumericMentionsWithContext(text: string): NumericMention[] {
  if (!text || !text.trim()) return [];
  const mentions: NumericMention[] = [];

  // Match numbers with optional currency prefix, commas/decimals, and unit suffixes (including time/frequency/power/data units and hyphenated suffixes)
  const regex =
    /(?:(\$|₹|€|£|inr|usd)\s*)?\b(\d+(?:,\d{3})*(?:\.\d+)?)(%|\+|(?:-(?:person|people|members?|engineers?|analysts?|months?|weeks?|days?|years?|yrs?|hours?|hrs?|bit|channel|layer)|ms|us|µs|ns|s|sec|seconds|mins?|hours?|hrs?|days?|weeks?|months?|years?|yrs?|mhz|ghz|khz|hz|mw|kw|mv|ma|db|kb|mb|gb|tb|x|k|m|b)\b)?(?!\.\d)/gi;

  interface RawMatchInfo {
    fullMatch: string;
    currencyPrefix: string;
    rawNum: string;
    rawSuffix: string;
    matchIndex: number;
    matchEnd: number;
  }

  const rawMatches: RawMatchInfo[] = [];
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    const fullMatch = match[0].trim();
    const currencyPrefix = (match[1] || '').toLowerCase();
    const rawNum = match[2];
    const rawSuffix = (match[3] || '').toLowerCase();
    const matchIndex = match.index;

    const beforeSlice = text.slice(Math.max(0, matchIndex - 20), matchIndex).toLowerCase();
    const afterSlice = text
      .slice(matchIndex + fullMatch.length, Math.min(text.length, matchIndex + fullMatch.length + 28))
      .toLowerCase();

    // Ignore version numbers attached to technology names like "React 19", "ES6+", "HTML5", "CSS3", "Node 20", "Python 3"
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

    rawMatches.push({
      fullMatch,
      currencyPrefix,
      rawNum,
      rawSuffix,
      matchIndex,
      matchEnd: matchIndex + fullMatch.length,
    });
  }

  for (let idx = 0; idx < rawMatches.length; idx++) {
    const { fullMatch, currencyPrefix, rawNum, rawSuffix, matchIndex, matchEnd } = rawMatches[idx];
    const beforeSlice = text.slice(Math.max(0, matchIndex - 20), matchIndex).toLowerCase();
    const afterSlice = text
      .slice(matchEnd, Math.min(text.length, matchEnd + 28))
      .toLowerCase();

    let numericValue = rawNum.replace(/,/g, '');
    let displayToken = fullMatch;
    const cleanSuffix = rawSuffix.replace(/^-/, '');
    if (cleanSuffix === 'k' || /^\s*thousand\b/i.test(afterSlice)) {
      numericValue = String(Number(numericValue) * 1000);
      if (!cleanSuffix && /^\s*thousand\b/i.test(afterSlice)) {
        const wordMatch = afterSlice.match(/^\s*(thousand)\b/i);
        if (wordMatch) displayToken = `${fullMatch} ${wordMatch[1]}`;
      }
    } else if (cleanSuffix === 'm' || /^\s*million\b/i.test(afterSlice)) {
      numericValue = String(Number(numericValue) * 1000000);
      if (!cleanSuffix && /^\s*million\b/i.test(afterSlice)) {
        const wordMatch = afterSlice.match(/^\s*(million)\b/i);
        if (wordMatch) displayToken = `${fullMatch} ${wordMatch[1]}`;
      }
    } else if (cleanSuffix === 'b' || /^\s*billion\b/i.test(afterSlice)) {
      numericValue = String(Number(numericValue) * 1000000000);
      if (!cleanSuffix && /^\s*billion\b/i.test(afterSlice)) {
        const wordMatch = afterSlice.match(/^\s*(billion)\b/i);
        if (wordMatch) displayToken = `${fullMatch} ${wordMatch[1]}`;
      }
    }

    // Determine Unit Category and canonical unit scale suffix
    let unitCategory: NumericUnitCategory = 'COUNT_METRIC';
    let unitSuffix = '';

    if (rawSuffix === '%' || /^[\s-]*percent/i.test(afterSlice)) {
      unitCategory = 'PERCENTAGE';
      unitSuffix = '%';
    } else if (currencyPrefix || /^[\s-]*(?:usd|inr|dollars?|rupees?|crores?|lakhs?)\b/i.test(afterSlice)) {
      unitCategory = 'CURRENCY';
      if (currencyPrefix === '$' || currencyPrefix === 'usd' || /^[\s-]*(?:usd|dollars?)\b/i.test(afterSlice)) {
        unitSuffix = 'usd';
      } else if (currencyPrefix === '₹' || currencyPrefix === 'inr' || /^[\s-]*(?:inr|rupees?|crores?|lakhs?)\b/i.test(afterSlice)) {
        unitSuffix = 'inr';
      } else {
        unitSuffix = currencyPrefix || 'currency';
      }
    } else if (
      cleanSuffix === 'ms' ||
      cleanSuffix === 'us' ||
      cleanSuffix === 'µs' ||
      cleanSuffix === 'ns' ||
      cleanSuffix === 's' ||
      cleanSuffix === 'sec' ||
      cleanSuffix === 'seconds' ||
      /^[\s-]*(?:milliseconds?|microseconds?|nanoseconds?|seconds?)\b/i.test(afterSlice)
    ) {
      unitCategory = 'LATENCY_TIME';
      if (cleanSuffix === 'ms' || /^[\s-]*milliseconds?\b/i.test(afterSlice)) {
        unitSuffix = 'ms';
      } else if (cleanSuffix === 'us' || cleanSuffix === 'µs' || /^[\s-]*microseconds?\b/i.test(afterSlice)) {
        unitSuffix = 'us';
      } else if (cleanSuffix === 'ns' || /^[\s-]*nanoseconds?\b/i.test(afterSlice)) {
        unitSuffix = 'ns';
      } else {
        unitSuffix = 's';
      }
    } else if (/cgpa|gpa/i.test(beforeSlice) || /^[\s-]*(?:cgpa|gpa|\/\s*10)/i.test(afterSlice)) {
      unitCategory = 'CGPA_SCORE';
      unitSuffix = 'cgpa';
    } else if (/^(?:19|20)\d{2}$/.test(numericValue) && !rawSuffix) {
      unitCategory = 'YEAR_DATE';
      unitSuffix = 'year';
    } else if (
      ['days', 'day', 'weeks', 'week', 'months', 'month', 'years', 'year', 'yrs', 'yr', 'hrs', 'hours', 'hr', 'hour', 'mins', 'min'].includes(cleanSuffix) ||
      /^[\s-]*(?:days?|weeks?|months?|years?|yrs?|semesters?|hours?|hrs?|minutes?|mins?)\b/i.test(afterSlice)
    ) {
      unitCategory = 'DURATION';
      const durSource = cleanSuffix || (afterSlice.match(/^\s*-?\s*([a-z]+)/i)?.[1]?.toLowerCase() ?? '');
      if (durSource.startsWith('day')) unitSuffix = 'day';
      else if (durSource.startsWith('week')) unitSuffix = 'week';
      else if (durSource.startsWith('month')) unitSuffix = 'month';
      else if (durSource.startsWith('year') || durSource.startsWith('yr')) unitSuffix = 'year';
      else if (durSource.startsWith('hr') || durSource.startsWith('hour')) unitSuffix = 'hr';
      else if (durSource.startsWith('min')) unitSuffix = 'min';
      else unitSuffix = 'duration';
    } else if (
      ['person', 'people', 'member', 'members', 'engineer', 'engineers', 'analyst', 'analysts'].includes(cleanSuffix) ||
      /^[\s-]*(?:person|people|members?|engineers?\s+team|analysts?\s+team|team\s+members?|interns?\s+team|developers?\s+team)\b/i.test(afterSlice) ||
      /\bteam\s+of\s*$/i.test(beforeSlice.trim())
    ) {
      unitCategory = 'TEAM_SIZE';
      unitSuffix = 'team';
    } else if (/top\s*$/i.test(beforeSlice.trim()) || /^[\s-]*out\s+of\b/i.test(afterSlice)) {
      unitCategory = 'RANKING';
      unitSuffix = 'ranking';
    } else if (
      ['mhz', 'ghz', 'khz', 'hz', 'mw', 'kw', 'mv', 'ma', 'db', 'kb', 'mb', 'gb', 'tb'].includes(cleanSuffix)
    ) {
      unitCategory = 'COUNT_METRIC';
      unitSuffix = cleanSuffix;
    } else {
      unitSuffix = 'count';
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

    // Extract local window within the same sentence, isolating at sub-clause boundaries when multiple numbers appear in one sentence
    let clauseStart = Math.max(0, text.lastIndexOf('.', matchIndex) + 1, matchIndex - 65);
    const nextDot = text.indexOf('.', matchEnd);
    let clauseEnd = Math.min(
      text.length,
      nextDot === -1 ? text.length : nextDot,
      matchEnd + 65
    );

    const subClauseBoundaryRegex = /,|;|\||\(|\)|\b(?:with|while|and|reducing|eliminating|achieving|cutting|covering|serving)\b/gi;

    // If a previous numeric mention exists in the same sentence, advance clauseStart past the last sub-clause separator between them
    if (idx > 0 && rawMatches[idx - 1].matchEnd > clauseStart) {
      const prevEnd = rawMatches[idx - 1].matchEnd;
      const betweenPrev = text.slice(prevEnd, matchIndex);
      if (!/^\s*(?:to|->|→|out\s+of|-|–|—)\s*$/i.test(betweenPrev)) {
        let lastSepEnd = -1;
        let sepMatch: RegExpExecArray | null;
        subClauseBoundaryRegex.lastIndex = 0;
        while ((sepMatch = subClauseBoundaryRegex.exec(betweenPrev)) !== null) {
          lastSepEnd = prevEnd + sepMatch.index + sepMatch[0].length;
        }
        if (lastSepEnd !== -1) {
          clauseStart = Math.max(clauseStart, lastSepEnd);
        }
      }
    }

    // If a next numeric mention exists in the same sentence, cap clauseEnd at the first sub-clause separator between them
    if (idx + 1 < rawMatches.length && rawMatches[idx + 1].matchIndex < clauseEnd) {
      const nextStart = rawMatches[idx + 1].matchIndex;
      const betweenNext = text.slice(matchEnd, nextStart);
      if (!/^\s*(?:to|->|→|out\s+of|-|–|—)\s*$/i.test(betweenNext)) {
        subClauseBoundaryRegex.lastIndex = 0;
        const firstSep = subClauseBoundaryRegex.exec(betweenNext);
        if (firstSep) {
          clauseEnd = Math.min(clauseEnd, matchEnd + firstSep.index);
        }
      }
    }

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
      rawToken: displayToken,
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
 * Context-Aware Numeric Verification (Part 3.3 & Phase 4 Section 3).
 *
 * Ensures that every numeric claim in `generatedText` matches a numeric mention in `originalCvText`
 * across:
 * 1. Exact numeric value (`numericValue` — e.g. 650 != 6500, 650 != 650k / 650 thousand)
 * 2. Exact unit category AND canonical unit scale (`unitCategory` & `unitSuffix` — e.g. 420ms != 420%, 420ms != 420s / 420 seconds, 3 months != 3 years, 14 components != 14-person team)
 * 3. Directional before/after consistency (e.g. "from 420ms to 145ms" != "from 145ms to 420ms" or "145ms -> 420ms")
 * 4. Subject / domain context association within the bound supporting CV line.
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
        // 1. Numeric value must match exactly (650 != 6500, 650 != 650000)
        if (cvM.numericValue !== genM.numericValue) continue;

        // 2. Unit category and canonical unit scale must match (420ms != 420%, 420ms != 420s, 3 months != 3 years)
        if (cvM.unitCategory !== genM.unitCategory) continue;
        if (cvM.unitSuffix && genM.unitSuffix && cvM.unitSuffix !== genM.unitSuffix) continue;

        // 3. Before/After transition direction check (from 420ms to 145ms != from 145ms to 420ms)
        if (genM.isBeforeTransition && cvM.isAfterTransition) continue;
        if (genM.isAfterTransition && cvM.isBeforeTransition) continue;

        // 4. Subject / Context association check (domain-agnostic subject token matching)
        const sharedTokens = genM.contextTokens.filter((t) => cvM.contextTokens.includes(t));
        const genSubjectNouns = genM.contextTokens.filter(isContextualSubjectToken);
        const cvSubjectNouns = cvM.contextTokens.filter(isContextualSubjectToken);
        const sharedSubjectNouns = sharedTokens.filter(isContextualSubjectToken);

        if (sharedTokens.length === 0) {
          continue;
        }

        if ((genSubjectNouns.length > 0 || cvSubjectNouns.length > 0) && sharedSubjectNouns.length === 0) {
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
  'jwt', 'oauth', 'oauth2', 'saml', 'rbac', 'postman', 'git', 'figma', 'jira', 'faiss',
  // Hardware / ECE / Embedded Systems & Signal Processing
  'verilog', 'systemverilog', 'vhdl', 'fpga', 'vivado', 'quartus', 'stm32', 'esp32', 'arduino', 'arm cortex',
  'rtos', 'freertos', 'uart', 'i2c', 'spi', 'can bus', 'modbus', 'matlab', 'simulink', 'kicad', 'altium', 'ltspice', 'oscilloscope',
  // Data Analytics / Business Intelligence & Data Engineering
  'tableau', 'power bi', 'powerbi', 'looker', 'snowflake', 'bigquery', 'redshift', 'databricks', 'airflow', 'dbt',
  'spark', 'pyspark', 'excel', 'matplotlib', 'seaborn', 'plotly', 'scipy', 'statsmodels',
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

interface OffsetToken {
  raw: string;
  norm: string;
  start: number;
  end: number;
}

function tokenizeWithOffsets(text: string): OffsetToken[] {
  const tokens: OffsetToken[] = [];
  if (!text) return tokens;
  const regex = /(\d+(?:,\d{3})*(?:\.\d+)?[%+]?|[A-Za-z0-9]+(?:[.%+#/-][A-Za-z0-9]+)*[+%+#]?)/g;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(text)) !== null) {
    const raw = m[0];
    const norm = raw
      .toLowerCase()
      .replace(/[\u2013\u2014\u2212]/g, '-')
      .replace(/,/g, '');
    tokens.push({
      raw,
      norm,
      start: m.index,
      end: m.index + raw.length,
    });
  }
  return tokens;
}

function sliceOriginalSpan(cleanLine: string, start: number, end: number, queryText: string): string {
  let finalEnd = end;
  if (queryText.trim().endsWith('.') && cleanLine[finalEnd] === '.') {
    finalEnd += 1;
  }
  return cleanLine.slice(start, finalEnd);
}

/**
 * Extracts an exact contiguous substring from a supporting CV line when a valid contiguous span exists.
 *
 * Phase 4 Provenance Contract:
 * 1. NEVER uses a token-overlap fallback to return an unrelated or paraphrased whole line.
 * 2. Returns an actual substring of the original supporting CV line (`rec.cleanLine.slice(...)`)
 *    preserving original capitalization and punctuation ONLY when a valid contiguous span exists.
 * 3. Returns `""` (empty string) when no exact contiguous span can be established.
 */
export function findExactSourceSpan(clause: string, supportingLines: CVLineRecord[]): string {
  if (!clause || !clause.trim() || supportingLines.length === 0) return '';

  const clauseTokens = tokenizeWithOffsets(clause);
  if (clauseTokens.length < 2) return '';

  const LEADING_CONNECTORS = new Set(['and', 'while', 'by', 'with']);
  const trimmedClauseTokens =
    clauseTokens.length > 2 && LEADING_CONNECTORS.has(clauseTokens[0].norm)
      ? clauseTokens.slice(1)
      : clauseTokens;

  // 1. Check if the full clause (or clause without a leading conjunction) matches a contiguous token sequence in any supporting CV line
  for (const candidateTokens of [clauseTokens, trimmedClauseTokens]) {
    const len = candidateTokens.length;
    if (len < 2) continue;

    for (const rec of supportingLines) {
      const recTokens = tokenizeWithOffsets(rec.cleanLine);
      if (recTokens.length < len) continue;

      for (let i = 0; i <= recTokens.length - len; i++) {
        let allMatch = true;
        for (let k = 0; k < len; k++) {
          if (recTokens[i + k].norm !== candidateTokens[k].norm) {
            allMatch = false;
            break;
          }
        }
        if (allMatch) {
          const spanStart = recTokens[i].start;
          const spanEnd = recTokens[i + len - 1].end;
          if (spanEnd - spanStart >= 10) {
            return sliceOriginalSpan(rec.cleanLine, spanStart, spanEnd, clause);
          }
        }
      }
    }
  }

  // 2. Check for a substantive verbatim contiguous sub-span (e.g., when a clause has a modified prefix verb)
  let bestSpan = '';
  let bestTokenLen = 0;

  for (const rec of supportingLines) {
    const recTokens = tokenizeWithOffsets(rec.cleanLine);
    for (let i = 0; i < recTokens.length; i++) {
      for (let j = 0; j < clauseTokens.length; j++) {
        let k = 0;
        while (
          i + k < recTokens.length &&
          j + k < clauseTokens.length &&
          recTokens[i + k].norm === clauseTokens[j + k].norm
        ) {
          k += 1;
        }
        if (k > bestTokenLen) {
          const coverageRatio = k / clauseTokens.length;
          const nonStopCount = recTokens
            .slice(i, i + k)
            .filter((t) => t.norm.length >= 3 && !STOP_WORDS.has(t.norm)).length;
          const spanStart = recTokens[i].start;
          const spanEnd = recTokens[i + k - 1].end;
          const charLen = spanEnd - spanStart;

          if (
            nonStopCount >= 2 &&
            charLen >= 20 &&
            ((k >= 5 && coverageRatio >= 0.75) || (k >= 8 && coverageRatio >= 0.5))
          ) {
            bestTokenLen = k;
            bestSpan = sliceOriginalSpan(rec.cleanLine, spanStart, spanEnd, clause);
          }
        }
      }
    }
  }

  return bestSpan;
}

/**
 * Splits a resume bullet into atomic factual claim clauses and verifies each clause
 * independently against its bound supporting CV line(s) using the Phase 4 strict provenance model.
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
      const rec =
        (check.lineId ? cvRecords.find((r) => r.lineId === check.lineId) : undefined) ||
        cvRecords.find((r) => r.cleanLine === check.exactCvLine);
      if (rec) {
        validSupportingLines.push(rec);
      }
    } else if (rawClaimedLine && rawClaimedLine.trim()) {
      unsupportedClaimsFound.push(`Unverified CV quote rejected: "${rawClaimedLine.trim()}"`);
    }
  }

  const uniqueValidLines = Array.from(new Map(validSupportingLines.map((r) => [r.lineId, r])).values());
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
          exactSourceSpan: findExactSourceSpan(bulletText, uniqueValidLines),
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

  // Step 2: Decompose the bullet into atomic factual clauses
  const rawClauses = bulletText
    .split(
      /,\s+(?=(?:reducing|eliminating|achieving|increasing|improving|cutting|serving|processing|covering|resulting|leading|driving|boosting|with|using|by|across|while|and\s+(?=[a-z0-9.%+#-]+\s+[a-z0-9.%+#-]+))\b)|;\s+|\s+and\s+(?=(?:engineered|built|developed|created|migrated|wrote|collaborated|processed|implemented|designed|achieved|reduced|reducing|cut|cutting|eliminated|eliminating|automated|configured|integrated|verified|deployed)\b)/i
    )
    .map((c) => c.trim())
    .filter((c) => c.length > 0);

  const mergedClauses: string[] = [];
  for (const part of rawClauses) {
    if (mergedClauses.length > 0 && mergedClauses[mergedClauses.length - 1].split(/\s+/).length < 3) {
      mergedClauses[mergedClauses.length - 1] = `${mergedClauses[mergedClauses.length - 1]} and ${part}`;
    } else {
      mergedClauses.push(part);
    }
  }

  const clauses = mergedClauses.length > 0 ? mergedClauses : [bulletText.trim()];

  const ALLOWED_STYLISTIC_VERBS_AND_CONNECTORS = new Set([
    'engineered', 'built', 'developed', 'created', 'migrated', 'wrote', 'collaborated',
    'processed', 'implemented', 'designed', 'achieved', 'reduced', 'reducing', 'cut',
    'cutting', 'eliminated', 'eliminating', 'automated', 'automating', 'maintained',
    'configured', 'integrated', 'integrating', 'verified', 'verifying', 'delivering',
    'delivered', 'supporting', 'supported', 'analyzed', 'analyzing', 'simulated',
    'simulating', 'synthesized', 'synthesizing', 'calibrated', 'calibrating', 'measured',
    'measuring', 'tested', 'testing', 'validated', 'validating', 'queried', 'querying',
    'aggregated', 'aggregating', 'cleaned', 'cleaning', 'modeled', 'modeling',
    'forecasted', 'forecasting', 'visualized', 'visualizing', 'interfaced', 'interfacing',
    'programmed', 'programming', 'benchmarked', 'benchmarking', 'optimized', 'optimizing',
    'sampled', 'sampling', 'deployed', 'deploying', 'during', 'internship', 'project',
    'system', 'application', 'platform', 'tool', 'service', 'workflow', 'workflows',
    'pipeline', 'pipelines', 'feature', 'features', 'code', 'team', 'using', 'with',
    'across', 'through', 'for', 'and', 'the', 'from', 'into', 'over', 'that', 'which',
    'while', 'app', 'web', 'api', 'ran', 'run', 'use',
  ]);

  const lineSupportsTech = (rec: CVLineRecord, tech: string): boolean => {
    const escaped = tech.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`(?<![a-z0-9+#])${escaped}(?![a-z0-9+#])`, 'i');
    return regex.test(` ${rec.normalizedLine} `);
  };

  interface ClauseEvaluation {
    clause: string;
    idx: number;
    extractedFactualTerms: string[];
    clauseTechs: string[];
    clauseMentions: NumericMention[];
    clauseNumericMentions: StructuredClaimVerificationResult['numericMentions'];
    category: ClaimCategory;
    boundRecords: CVLineRecord[];
    hasSubstantiveCoreSupport: boolean;
    clauseUnsupported: string[];
    isVerified: boolean;
  }

  const clauseEvaluations: ClauseEvaluation[] = [];

  for (let idx = 0; idx < clauses.length; idx++) {
    const clause = clauses[idx];
    const normClause = ` ${normalizeForEvidenceCheck(clause)} `;

    // Extract concrete factual terms for this clause
    const clauseTokens = normalizeForEvidenceCheck(clause)
      .split(' ')
      .map((t) => t.replace(/^[.-]+|[.-]+$/g, ''))
      .filter((t) => t.length >= 3 && !STOP_WORDS.has(t) && !/^\d/.test(t));

    const extractedFactualTerms: string[] = [];
    for (const tok of clauseTokens) {
      if (ALLOWED_STYLISTIC_VERBS_AND_CONNECTORS.has(tok)) continue;
      const stem = stemSimple(tok);
      if (ALLOWED_STYLISTIC_VERBS_AND_CONNECTORS.has(stem)) continue;
      if (!extractedFactualTerms.includes(tok)) {
        extractedFactualTerms.push(tok);
      }
    }

    // Extract technologies mentioned in this clause
    const clauseTechs: string[] = [];
    for (const tech of KNOWN_TECH_AND_DOMAIN_TERMS) {
      if (tech.length < 2) continue;
      const escaped = tech.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(`(?<![a-z0-9])${escaped}(?![a-z0-9])`, 'i');
      if (regex.test(normClause)) {
        clauseTechs.push(tech);
      }
    }

    const clauseMentions = extractNumericMentionsWithContext(clause);
    const clauseNumericMentions = clauseMentions.map((m) => ({
      rawToken: m.rawToken,
      numericValue: m.numericValue,
      unitCategory: m.unitCategory,
      unitSuffix: m.unitSuffix,
      contextualSubjects: m.contextTokens.filter(isContextualSubjectToken),
    }));

    const clauseUnsupportedTerms = findUnsupportedTermsInText(clause, originalCvText);

    // Step 3a: Bind this atomic claim clause strictly to the cited nonSkillLines that support it
    // 1. Check if a single cited line in nonSkillLines independently supports 100% of this clause
    const singleLineCandidates = nonSkillLines.filter((rec) => {
      const allTermsOk = extractedFactualTerms.every((tok) => lineSupportsFactualToken(rec, tok));
      const allTechsOk = clauseTechs.every((tech) => lineSupportsTech(rec, tech));
      const allNumsOk = findUnverifiedNumbersInText(clause, rec.cleanLine).length === 0;
      const hasGroundedContent =
        extractedFactualTerms.length > 0 || clauseTechs.length > 0 || clauseMentions.length > 0;
      return hasGroundedContent && allTermsOk && allTechsOk && allNumsOk;
    });

    let candidateRecords: CVLineRecord[] = [];

    if (singleLineCandidates.length > 0) {
      // Pick the single cited line with an exact contiguous source span if available, else the first matching single line
      const withExactSpan = singleLineCandidates.find((r) => findExactSourceSpan(clause, [r]) !== '');
      candidateRecords = [withExactSpan || singleLineCandidates[0]];
    } else {
      // 2. Group cited lines by entityGroup (never mix lines from different projects/employers into one claim)
      // and greedily select only lines that contribute substantive unique factual terms or verified metrics.
      const candidateEntityGroups = Array.from(new Set(nonSkillLines.map((r) => r.entityGroup)));
      let bestGroupRecords: CVLineRecord[] = [];
      let bestGroupScore = -1;

      for (const group of candidateEntityGroups) {
        const groupLines = nonSkillLines.filter((r) => r.entityGroup === group);
        const selected: CVLineRecord[] = [];
        const coveredTerms = new Set<string>();
        const coveredTechs = new Set<string>();
        const coveredNums = new Set<string>();

        while (selected.length < groupLines.length) {
          let bestRec: CVLineRecord | null = null;
          let bestGain = 0;
          let bestNewTerms: string[] = [];
          let bestNewTechs: string[] = [];
          let bestNewNums: string[] = [];

          for (const rec of groupLines) {
            if (selected.includes(rec)) continue;
            const newTerms = extractedFactualTerms.filter(
              (tok) => !coveredTerms.has(tok) && lineSupportsFactualToken(rec, tok)
            );
            const newTechs = clauseTechs.filter(
              (tech) => !coveredTechs.has(tech) && lineSupportsTech(rec, tech)
            );
            const newNums = clauseMentions
              .filter(
                (m) =>
                  !coveredNums.has(m.rawToken) &&
                  findUnverifiedNumbersInText(m.surroundingSnippet, rec.cleanLine).length === 0
              )
              .map((m) => m.rawToken);

            const hasExactSpan = findExactSourceSpan(clause, [rec]) !== '';
            const substantiveContribution =
              hasExactSpan ||
              newNums.length >= 1 ||
              newTerms.length >= 2 ||
              (newTechs.length >= 1 && newTerms.length >= 1) ||
              (extractedFactualTerms.length === 1 && newTerms.length === 1);

            if (!substantiveContribution) continue;

            const gain = newTerms.length * 2 + newTechs.length * 2 + newNums.length * 3 + (hasExactSpan ? 4 : 0);
            if (gain > bestGain) {
              bestGain = gain;
              bestRec = rec;
              bestNewTerms = newTerms;
              bestNewTechs = newTechs;
              bestNewNums = newNums;
            }
          }

          if (!bestRec || bestGain === 0) break;
          selected.push(bestRec);
          bestNewTerms.forEach((t) => coveredTerms.add(t));
          bestNewTechs.forEach((t) => coveredTechs.add(t));
          bestNewNums.forEach((n) => coveredNums.add(n));
        }

        const totalScore = coveredTerms.size * 2 + coveredTechs.size * 2 + coveredNums.size * 3;
        if (totalScore > bestGroupScore && selected.length > 0) {
          bestGroupScore = totalScore;
          bestGroupRecords = selected;
        }
      }

      candidateRecords = bestGroupRecords;
    }

    // Evaluate clause strictly against candidateRecords (ONLY the bound cited supporting lines)
    const boundCorpus = candidateRecords.map((r) => r.cleanLine).join('\n');
    const ungroundedTokens = extractedFactualTerms.filter(
      (tok) => !candidateRecords.some((rec) => lineSupportsFactualToken(rec, tok))
    );
    const ungroundedTechs = clauseTechs.filter(
      (tech) => !candidateRecords.some((rec) => lineSupportsTech(rec, tech))
    );
    const clauseUnverifiedNums =
      candidateRecords.length > 0
        ? findUnverifiedNumbersInText(clause, boundCorpus)
        : clauseMentions.map((m) => m.rawToken);

    const clauseUnsupported: string[] = [];

    // Classify ungrounded technologies (skills-list-only promotion vs cross-entity tech splice vs absent)
    for (const tech of ungroundedTechs) {
      const skillTier = classifySkillEvidenceTier(tech, originalCvText);
      if (skillTier.tier === 'SKILLS_LIST_ONLY') {
        clauseUnsupported.push(
          `Skills-list-only restriction: "${tech}" appears only in the CV skills list and is not supported by the cited project/employment evidence`
        );
      } else if (skillTier.tier !== 'ABSENT') {
        clauseUnsupported.push(
          `Cross-entity fact splice: "${tech}" belongs to a different CV project/experience entry than the cited evidence`
        );
      }
    }

    // Classify unverified numeric mentions (cross-entity/cross-section metric borrowing vs unit/scale/subject/direction mismatch)
    const activeEntityGroup = candidateRecords[0]?.entityGroup || nonSkillLines[0].entityGroup;
    for (const rawNum of clauseUnverifiedNums) {
      const mentionObj = clauseMentions.find((m) => m.rawToken === rawNum);
      if (mentionObj) {
        const otherEntityMatch = cvRecords.find(
          (r) =>
            r.entityGroup !== activeEntityGroup &&
            extractNumericMentionsWithContext(r.cleanLine).some((om) => om.numericValue === mentionObj.numericValue)
        );
        if (otherEntityMatch) {
          clauseUnsupported.push(
            `Cross-entity metric splice: metric "${rawNum}" belongs to a different CV section/project (${otherEntityMatch.entityGroup}) than the cited evidence`
          );
        }
      }
      clauseUnsupported.push(`Unverified metric "${rawNum}"`);
    }

    for (const termErr of clauseUnsupportedTerms) {
      if (!clauseUnsupported.includes(termErr)) {
        clauseUnsupported.push(termErr);
      }
    }

    for (const tok of ungroundedTokens) {
      const otherEntityLineWithTok = cvRecords.find(
        (r) =>
          r.section !== 'SKILLS' &&
          r.section !== 'GENERAL' &&
          r.entityGroup !== activeEntityGroup &&
          lineSupportsFactualToken(r, tok)
      );
      if (otherEntityLineWithTok) {
        clauseUnsupported.push(
          `Cross-entity fact splice: "${tok}" belongs to a different CV entity (${otherEntityLineWithTok.entityGroup}) than the cited evidence`
        );
      } else {
        clauseUnsupported.push(`Unsupported or cross-entity factual term "${tok}" not in cited CV evidence`);
      }
    }

    const matchedTermsCount = extractedFactualTerms.length - ungroundedTokens.length;
    const isVerified = clauseUnsupported.length === 0 && candidateRecords.length > 0;

    // A non-verified clause retains bound records ONLY if those records genuinely substantiate the core of the clause
    // (e.g., an authentic CV clause with an injected adjective/title), never when the clause is unrelated or uses a stale line.
    const exactSpanOnCandidate = findExactSourceSpan(clause, candidateRecords);
    const hasSubstantiveCoreSupport =
      isVerified ||
      (candidateRecords.length > 0 &&
        (exactSpanOnCandidate !== '' ||
          (matchedTermsCount >= 3 &&
            matchedTermsCount / Math.max(1, extractedFactualTerms.length) >= 0.5 &&
            clauseUnverifiedNums.length === 0)));

    const boundRecords = hasSubstantiveCoreSupport ? candidateRecords : [];

    let category: ClaimCategory = 'ACTION';
    if (/\bfrom\s+\d+.*\bto\s+\d+|->|→/i.test(clause)) category = 'BEFORE_AFTER_METRIC';
    else if (/\d/.test(clause)) category = 'NUMERIC_RESULT';
    else if (KNOWN_TECH_AND_DOMAIN_TERMS.some((t) => t.length >= 2 && clause.toLowerCase().includes(t)))
      category = 'TECHNOLOGY';

    clauseEvaluations.push({
      clause,
      idx,
      extractedFactualTerms,
      clauseTechs,
      clauseMentions,
      clauseNumericMentions,
      category,
      boundRecords,
      hasSubstantiveCoreSupport,
      clauseUnsupported,
      isVerified,
    });
  }

  // Step 4: Enforce entity-group isolation across clauses of the same bullet.
  // If different clauses of the same bullet bind to different CV entities (e.g., Clause 1 binds to Project A and Clause 2 binds to Project B),
  // flag the cross-entity splice and invalidate any clause outside the primary bound entity group.
  const usedEntityGroups = Array.from(
    new Set(
      clauseEvaluations
        .flatMap((ce) => ce.boundRecords.map((r) => r.entityGroup))
        .filter((g) => Boolean(g))
    )
  );

  const primaryEntityGroup = usedEntityGroups[0] || nonSkillLines[0].entityGroup;

  if (usedEntityGroups.length > 1) {
    const spliceMsg = `Cross-section/cross-entity claim splice detected: cited lines belong to distinct CV entities (${usedEntityGroups.join(' + ')})`;
    unsupportedClaimsFound.push(spliceMsg);

    for (const ce of clauseEvaluations) {
      if (ce.boundRecords.some((r) => r.entityGroup !== primaryEntityGroup)) {
        ce.isVerified = false;
        ce.hasSubstantiveCoreSupport = false;
        ce.boundRecords = [];
        if (!ce.clauseUnsupported.includes(spliceMsg)) {
          ce.clauseUnsupported.push(spliceMsg);
        }
      }
    }
  }

  // Step 5: Assemble StructuredClaimVerificationResult with strictly consistent provenance fields
  const claimBreakdown: StructuredClaimVerificationResult[] = [];
  const allBoundRecordsInOrder: CVLineRecord[] = [];

  for (const ce of clauseEvaluations) {
    for (const rec of ce.boundRecords) {
      if (!allBoundRecordsInOrder.some((r) => r.lineId === rec.lineId)) {
        allBoundRecordsInOrder.push(rec);
      }
    }

    const sourceCvLineIds = ce.boundRecords.map((r) => r.lineId);
    const exactSupportingCvLines = ce.boundRecords.map((r) => r.cleanLine);
    const exactSupportingCvLine = exactSupportingCvLines[0] || '';
    const exactSourceSpan = ce.boundRecords.length > 0 ? findExactSourceSpan(ce.clause, ce.boundRecords) : '';
    const clauseEntityGroup = ce.boundRecords[0]?.entityGroup || (ce.isVerified ? primaryEntityGroup : 'UNBOUND');

    if (ce.isVerified) {
      const exactLineQuoteMatch =
        ce.boundRecords.length === 1 &&
        normalizeForEvidenceCheck(ce.boundRecords[0].cleanLine) === normalizeForEvidenceCheck(ce.clause);

      claimBreakdown.push({
        claimId: `claim_${ce.idx + 1}`,
        originalGeneratedText: bulletText,
        atomicClaimText: ce.clause,
        claimText: ce.clause,
        sourceCvLineIds,
        entityGroup: clauseEntityGroup,
        extractedFactualTerms: ce.extractedFactualTerms,
        numericMentions: ce.clauseNumericMentions,
        category: ce.category,
        verificationStatus: 'VERIFIED',
        exactSupportingCvLine,
        exactSupportingCvLines,
        exactSourceSpan,
        unsupportedPortions: [],
        verificationReason:
          'Atomic claim clause verified against its bound supporting CV line(s), entity group, and numeric context.',
        finalAcceptedText: ce.clause,
        verificationMethod: exactLineQuoteMatch
          ? 'EXACT_CV_LINE_QUOTE'
          : 'CLAIM_DECOMPOSITION_AND_NUMERIC_CONTEXT',
      });
    } else {
      for (const u of ce.clauseUnsupported) {
        if (!unsupportedClaimsFound.includes(u)) {
          unsupportedClaimsFound.push(u);
        }
      }
      const rejectionReason = `Clause contained unsupported additions (${ce.clauseUnsupported.join(', ')}) not present in the bound CV evidence (${primaryEntityGroup}).`;
      const hasBoundReplacement = ce.boundRecords.length > 0;

      claimBreakdown.push({
        claimId: `claim_${ce.idx + 1}`,
        originalGeneratedText: bulletText,
        atomicClaimText: ce.clause,
        claimText: ce.clause,
        sourceCvLineIds,
        entityGroup: clauseEntityGroup,
        extractedFactualTerms: ce.extractedFactualTerms,
        numericMentions: ce.clauseNumericMentions,
        category: ce.category,
        verificationStatus: hasBoundReplacement ? 'REWRITTEN' : 'REMOVED',
        exactSupportingCvLine,
        exactSupportingCvLines,
        exactSourceSpan,
        unsupportedPortions: ce.clauseUnsupported,
        verificationReason: rejectionReason,
        reasonForRejection: rejectionReason,
        finalAcceptedText: hasBoundReplacement ? exactSupportingCvLine : '',
        verificationMethod: 'CLAIM_DECOMPOSITION_AND_NUMERIC_CONTEXT',
      });
    }
  }

  const dedupedUnsupported = Array.from(new Set(unsupportedClaimsFound));

  if (dedupedUnsupported.length === 0 && claimBreakdown.every((c) => c.verificationStatus === 'VERIFIED')) {
    const verifiedLines = allBoundRecordsInOrder.map((r) => r.cleanLine);
    const normCombinedBound = normalizeForEvidenceCheck(verifiedLines.join(' '));
    return {
      allVerified: true,
      verifiedSupportingCvLines: verifiedLines,
      claimBreakdown,
      unsupportedClaimsFound: [],
      reconstructedTruthfulBullet: bulletText.trim(),
      status: 'VERIFIED',
      verificationNote: `All ${claimBreakdown.length} atomic factual claim clause(s) and numeric contexts independently verified against bound CV lines (${primaryEntityGroup}).`,
      verificationMethod:
        normCombinedBound === normalizeForEvidenceCheck(bulletText)
          ? 'EXACT_CV_LINE_QUOTE'
          : 'CLAIM_DECOMPOSITION_AND_NUMERIC_CONTEXT',
    };
  }

  // Reconstruct strictly from the bound supporting CV lines of verified/grounded clauses
  // (falling back to the first cited line of the primary entity only if zero clauses had bound records)
  const fallbackSafeLines = nonSkillLines.filter((r) => r.entityGroup === primaryEntityGroup);
  const safeReconstructionRecords =
    allBoundRecordsInOrder.length > 0
      ? allBoundRecordsInOrder
      : fallbackSafeLines.length > 0
      ? [fallbackSafeLines[0]]
      : [nonSkillLines[0]];

  const reconstructed = safeReconstructionRecords.map((r) => r.cleanLine).join(' ');

  return {
    allVerified: false,
    verifiedSupportingCvLines: safeReconstructionRecords.map((r) => r.cleanLine),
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
    if (lineSupportsFactualToken(normAllowedJob, tok)) continue;
    if (!lineSupportsFactualToken(normFullCv, tok)) {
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
    'third-year', '3rd-year', 'computer', 'science', 'engineering', 'electronics',
    'communication', 'electrical', 'embedded', 'data', 'analytics', 'business',
    'intelligence', 'information', 'technology', 'during', 'summer', 'winter',
    'migrated', 'eliminating', 'configured', 'built', 'engineered', 'developed',
    'processed', 'created', 'reduced', 'reducing', 'cut', 'cutting', 'designed',
    'simulated', 'synthesized', 'calibrated', 'measured', 'tested', 'validated',
    'analyzed', 'queried', 'aggregated', 'cleaned', 'modeled', 'forecasted',
    'visualized', 'interfaced', 'programmed', 'benchmarked', 'optimized', 'projects',
    'project', 'experience', 'hands', 'bring', 'excited', 'apply', 'would', 'love',
    'connect', 'thank', 'you', 'time', 'reviewing', 'consideration', 'sincerely',
    'regards', 'best', 'additionally', 'where', 'with', 'across', 'our', 'for', 'and',
    'the', 'that', 'from', 'app', 'web', 'api', 'ran', 'run', 'focusing', 'focused',
    'direct', 'technical', 'architecture', 'measured', 'outcomes', 'hello', 'warm',
    'enthusiastic', 'contribute', 'contributing', 'happy', 'discuss', 'share',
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
      if (lineSupportsFactualToken(normAllowedJob, tok)) continue;
      if (!lineSupportsFactualToken(normFullCv, tok)) {
        unsupportedInSentence.push(`Unsupported factual term "${tok}" not present in CV`);
      }
    }

    // 5. Map sentence to exact supporting CV line(s) (requiring substantive factual overlap, not bare skills-list lines)
    const matchedCvRecordsForSentence: CVLineRecord[] = [];
    for (const rec of cvRecords) {
      if (rec.section === 'SKILLS') continue;
      const recTokens = rec.normalizedLine
        .split(' ')
        .map((t) => t.replace(/^[.-]+|[.-]+$/g, ''))
        .filter((t) => t.length > 3 && !STOP_WORDS.has(t));
      const overlap = recTokens.filter((t) => lineSupportsFactualToken(normSentence, t));
      if (overlap.length >= 2) {
        matchedCvRecordsForSentence.push(rec);
      }
    }

    // 5b. Prevent cross-project or cross-employer fact/metric splicing within a single communication sentence
    const expProjRecords = cvRecords.filter((r) => r.section === 'PROJECTS' || r.section === 'EXPERIENCE');
    const allExpProjGroups = Array.from(new Set(expProjRecords.map((r) => r.entityGroup)));

    // Generic role/company/date words to ignore when extracting the distinctive entity name from a project/employer header line
    const GENERIC_ROLE_AND_ORG_WORDS = new Set([
      'software', 'engineering', 'engineer', 'virtual', 'summer', 'winter', 'intern',
      'internship', 'developer', 'student', 'research', 'assistant', 'analyst',
      'associate', 'trainee', 'fellow', 'full', 'stack', 'frontend', 'backend',
      'embedded', 'hardware', 'firmware', 'electronics', 'electrical', 'data',
      'analytics', 'business', 'intelligence', 'system', 'systems', 'platform',
      'application', 'project', 'labs', 'technologies', 'solutions', 'pvt', 'ltd',
      'inc', 'corp', 'llc', 'india', 'remote', 'hybrid', 'bengaluru', 'pune',
      'chennai', 'mumbai', 'hyderabad', 'delhi', 'may', 'june', 'july', 'aug',
      'sep', 'oct', 'nov', 'dec', 'jan', 'feb', 'mar', 'apr', 'assisted',
    ]);

    // Identify which project/employer entities are explicitly named by their distinctive title token
    // using structural header parsing (extracting the project title before '—'/'–'/'-'/'(' or the employer segment around '|')
    const explicitlyNamedGroups = allExpProjGroups.filter((group) => {
      const groupLines = expProjRecords.filter((r) => r.entityGroup === group);
      const rawHeader = groupLines[0]?.cleanLine || '';
      const withoutLeadingNumber = rawHeader.replace(/^\d+[.)]\s*/, '').trim();
      let primaryEntitySegment = withoutLeadingNumber;
      if (withoutLeadingNumber.includes('|')) {
        // Experience header format: "Role Title | Organization Name (Dates) | Location"
        const pipeParts = withoutLeadingNumber.split('|').map((p) => p.trim());
        primaryEntitySegment = pipeParts[1] || pipeParts[0];
      } else {
        // Project header format: "ProjectName — Subtitle (Tech)"
        primaryEntitySegment = withoutLeadingNumber.split(/\s*[—–-]\s*|\s*\(/)[0] || withoutLeadingNumber;
      }
      primaryEntitySegment = primaryEntitySegment.split('(')[0].trim();

      const distinctiveTokens = normalizeForEvidenceCheck(primaryEntitySegment)
        .split(' ')
        .map((t) => t.replace(/[^a-z0-9]/g, ''))
        .filter(
          (t) =>
            t.length >= 4 &&
            !STOP_WORDS.has(t) &&
            !/^\d+$/.test(t) &&
            !GENERIC_ROLE_AND_ORG_WORDS.has(t) &&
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
