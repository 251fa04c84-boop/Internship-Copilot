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
 * Normalizes whitespace and punctuation for deterministic verbatim substring verification
 * against the original CV text (inspired by google-gemini/cookbook Citation_Faithfulness_Check).
 */
export function normalizeForEvidenceCheck(text: string): string {
  return (text || '')
    .toLowerCase()
    .replace(/[\r\n]+/g, ' ')
    .replace(/[^\w\s.%+-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Deterministic 0-token verbatim gate: checks if a claimed CV evidence line or key span
 * actually exists in the original CV text, or finds the closest exact line from the CV.
 */
export function verifySupportingLineAgainstCV(
  claimedLine: string,
  originalCvText: string
): { matched: boolean; exactCvLine: string } {
  const rawLines = (originalCvText || '')
    .split(/\r?\n/)
    .map((l) => l.trim().replace(/^[-•*]\s+/, '').trim())
    .filter((l) => l.length > 0);

  if (!claimedLine || !claimedLine.trim() || rawLines.length === 0) {
    return { matched: false, exactCvLine: '' };
  }

  const normalizedClaim = normalizeForEvidenceCheck(claimedLine);
  if (normalizedClaim.length < 4) {
    return { matched: false, exactCvLine: '' };
  }

  const normalizedFullCv = normalizeForEvidenceCheck(originalCvText);

  // 1. Direct line match
  for (const rawLine of rawLines) {
    const normLine = normalizeForEvidenceCheck(rawLine);
    if (normLine.includes(normalizedClaim) || normalizedClaim.includes(normLine)) {
      if (normLine.length >= 6) {
        return { matched: true, exactCvLine: rawLine };
      }
    }
  }

  // 2. Check if normalized claim is a contiguous substring of the normalized CV
  if (normalizedFullCv.includes(normalizedClaim)) {
    return { matched: true, exactCvLine: claimedLine.trim().replace(/^[-•*]\s+/, '').trim() };
  }

  // 3. Token overlap matching against individual CV lines (>= 72% significant tokens on a single line)
  const claimTokens = normalizedClaim.split(' ').filter((t) => t.length > 2);
  if (claimTokens.length >= 3) {
    let bestLine = '';
    let bestRatio = 0;

    for (const rawLine of rawLines) {
      const normLine = normalizeForEvidenceCheck(rawLine);
      const matchedTokens = claimTokens.filter((tok) => normLine.includes(tok));
      const ratio = matchedTokens.length / claimTokens.length;
      if (ratio > bestRatio) {
        bestRatio = ratio;
        bestLine = rawLine;
      }
    }

    if (bestRatio >= 0.72 && bestLine) {
      return { matched: true, exactCvLine: bestLine };
    }
  }

  return { matched: false, exactCvLine: '' };
}

/**
 * Extracts all numeric metrics (e.g., "650+", "94%", "145ms", "1,200+") from a generated string
 * and verifies that every concrete metric appears in the original CV text.
 */
export function findUnverifiedNumbersInText(generatedText: string, originalCvText: string): string[] {
  const numberRegex = /\b\d+(?:[.,]\d+)?(?:%|\+|(?:ms|x|k|M)\b)?/gi;
  const matches = generatedText.match(numberRegex) || [];
  const normalizedCv = (originalCvText || '').toLowerCase();

  const unverified: string[] = [];
  for (const numToken of matches) {
    const cleanNum = numToken.toLowerCase();
    const digitsOnly = cleanNum.replace(/[^\d.]/g, '');
    // Ignore trivial single digits 1-3 that might appear in standard phrasing unless accompanied by % or +
    if (digitsOnly.length === 1 && !cleanNum.includes('%') && !cleanNum.includes('+')) {
      continue;
    }
    if (!normalizedCv.includes(cleanNum) && !normalizedCv.includes(digitsOnly)) {
      unverified.push(numToken);
    }
  }
  return Array.from(new Set(unverified));
}
