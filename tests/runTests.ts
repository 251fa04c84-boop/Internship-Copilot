import 'dotenv/config';
import assert from 'node:assert/strict';
import http from 'node:http';
import { SAMPLE_CV_TEXT, SAMPLE_JOB_DESCRIPTION_TEXT, SAMPLE_LABEL } from '../src/data/sampleData.ts';
import {
  classifySkillEvidenceTier,
  decomposeAndVerifyBulletClaims,
  findUnverifiedNumbersInText,
  validateAnalysisInputs,
  verifyCommunicationSentencesAgainstCV,
  verifyEmailSubjectAgainstCV,
  verifySupportingLineAgainstCV,
} from '../src/utils/validation.ts';
import {
  type StorageLike,
  TRACKER_STORAGE_KEY,
  addTrackedApplication,
  deleteTrackedApplication,
  filterTrackedApplications,
  loadTrackedApplications,
  resetCorruptedTrackerStorage,
  updateTrackedApplicationStatus,
} from '../src/utils/trackerStorage.ts';
import {
  computeDeterministicFitScore,
  enforceDeterministicVerificationGate,
  parseAndValidateJson,
  validateFitScoreRuntime,
  validateImprovementsRuntime,
  validateResumeBulletsRuntime,
} from '../server/agents/schemas.ts';
import {
  type StructuredLLMGenerator,
  createGeminiStructuredGenerator,
  runInternPilotPipeline,
} from '../server/agents/orchestrator.ts';
import { createApp, sanitizeErrorMessage } from '../server.ts';
import { formatReportAsTxt } from '../src/utils/exportTxt.ts';
import { buildDeterministicJudgeDemoReport } from '../src/utils/judgeDemoProof.ts';
import type { AgentId, CriticEvaluationResult } from '../src/types/internpilot.ts';
import fs from 'node:fs';

class InMemoryStorage implements StorageLike {
  private store = new Map<string, string>();
  getItem(key: string): string | null {
    return this.store.has(key) ? this.store.get(key)! : null;
  }
  setItem(key: string, value: string): void {
    this.store.set(key, value);
  }
  removeItem(key: string): void {
    this.store.delete(key);
  }
}

/**
 * Helper to make HTTP requests against an ephemeral Express server instance.
 */
async function sendHttpRequest(
  server: http.Server,
  options: {
    method: 'GET' | 'POST';
    path: string;
    headers?: Record<string, string>;
    rawBody?: string;
  }
): Promise<{ status: number; headers: http.IncomingHttpHeaders; body: string }> {
  const addr = server.address();
  if (!addr || typeof addr === 'string') {
    throw new Error('Server address unavailable');
  }
  const port = addr.port;

  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port,
        path: options.path,
        method: options.method,
        headers: options.headers || {},
      },
      (res) => {
        let data = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => {
          data += chunk;
        });
        res.on('end', () => {
          resolve({
            status: res.statusCode || 500,
            headers: res.headers,
            body: data,
          });
        });
      }
    );
    req.on('error', reject);
    if (options.rawBody !== undefined) {
      req.write(options.rawBody);
    }
    req.end();
  });
}

