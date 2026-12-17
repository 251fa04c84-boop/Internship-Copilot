import type { JobRequirementLedger } from '../utils/jobRequirementLedger.ts';
import type { EligibilityTriage } from '../utils/eligibilityTriage.ts';

export type SkillEvidenceTier =
  | 'EMPLOYMENT_EVIDENCE'
  | 'PROJECT_EVIDENCE'
  | 'QUANTIFIED_EVIDENCE'
  | 'SKILLS_LIST_ONLY'
  | 'ABSENT';

export interface EvidenceSkill {
  skill: string;
  category: string;
  evidenceLine: string;
  evidenceTier?: SkillEvidenceTier;
}

export interface EvidenceEducation {
  institution: string;
  degree: string;
  duration: string;
  details: string;
  evidenceLine: string;
}

export interface EvidenceProject {
  name: string;
  technologies: string[];
  summary: string;
  metricsOrOutcomes: string[];
  evidenceLines: string[];
}

export interface EvidenceExperience {
  organization: string;
  role: string;
  duration: string;
  highlights: string[];
  evidenceLines: string[];
}

export interface EvidenceCertification {
  name: string;
  issuer: string;
  evidenceLine: string;
}

export interface EvidenceAchievement {
  title: string;
  evidenceLine: string;
}

export interface CVExtractionResult {
  candidateName: string;
  skills: EvidenceSkill[];
  education: EvidenceEducation[];
  projects: EvidenceProject[];
  experience: EvidenceExperience[];
  certifications: EvidenceCertification[];
  achievements: EvidenceAchievement[];
}

export interface JobAnalysisResult {
  companyName: string;
  roleTitle: string;
  requiredSkills: string[];
  preferredSkills: string[];
  educationRequirements: string[];
  experienceRequirements: string[];
  responsibilities: string[];
  keywords: string[];
}

export interface SkillMatchDetail {
  skill: string;
  status: 'MATCHED' | 'PARTIAL' | 'MISSING';
  evidenceSource?: 'EMPLOYMENT' | 'PROJECT' | 'SKILLS_LIST_ONLY' | 'PARTIAL_TOKEN' | 'ABSENT';
  evidenceTier?: SkillEvidenceTier;
  rationale: string;
  evidenceLine?: string;
}

export interface FitScoreBreakdown {
  requiredSkillsScore: number; // out of 45
  preferredSkillsScore: number; // out of 15
  projectsAndExperienceScore: number; // out of 25
  educationAndFoundationsScore: number; // out of 15
}

export interface FitScoreResult {
  overallScore: number; // 0-100 deterministic score calculated in application code
  scoreBreakdown: FitScoreBreakdown;
  matchedSkills: SkillMatchDetail[];
  partiallyMatchedSkills: SkillMatchDetail[];
  missingSkills: SkillMatchDetail[];
  strengths: string[];
  gaps: string[];
  awardedExplanations?: string[];
  deductionExplanations: string[];
  scoreExplanation: string;
  disclaimer: string;
}

export interface TailoredBulletDraft {
  id: string;
  bulletText: string;
  targetRequirement: string;
  claimedEvidenceLine: string;
}

export interface CommunicationDraft {
  emailSubject: string;
  emailBody: string;
  linkedinMessage: string;
  claimedEvidenceLines: string[];
}

export interface ImprovementRecommendation {
  id: string;
  gapAddressed: string;
  recommendation: string;
  concreteAction: string;
  priority: 'HIGH' | 'MEDIUM';
}

export type ClaimCategory =
  | 'ACTION'
  | 'TECHNOLOGY'
  | 'PROJECT_OR_EMPLOYER'
  | 'RESPONSIBILITY'
  | 'NUMERIC_RESULT'
  | 'BEFORE_AFTER_METRIC'
  | 'ACADEMIC_STATUS'
  | 'DEGREE_OR_INSTITUTION'
  | 'TIME_PERIOD'
  | 'TEAM_SIZE'
  | 'QUALIFICATION'
  | 'BUSINESS_IMPACT';

export type VerificationMethod =
  | 'EXACT_CV_LINE_QUOTE'
  | 'CONTIGUOUS_CV_SUBSTRING'
  | 'CLAIM_DECOMPOSITION_AND_NUMERIC_CONTEXT'
  | 'SENTENCE_LEVEL_FACT_CHECK'
  | 'NON_FACTUAL_GREETING_OR_CLOSING'
  | 'FAIL_CLOSED_REJECTION';

export interface ClaimNumericMentionBinding {
  rawToken: string;
  numericValue: string;
  unitCategory: string;
  unitSuffix: string;
  contextualSubjects: string[];
}

