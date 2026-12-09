import type { FullAnalysisReport } from '../types/internpilot.ts';

export function buildPlainLanguageSummary(report: FullAnalysisReport): {
  headline: string;
  explanationSentence: string;
  verifiedCount: number;
  rewrittenCount: number;
  removedCount: number;
} {
  const finalBullets = report.finalVerification.bullets;
  const pass1Bullets = report.initialVerification.bullets;

  let verifiedCount = 0;
  let rewrittenCount = 0;
  let removedCount = 0;
  const interceptedDetails: string[] = [];

  finalBullets.forEach((b, idx) => {
    const pass1Match = pass1Bullets[idx];
    const wasRewrittenInPass1 = pass1Match?.status === 'REWRITTEN';
    if (b.status === 'REMOVED') {
      removedCount += 1;
    } else if (b.status === 'REWRITTEN' || wasRewrittenInPass1) {
      rewrittenCount += 1;
    } else {
      verifiedCount += 1;
    }

    const combinedUnsupported = [
      ...(pass1Match?.unsupportedClaimsFound || []),
      ...(b.unsupportedClaimsFound || []),
    ];
    for (const item of combinedUnsupported) {
      if (!interceptedDetails.includes(item)) {
        interceptedDetails.push(item);
      }
    }
  });

  const headline = `${verifiedCount} bullets verified, ${rewrittenCount} rewritten, ${removedCount} removed, fit score ${report.fitScore.overallScore}/100`;

  const outreachStatus = report.finalVerification.communication.status;
  const outreachSummary = `Outreach verification: ${outreachStatus.toLowerCase()} after sentence-level checks against CV evidence.`;
  let explanationSentence =
    `All retained CV bullets passed the final evidence checks without requiring a rewrite or removal. ${outreachSummary}`;

  if (rewrittenCount > 0 || removedCount > 0) {
    const conciseReasons = interceptedDetails
      .slice(0, 3)
      .map((r) => r.replace(/^[^:]+:\s*/, ''))
      .join('; ');
    const bulletSummary =
      rewrittenCount > 0 && removedCount > 0
        ? `${rewrittenCount} bullet(s) were rewritten using supported CV evidence and ${removedCount} unsupported bullet(s) were removed (${conciseReasons || 'unsupported claims or metrics'}).`
        : rewrittenCount > 0
        ? `${rewrittenCount} bullet(s) were rewritten using supported CV evidence (${conciseReasons || 'unsupported claims or metrics'}).`
        : `${removedCount} bullet(s) were removed because supporting CV evidence was insufficient (${conciseReasons || 'unverified claim'}).`;
    explanationSentence = `${bulletSummary} ${outreachSummary}`;
  }

  return {
    headline,
    explanationSentence,
    verifiedCount,
    rewrittenCount,
    removedCount,
  };
}
