import type { CVExtractionResult, JobAnalysisResult, FitScoreResult, SkillMatchDetail } from '../types/internpilot.ts';
import {
  KNOWN_TECH_AND_DOMAIN_TERMS,
  extractNumericMentionsWithContext,
  findUnverifiedNumbersInText,
  findUnsupportedTermsInText,
  normalizeForEvidenceCheck,
  parseCVLines,
} from './validation.ts';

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
      const escaped = term.split('').map((character) => '.^$*+?()[]{}|\\'.includes(character) ? '\\' + character : character).join('');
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

    const containsWholeTerm = (normLine: string, term: string): boolean => {
      if (!term) return false;
      const escaped = term.split('').map((character) => '.^$*+?()[]{}|\\'.includes(character) ? '\\' + character : character).join('');
      return new RegExp('(?<![a-z0-9])' + escaped + '(?![a-z0-9])', 'i').test(normLine);
    };

    const matchesLineFull = (normLine: string): boolean => {
      if (containsWholeTerm(normLine, normSkill)) return true;
      if (/(?:^| )test(?: |$)/.test(normSkill) && /\b(?:pytest|jest|unit test|regression)\b/.test(normLine)) return true;
      if (containsWholeTerm(normSkill, 'rest api') && /\b(?:rest|endpoint|api)\b/.test(normLine)) return true;
      if (containsWholeTerm(normSkill, 'ci/cd') && /\b(?:github actions|ci|pull request)\b/.test(normLine)) return true;
      if (skillTokens.length >= 2 && skillTokens.every((t) => containsWholeTerm(normLine, t))) return true;
      return false;
    };

    const matchesLinePartialTokens = (normLine: string): boolean => {
      if (skillTokens.length < 2) return false;
      const matchedCount = skillTokens.filter((t) => containsWholeTerm(normLine, t)).length;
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
