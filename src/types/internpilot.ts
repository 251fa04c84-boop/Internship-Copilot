export interface EvidenceSkill {
  skill: string;
  category: string;
  evidenceLine: string;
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
  overallScore: number; // 0-100
  scoreBreakdown: FitScoreBreakdown;
  matchedSkills: SkillMatchDetail[];
  partiallyMatchedSkills: SkillMatchDetail[];
  missingSkills: SkillMatchDetail[];
  strengths: string[];
  gaps: string[];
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
}

export interface VerifiedCommunication {
  emailSubject: string;
  originalEmailBody: string;
  finalEmailBody: string;
  originalLinkedinMessage: string;
  finalLinkedinMessage: string;
  status: 'VERIFIED' | 'REWRITTEN';
  supportingCvLines: string[];
  unsupportedClaimsRemoved: string[];
  verificationNote: string;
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

export interface FullAnalysisReport {
  cvExtraction: CVExtractionResult;
  jobAnalysis: JobAnalysisResult;
  fitScore: FitScoreResult;
  initialBullets: TailoredBulletDraft[];
  initialCommunication: CommunicationDraft;
  improvements: ImprovementRecommendation[]; // Must be length 5
  initialVerification: VerificationPassResult;
  criticEvaluation: CriticEvaluationResult;
  finalVerification: VerificationPassResult;
  timeline: AgentTimelineEvent[];
  generatedAt: string;
}

export type ApplicationStatus = 'Saved' | 'Applied' | 'Interview' | 'Rejected' | 'Offer';

export interface TrackedApplication {
  id: string;
  company: string;
  role: string;
  score: number;
  status: ApplicationStatus;
  createdAt: string;
  updatedAt: string;
}