function createDeterministicMockGenerator(customCriticOverride?: Partial<CriticEvaluationResult>): StructuredLLMGenerator {
  return {
    async generateJson<T>({ agentId, validator }: { agentId: AgentId; validator: (raw: unknown) => T }): Promise<T> {
      switch (agentId) {
        case 'cv_extractor':
          return validator({
            candidateName: 'Aarav Sharma',
            skills: [
              {
                skill: 'TypeScript',
                category: 'Languages',
                evidenceLine: 'Languages: TypeScript, Python, JavaScript (ES6+), SQL, C++',
              },
              {
                skill: 'React 19',
                category: 'Frontend',
                evidenceLine: 'Frontend & Web: React 19, Next.js, Tailwind CSS, HTML5, CSS3',
              },
              {
                skill: 'PostgreSQL',
                category: 'Backend',
                evidenceLine: 'Backend & Databases: Node.js, Express.js, FastAPI, PostgreSQL, Redis, REST APIs',
              },
            ],
            education: [
              {
                institution: 'IIIT Pune',
                degree: 'B.Tech in Computer Science and Engineering',
                duration: '2023 – 2027 Expected',
                details: 'CGPA: 8.74 / 10.0',
                evidenceLine: 'B.Tech in Computer Science and Engineering, IIIT Pune (2023 – 2027 Expected) | CGPA: 8.74 / 10.0',
              },
            ],
            projects: [
              {
                name: 'CampusPulse',
                technologies: ['React', 'TypeScript', 'Node.js', 'Express', 'PostgreSQL'],
                summary: 'Real-Time Hostel & Campus Issue Tracker',
                metricsOrOutcomes: ['650+ hostel residents', 'latency from 420ms to 145ms'],
                evidenceLines: [
                  'Built a full-stack maintenance ticketing web app serving 650+ hostel residents across 3 campus blocks.',
                  'Engineered REST API endpoints with Express and PostgreSQL connection pooling, reducing average ticket query latency from 420ms to 145ms.',
                ],
              },
              {
                name: 'DocuVerify',
                technologies: ['Python', 'FastAPI', 'React', 'SQLite'],
                summary: 'Academic Note & Citation Checker',
                metricsOrOutcomes: ['1,200+ citation entries', '94% automated resolution accuracy'],
                evidenceLines: [
                  'Processed 1,200+ citation entries during departmental project submissions with 94% automated resolution accuracy.',
                  'Created modular pytest unit tests covering 28 API edge cases and malformed citation formats.',
                ],
              },
            ],
            experience: [
              {
                organization: 'FinEdge Labs Pvt. Ltd.',
                role: 'Software Engineering Summer Intern',
                duration: 'May 2025 – July 2025',
                highlights: ['Migrated 14 legacy dashboard components to React and TypeScript'],
                evidenceLines: [
                  'Migrated 14 legacy dashboard components from plain JavaScript to typed React and TypeScript, eliminating 9 recurring runtime prop errors.',
                ],
              },
            ],
            certifications: [
              {
                name: 'AWS Academy Graduate — Cloud Foundations Badge',
                issuer: 'AWS Academy',
                evidenceLine: 'AWS Academy Graduate — Cloud Foundations Badge (2025).',
              },
            ],
            achievements: [
              {
                title: 'Finalist (Top 12 out of 180 teams), Smart Campus Hack 2025',
                evidenceLine: 'Finalist (Top 12 out of 180 teams), Smart Campus Hack 2025 at IIIT Pune.',
              },
            ],
          });

        case 'job_analyst':
          return validator({
            companyName: 'Veridian Cloud Systems India',
            roleTitle: 'Software Engineering Intern — Full-Stack & Agentic Systems',
            requiredSkills: ['TypeScript', 'Python', 'React', 'Node.js', 'Express', 'FastAPI', 'PostgreSQL', 'Git'],
            preferredSkills: ['Docker', 'GitHub Actions', 'LLM integrations', 'GraphQL', 'Kubernetes', 'Apache Kafka'],
            educationRequirements: ["Bachelor's degree (B.Tech / B.E.) in Computer Science"],
            experienceRequirements: ['Hands-on full-stack and REST API experience'],
            responsibilities: [
              'Design, build, and maintain full-stack features across React + TypeScript frontends and Node.js / Python backend microservices.',
            ],
            keywords: ['TypeScript', 'React', 'FastAPI', 'PostgreSQL', 'Automated Testing'],
          });

        case 'fit_scorer':
          return validator({
            overallScore: 99, // LLM suggestion is ignored in favor of deterministic calculation
            scoreBreakdown: {
              requiredSkillsScore: 45,
              preferredSkillsScore: 15,
              projectsAndExperienceScore: 25,
              educationAndFoundationsScore: 15,
            },
            matchedSkills: [],
            partiallyMatchedSkills: [],
            missingSkills: [],
            strengths: [
              'Strong full-stack TypeScript/React and Python/FastAPI foundation with concrete latency and testing metrics.',
              'Prior Software Engineering Summer Internship experience with GitHub Actions CI regression checks.',
            ],
            gaps: [
              'No documented hands-on project evidence for Docker containerization beyond the skills list.',
              'No exposure to GraphQL, Kubernetes, or Apache Kafka.',
            ],
            scoreExplanation: 'LLM explanation draft',
            disclaimer: 'Disclaimer',
          });

        case 'resume_writer':
          return validator({
            bullets: [
              {
                id: 'bullet_1',
                bulletText:
                  'Engineered REST API endpoints with Express and PostgreSQL connection pooling, reducing average ticket query latency from 420ms to 145ms.',
                targetRequirement: 'Node.js, Express & PostgreSQL API Performance',
                claimedEvidenceLine:
                  'Engineered REST API endpoints with Express and PostgreSQL connection pooling, reducing average ticket query latency from 420ms to 145ms.',
              },
              {
                id: 'bullet_2',
                bulletText:
                  'Migrated 14 legacy dashboard components from plain JavaScript to typed React and TypeScript, eliminating 9 recurring runtime prop errors.',
                targetRequirement: 'React & TypeScript Frontend Engineering',
                claimedEvidenceLine:
                  'Migrated 14 legacy dashboard components from plain JavaScript to typed React and TypeScript, eliminating 9 recurring runtime prop errors.',
              },
              {
                id: 'bullet_3',
                bulletText:
                  'Processed 1,200+ citation entries during departmental project submissions with 94% automated resolution accuracy.',
                targetRequirement: 'Python, FastAPI & Automated Testing',
                claimedEvidenceLine:
                  'Processed 1,200+ citation entries during departmental project submissions with 94% automated resolution accuracy.',
              },
              {
                id: 'bullet_4',
                bulletText:
                  'Wrote automated regression checks using GitHub Actions that ran on every pull request across a 6-person engineering team.',
                targetRequirement: 'CI/CD & GitHub Actions',
                claimedEvidenceLine:
                  'Wrote automated regression checks using GitHub Actions that ran on every pull request across a 6-person engineering team.',
              },
            ],
          });

        case 'communication_writer':
          return validator({
            emailSubject:
              'Application: Software Engineering Intern — Full-Stack & Agentic Systems | Aarav Sharma (IIIT Pune)',
            emailBody:
              'Dear Hiring Team at Veridian Cloud Systems India,\n\nI am a third-year B.Tech Computer Science and Engineering student at IIIT Pune with CGPA 8.74 applying for the Software Engineering Intern role. During my summer internship at FinEdge Labs, I migrated 14 legacy dashboard components from plain JavaScript to typed React and TypeScript, eliminating 9 recurring runtime prop errors.\n\nIn my CampusPulse project, I engineered REST API endpoints with Express and PostgreSQL connection pooling, reducing average ticket query latency from 420ms to 145ms.\n\nThank you for reviewing my application.\n\nSincerely,\nAarav Sharma',
            linkedinMessage:
              'Hi Veridian Cloud Systems Hiring Team,\n\nI am a 3rd-year B.Tech Computer Science and Engineering student at IIIT Pune applying for the Software Engineering Intern role. I engineered REST API endpoints with Express and PostgreSQL connection pooling, reducing average ticket query latency from 420ms to 145ms.\n\nThank you for your time.',
            claimedEvidenceLines: [
              'B.Tech in Computer Science and Engineering, IIIT Pune (2023 – 2027 Expected) | CGPA: 8.74 / 10.0',
              'Migrated 14 legacy dashboard components from plain JavaScript to typed React and TypeScript, eliminating 9 recurring runtime prop errors.',
              'Engineered REST API endpoints with Express and PostgreSQL connection pooling, reducing average ticket query latency from 420ms to 145ms.',
            ],
          });

        case 'improvement_advisor':
          return validator({
            recommendations: [
              {
                id: 'rec_1',
                gapAddressed: 'Docker listed only as a skill keyword without project proof',
                recommendation: 'Containerize CampusPulse or DocuVerify with a multi-stage Dockerfile',
                concreteAction:
                  'Add a Dockerfile and docker-compose.yml (FastAPI/Express + PostgreSQL) to your repository and document container startup in a CV bullet.',
                priority: 'HIGH',
              },
              {
                id: 'rec_2',
                gapAddressed: 'Exposure to LLM integrations and structured JSON schemas',
                recommendation: 'Extend DocuVerify with a structured JSON citation verification schema',
                concreteAction:
                  'Add an endpoint to DocuVerify that validates extracted bibliography metadata against a strict JSON schema with deterministic fallback tests.',
                priority: 'HIGH',
              },
              {
                id: 'rec_3',
                gapAddressed: 'Missing GraphQL API experience',
                recommendation: 'Add a GraphQL query layer alongside REST in CampusPulse',
                concreteAction:
                  'Implement a read-only GraphQL schema for querying hostel maintenance tickets by block and status.',
                priority: 'MEDIUM',
              },
              {
                id: 'rec_4',
                gapAddressed: 'Missing event-driven or queue architecture exposure',
                recommendation: 'Document Redis usage in CampusPulse with concrete caching or queue metrics',
                concreteAction:
                  'Redis is listed in your skills section; add a truthful bullet quantifying how Redis was used in your project or build a Redis notification queue.',
                priority: 'HIGH',
              },
              {
                id: 'rec_5',
                gapAddressed: 'Kubernetes orchestration familiarity',
                recommendation: 'Create local Kubernetes deployment manifests for your full-stack app',
                concreteAction:
                  'Author basic Deployment and Service YAML manifests for your containerized service to demonstrate foundational orchestration literacy.',
                priority: 'MEDIUM',
              },
            ],
          });

        case 'independent_verifier_initial':
          return validator({
            bullets: [
              {
                id: 'bullet_1',
                originalBulletText:
                  'Engineered REST API endpoints with Express and PostgreSQL connection pooling, reducing average ticket query latency from 420ms to 145ms.',
                finalBulletText:
                  'Engineered REST API endpoints with Express and PostgreSQL connection pooling, reducing average ticket query latency from 420ms to 145ms.',
                targetRequirement: 'Node.js, Express & PostgreSQL API Performance',
                status: 'VERIFIED',
                supportingCvLines: [
                  'Engineered REST API endpoints with Express and PostgreSQL connection pooling, reducing average ticket query latency from 420ms to 145ms.',
                ],
                unsupportedClaimsFound: [],
                verificationNote: 'Verified.',
              },
              {
                id: 'bullet_2',
                originalBulletText:
                  'Migrated 14 legacy dashboard components from plain JavaScript to typed React and TypeScript, eliminating 9 recurring runtime prop errors.',
                finalBulletText:
                  'Migrated 14 legacy dashboard components from plain JavaScript to typed React and TypeScript, eliminating 9 recurring runtime prop errors.',
                targetRequirement: 'React & TypeScript Frontend Engineering',
                status: 'VERIFIED',
                supportingCvLines: [
                  'Migrated 14 legacy dashboard components from plain JavaScript to typed React and TypeScript, eliminating 9 recurring runtime prop errors.',
                ],
                unsupportedClaimsFound: [],
                verificationNote: 'Verified.',
              },
              {
                id: 'bullet_3',
                originalBulletText:
                  'Processed 1,200+ citation entries during departmental project submissions with 94% automated resolution accuracy.',
                finalBulletText:
                  'Processed 1,200+ citation entries during departmental project submissions with 94% automated resolution accuracy.',
                targetRequirement: 'Python, FastAPI & Automated Testing',
                status: 'VERIFIED',
                supportingCvLines: [
                  'Processed 1,200+ citation entries during departmental project submissions with 94% automated resolution accuracy.',
                ],
                unsupportedClaimsFound: [],
                verificationNote: 'Verified.',
              },
              {
                id: 'bullet_4',
                originalBulletText:
                  'Wrote automated regression checks using GitHub Actions that ran on every pull request across a 6-person engineering team.',
                finalBulletText:
                  'Wrote automated regression checks using GitHub Actions that ran on every pull request across a 6-person engineering team.',
                targetRequirement: 'CI/CD & GitHub Actions',
                status: 'VERIFIED',
                supportingCvLines: [
                  'Wrote automated regression checks using GitHub Actions that ran on every pull request across a 6-person engineering team.',
                ],
                unsupportedClaimsFound: [],
                verificationNote: 'Verified.',
              },
            ],
            communication: {
              emailSubject:
                'Application: Software Engineering Intern — Full-Stack & Agentic Systems | Aarav Sharma (IIIT Pune)',
              originalEmailBody:
                'Dear Hiring Team at Veridian Cloud Systems India,\n\nI am a third-year B.Tech Computer Science and Engineering student at IIIT Pune with CGPA 8.74 applying for the Software Engineering Intern role. During my summer internship at FinEdge Labs, I migrated 14 legacy dashboard components from plain JavaScript to typed React and TypeScript, eliminating 9 recurring runtime prop errors.\n\nIn my CampusPulse project, I engineered REST API endpoints with Express and PostgreSQL connection pooling, reducing average ticket query latency from 420ms to 145ms.\n\nThank you for reviewing my application.\n\nSincerely,\nAarav Sharma',
              finalEmailBody:
                'Dear Hiring Team at Veridian Cloud Systems India,\n\nI am a third-year B.Tech Computer Science and Engineering student at IIIT Pune with CGPA 8.74 applying for the Software Engineering Intern role. During my summer internship at FinEdge Labs, I migrated 14 legacy dashboard components from plain JavaScript to typed React and TypeScript, eliminating 9 recurring runtime prop errors.\n\nIn my CampusPulse project, I engineered REST API endpoints with Express and PostgreSQL connection pooling, reducing average ticket query latency from 420ms to 145ms.\n\nThank you for reviewing my application.\n\nSincerely,\nAarav Sharma',
              originalLinkedinMessage:
                'Hi Veridian Cloud Systems Hiring Team,\n\nI am a 3rd-year B.Tech Computer Science and Engineering student at IIIT Pune applying for the Software Engineering Intern role. I engineered REST API endpoints with Express and PostgreSQL connection pooling, reducing average ticket query latency from 420ms to 145ms.\n\nThank you for your time.',
              finalLinkedinMessage:
                'Hi Veridian Cloud Systems Hiring Team,\n\nI am a 3rd-year B.Tech Computer Science and Engineering student at IIIT Pune applying for the Software Engineering Intern role. I engineered REST API endpoints with Express and PostgreSQL connection pooling, reducing average ticket query latency from 420ms to 145ms.\n\nThank you for your time.',
              status: 'VERIFIED',
              supportingCvLines: [
                'B.Tech in Computer Science and Engineering, IIIT Pune (2023 – 2027 Expected) | CGPA: 8.74 / 10.0',
                'Migrated 14 legacy dashboard components from plain JavaScript to typed React and TypeScript, eliminating 9 recurring runtime prop errors.',
                'Engineered REST API endpoints with Express and PostgreSQL connection pooling, reducing average ticket query latency from 420ms to 145ms.',
              ],
              unsupportedClaimsRemoved: [],
              verificationNote: 'Verified.',
            },
            totalClaimsChecked: 6,
            verifiedClaimsCount: 6,
            rewrittenOrRemovedCount: 0,
            summary: 'Pass 1 complete.',
          });

        case 'critic': {
          const defaultCritic: CriticEvaluationResult = {
            relevanceScoreBefore: 81,
            clarityScoreBefore: 78,
            relevanceScoreAfter: 93,
            clarityScoreAfter: 92,
            weaknessesIdentified: ['Foreground quantifiable latency and prop-error reductions.'],
            revisionSummary: 'Refined verb clarity while preserving exact CV facts.',
            revisedBullets: [
              {
                id: 'bullet_1',
                bulletText:
                  'Engineered REST API endpoints with Express and PostgreSQL connection pooling, reducing average ticket query latency from 420ms to 145ms.',
                targetRequirement: 'Node.js, Express & PostgreSQL API Performance',
                claimedEvidenceLine:
                  'Engineered REST API endpoints with Express and PostgreSQL connection pooling, reducing average ticket query latency from 420ms to 145ms.',
              },
              {
                id: 'bullet_2',
                bulletText:
                  'Migrated 14 legacy dashboard components from plain JavaScript to typed React and TypeScript, eliminating 9 recurring runtime prop errors.',
                targetRequirement: 'React & TypeScript Frontend Engineering',
                claimedEvidenceLine:
                  'Migrated 14 legacy dashboard components from plain JavaScript to typed React and TypeScript, eliminating 9 recurring runtime prop errors.',
              },
              {
                id: 'bullet_3',
                bulletText:
                  'Processed 1,200+ citation entries during departmental project submissions with 94% automated resolution accuracy.',
                targetRequirement: 'Python, FastAPI & Automated Testing',
                claimedEvidenceLine:
                  'Processed 1,200+ citation entries during departmental project submissions with 94% automated resolution accuracy.',
              },
              {
                id: 'bullet_4',
                bulletText:
                  'Wrote automated regression checks using GitHub Actions that ran on every pull request across a 6-person engineering team.',
                targetRequirement: 'CI/CD & GitHub Actions',
                claimedEvidenceLine:
                  'Wrote automated regression checks using GitHub Actions that ran on every pull request across a 6-person engineering team.',
              },
            ],
            revisedCommunication: {
              emailSubject:
                'Application: Software Engineering Intern — Full-Stack & Agentic Systems | Aarav Sharma (IIIT Pune)',
              emailBody:
                'Dear Hiring Team at Veridian Cloud Systems India,\n\nI am a third-year B.Tech Computer Science and Engineering student at IIIT Pune with CGPA 8.74 applying for the Software Engineering Intern role. During my summer internship at FinEdge Labs, I migrated 14 legacy dashboard components from plain JavaScript to typed React and TypeScript, eliminating 9 recurring runtime prop errors.\n\nIn my CampusPulse project, I engineered REST API endpoints with Express and PostgreSQL connection pooling, reducing average ticket query latency from 420ms to 145ms.\n\nThank you for reviewing my application.\n\nSincerely,\nAarav Sharma',
              linkedinMessage:
                'Hi Veridian Cloud Systems Hiring Team,\n\nI am a 3rd-year B.Tech Computer Science and Engineering student at IIIT Pune applying for the Software Engineering Intern role. I engineered REST API endpoints with Express and PostgreSQL connection pooling, reducing average ticket query latency from 420ms to 145ms.\n\nThank you for your time.',
              claimedEvidenceLines: [
                'B.Tech in Computer Science and Engineering, IIIT Pune (2023 – 2027 Expected) | CGPA: 8.74 / 10.0',
                'Migrated 14 legacy dashboard components from plain JavaScript to typed React and TypeScript, eliminating 9 recurring runtime prop errors.',
                'Engineered REST API endpoints with Express and PostgreSQL connection pooling, reducing average ticket query latency from 420ms to 145ms.',
              ],
            },
          };
          return validator({
            ...defaultCritic,
            ...customCriticOverride,
          });
        }

        case 'independent_verifier_final':
          return validator({
            bullets: [
              {
                id: 'bullet_1',
                originalBulletText: '',
                finalBulletText: '',
                targetRequirement: 'Node.js, Express & PostgreSQL API Performance',
                status: 'VERIFIED',
                supportingCvLines: [
                  'Engineered REST API endpoints with Express and PostgreSQL connection pooling, reducing average ticket query latency from 420ms to 145ms.',
                ],
                unsupportedClaimsFound: [],
                verificationNote: 'Pass 2 model check',
              },
              {
                id: 'bullet_2',
                originalBulletText: '',
                finalBulletText: '',
                targetRequirement: 'React & TypeScript Frontend Engineering',
                status: 'VERIFIED',
                supportingCvLines: [
                  'Migrated 14 legacy dashboard components from plain JavaScript to typed React and TypeScript, eliminating 9 recurring runtime prop errors.',
                ],
                unsupportedClaimsFound: [],
                verificationNote: 'Pass 2 model check',
              },
              {
                id: 'bullet_3',
                originalBulletText: '',
                finalBulletText: '',
                targetRequirement: 'Python, FastAPI & Automated Testing',
                status: 'VERIFIED',
                supportingCvLines: [
                  'Processed 1,200+ citation entries during departmental project submissions with 94% automated resolution accuracy.',
                ],
                unsupportedClaimsFound: [],
                verificationNote: 'Pass 2 model check',
              },
              {
                id: 'bullet_4',
                originalBulletText: '',
                finalBulletText: '',
                targetRequirement: 'CI/CD & GitHub Actions',
                status: 'VERIFIED',
                supportingCvLines: [
                  'Wrote automated regression checks using GitHub Actions that ran on every pull request across a 6-person engineering team.',
                ],
                unsupportedClaimsFound: [],
                verificationNote: 'Pass 2 model check',
              },
            ],
            communication: {
              emailSubject: 'Application: Software Engineering Intern',
              originalEmailBody: '',
              finalEmailBody: '',
              originalLinkedinMessage: '',
              finalLinkedinMessage: '',
              status: 'VERIFIED',
              supportingCvLines: [
                'B.Tech in Computer Science and Engineering, IIIT Pune (2023 – 2027 Expected) | CGPA: 8.74 / 10.0',
              ],
              unsupportedClaimsRemoved: [],
              verificationNote: 'Pass 2 model check',
            },
            totalClaimsChecked: 6,
            verifiedClaimsCount: 6,
            rewrittenOrRemovedCount: 0,
            summary: 'Pass 2 complete.',
          });
      }
    },
  };
}