export interface StructuredClaimVerificationResult {
  claimId?: string;
  originalGeneratedText?: string;
  atomicClaimText?: string;
  claimText: string;
  sourceCvLineIds?: string[];
  entityGroup?: string;
  extractedFactualTerms?: string[];
  numericMentions?: ClaimNumericMentionBinding[];
  category?: ClaimCategory;
  verificationStatus: 'VERIFIED' | 'REWRITTEN' | 'REMOVED';
  exactSupportingCvLine?: string;
  exactSupportingCvLines: string[];
  exactSourceSpan?: string;
  unsupportedPortions: string[];
  verificationReason?: string;
  reasonForRejection?: string;
  finalAcceptedText?: string;
  verificationMethod: VerificationMethod;
}

export interface VerifiedBullet {
  id: string;
  originalBulletText: string;
  finalBulletText: string;
  targetRequirement: string;
  status: 'VERIFIED' | 'REWRITTEN' | 'REMOVED';
  supportingCvLines: string[];
  unsupportedClaimsFound: string[];
  verificationNote: string;
  verbatimQuoteMatched: boolean;
  verificationMethod?: VerificationMethod;
  claimBreakdown?: StructuredClaimVerificationResult[];
}

export interface SentenceVerificationAudit {
  sentenceText: string;
  finalSentenceText: string;
  isFactual: boolean;
  status: 'VERIFIED' | 'REWRITTEN' | 'REMOVED' | 'NON_FACTUAL';
  exactSupportingCvLines: string[];
  exactSourceSpan?: string;
  unsupportedPortions: string[];
  reasonForRejection?: string;
  verificationMethod: VerificationMethod;
}

export interface VerifiedCommunication {
  originalEmailSubject?: string;
  emailSubject: string;
  originalEmailBody: string;
  finalEmailBody: string;
  originalLinkedinMessage: string;
  finalLinkedinMessage: string;
  status: 'VERIFIED' | 'REWRITTEN';
  supportingCvLines: string[];
  unsupportedClaimsRemoved: string[];
  verificationNote: string;
  emailSentenceAudits?: SentenceVerificationAudit[];
  linkedinSentenceAudits?: SentenceVerificationAudit[];
}

export interface VerificationPassResult {
  passNumber: 1 | 2;
  bullets: VerifiedBullet[];
  communication: VerifiedCommunication;
  totalClaimsChecked: number;
  verifiedClaimsCount: number;
  rewrittenOrRemovedCount: number;
  summary: string;
}

export interface CriticEvaluationResult {
  relevanceScoreBefore: number;
  clarityScoreBefore: number;
  relevanceScoreAfter: number;
  clarityScoreAfter: number;
  weaknessesIdentified: string[];
  revisionSummary: string;
  revisedBullets: TailoredBulletDraft[];
  revisedCommunication: CommunicationDraft;
}

export type AgentId =
  | 'cv_extractor'
  | 'job_analyst'
  | 'fit_scorer'
  | 'resume_writer'
  | 'communication_writer'
  | 'improvement_advisor'
  | 'independent_verifier_initial'
  | 'critic'
  | 'independent_verifier_final';

export interface AgentTimelineEvent {
  agentId: AgentId;
  agentCode: string;
  agentName: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  summary?: string;
  durationMs?: number;
}

export type CommunicationTone = 'Professional' | 'Technical' | 'Friendly';

export interface FullAnalysisReport {
  cvExtraction: CVExtractionResult;
  jobAnalysis: JobAnalysisResult;
  /** Server-reconciled JD requirement ledger, including candidate review decisions used for scoring. */
  jobRequirementLedger?: JobRequirementLedger;
  /** Separate decision-support assessment; never changes the fit score. */
  eligibilityTriage?: EligibilityTriage;
  fitScore: FitScoreResult;
  initialBullets: TailoredBulletDraft[];
  initialCommunication: CommunicationDraft;
  improvements: ImprovementRecommendation[]; // Must be length 5
  initialVerification: VerificationPassResult;
  criticEvaluation: CriticEvaluationResult;
  finalVerification: VerificationPassResult;
  timeline: AgentTimelineEvent[];
  /** Actual end-to-end server pipeline duration, including parallel overlap. */
  totalDurationMs?: number;
  /** Browser-measured request-to-final-report duration, including session setup and streaming. */
  clientElapsedMs?: number;
  generatedAt: string;
  communicationTone?: CommunicationTone;
  /** True only for the local synthetic Judge Demo fixture; enables offline score-only recalculation. */
  isDeterministicDemo?: boolean;
}

export type ApplicationStatus = 'Saved' | 'Applied' | 'Interview' | 'Rejected' | 'Offer';

export interface TrackedApplication {
  id: string;
  company: string;
  role: string;
  score: number;
  status: ApplicationStatus;
  deadline?: string;
  followUpDate?: string;
  jobLink?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}
