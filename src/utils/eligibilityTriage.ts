/**
 * Conservative, deterministic internship eligibility triage.
 *
 * This module is decision support only. It never changes the fit score and
 * never treats missing CV evidence as a negative eligibility decision.
 */
export type EligibilityCriterionType = 'HARD_GATE' | 'PREFERRED' | 'UNKNOWN';
export type EligibilityAssessmentState =
  | 'CV_EVIDENCE_FOUND'
  | 'NOT_FOUND_IN_CV'
  | 'CANDIDATE_CONFIRMED'
  | 'CANDIDATE_DISPUTED'
  | 'NEEDS_CLARIFICATION';

export interface EligibilityCriterion {
  id: string;
  text: string;
  type: EligibilityCriterionType;
  state: EligibilityAssessmentState;
  sourceExcerpt: string;
  sourceStart: number;
  sourceEnd: number;
  sourceLine: number;
  cvEvidenceLine: string | null;
  rationale: string;
  nextAction: string;
}

export interface EligibilityTriage {
  criteria: EligibilityCriterion[];
  hardGateCount: number;
  preferredCount: number;
  unknownCount: number;
  evidenceFoundCount: number;
  notFoundCount: number;
  disclaimer: string;
}

const PREFERRED_LANGUAGE = /\b(preferred|preferably|ideally|nice[- ]to[- ]have|bonus|desirable|advantageous)\b/i;
const MANDATORY_LANGUAGE = /\b(must|required|mandatory|minimum|at least|shall|eligibility criteria|only candidates who)\b/i;
const RELEVANT_CRITERION = /\b(education|degree|bachelor|master|diploma|enrol(?:l)?ed|pursu(?:e|ing)|graduat(?:e|ion)|graduation year|expected graduation|semester|year of study|gpa|cgpa|grade point|academic standing|percentage|marks|internship|experience|available|availability|duration|months?|weeks?|onsite|on-site|relocat|location|based in|work authori[sz]ation|visa)\b/i;
const PROTECTED_OR_SENSITIVE = /\b(age|citizenship|nationality|race|ethnicity|gender|sex|religion|caste|disability)\b/i;
const WORK_AUTHORIZATION = /\b(work authori[sz]ation|visa|immigration status)\b/i;

function normalize(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9+#.]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function evidencePhrase(line: string): string {
  return normalize(line)
    .replace(/\b(the applicant|the candidate|applicants|candidates)\b/g, ' ')
    .replace(/\b(must|shall|required|mandatory|minimum|at least|preferred|preferably|ideally|nice to have|bonus|desirable|be|is|are|currently|necessary)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.]+$/g, '')
    .trim();
}

/** Match complete normalized tokens so "2 years" cannot match "12 years". */
function containsEvidencePhrase(candidateLine: string, phrase: string): boolean {
  // Ignore grammatical connector words so equivalent phrases such as
  // "2 years of experience" and "2 years experience" can match without
  // weakening exact numeric or substantive-token boundaries.
  const connectors = new Set(['a', 'an', 'and', 'in', 'of', 'the', 'with']);
  const tokens = (value: string) => normalize(value)
    .split(' ')
    .map((token) => token.replace(/^[.]+|[.]+$/g, ''))
    .filter((token) => Boolean(token) && !connectors.has(token));
  const candidateTokens = tokens(candidateLine);
  const phraseTokens = tokens(phrase);
  if (phraseTokens.length === 0 || phraseTokens.length > candidateTokens.length) return false;
  for (let start = 0; start <= candidateTokens.length - phraseTokens.length; start += 1) {
    if (phraseTokens.every((token, offset) => candidateTokens[start + offset] === token)) return true;
  }
  return false;
}

type SectionContext = 'REQUIRED' | 'PREFERRED' | 'NEUTRAL';

function updateSectionContext(line: string, current: SectionContext): SectionContext {
  const heading = line.trim().replace(/^[-*•#\s]+/, '').replace(/\s+/g, ' ').replace(/[:\s]+$/, '').toLowerCase();
  if (/^(required(?: skills)?(?:\s*(?:&|and)\s*qualifications?)?|requirements|qualifications|required qualifications|minimum qualifications|minimum requirements|basic qualifications)(?:\s*\([^)]*\))?$/.test(heading)) return 'REQUIRED';
  if (/^(preferred(?: skills| qualifications| experience)?|nice[- ]to[- ]have(?: skills| qualifications)?|bonus(?: points| skills| qualifications)?|good to have|additional skills|desirable skills)(?:\s*\([^)]*\))?$/.test(heading)) return 'PREFERRED';
  if (/^(responsibilities|key responsibilities|what you will do|what you will be doing|about the role|role overview|company overview|about us|benefits)(?:\s*\([^)]*\))?$/.test(heading)) return 'NEUTRAL';
  return current;
}

