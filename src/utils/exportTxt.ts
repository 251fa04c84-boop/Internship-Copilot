import { FullAnalysisReport } from '../types/internpilot.ts';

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

  // 2. TAILORED & VERIFIED CV BULLETS (POST-CRITIC FINAL PASS)
  lines.push('2. FINAL VERIFIED TAILORED CV BULLETS (POST-CRITIC PASS 2)');
  lines.push(subDivider);
  lines.push(
    `Critic Scores: Relevance ${report.criticEvaluation.relevanceScoreBefore}/100 -> ${report.criticEvaluation.relevanceScoreAfter}/100 | Clarity ${report.criticEvaluation.clarityScoreBefore}/100 -> ${report.criticEvaluation.clarityScoreAfter}/100`
  );
  lines.push('');

  report.finalVerification.bullets.forEach((b, idx) => {
    lines.push(`[Bullet ${idx + 1}] [${b.status}] (Target: ${b.targetRequirement})`);
    if (b.status === 'REMOVED') {
      lines.push(`  Removed Claim: ${b.originalBulletText}`);
      lines.push(`  Reason: ${b.verificationNote}`);
    } else {
      lines.push(`  • ${b.finalBulletText}`);
      lines.push(`  Supporting CV Evidence:`);
      b.supportingCvLines.forEach((ev) => {
        lines.push(`    "${ev}"`);
      });
      if (b.unsupportedClaimsFound.length > 0) {
        lines.push(`  Auto-Corrected Unsupported Claims: ${b.unsupportedClaimsFound.join('; ')}`);
      }
    }
    lines.push('');
  });

  // 3. PERSONALIZED APPLICATION EMAIL & LINKEDIN MESSAGE
  lines.push('3. VERIFIED APPLICATION EMAIL & LINKEDIN OUTREACH');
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
  lines.push('');

  // 4. FIVE ACTIONABLE IMPROVEMENT RECOMMENDATIONS
  lines.push('4. FIVE ACTIONABLE GAP-CLOSURE RECOMMENDATIONS');
  lines.push(subDivider);
  report.improvements.forEach((rec, idx) => {
    lines.push(`${idx + 1}. [${rec.priority}] Gap Addressed: ${rec.gapAddressed}`);
    lines.push(`   Recommendation: ${rec.recommendation}`);
    lines.push(`   Concrete Action: ${rec.concreteAction}`);
    lines.push('');
  });

  lines.push(divider);
  lines.push(
    'Privacy Guarantee: Your CV stays in your browser and is sent only to Gemini for analysis (via stateless Express proxy with zero database or disk persistence).'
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