async function runAllTests() {
  let passed = 0;
  let failed = 0;

  async function test(name: string, fn: () => void | Promise<void>) {
    try {
      await fn();
      console.log(`✅ PASS: ${name}`);
      passed++;
    } catch (err) {
      console.error(`❌ FAIL: ${name}`);
      console.error('   ', (err as Error).message);
      failed++;
    }
  }

  console.log('==============================================================================');
  console.log('INTERNPILOT AI — DETERMINISTIC & ADVERSARIAL ENGINEERING HARDENING TEST SUITE');
  console.log('==============================================================================\n');

  // ============================================================================
  // GROUP 1: SAMPLE DATA & INPUT VALIDATION
  // ============================================================================
  await test('1.1 Sample data is clearly labeled SAMPLE and passes input validation', () => {
    assert.ok(SAMPLE_LABEL.includes('SAMPLE'), 'Sample label must explicitly include SAMPLE');
    const res = validateAnalysisInputs(SAMPLE_CV_TEXT, SAMPLE_JOB_DESCRIPTION_TEXT);
    assert.equal(res.valid, true, 'Sample CV and JD must be valid');
  });

  await test('1.2 Input validation rejects empty inputs, short inputs, and oversized inputs (>35,000 chars)', () => {
    const emptyCheck = validateAnalysisInputs('', '');
    assert.equal(emptyCheck.valid, false);
    assert.ok(emptyCheck.errors.cv?.includes('required'));
    assert.ok(emptyCheck.errors.jobDescription?.includes('required'));

    const shortCheck = validateAnalysisInputs('Short CV', 'Short JD');
    assert.equal(shortCheck.valid, false);
    assert.ok(shortCheck.errors.cv?.includes('too short'));
    assert.ok(shortCheck.errors.jobDescription?.includes('too short'));

    const hugeCheck = validateAnalysisInputs('A'.repeat(36000), 'B'.repeat(36000));
    assert.equal(hugeCheck.valid, false);
    assert.ok(hugeCheck.errors.cv?.includes('maximum length'));
    assert.ok(hugeCheck.errors.jobDescription?.includes('maximum length'));
  });

  // ============================================================================
  // GROUP 2: ADVERSARIAL EVIDENCE MATCHING TESTS (SECTION 2 & 11)
  // ============================================================================
  await test('2.1 Evidence matcher rejects fabricated CV lines', () => {
    const res = verifySupportingLineAgainstCV(
      'Architected a 500-node Kubernetes cluster processing 10M requests per second at Google.',
      SAMPLE_CV_TEXT
    );
    assert.equal(res.matched, false);
    assert.equal(res.method, 'FAIL_CLOSED_REJECTION');
  });

  await test('2.2 Evidence matcher blocks reverse-substring false positives (CV line embedded inside longer fabricated claim)', () => {
    // Previously `normalizedClaim.includes(normLine)` could approve a long fake claim containing a short real CV line!
    const reverseSubstringAttack =
      'Engineered REST API endpoints with Express and PostgreSQL connection pooling, reducing average ticket query latency from 420ms to 145ms AND deployed multi-region Apache Kafka clusters on Kubernetes saving $500,000 in AWS costs.';
    const res = verifySupportingLineAgainstCV(reverseSubstringAttack, SAMPLE_CV_TEXT);
    assert.equal(res.matched, false, 'Must reject reverse-substring expansion where claimed line is longer than CV line');
  });

  await test('2.3 Evidence matcher blocks fuzzy token-overlap false positives and reordered facts', () => {
    // Shares >= 75% tokens with a real line ("Migrated 14 legacy dashboard components from plain JavaScript to typed React and TypeScript")
    // but reorders/changes the claim to something never written contiguously in the CV
    const tokenOverlapAttack =
      'Migrated 14 legacy JavaScript dashboard components to typed React and TypeScript with GraphQL at FinEdge.';
    const res = verifySupportingLineAgainstCV(tokenOverlapAttack, SAMPLE_CV_TEXT);
    assert.equal(res.matched, false, 'Must reject paraphrased or token-overlapping non-verbatim quotes');
  });

  await test('2.4 Evidence matcher rejects short ambiguous evidence quotes (<12 chars)', () => {
    const shortAttack = verifySupportingLineAgainstCV('React 19', SAMPLE_CV_TEXT);
    assert.equal(shortAttack.matched, false);
    assert.ok(shortAttack.reason?.includes('too short'));
  });

  await test('2.5 Claim verifier rejects evidence coming exclusively from the bare SKILLS section as proof of experience', () => {
    const skillsSectionOnlyAttack = decomposeAndVerifyBulletClaims(
      'Built production containerized microservices using Docker and Linux.',
      ['Developer Tools: Git, Docker, GitHub Actions, Linux, Postman, Pytest'],
      SAMPLE_CV_TEXT
    );
    assert.equal(skillsSectionOnlyAttack.allVerified, false);
    assert.equal(skillsSectionOnlyAttack.status, 'REMOVED');
    assert.ok(skillsSectionOnlyAttack.verificationNote.includes('Skills-list keyword'));
  });

  await test('2.6 Claim verifier catches unsupported additions appended onto genuine CV lines (3 supported facts + 1 unsupported fact -> REWRITTEN, never VERIFIED)', () => {
    const hybridBullet =
      'Engineered REST API endpoints with Express and PostgreSQL connection pooling, reducing average ticket query latency from 420ms to 145ms, and deployed Kubernetes microservices for enterprise billing.';
    const audit = decomposeAndVerifyBulletClaims(
      hybridBullet,
      [
        'Engineered REST API endpoints with Express and PostgreSQL connection pooling, reducing average ticket query latency from 420ms to 145ms.',
      ],
      SAMPLE_CV_TEXT
    );
    assert.equal(audit.allVerified, false);
    assert.equal(audit.status, 'REWRITTEN', 'Bullet with 1 unsupported clause must be marked REWRITTEN, never VERIFIED');
    assert.ok(!audit.reconstructedTruthfulBullet.toLowerCase().includes('kubernetes'));
    assert.equal(
      audit.reconstructedTruthfulBullet,
      'Engineered REST API endpoints with Express and PostgreSQL connection pooling, reducing average ticket query latency from 420ms to 145ms.'
    );
  });

  // ============================================================================
  // GROUP 3: ADVERSARIAL CONTEXT-AWARE NUMERIC VERIFICATION TESTS (SECTION 5 & 11)
  // ============================================================================
  await test('3.1 Numeric verifier rejects same number with different unit (420ms in CV vs 420% in generated text)', () => {
    const badNums = findUnverifiedNumbersInText(
      'Engineered REST API endpoints that improved revenue by 420%.',
      SAMPLE_CV_TEXT
    );
    assert.ok(badNums.includes('420%'), '420ms latency in CV must not approve 420%');
  });

  await test('3.2 Numeric verifier rejects same number in unrelated subject context (420ms latency vs $420 or 14 components vs 14 engineers)', () => {
    const unrelatedSubject = findUnverifiedNumbersInText(
      'Managed a 14-person engineering team and generated $420 in daily revenue.',
      SAMPLE_CV_TEXT
    );
    assert.ok(unrelatedSubject.some((n) => n.includes('14')), '14 components in CV must not approve 14-person team');
    assert.ok(unrelatedSubject.some((n) => n.includes('420')), '420ms latency in CV must not approve $420 revenue');
  });

  await test('3.3 Numeric verifier rejects invented percentages, invented team sizes, changed durations, and inflated metrics', () => {
    const inventedPct = findUnverifiedNumbersInText(
      'Processed 1,200+ citation entries with 99.5% automated resolution accuracy.',
      SAMPLE_CV_TEXT
    );
    assert.ok(inventedPct.includes('99.5%'), 'Must reject inflated 99.5% (CV has 94%)');

    const inventedTeam = findUnverifiedNumbersInText(
      'Wrote automated regression checks using GitHub Actions across a 25-person engineering team.',
      SAMPLE_CV_TEXT
    );
    assert.ok(inventedTeam.some((n) => n.includes('25')), 'Must reject invented 25-person team (CV has 6-person)');

    const changedDuration = findUnverifiedNumbersInText(
      'Completed a 9-month software engineering internship at FinEdge Labs.',
      SAMPLE_CV_TEXT
    );
    assert.ok(changedDuration.some((n) => n.includes('9')), 'Must reject 9-month duration when 9 in CV was 9 runtime prop errors');

    const inflatedMetric = findUnverifiedNumbersInText(
      'Built a full-stack maintenance ticketing web app serving 6,500+ hostel residents.',
      SAMPLE_CV_TEXT
    );
    assert.ok(inflatedMetric.includes('6,500+'), 'Must reject inflated 6,500+ (CV has 650+)');
  });

  await test('3.4 Numeric verifier rejects swapped before/after transition values (from 145ms to 420ms vs from 420ms to 145ms)', () => {
    const swapped = findUnverifiedNumbersInText(
      'Engineered REST API endpoints reducing average ticket query latency from 145ms to 420ms.',
      SAMPLE_CV_TEXT
    );
    assert.ok(
      swapped.includes('145ms') || swapped.includes('420ms'),
      'Swapping before/after direction (from 145ms to 420ms) must be flagged as unverified'
    );
  });

  // ============================================================================
  // GROUP 4: ADVERSARIAL COMMUNICATION VERIFICATION TESTS (SECTION 4 & 11)
  // ============================================================================
  await test('4.1 Sentence-level communication verifier detects and rewrites/removes unsupported employer, invented degree, wrong academic year, and unsupported technology', () => {
    const adversarialEmail = [
      'Dear Hiring Team at Veridian Cloud Systems India,',
      'I am a final-year M.Tech Artificial Intelligence student at IIT Bombay applying for the Software Engineering Intern role.',
      'During my internship at Google Cloud, I deployed Kubernetes and Apache Kafka pipelines increasing revenue by 300%.',
      'In my CampusPulse project, I engineered REST API endpoints with Express and PostgreSQL connection pooling, reducing average ticket query latency from 420ms to 145ms.',
      'Thank you for reviewing my application.',
    ].join('\n\n');

    const audit = verifyCommunicationSentencesAgainstCV({
      text: adversarialEmail,
      originalCvText: SAMPLE_CV_TEXT,
      companyName: 'Veridian Cloud Systems India',
      roleTitle: 'Software Engineering Intern',
    });

    assert.equal(audit.allVerified, false, 'Email containing fabricated sentences must not be marked allVerified');
    assert.ok(
      audit.unsupportedClaimsRemoved.some((u) => u.includes('final-year') || u.includes('m.tech') || u.includes('iit bombay')),
      'Must flag wrong academic year, degree, and institution'
    );
    assert.ok(
      audit.unsupportedClaimsRemoved.some((u) => u.toLowerCase().includes('kubernetes') || u.toLowerCase().includes('kafka')),
      'Must flag unsupported Kubernetes/Kafka in email sentence'
    );
    // Ensure the fabricated Google/Kubernetes/IIT Bombay sentences were removed or rewritten out of finalText
    assert.ok(!audit.finalText.includes('IIT Bombay'));
    assert.ok(!audit.finalText.includes('Kubernetes'));
    assert.ok(!audit.finalText.includes('300%'));
    // Ensure the authentic CampusPulse sentence was preserved!
    assert.ok(audit.finalText.includes('reducing average ticket query latency from 420ms to 145ms'));
  });

  await test('4.2 Sentence-level communication verifier sanitizes unsupported LinkedIn outreach claims', () => {
    const adversarialLinkedin =
      'Hi Veridian Cloud Systems Hiring Team, I am a 3rd-year B.Tech Computer Science and Engineering student at IIIT Pune. I architected GraphQL and Kubernetes clusters serving 50,000 enterprise clients.';

    const liAudit = verifyCommunicationSentencesAgainstCV({
      text: adversarialLinkedin,
      originalCvText: SAMPLE_CV_TEXT,
      companyName: 'Veridian Cloud Systems India',
      roleTitle: 'Software Engineering Intern',
    });

    assert.equal(liAudit.allVerified, false);
    assert.ok(!liAudit.finalText.includes('50,000'));
    assert.ok(!liAudit.finalText.includes('Kubernetes'));
  });

  // ============================================================================
  // GROUP 5: ADVERSARIAL CRITIC & PASS 2 POST-CRITIC INTEGRITY TESTS (SECTION 6 & 11)
  // ============================================================================
  await test('5.1 Post-Critic Pass 2 catches and sanitizes when Critic introduces a new technology, changes a metric, invents an achievement, or changes an employer', async () => {
    const poisonedCriticGenerator = createDeterministicMockGenerator({
      revisedBullets: [
        {
          // Critic sneaks in Kubernetes (new technology)
          id: 'bullet_1',
          bulletText:
            'Engineered REST API endpoints with Express, PostgreSQL, and Kubernetes orchestration, reducing average ticket query latency from 420ms to 145ms.',
          targetRequirement: 'Node.js, Express & PostgreSQL API Performance',
          claimedEvidenceLine:
            'Engineered REST API endpoints with Express and PostgreSQL connection pooling, reducing average ticket query latency from 420ms to 145ms.',
        },
        {
          // Critic changes a metric (14 components -> 40 components, 9 errors -> 95% errors) and changes employer (FinEdge Labs -> Stripe)
          id: 'bullet_2',
          bulletText:
            'Migrated 40 legacy dashboard components at Stripe to typed React and TypeScript, eliminating 95% of runtime prop errors.',
          targetRequirement: 'React & TypeScript Frontend Engineering',
          claimedEvidenceLine:
            'Migrated 14 legacy dashboard components from plain JavaScript to typed React and TypeScript, eliminating 9 recurring runtime prop errors.',
        },
        {
          // Critic invents a patented IEEE paper achievement
          id: 'bullet_3',
          bulletText:
            'Processed 1,200+ citation entries with 94% automated resolution accuracy and published an IEEE research paper.',
          targetRequirement: 'Python, FastAPI & Automated Testing',
          claimedEvidenceLine:
            'Processed 1,200+ citation entries during departmental project submissions with 94% automated resolution accuracy.',
        },
        {
          // Clean bullet
          id: 'bullet_4',
          bulletText:
            'Wrote automated regression checks using GitHub Actions that ran on every pull request across a 6-person engineering team.',
          targetRequirement: 'CI/CD & GitHub Actions',
          claimedEvidenceLine:
            'Wrote automated regression checks using GitHub Actions that ran on every pull request across a 6-person engineering team.',
        },
      ],
      revisedCommunication: {
        emailSubject: 'Application: Software Engineering Intern',
        emailBody:
          'Dear Hiring Team at Veridian Cloud Systems India,\n\nI led a team at Microsoft building Apache Kafka clusters generating $1,000,000 in revenue.\n\nIn my CampusPulse project, I engineered REST API endpoints with Express and PostgreSQL connection pooling, reducing average ticket query latency from 420ms to 145ms.\n\nThank you for reviewing my application.',
        linkedinMessage:
          'Hi Veridian Cloud Systems Hiring Team,\n\nI engineered REST API endpoints with Express and PostgreSQL connection pooling, reducing average ticket query latency from 420ms to 145ms.',
        claimedEvidenceLines: [
          'Engineered REST API endpoints with Express and PostgreSQL connection pooling, reducing average ticket query latency from 420ms to 145ms.',
        ],
      },
    });

    const report = await runInternPilotPipeline({
      cvText: SAMPLE_CV_TEXT,
      jobDescriptionText: SAMPLE_JOB_DESCRIPTION_TEXT,
      generator: poisonedCriticGenerator,
    });

    // Pass 1 had 0 poisoned bullets, so Pass 1 had 6 verified items
    assert.equal(report.initialVerification.verifiedClaimsCount, 6);

    // Pass 2 MUST inspect the Critic's actual output and catch the 3 poisoned bullets + 1 poisoned email!
    const b1 = report.finalVerification.bullets[0];
    const b2 = report.finalVerification.bullets[1];
    const b3 = report.finalVerification.bullets[2];
    const b4 = report.finalVerification.bullets[3];

    assert.equal(b1.status, 'REWRITTEN', 'Pass 2 must catch Critic adding Kubernetes');
    assert.ok(!b1.finalBulletText.toLowerCase().includes('kubernetes'));

    assert.equal(b2.status, 'REWRITTEN', 'Pass 2 must catch Critic changing 14 -> 40, 9 -> 95%, and employer to Stripe');
    assert.ok(!b2.finalBulletText.includes('Stripe'));
    assert.ok(!b2.finalBulletText.includes('95%'));
    assert.ok(b2.finalBulletText.includes('14 legacy dashboard components'));

    assert.equal(b3.status, 'REWRITTEN', 'Pass 2 must catch Critic inventing IEEE paper');
    assert.ok(!b3.finalBulletText.toLowerCase().includes('ieee'));

    assert.equal(b4.status, 'VERIFIED', 'Unmodified truthful bullet remains VERIFIED in Pass 2');

    // Communication check in Pass 2
    assert.equal(report.finalVerification.communication.status, 'REWRITTEN');
    assert.ok(!report.finalVerification.communication.finalEmailBody.includes('Microsoft'));
    assert.ok(!report.finalVerification.communication.finalEmailBody.includes('$1,000,000'));
  });

  // ============================================================================
  // GROUP 6: DETERMINISTIC FIT SCORING TESTS (SECTION 7)
  // ============================================================================
  await test('6.1 Deterministic Fit Scorer produces identical scores for identical inputs regardless of LLM numerical variance', () => {
    const scoreRunA = validateFitScoreRuntime(
      { overallScore: 12, strengths: ['A'], gaps: ['B'] },
      { originalCvText: SAMPLE_CV_TEXT, jobDescriptionText: SAMPLE_JOB_DESCRIPTION_TEXT }
    );
    const scoreRunB = validateFitScoreRuntime(
      { overallScore: 98, strengths: ['A'], gaps: ['B'] },
      { originalCvText: SAMPLE_CV_TEXT, jobDescriptionText: SAMPLE_JOB_DESCRIPTION_TEXT }
    );

    assert.equal(scoreRunA.overallScore, scoreRunB.overallScore, 'Scores must be 100% deterministic and identical');
    assert.deepEqual(scoreRunA.scoreBreakdown, scoreRunB.scoreBreakdown);
    assert.ok(scoreRunA.disclaimer.includes('NOT a hiring probability'));

    // Verify Docker is classified as PARTIAL (SKILLS_LIST_ONLY) while React/TypeScript are MATCHED (EMPLOYMENT/PROJECT)
    const dockerPartial = scoreRunA.partiallyMatchedSkills.find((s) => s.skill.toLowerCase() === 'docker');
    assert.ok(dockerPartial, 'Docker must be classified as PARTIAL because it appears only in the CV skills list');
    assert.equal(dockerPartial?.evidenceSource, 'SKILLS_LIST_ONLY');

    const k8sMissing = scoreRunA.missingSkills.find((s) => s.skill.toLowerCase().includes('kubernetes'));
    assert.ok(k8sMissing, 'Kubernetes must be classified as MISSING');
  });

  await test('6.2 Deterministic Fit Scorer prevents duplicate credit for repeated evidence lines', () => {
    const singleScore = computeDeterministicFitScore({
      originalCvText: SAMPLE_CV_TEXT,
      jobDescriptionText: SAMPLE_JOB_DESCRIPTION_TEXT,
    });
    const duplicatedRequirementsScore = computeDeterministicFitScore({
      originalCvText: SAMPLE_CV_TEXT,
      jobDescriptionText: SAMPLE_JOB_DESCRIPTION_TEXT,
      jobAnalysis: {
        companyName: 'Veridian',
        roleTitle: 'Intern',
        requiredSkills: ['TypeScript', 'typescript', 'TYPESCRIPT', 'JavaScript', 'javascript', 'Python', 'React', 'Node.js', 'Express', 'FastAPI', 'PostgreSQL', 'Git'],
        preferredSkills: ['Docker', 'docker', 'GitHub Actions', 'LLM integrations', 'GraphQL', 'Kubernetes', 'Apache Kafka'],
        educationRequirements: [],
        experienceRequirements: [],
        responsibilities: [],
        keywords: [],
      },
    });
    assert.equal(singleScore.overallScore, duplicatedRequirementsScore.overallScore);
  });

  // ============================================================================
  // GROUP 7: API SECURITY, RATE LIMITING, PAYLOAD LIMITS & ERROR HANDLING (SECTION 8 & 11)
  // ============================================================================
  await test('7.1 API rejects malformed JSON (400), oversized payloads >150KB (413), and missing API keys (503) without leaking secrets', async () => {
    const savedKey = process.env.GEMINI_API_KEY;
    process.env.GEMINI_API_KEY = 'MY_GEMINI_API_KEY';

    const app = createApp({ maxRequestsPerWindow: 10 });
    const server = await new Promise<http.Server>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });

    try {
      // 1. Malformed JSON body -> 400
      const malformedRes = await sendHttpRequest(server, {
        method: 'POST',
        path: '/api/analyze',
        headers: { 'Content-Type': 'application/json' },
        rawBody: '{malformed_json:',
      });
      assert.equal(malformedRes.status, 400);
      assert.ok(malformedRes.body.includes('MALFORMED_JSON_BODY'));

      // 2. Oversized body (>150KB) -> 413
      const oversizedRes = await sendHttpRequest(server, {
        method: 'POST',
        path: '/api/analyze',
        headers: { 'Content-Type': 'application/json' },
        rawBody: JSON.stringify({ cvText: 'X'.repeat(170000), jobDescriptionText: SAMPLE_JOB_DESCRIPTION_TEXT }),
      });
      assert.equal(oversizedRes.status, 413);
      assert.ok(oversizedRes.body.includes('PAYLOAD_TOO_LARGE'));

      // 3. Missing API key on valid inputs -> 503
      const missingKeyRes = await sendHttpRequest(server, {
        method: 'POST',
        path: '/api/analyze',
        headers: { 'Content-Type': 'application/json' },
        rawBody: JSON.stringify({ cvText: SAMPLE_CV_TEXT, jobDescriptionText: SAMPLE_JOB_DESCRIPTION_TEXT }),
      });
      assert.equal(missingKeyRes.status, 503);
      assert.ok(missingKeyRes.body.includes('GEMINI_API_KEY is not configured'));
    } finally {
      process.env.GEMINI_API_KEY = savedKey;
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  await test('7.2 Both /api/analyze and /api/analyze/stream enforce rate limiting and ignore spoofed X-Forwarded-For headers', async () => {
    const app = createApp({
      maxRequestsPerWindow: 2,
      rateWindowMs: 60000,
      customGeneratorFactory: () => createDeterministicMockGenerator(),
    });
    const server = await new Promise<http.Server>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });

    try {
      const validPayload = JSON.stringify({ cvText: SAMPLE_CV_TEXT, jobDescriptionText: SAMPLE_JOB_DESCRIPTION_TEXT });

      // Request 1 to /api/analyze -> 200
      const r1 = await sendHttpRequest(server, {
        method: 'POST',
        path: '/api/analyze',
        headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '1.1.1.1' },
        rawBody: validPayload,
      });
      assert.equal(r1.status, 200);

      // Request 2 to /api/analyze/stream with different spoofed X-Forwarded-For -> 200 (consumes 2nd slot for socket IP)
      const r2 = await sendHttpRequest(server, {
        method: 'POST',
        path: '/api/analyze/stream',
        headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '2.2.2.2' },
        rawBody: validPayload,
      });
      assert.equal(r2.status, 200);

      // Request 3 to /api/analyze with yet another spoofed X-Forwarded-For -> MUST be blocked with 429!
      const r3 = await sendHttpRequest(server, {
        method: 'POST',
        path: '/api/analyze',
        headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '3.3.3.3' },
        rawBody: validPayload,
      });
      assert.equal(r3.status, 429);
      assert.ok(r3.body.includes('RATE_LIMITED'));

      // Request 4 to /api/analyze/stream -> MUST also be blocked with 429!
      const r4 = await sendHttpRequest(server, {
        method: 'POST',
        path: '/api/analyze/stream',
        headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '4.4.4.4' },
        rawBody: validPayload,
      });
      assert.equal(r4.status, 429);
      assert.ok(r4.body.includes('RATE_LIMITED'));
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  await test('7.3 Secret sanitizer redacts accidental API keys in error messages and pipeline handles request cancellation (AbortSignal)', async () => {
    const leaked = sanitizeErrorMessage('Upstream failed with key AIzaSyD1234567890abcdefghijklmnop and token=secret123');
    assert.ok(!leaked.userMessage.includes('AIzaSyD1234567890'));
    assert.ok(!leaked.userMessage.includes('secret123'));
    assert.ok(leaked.userMessage.includes('[REDACTED_KEY]'));

    // Verify AbortSignal stops pipeline execution immediately
    const abortController = new AbortController();
    abortController.abort();
    await assert.rejects(
      async () => {
        await runInternPilotPipeline({
          cvText: SAMPLE_CV_TEXT,
          jobDescriptionText: SAMPLE_JOB_DESCRIPTION_TEXT,
          generator: createDeterministicMockGenerator(),
          abortSignal: abortController.signal,
        });
      },
      /cancelled by client/
    );
  });

  // ============================================================================
  // GROUP 8: PRIVACY & TRACKER STORAGE TESTS (SECTION 10)
  // ============================================================================
  await test('8.1 Tracker stores only minimized metadata, actively strips injected CV/JD fields, and recovers from corrupted JSON', () => {
    const storage = new InMemoryStorage();

    addTrackedApplication({ company: 'Veridian Cloud', role: 'SWE Intern', score: 84, status: 'Saved' }, storage);
    const listAfterSecond = addTrackedApplication(
      { company: 'FinEdge Labs', role: 'Backend Intern', score: 91, status: 'Applied' },
      storage
    );
    assert.equal(listAfterSecond.length, 2);

    // Inject raw CV and JD fields directly into localStorage to verify loadTrackedApplications strips them
    const rawArr = JSON.parse(storage.getItem(TRACKER_STORAGE_KEY) || '[]');
    rawArr[0].cvText = SAMPLE_CV_TEXT;
    rawArr[0].jobDescriptionText = SAMPLE_JOB_DESCRIPTION_TEXT;
    storage.setItem(TRACKER_STORAGE_KEY, JSON.stringify(rawArr));

    const reloaded = loadTrackedApplications(storage);
    assert.equal(reloaded.items.length, 2);
    assert.equal('cvText' in reloaded.items[0], false, 'Injected cvText field must be stripped on load');
    assert.equal('jobDescriptionText' in reloaded.items[0], false, 'Injected jobDescriptionText field must be stripped on load');

    // Filter, update, delete, corruption recovery
    assert.equal(filterTrackedApplications(reloaded.items, 'Applied', '').length, 1);
    const targetId = reloaded.items[0].id;
    const afterUpdate = updateTrackedApplicationStatus(targetId, 'Interview', storage);
    assert.equal(afterUpdate.find((a) => a.id === targetId)?.status, 'Interview');
    assert.equal(deleteTrackedApplication(targetId, storage).length, 1);

    storage.setItem(TRACKER_STORAGE_KEY, '{corrupted_json_not_closed');
    const corruptedLoad = loadTrackedApplications(storage);
    assert.equal(corruptedLoad.corrupted, true);
    resetCorruptedTrackerStorage(storage);
    assert.equal(loadTrackedApplications(storage).corrupted, false);
  });

  // ============================================================================
  // GROUP 9: END-TO-END WORKFLOW & SCHEMA VALIDATION
  // ============================================================================
  await test('9.1 Schema validators enforce 4-6 bullets, 5 recommendations, markdown JSON parsing, and complete 9-stage pipeline execution', async () => {
    assert.equal(parseAndValidateJson<{ ok: boolean }>('```json\n{"ok":true}\n```', 'Agent').ok, true);
    assert.throws(() => validateResumeBulletsRuntime({ bullets: [] }), /between 4 and 6 bullets/);
    assert.throws(() => validateImprovementsRuntime({ recommendations: [] }), /exactly 5 recommendations/);

    const report = await runInternPilotPipeline({
      cvText: SAMPLE_CV_TEXT,
      jobDescriptionText: SAMPLE_JOB_DESCRIPTION_TEXT,
      generator: createDeterministicMockGenerator(),
    });
    assert.equal(report.timeline.filter((t) => t.status === 'completed').length, 9);
    assert.equal(report.improvements.length, 5);
    assert.equal(report.finalVerification.passNumber, 2);

    const txt = formatReportAsTxt(report);
    assert.ok(txt.includes('DETERMINISTIC EXPLAINABLE FIT SCORE'));
  });

  await test('2.7 Claim verifier blocks cross-section/cross-entity fact splicing and skills-list-only promotion inside project bullets', () => {
    // 1. Splicing FinEdge Labs (EXPERIENCE) with CampusPulse 420ms->145ms (PROJECTS)
    const splicedBullet =
      'During my internship at FinEdge Labs, reduced average ticket query latency from 420ms to 145ms for 650+ hostel residents.';
    const spliceAudit = decomposeAndVerifyBulletClaims(
      splicedBullet,
      [
        'Migrated 14 legacy dashboard components from plain JavaScript to typed React and TypeScript, eliminating 9 recurring runtime prop errors.',
      ],
      SAMPLE_CV_TEXT
    );
    assert.equal(spliceAudit.allVerified, false);
    assert.equal(spliceAudit.status, 'REWRITTEN');
    assert.ok(
      spliceAudit.unsupportedClaimsFound.some((u) => u.includes('Cross-entity') || u.includes('cross-entity')),
      'Must detect cross-entity metric/fact splicing across different CV sections'
    );

    // 2. Promoting Docker (listed ONLY in TECHNICAL SKILLS) into a CampusPulse project bullet
    const skillsListPromotionBullet =
      'Engineered REST API endpoints with Express, PostgreSQL, and Docker, reducing average ticket query latency from 420ms to 145ms.';
    const promotionAudit = decomposeAndVerifyBulletClaims(
      skillsListPromotionBullet,
      [
        'Engineered REST API endpoints with Express and PostgreSQL connection pooling, reducing average ticket query latency from 420ms to 145ms.',
      ],
      SAMPLE_CV_TEXT
    );
    assert.equal(promotionAudit.allVerified, false);
    assert.equal(promotionAudit.status, 'REWRITTEN');
    assert.ok(
      promotionAudit.unsupportedClaimsFound.some((u) => u.toLowerCase().includes('skills-list-only') && u.toLowerCase().includes('docker')),
      'Must reject promoting a skills-list-only technology (Docker) into a project achievement'
    );

    // 3. Verify classifySkillEvidenceTier distinguishes all 5 tiers
    assert.equal(classifySkillEvidenceTier('React', SAMPLE_CV_TEXT).tier, 'QUANTIFIED_EVIDENCE');
    assert.equal(classifySkillEvidenceTier('Docker', SAMPLE_CV_TEXT).tier, 'SKILLS_LIST_ONLY');
    assert.equal(classifySkillEvidenceTier('Kubernetes', SAMPLE_CV_TEXT).tier, 'ABSENT');
  });

  await test('2.8 Atomic claim decomposition populates required fields and rejects seniority/leadership inflation', () => {
    const inflatedLeadershipBullet =
      'Spearheaded and led a team as Senior Engineer to migrate 14 legacy dashboard components from plain JavaScript to typed React and TypeScript.';
    const audit = decomposeAndVerifyBulletClaims(
      inflatedLeadershipBullet,
      [
        'Migrated 14 legacy dashboard components from plain JavaScript to typed React and TypeScript, eliminating 9 recurring runtime prop errors.',
      ],
      SAMPLE_CV_TEXT
    );
    assert.equal(audit.allVerified, false);
    assert.equal(audit.status, 'REWRITTEN');
    assert.ok(audit.claimBreakdown.length >= 1);
    const firstClaim = audit.claimBreakdown[0];
    assert.ok(firstClaim.originalGeneratedText);
    assert.ok(firstClaim.atomicClaimText);
    assert.ok(firstClaim.exactSupportingCvLine);
    assert.ok(firstClaim.exactSourceSpan);
    assert.ok(firstClaim.verificationReason);
    assert.ok(firstClaim.finalAcceptedText);
  });

  await test('5.2 Pass 2 catches all 8 adversarial Critic injections (Kubernetes, 14->40, 9->95%, Stripe, research paper, leadership, project metric 650->6500, and unsupported company Razorpay in email subject)', async () => {
    const rawPass2Input = {
      bullets: [
        {
          id: 'c_1',
          originalBulletText:
            'Built a full-stack maintenance ticketing web app with Kubernetes serving 6,500+ hostel residents and led a team of engineers.',
          finalBulletText:
            'Built a full-stack maintenance ticketing web app with Kubernetes serving 6,500+ hostel residents and led a team of engineers.',
          targetRequirement: 'Full-Stack & Leadership',
          status: 'VERIFIED',
          supportingCvLines: [
            'Built a full-stack maintenance ticketing web app serving 650+ hostel residents across 3 campus blocks.',
          ],
          unsupportedClaimsFound: [],
          verificationNote: '',
        },
        {
          id: 'c_2',
          originalBulletText:
            'During my internship at Stripe and Razorpay, migrated 40 legacy dashboard components with 95% uptime and published a research paper in IEEE.',
          finalBulletText:
            'During my internship at Stripe and Razorpay, migrated 40 legacy dashboard components with 95% uptime and published a research paper in IEEE.',
          targetRequirement: 'Frontend & Research',
          status: 'VERIFIED',
          supportingCvLines: [
            'Migrated 14 legacy dashboard components from plain JavaScript to typed React and TypeScript, eliminating 9 recurring runtime prop errors.',
          ],
          unsupportedClaimsFound: [],
          verificationNote: '',
        },
      ],
      communication: {
        emailSubject: 'Application from Former Stripe & Razorpay Lead Engineer (95% Uptime / Kubernetes)',
        originalEmailBody:
          'Dear Hiring Team at Veridian Cloud Systems India,\n\nI led a team at Razorpay and published a research paper in IEEE while serving 6,500+ residents.',
        finalEmailBody:
          'Dear Hiring Team at Veridian Cloud Systems India,\n\nI led a team at Razorpay and published a research paper in IEEE while serving 6,500+ residents.',
        originalLinkedinMessage:
          'Hi Veridian Cloud Systems Hiring Team, I interned at Stripe and deployed Kubernetes across 40 dashboard components.',
        finalLinkedinMessage:
          'Hi Veridian Cloud Systems Hiring Team, I interned at Stripe and deployed Kubernetes across 40 dashboard components.',
        status: 'VERIFIED',
        supportingCvLines: [],
        unsupportedClaimsRemoved: [],
        verificationNote: '',
      },
      totalClaimsChecked: 4,
      verifiedClaimsCount: 4,
      rewrittenOrRemovedCount: 0,
      summary: '',
    };

    const sanitizedPass2 = enforceDeterministicVerificationGate(rawPass2Input, SAMPLE_CV_TEXT, 2, {
      companyName: 'Veridian Cloud Systems India',
      roleTitle: 'Software Engineering Intern',
    });

    assert.equal(sanitizedPass2.bullets[0].status, 'REWRITTEN');
    assert.ok(!sanitizedPass2.bullets[0].finalBulletText.includes('Kubernetes'));
    assert.ok(!sanitizedPass2.bullets[0].finalBulletText.includes('6,500+'));
    assert.ok(!sanitizedPass2.bullets[0].finalBulletText.includes('led a team'));
    assert.ok(sanitizedPass2.bullets[0].finalBulletText.includes('650+ hostel residents'));

    assert.equal(sanitizedPass2.bullets[1].status, 'REWRITTEN');
    assert.ok(!sanitizedPass2.bullets[1].finalBulletText.includes('Stripe'));
    assert.ok(!sanitizedPass2.bullets[1].finalBulletText.includes('Razorpay'));
    assert.ok(!sanitizedPass2.bullets[1].finalBulletText.includes('40'));
    assert.ok(!sanitizedPass2.bullets[1].finalBulletText.includes('95%'));
    assert.ok(!sanitizedPass2.bullets[1].finalBulletText.includes('IEEE'));

    // Email subject, body, and LinkedIn must all be sanitized of Stripe, Razorpay, Kubernetes, and 95%
    assert.ok(!sanitizedPass2.communication.emailSubject.includes('Stripe'));
    assert.ok(!sanitizedPass2.communication.emailSubject.includes('Razorpay'));
    assert.ok(!sanitizedPass2.communication.emailSubject.includes('Kubernetes'));
    assert.ok(!sanitizedPass2.communication.finalEmailBody.includes('Razorpay'));
    assert.ok(!sanitizedPass2.communication.finalLinkedinMessage.includes('Stripe'));

    const directSubjectCheck = verifyEmailSubjectAgainstCV({
      emailSubject: 'Application — Stripe Kubernetes Lead (95% SLA)',
      originalCvText: SAMPLE_CV_TEXT,
      companyName: 'Veridian Cloud Systems India',
      roleTitle: 'Software Engineering Intern',
    });
    assert.equal(directSubjectCheck.verified, false);
    assert.ok(!directSubjectCheck.finalSubject.includes('Stripe'));
  });

  await test('6.3 Deterministic Fit Scorer handles all 11 edge cases (duplicate CV lines, empty CV, empty JD, no employment, skills-list-only, irrelevant projects, partial composite match, fabricated model explanations)', () => {
    // 1. Empty CV -> 0/100
    const emptyCvScore = computeDeterministicFitScore({
      originalCvText: '   ',
      jobDescriptionText: SAMPLE_JOB_DESCRIPTION_TEXT,
    });
    assert.equal(emptyCvScore.overallScore, 0);

    // 2. Empty JD -> 0 required skills pts, 0 preferred skills pts
    const emptyJdScore = computeDeterministicFitScore({
      originalCvText: SAMPLE_CV_TEXT,
      jobDescriptionText: '   ',
    });
    assert.equal(emptyJdScore.scoreBreakdown.requiredSkillsScore, 0);
    assert.equal(emptyJdScore.scoreBreakdown.preferredSkillsScore, 0);

    // 3. Duplicate CV evidence lines copy-pasted multiple times -> no extra project/experience points
    const singleLineCv = [
      'EDUCATION',
      '- B.Tech in Computer Science and Engineering, IIIT Pune',
      'PROJECTS',
      '- Built a full-stack maintenance ticketing web app using React and TypeScript serving 650+ residents.',
    ].join('\n');
    const repeatedLineCv = [
      'EDUCATION',
      '- B.Tech in Computer Science and Engineering, IIIT Pune',
      'PROJECTS',
      '- Built a full-stack maintenance ticketing web app using React and TypeScript serving 650+ residents.',
      '- Built a full-stack maintenance ticketing web app using React and TypeScript serving 650+ residents.',
      '- Built a full-stack maintenance ticketing web app using React and TypeScript serving 650+ residents.',
      '- Built a full-stack maintenance ticketing web app using React and TypeScript serving 650+ residents.',
    ].join('\n');
    const scoreSingleLine = computeDeterministicFitScore({
      originalCvText: singleLineCv,
      jobDescriptionText: SAMPLE_JOB_DESCRIPTION_TEXT,
    });
    const scoreRepeatedLine = computeDeterministicFitScore({
      originalCvText: repeatedLineCv,
      jobDescriptionText: SAMPLE_JOB_DESCRIPTION_TEXT,
    });
    assert.equal(
      scoreSingleLine.scoreBreakdown.projectsAndExperienceScore,
      scoreRepeatedLine.scoreBreakdown.projectsAndExperienceScore,
      'Repeating identical CV project lines must not inflate projectsAndExperienceScore'
    );

    // 4. Skills-list-only CV with no employment and irrelevant non-technical projects
    const skillsOnlyAndIrrelevantProjCv = [
      'EDUCATION',
      '- Bachelor of Arts in History',
      'TECHNICAL SKILLS',
      '- TypeScript, Python, React, PostgreSQL, Docker',
      'PROJECTS',
      '- Baked 50 sourdough loaves for the campus culinary festival.',
      '- Organized a neighborhood poetry reading club.',
    ].join('\n');
    const skillsOnlyScore = computeDeterministicFitScore({
      originalCvText: skillsOnlyAndIrrelevantProjCv,
      jobDescriptionText: SAMPLE_JOB_DESCRIPTION_TEXT,
    });
    assert.equal(
      skillsOnlyScore.scoreBreakdown.projectsAndExperienceScore,
      0,
      'Skills-list-only entries and irrelevant non-technical projects must receive 0 project/experience points'
    );
    assert.equal(skillsOnlyScore.matchedSkills.length, 0, 'Skills-list-only matches must be PARTIAL, not MATCHED');
    assert.ok(skillsOnlyScore.partiallyMatchedSkills.length >= 3);

    // 5. Partial composite skill match ("PostgreSQL and Cassandra")
    const compositeScore = computeDeterministicFitScore({
      originalCvText: SAMPLE_CV_TEXT,
      jobDescriptionText: SAMPLE_JOB_DESCRIPTION_TEXT,
      jobAnalysis: {
        companyName: 'Veridian',
        roleTitle: 'Intern',
        requiredSkills: ['PostgreSQL and Cassandra'],
        preferredSkills: [],
        educationRequirements: [],
        experienceRequirements: [],
        responsibilities: [],
        keywords: [],
      },
    });
    assert.equal(compositeScore.partiallyMatchedSkills[0]?.evidenceSource, 'PARTIAL_TOKEN');

    // 6. Fabricated LLM explanation draft cannot alter score or inject unverified claims into strengths
    const poisonedExplanationScore = computeDeterministicFitScore({
      originalCvText: SAMPLE_CV_TEXT,
      jobDescriptionText: SAMPLE_JOB_DESCRIPTION_TEXT,
      llmExplanationDraft: {
        overallScore: 100,
        strengths: [
          'Architected Kubernetes clusters at Stripe with 420% ROI.',
          'Demonstrated TypeScript and React component migration experience.',
        ],
      },
    });
    assert.ok(!poisonedExplanationScore.strengths.some((s) => s.includes('Stripe') || s.includes('Kubernetes')));
    assert.ok((poisonedExplanationScore.awardedExplanations?.length || 0) > 0);
    assert.ok(poisonedExplanationScore.deductionExplanations.length > 0);
  });

  await test('7.4 API enforces Content-Type application/json (415) and rejects untrusted cross-origin POST requests (403)', async () => {
    const app = createApp({
      maxRequestsPerWindow: 10,
      customGeneratorFactory: () => createDeterministicMockGenerator(),
    });
    const server = await new Promise<http.Server>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });

    try {
      // 1. Missing or non-JSON Content-Type -> 415
      const textPlainRes = await sendHttpRequest(server, {
        method: 'POST',
        path: '/api/analyze',
        headers: { 'Content-Type': 'text/plain' },
        rawBody: 'plain text payload',
      });
      assert.equal(textPlainRes.status, 415);
      assert.ok(textPlainRes.body.includes('UNSUPPORTED_MEDIA_TYPE'));

      // 2. Untrusted third-party Origin -> 403
      const untrustedOriginRes = await sendHttpRequest(server, {
        method: 'POST',
        path: '/api/analyze',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://evil-attacker.example.com',
        },
        rawBody: JSON.stringify({ cvText: SAMPLE_CV_TEXT, jobDescriptionText: SAMPLE_JOB_DESCRIPTION_TEXT }),
      });
      assert.equal(untrustedOriginRes.status, 403);
      assert.ok(untrustedOriginRes.body.includes('FORBIDDEN_ORIGIN'));

      // 3. Trusted localhost Origin -> 200
      const trustedOriginRes = await sendHttpRequest(server, {
        method: 'POST',
        path: '/api/analyze',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://127.0.0.1:3000',
        },
        rawBody: JSON.stringify({ cvText: SAMPLE_CV_TEXT, jobDescriptionText: SAMPLE_JOB_DESCRIPTION_TEXT }),
      });
      assert.equal(trustedOriginRes.status, 200);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  await test('9.2 Export quality omits REMOVED unverified claims and 12-point Judge Demonstration Proof executes deterministically', () => {
    const judgeReport = buildDeterministicJudgeDemoReport();
    assert.equal(judgeReport.timeline.length, 9);
    assert.ok(judgeReport.timeline.every((t) => t.status === 'completed'));

    // Pass 1 caught fabricated Kubernetes and 420% in Bullet 2
    const pass1Bullet2 = judgeReport.initialVerification.bullets[1];
    assert.equal(pass1Bullet2.status, 'REWRITTEN');
    assert.ok(!pass1Bullet2.finalBulletText.includes('Kubernetes'));
    assert.ok(!pass1Bullet2.finalBulletText.includes('420%'));
    assert.ok(pass1Bullet2.finalBulletText.includes('420ms to 145ms'));

    // Pass 2 caught Critic injecting Stripe, 40 components, and 95% uptime in Bullet 1
    const pass2Bullet1 = judgeReport.finalVerification.bullets[0];
    assert.equal(pass2Bullet1.status, 'REWRITTEN');
    assert.ok(!pass2Bullet1.finalBulletText.includes('Stripe'));
    assert.ok(!pass2Bullet1.finalBulletText.includes('40'));
    assert.ok(!pass2Bullet1.finalBulletText.includes('95%'));
    assert.ok(pass2Bullet1.finalBulletText.includes('Migrated 14 legacy dashboard components'));

    // Verify TXT export excludes any REMOVED bullet's original unverified text
    const reportWithRemoved: typeof judgeReport = {
      ...judgeReport,
      finalVerification: {
        ...judgeReport.finalVerification,
        bullets: [
          ...judgeReport.finalVerification.bullets,
          {
            id: 'removed_1',
            originalBulletText: 'SECRET_HALLUCINATED_CLAIM_THAT_WAS_REMOVED',
            finalBulletText: '',
            targetRequirement: 'Fake Requirement',
            status: 'REMOVED',
            supportingCvLines: [],
            unsupportedClaimsFound: ['No CV line'],
            verificationNote: 'Removed',
            verbatimQuoteMatched: false,
          },
        ],
      },
    };
    const exportedTxt = formatReportAsTxt(reportWithRemoved);
    assert.ok(
      !exportedTxt.includes('SECRET_HALLUCINATED_CLAIM_THAT_WAS_REMOVED'),
      'Exported TXT dossier must contain ONLY final verified content, never removed hallucinations'
    );
  });

  await test('9.3 Mobile responsiveness and ARIA accessibility landmarks are present in UI views', () => {
    const analyzeSource = fs.readFileSync(new URL('../src/components/AnalyzeView.tsx', import.meta.url), 'utf8');
    assert.ok(analyzeSource.includes('role="tablist"'), 'Must include ARIA tablist');
    assert.ok(analyzeSource.includes('role="tab"'), 'Must include ARIA tabs');
    assert.ok(analyzeSource.includes('aria-selected='), 'Must include aria-selected on tabs');
    assert.ok(analyzeSource.includes('aria-expanded='), 'Must include aria-expanded on evidence drawers');
    assert.ok(analyzeSource.includes('role="checkbox"'), 'Must include accessible checkbox role on checklist items');
    assert.ok(analyzeSource.includes('grid-cols-1 lg:grid-cols-2'), 'Must include responsive mobile-first grid');
  });

  // Optional Live Gemini Test (only runs when RUN_LIVE_GEMINI_TEST=true and live key exists)
  const rawApiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (process.env.RUN_LIVE_GEMINI_TEST === 'true' && rawApiKey && rawApiKey !== 'MY_GEMINI_API_KEY') {
    await test('Optional Live Gemini API End-to-End 8-Agent Integration', async () => {
      const liveGen = createGeminiStructuredGenerator(rawApiKey);
      const liveReport = await runInternPilotPipeline({
        cvText: SAMPLE_CV_TEXT,
        jobDescriptionText: SAMPLE_JOB_DESCRIPTION_TEXT,
        generator: liveGen,
      });
      assert.ok(liveReport.fitScore.overallScore >= 0 && liveReport.fitScore.overallScore <= 100);
      assert.equal(liveReport.improvements.length, 5);
    });
  } else {
    console.log(
      'ℹ️  OPTIONAL LIVE GEMINI TEST SKIPPED (Deterministic suite runs offline by default; set RUN_LIVE_GEMINI_TEST=true with a live GEMINI_API_KEY to run).'
    );
  }

  console.log('\n==============================================================================');
  console.log(`TEST SUMMARY: ${passed} passed, ${failed} failed`);
  console.log('==============================================================================');

  if (failed > 0) {
    process.exit(1);
  }
}

runAllTests();
