import type { FullAnalysisReport } from '../types/internpilot.ts';

/**
 * Formats the verified analysis report as a clean, readable plain-text (.TXT) dossier.
 * Guarantees that only final verified/sanitized content is exported (never rejected raw hallucinations).
 */
export function formatReportAsTxt(report: FullAnalysisReport): string {
  const lines: string[] = [];
  const divider = '='.repeat(76);
  const subDivider = '-'.repeat(76);

  lines.push(divider);
  lines.push('INTERNPILOT AI — EVIDENCE-VERIFIED INTERNSHIP APPLICATION DOSSIER');
  lines.push(`Generated At: ${report.generatedAt}`);
  lines.push(`Candidate: ${report.cvExtraction.candidateName}`);
  lines.push(`Target Role: ${report.jobAnalysis.roleTitle} at ${report.jobAnalysis.companyName}`);
  lines.push(divider);
  lines.push('');

  // 1. FIT SCORE
  lines.push('1. DETERMINISTIC EXPLAINABLE FIT SCORE (0-100 RUBRIC)');
  lines.push(subDivider);
  lines.push(`Overall Fit Score: ${report.fitScore.overallScore} / 100`);
  lines.push(
    `Breakdown: Required Skills (${report.fitScore.scoreBreakdown.requiredSkillsScore}/45) · Preferred Skills (${report.fitScore.scoreBreakdown.preferredSkillsScore}/15) · Projects & Experience (${report.fitScore.scoreBreakdown.projectsAndExperienceScore}/25) · Education (${report.fitScore.scoreBreakdown.educationAndFoundationsScore}/15)`
  );
  lines.push(`Note: ${report.fitScore.disclaimer}`);
  lines.push('');
  lines.push(`Summary: ${report.fitScore.scoreExplanation}`);
  if (report.fitScore.awardedExplanations && report.fitScore.awardedExplanations.length > 0) {
    lines.push('Awarded Points:');
    report.fitScore.awardedExplanations.forEach((a) => lines.push(`  + ${a}`));
  }
  if (report.fitScore.deductionExplanations && report.fitScore.deductionExplanations.length > 0) {
    lines.push('Deductions:');
    report.fitScore.deductionExplanations.forEach((d) => lines.push(`  - ${d}`));
  }
  lines.push('');
  lines.push(
    `Matched Skills (${report.fitScore.matchedSkills.length}): ${report.fitScore.matchedSkills.map((s) => s.skill).join(', ') || 'None'}`
  );
  lines.push(
    `Partially Matched Skills (${report.fitScore.partiallyMatchedSkills.length}): ${report.fitScore.partiallyMatchedSkills.map((s) => s.skill).join(', ') || 'None'}`
  );
  lines.push(
    `Missing Skills (${report.fitScore.missingSkills.length}): ${report.fitScore.missingSkills.map((s) => s.skill).join(', ') || 'None'}`
  );
  lines.push('');

  // 2. CANDIDATE-REVIEWED JOB REQUIREMENT PROVENANCE
  lines.push('2. JOB REQUIREMENT REVIEW LEDGER (SCORING ELIGIBILITY)');
  lines.push(subDivider);
  if (report.jobRequirementLedger) {
    lines.push(`Verified source matches: ${report.jobRequirementLedger.verifiedCount} | Unverified proposals: ${report.jobRequirementLedger.unverifiedCount} | Accepted for skill scoring: ${report.jobRequirementLedger.scoringReadyCount}`);
    lines.push('Only source-verified, candidate-accepted REQUIRED/PREFERRED entries are eligible for skill scoring.');
    report.jobRequirementLedger.requirements.forEach((item) => {
      lines.push(`[${item.reviewStatus}] [${item.category}] [Source: ${item.sourceStatus}] ${item.text}`);
      if (item.sourceExcerpt) lines.push(`  JD source (line ${item.sourceLine ?? 'unknown'}): "${item.sourceExcerpt}"`);
    });
  } else {
    lines.push('Requirement review ledger unavailable in this report; skill scoring review provenance cannot be confirmed from this export.');
  }
  lines.push('');

  // 3. INTERNSHIP ELIGIBILITY TRIAGE (SEPARATE FROM FIT SCORE)
  lines.push('3. INTERNSHIP ELIGIBILITY TRIAGE (DECISION SUPPORT ONLY)');
  lines.push(subDivider);
  if (report.eligibilityTriage) {
    const triage = report.eligibilityTriage;
    lines.push(`Hard gates: ${triage.hardGateCount} | Preferred: ${triage.preferredCount} | Unknown: ${triage.unknownCount} | CV evidence found: ${triage.evidenceFoundCount} | Not found in CV: ${triage.notFoundCount}`);
    triage.criteria.forEach((item) => {
      lines.push(`[${item.type}] [${item.state}] ${item.text}`);
      lines.push(`  JD source (line ${item.sourceLine}): "${item.sourceExcerpt}"`);
      if (item.cvEvidenceLine) lines.push(`  CV evidence: "${item.cvEvidenceLine}"`);
      lines.push(`  Assessment: ${item.rationale}`);
      lines.push(`  Next step: ${item.nextAction}`);
    });
    lines.push(triage.disclaimer);
  } else {
    lines.push('Eligibility triage is unavailable in this report.');
  }
  lines.push('');

  // 3. TAILORED & VERIFIED CV BULLETS (POST-CRITIC FINAL PASS — ONLY FINAL APPROVED CONTENT)
  lines.push('4. FINAL VERIFIED TAILORED CV BULLETS (POST-CRITIC PASS 2)');
  lines.push(subDivider);
  lines.push(
    `Critic Scores: Relevance ${report.criticEvaluation.relevanceScoreBefore}/100 -> ${report.criticEvaluation.relevanceScoreAfter}/100 | Clarity ${report.criticEvaluation.clarityScoreBefore}/100 -> ${report.criticEvaluation.clarityScoreAfter}/100`
  );
  lines.push('');

  const approvedBullets = report.finalVerification.bullets.filter(
    (b) => b.status !== 'REMOVED' && b.finalBulletText.trim().length > 0
  );

  approvedBullets.forEach((b, idx) => {
    lines.push(`[Bullet ${idx + 1}] [Verification Status: ${b.status}] (Target: ${b.targetRequirement})`);
    lines.push(`  • ${b.finalBulletText}`);
    lines.push(`  Supporting CV Evidence:`);
    b.supportingCvLines.forEach((ev) => {
      lines.push(`    "${ev}"`);
    });
    if (b.claimBreakdown && b.claimBreakdown.length > 0) {
      lines.push('  Claim-Level Evidence Audit:');
      b.claimBreakdown.forEach((claim, claimIdx) => {
        lines.push(`    [${claim.claimId || `claim_${claimIdx + 1}`}] [${claim.verificationStatus}] ${claim.atomicClaimText || claim.claimText}`);
        if (claim.exactSupportingCvLines.length > 0) {
          claim.exactSupportingCvLines.forEach((sourceLine) => lines.push(`      Supporting CV line: "${sourceLine}"`));
        } else {
          lines.push('      No supporting CV lines retained.');
        }
        if (claim.exactSourceSpan) {
          lines.push(`      Matched source span: "${claim.exactSourceSpan}"`);
        } else {
          lines.push('      No exact CV source span matched.');
        }
        claim.unsupportedPortions.forEach((portion) => lines.push(`      Unsupported: ${portion}`));
        if (claim.finalAcceptedText !== undefined) lines.push(`      Accepted text: ${claim.finalAcceptedText || '[none retained]'}`);
      });
    }
    lines.push('');
  });

  // 3. PERSONALIZED APPLICATION EMAIL & LINKEDIN MESSAGE
  lines.push('5. VERIFIED APPLICATION EMAIL & LINKEDIN OUTREACH');
  lines.push(subDivider);
  lines.push(`Verification Status: [${report.finalVerification.communication.status}]`);
  lines.push(`Email Subject: ${report.finalVerification.communication.emailSubject}`);
  lines.push('');
  lines.push('--- Email Body ---');
  lines.push(report.finalVerification.communication.finalEmailBody);
  lines.push('');
  lines.push('--- LinkedIn Outreach Message ---');
  lines.push(report.finalVerification.communication.finalLinkedinMessage);
  lines.push('');
  lines.push('Supporting CV Evidence for Outreach:');
  report.finalVerification.communication.supportingCvLines.forEach((ev) => {
    lines.push(`  "${ev}"`);
  });
  const appendCommunicationAudits = (label: string, audits: NonNullable<typeof report.finalVerification.communication.emailSentenceAudits>) => {
    lines.push(`${label} Sentence Evidence Audit:`);
    if (audits.length === 0) {
      lines.push('  No sentence-level audit records available.');
      return;
    }
    audits.forEach((audit, idx) => {
      lines.push(`  [${idx + 1}] [${audit.status}] ${audit.sentenceText}`);
      if (audit.finalSentenceText !== audit.sentenceText) {
        lines.push(`    Accepted text: ${audit.finalSentenceText || '[none retained]'}`);
      }
      audit.exactSupportingCvLines.forEach((sourceLine) => lines.push(`    Supporting CV line: "${sourceLine}"`));
      audit.unsupportedPortions.forEach((portion) => lines.push(`    Unsupported: ${portion}`));
      if (audit.exactSourceSpan) lines.push(`    Matched source span: "${audit.exactSourceSpan}"`);
    });
  };
  appendCommunicationAudits('Email', report.finalVerification.communication.emailSentenceAudits || []);
  appendCommunicationAudits('LinkedIn', report.finalVerification.communication.linkedinSentenceAudits || []);
  lines.push('');

  // 4. FIVE ACTIONABLE IMPROVEMENT RECOMMENDATIONS
  lines.push('6. FIVE ACTIONABLE GAP-CLOSURE RECOMMENDATIONS');
  lines.push(subDivider);
  report.improvements.forEach((rec, idx) => {
    lines.push(`${idx + 1}. [${rec.priority}] Gap Addressed: ${rec.gapAddressed}`);
    lines.push(`   Recommendation: ${rec.recommendation}`);
    lines.push(`   Concrete Action: ${rec.concreteAction}`);
    lines.push('');
  });

  lines.push(divider);
  lines.push(
    'Data Flow & Privacy Notice: The browser parses PDFs locally; extracted CV text and the job description are sent through the stateless Express verification proxy to the configured Google Gemini API. The application does not persist CV/JD content in browser storage, a server database, or server disk. The separate browser-based Tracker stores only application metadata (record ID, company, role, fit score, status, and timestamps) in localStorage; the theme preference is stored separately. Hosting and Gemini providers have separate retention policies; this application does not guarantee provider-side deletion or retention.'
  );
  lines.push(divider);

  return lines.join('\n');
}

export function triggerTxtDownload(filename: string, content: string): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