function classify(line: string, section: SectionContext): EligibilityCriterionType {
  if (WORK_AUTHORIZATION.test(line)) return 'UNKNOWN';
  const preferred = PREFERRED_LANGUAGE.test(line);
  const mandatory = MANDATORY_LANGUAGE.test(line);
  if ((preferred && mandatory) || (preferred && section === 'REQUIRED') || (mandatory && section === 'PREFERRED')) return 'UNKNOWN';
  if (preferred || (section === 'PREFERRED' && !mandatory)) return 'PREFERRED';
  if (mandatory || section === 'REQUIRED') return 'HARD_GATE';
  return 'UNKNOWN';
}

function splitLines(text: string): Array<{ text: string; start: number; end: number; line: number }> {
  const lines: Array<{ text: string; start: number; end: number; line: number }> = [];
  let offset = 0;
  const pieces = text.split(/\r?\n/);
  for (let index = 0; index < pieces.length; index += 1) {
    const line = pieces[index];
    lines.push({ text: line, start: offset, end: offset + line.length, line: index + 1 });
    offset += line.length + (text.slice(offset + line.length, offset + line.length + 2) === '\r\n' ? 2 : 1);
  }
  return lines;
}

/**
 * Only explicit, relevant JD lines are considered. Ambiguous wording stays
 * UNKNOWN; sensitive/protected traits are excluded; work authorization is
 * always UNKNOWN and is never inferred from a CV.
 */
export function buildEligibilityTriage(jobDescriptionText: string, cvText: string): EligibilityTriage {
  const cvLines = splitLines(cvText);
  const seen = new Set<string>();
  const criteria: EligibilityCriterion[] = [];
  let section: SectionContext = 'NEUTRAL';

  for (const source of splitLines(jobDescriptionText)) {
    section = updateSectionContext(source.text, section);
    const text = source.text.trim();
    const hasExplicitCriterionCue = /(?:\bmust\b|\brequired\b|\bmandatory\b|\bminimum\b|\bat least\b|\bpreferred\b|\bpreferably\b|\bideally\b|\bnice[- ]to[- ]have\b|\bbonus\b|\bdesirable\b|\bavailable\b|\bavailability\b|\benrolled\b|\bpursuing\b)/i.test(text);
    // Qualification section headings provide mandatory/preferred context for concise
    // bullet items such as "Bachelor's degree in Computer Science" that omit "must".
    if (!text || !RELEVANT_CRITERION.test(text) || (section === 'NEUTRAL' && !hasExplicitCriterionCue)) {
      continue;
    }
    if (PROTECTED_OR_SENSITIVE.test(text)) continue;

    const key = normalize(text);
    if (!key || seen.has(key)) continue;
    seen.add(key);

    const type = classify(text, section);
    const phrase = evidencePhrase(text);
    const evidence = WORK_AUTHORIZATION.test(text) || phrase.length < 8
      ? undefined
      : cvLines.find((candidate) => containsEvidencePhrase(candidate.text, phrase));

    const state: EligibilityAssessmentState = evidence ? 'CV_EVIDENCE_FOUND' : 'NOT_FOUND_IN_CV';
    const rationale = type === 'HARD_GATE'
      ? 'The job description uses explicit mandatory language. This is not an employer eligibility decision.'
      : type === 'PREFERRED'
        ? 'The job description labels this criterion as preferred or desirable, not mandatory.'
        : WORK_AUTHORIZATION.test(text)
          ? 'This may require candidate or employer clarification. No work-authorization or immigration status is inferred.'
          : 'The wording is ambiguous or lacks explicit mandatory language, so it is not treated as a hard gate.';
    const nextAction = evidence
      ? 'Review the matched CV line and confirm that it accurately represents your situation.'
      : 'Check the original job post and add or clarify evidence yourself if relevant. Missing CV text is unknown, not a disqualification.';

    criteria.push({
      id: `elig-${criteria.length + 1}`,
      text,
      type,
      state,
      sourceExcerpt: source.text,
      sourceStart: source.start,
      sourceEnd: source.end,
      sourceLine: source.line,
      cvEvidenceLine: evidence?.text ?? null,
      rationale,
      nextAction,
    });
    if (criteria.length >= 30) break;
  }

  return {
    criteria,
    hardGateCount: criteria.filter((item) => item.type === 'HARD_GATE').length,
    preferredCount: criteria.filter((item) => item.type === 'PREFERRED').length,
    unknownCount: criteria.filter((item) => item.type === 'UNKNOWN').length,
    evidenceFoundCount: criteria.filter((item) => item.state === 'CV_EVIDENCE_FOUND').length,
    notFoundCount: criteria.filter((item) => item.state === 'NOT_FOUND_IN_CV').length,
    disclaimer: 'Decision support only. This triage is not legal advice, an employer decision, or a hiring-probability estimate. Missing CV evidence is unknown, not proof of ineligibility.',
  };
}
