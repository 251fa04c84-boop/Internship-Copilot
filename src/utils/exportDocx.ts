import {
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  TextRun,
} from 'docx';
import type { FullAnalysisReport, SentenceVerificationAudit, StructuredClaimVerificationResult } from '../types/internpilot.ts';

export interface VerifiedDocxDossierModel {
  title: string;
  candidateName: string;
  companyName: string;
  roleTitle: string;
  overallScore: number;
  communicationTone: string;
  requirementLedger: Array<{ text: string; category: string; sourceStatus: string; reviewStatus: string; sourceExcerpt: string | null; sourceLine: number | null }>;
  requirementLedgerSummary: string;
  eligibilityTriage: Array<{ text: string; type: string; state: string; sourceExcerpt: string; sourceLine: number; cvEvidenceLine: string | null; rationale: string; nextAction: string }>;
  eligibilityTriageSummary: string;
  activeBullets: Array<{
    index: number;
    status: 'VERIFIED' | 'REWRITTEN';
    targetRequirement: string;
    finalBulletText: string;
    supportingCvLines: string[];
    claimBreakdown: StructuredClaimVerificationResult[];
  }>;
  emailSubject: string;
  emailBody: string;
  linkedinMessage: string;
  emailSentenceAudits: SentenceVerificationAudit[];
  linkedinSentenceAudits: SentenceVerificationAudit[];
  improvements: Array<{
    index: number;
    priority: string;
    gapAddressed: string;
    recommendation: string;
    concreteAction: string;
  }>;
}

/**
 * Extracts strictly verified and rewritten content for the DOCX dossier.
 * Any bullet with status === 'REMOVED' or empty finalBulletText is excluded.
 */
export function buildVerifiedDocxDossierModel(
  report: FullAnalysisReport
): VerifiedDocxDossierModel {
  const activeBullets = report.finalVerification.bullets
    .filter((b) => b.status !== 'REMOVED' && b.finalBulletText.trim().length > 0)
    .map((b, idx) => ({
      index: idx + 1,
      status: (b.status === 'REWRITTEN' ? 'REWRITTEN' : 'VERIFIED') as 'VERIFIED' | 'REWRITTEN',
      targetRequirement: b.targetRequirement,
      finalBulletText: b.finalBulletText.trim(),
      supportingCvLines: b.supportingCvLines,
      claimBreakdown: b.claimBreakdown || [],
    }));

  return {
    title: 'INTERNPILOT AI — VERIFIED INTERNSHIP APPLICATION DOSSIER',
    candidateName: report.cvExtraction.candidateName || 'Candidate',
    companyName: report.jobAnalysis.companyName || 'Target Organization',
    roleTitle: report.jobAnalysis.roleTitle || 'Target Internship Role',
    overallScore: report.fitScore.overallScore,
    communicationTone: report.communicationTone || 'Professional',
    requirementLedger: (report.jobRequirementLedger?.requirements || []).map((item) => ({
      text: item.text,
      category: item.category,
      sourceStatus: item.sourceStatus,
      reviewStatus: item.reviewStatus,
      sourceExcerpt: item.sourceExcerpt,
      sourceLine: item.sourceLine,
    })),
    requirementLedgerSummary: report.jobRequirementLedger
      ? `Verified source matches: ${report.jobRequirementLedger.verifiedCount} | Unverified proposals: ${report.jobRequirementLedger.unverifiedCount} | Accepted for skill scoring: ${report.jobRequirementLedger.scoringReadyCount}`
      : 'Requirement review ledger unavailable; skill scoring review provenance cannot be confirmed from this export.',
    eligibilityTriage: (report.eligibilityTriage?.criteria || []).map((item) => ({ text: item.text, type: item.type, state: item.state, sourceExcerpt: item.sourceExcerpt, sourceLine: item.sourceLine, cvEvidenceLine: item.cvEvidenceLine, rationale: item.rationale, nextAction: item.nextAction })),
    eligibilityTriageSummary: report.eligibilityTriage
      ? `Hard gates: ${report.eligibilityTriage.hardGateCount} | Preferred: ${report.eligibilityTriage.preferredCount} | Unknown: ${report.eligibilityTriage.unknownCount} | CV evidence found: ${report.eligibilityTriage.evidenceFoundCount} | Not found in CV: ${report.eligibilityTriage.notFoundCount}`
      : 'Eligibility triage unavailable in this report.',
    activeBullets,
    emailSubject: report.finalVerification.communication.emailSubject,
    emailBody: report.finalVerification.communication.finalEmailBody,
    linkedinMessage: report.finalVerification.communication.finalLinkedinMessage,
    emailSentenceAudits: report.finalVerification.communication.emailSentenceAudits || [],
    linkedinSentenceAudits: report.finalVerification.communication.linkedinSentenceAudits || [],
    improvements: report.improvements.map((item, idx) => ({
      index: idx + 1,
      priority: item.priority,
      gapAddressed: item.gapAddressed,
      recommendation: item.recommendation,
      concreteAction: item.concreteAction,
    })),
  };
}

/**
 * Builds a Word Document instance from the verified dossier model.
 * Excludes all REMOVED claims.
 */
export function createVerifiedReportDocxDocument(report: FullAnalysisReport): {
  doc: Document;
  model: VerifiedDocxDossierModel;
  serializedTextPreview: string;
} {
  const model = buildVerifiedDocxDossierModel(report);
  const children: Paragraph[] = [];
  const textFragments: string[] = [];

  const pushParagraph = (para: Paragraph, plainText: string) => {
    children.push(para);
    if (plainText.trim()) {
      textFragments.push(plainText.trim());
    }
  };

  pushParagraph(
    new Paragraph({
      heading: HeadingLevel.HEADING_1,
      children: [new TextRun({ text: model.title, bold: true })],
    }),
    model.title
  );

  const metaLine = `Candidate: ${model.candidateName} | Target Role: ${model.roleTitle} at ${model.companyName} | Fit Score: ${model.overallScore}/100 | Tone: ${model.communicationTone}`;
  pushParagraph(
    new Paragraph({
      children: [new TextRun({ text: metaLine, italics: true })],
    }),
    metaLine
  );

  // Section 1: Candidate-reviewed JD requirement provenance
  pushParagraph(
    new Paragraph({
      heading: HeadingLevel.HEADING_2,
      children: [new TextRun({ text: '1. Job Requirement Review Ledger', bold: true })],
    }),
    '1. Job Requirement Review Ledger'
  );
  pushParagraph(
    new Paragraph({ children: [new TextRun({ text: model.requirementLedgerSummary })] }),
    model.requirementLedgerSummary
  );
  pushParagraph(
    new Paragraph({ children: [new TextRun({ text: 'Only source-verified, candidate-accepted REQUIRED/PREFERRED entries are eligible for skill scoring.' })] }),
    'Only source-verified, candidate-accepted REQUIRED/PREFERRED entries are eligible for skill scoring.'
  );
  if (model.requirementLedger.length === 0) {
    pushParagraph(new Paragraph({ children: [new TextRun({ text: 'No requirement ledger entries are available.' })] }), 'No requirement ledger entries are available.');
  }
  for (const item of model.requirementLedger) {
    const entry = `[${item.reviewStatus}] [${item.category}] [Source: ${item.sourceStatus}] ${item.text}`;
    pushParagraph(new Paragraph({ children: [new TextRun({ text: entry, bold: true })] }), entry);
    if (item.sourceExcerpt) {
      const source = `JD source (line ${item.sourceLine ?? 'unknown'}): "${item.sourceExcerpt}"`;
      pushParagraph(new Paragraph({ children: [new TextRun({ text: source, italics: true })] }), source);
    }
  }

  // Section 2: Internship Eligibility Triage — separate from fit score
  pushParagraph(
    new Paragraph({
      heading: HeadingLevel.HEADING_2,
      children: [new TextRun({ text: '2. Internship Eligibility Triage (Decision Support Only)', bold: true })],
    }),
    '2. Internship Eligibility Triage (Decision Support Only)'
  );
  pushParagraph(new Paragraph({ children: [new TextRun({ text: model.eligibilityTriageSummary })] }), model.eligibilityTriageSummary);
  for (const item of model.eligibilityTriage) {
    const criterion = `[${item.type}] [${item.state}] ${item.text}`;
    pushParagraph(new Paragraph({ children: [new TextRun({ text: criterion, bold: true })] }), criterion);
    const jdSource = `JD source (line ${item.sourceLine}): "${item.sourceExcerpt}"`;
    pushParagraph(new Paragraph({ children: [new TextRun({ text: jdSource, italics: true })] }), jdSource);
    if (item.cvEvidenceLine) {
      const cvSource = `CV evidence: "${item.cvEvidenceLine}"`;
      pushParagraph(new Paragraph({ children: [new TextRun({ text: cvSource, italics: true })] }), cvSource);
    }
    pushParagraph(new Paragraph({ children: [new TextRun({ text: item.rationale })] }), item.rationale);
    pushParagraph(new Paragraph({ children: [new TextRun({ text: `Next step: ${item.nextAction}` })] }), `Next step: ${item.nextAction}`);
  }
  pushParagraph(new Paragraph({ children: [new TextRun({ text: 'Decision support only. Missing CV evidence is unknown, not proof of ineligibility.' })] }), 'Decision support only. Missing CV evidence is unknown, not proof of ineligibility.');

  // Section 2: Verified Tailored CV Bullets (REMOVED bullets excluded)
  pushParagraph(
    new Paragraph({
      heading: HeadingLevel.HEADING_2,
      children: [new TextRun({ text: '3. Verified Tailored CV Bullets (Pass 2 Audited)', bold: true })],
    }),
    '2. Verified Tailored CV Bullets (Pass 2 Audited)'
  );

  if (model.activeBullets.length === 0) {
    pushParagraph(
      new Paragraph({
        children: [new TextRun({ text: 'No verified bullets available for export.' })],
      }),
      'No verified bullets available for export.'
    );
  } else {
    for (const b of model.activeBullets) {
      const bulletHeader = `[${b.index}] [${b.status}] Target Requirement: ${b.targetRequirement}`;
      pushParagraph(
        new Paragraph({
          children: [new TextRun({ text: bulletHeader, bold: true })],
        }),
        bulletHeader
      );

      const bulletLine = `• ${b.finalBulletText}`;
      pushParagraph(
        new Paragraph({
          children: [new TextRun({ text: bulletLine })],
        }),
        bulletLine
      );

      for (const ev of b.supportingCvLines) {
        const evText = `   CV Evidence: "${ev}"`;
        pushParagraph(
          new Paragraph({
            children: [new TextRun({ text: evText, italics: true })],
          }),
          evText
        );
      }

      if (b.claimBreakdown.length > 0) {
        const auditHeading = '   Claim-Level Evidence Audit:';
        pushParagraph(new Paragraph({ children: [new TextRun({ text: auditHeading, bold: true })] }), auditHeading);
        for (let claimIdx = 0; claimIdx < b.claimBreakdown.length; claimIdx++) {
          const claim = b.claimBreakdown[claimIdx];
          const claimLine = `   [${claim.claimId || `claim_${claimIdx + 1}`}] [${claim.verificationStatus}] ${claim.atomicClaimText || claim.claimText}`;
          pushParagraph(new Paragraph({ children: [new TextRun({ text: claimLine, bold: true })] }), claimLine);
          if (claim.exactSupportingCvLines.length > 0) {
            for (const sourceLine of claim.exactSupportingCvLines) {
              const sourceText = `      Claim CV Evidence: "${sourceLine}"`;
              pushParagraph(new Paragraph({ children: [new TextRun({ text: sourceText, italics: true })] }), sourceText);
            }
          } else {
            const missingEvidenceText = '      No supporting CV lines retained.';
            pushParagraph(new Paragraph({ children: [new TextRun({ text: missingEvidenceText, color: '9A3412' })] }), missingEvidenceText);
          }
          if (claim.exactSourceSpan) {
            const spanText = `      Matched source span: "${claim.exactSourceSpan}"`;
            pushParagraph(new Paragraph({ children: [new TextRun({ text: spanText })] }), spanText);
          } else {
            const missingSpanText = '      No exact CV source span matched.';
            pushParagraph(new Paragraph({ children: [new TextRun({ text: missingSpanText, color: '9A3412' })] }), missingSpanText);
          }
          for (const portion of claim.unsupportedPortions) {
            const unsupportedText = `      Unsupported: ${portion}`;
            pushParagraph(new Paragraph({ children: [new TextRun({ text: unsupportedText, color: '9A3412' })] }), unsupportedText);
          }
          if (claim.finalAcceptedText !== undefined) {
            const acceptedText = `      Accepted text: ${claim.finalAcceptedText || '[none retained]'}`;
            pushParagraph(new Paragraph({ children: [new TextRun({ text: acceptedText })] }), acceptedText);
          }
        }
      }
    }
  }

  // Section 2: Verified Application Email
  pushParagraph(
    new Paragraph({
      heading: HeadingLevel.HEADING_2,
      children: [new TextRun({ text: '4. Verified Internship Application Email', bold: true })],
    }),
    '3. Verified Internship Application Email'
  );

  const subjText = `Subject: ${model.emailSubject}`;
  pushParagraph(
    new Paragraph({
      children: [new TextRun({ text: subjText, bold: true })],
    }),
    subjText
  );

  for (const paraLine of model.emailBody.split(/\n+/)) {
    const trimmed = paraLine.trim();
    if (!trimmed) continue;
    pushParagraph(
      new Paragraph({
        children: [new TextRun({ text: trimmed })],
      }),
      trimmed
    );
  }

  const appendSentenceAudits = (heading: string, audits: SentenceVerificationAudit[]) => {
    const title = `   ${heading} Sentence Evidence Audit`;
    pushParagraph(new Paragraph({ children: [new TextRun({ text: title, bold: true })] }), title);
    if (audits.length === 0) {
      const empty = '      No sentence-level audit records available.';
      pushParagraph(new Paragraph({ children: [new TextRun({ text: empty })] }), empty);
      return;
    }
    audits.forEach((audit, idx) => {
      const sentence = `      [${idx + 1}] [${audit.status}] ${audit.sentenceText}`;
      pushParagraph(new Paragraph({ children: [new TextRun({ text: sentence, bold: true })] }), sentence);
      if (audit.finalSentenceText !== audit.sentenceText) {
        const accepted = `         Accepted text: ${audit.finalSentenceText || '[none retained]'}`;
        pushParagraph(new Paragraph({ children: [new TextRun({ text: accepted })] }), accepted);
      }
      for (const sourceLine of audit.exactSupportingCvLines) {
        const evidence = `         Supporting CV line: "${sourceLine}"`;
        pushParagraph(new Paragraph({ children: [new TextRun({ text: evidence, italics: true })] }), evidence);
      }
      for (const portion of audit.unsupportedPortions) {
        const unsupported = `         Unsupported: ${portion}`;
        pushParagraph(new Paragraph({ children: [new TextRun({ text: unsupported, color: '9A3412' })] }), unsupported);
      }
      if (audit.exactSourceSpan) {
        const span = `         Matched source span: "${audit.exactSourceSpan}"`;
        pushParagraph(new Paragraph({ children: [new TextRun({ text: span })] }), span);
      }
    });
  };
  appendSentenceAudits('Email', model.emailSentenceAudits);

  // Section 3: Verified LinkedIn Outreach Note
  pushParagraph(
    new Paragraph({
      heading: HeadingLevel.HEADING_2,
      children: [new TextRun({ text: '5. Verified LinkedIn Outreach Note', bold: true })],
    }),
    '4. Verified LinkedIn Outreach Note'
  );

  pushParagraph(
    new Paragraph({
      children: [new TextRun({ text: model.linkedinMessage })],
    }),
    model.linkedinMessage
  );
  appendSentenceAudits('LinkedIn', model.linkedinSentenceAudits);

  // Section 4: 5-Item Gap-Closure Checklist
  pushParagraph(
    new Paragraph({
      heading: HeadingLevel.HEADING_2,
      children: [new TextRun({ text: '6. Actionable 5-Item Gap-Closure Checklist', bold: true })],
    }),
    '5. Actionable 5-Item Gap-Closure Checklist'
  );

  for (const item of model.improvements) {
    const itemLine = `${item.index}. [${item.priority}] ${item.recommendation} (Addresses Gap: ${item.gapAddressed})`;
    pushParagraph(
      new Paragraph({
        children: [new TextRun({ text: itemLine, bold: true })],
      }),
      itemLine
    );

    const actionLine = `   Action: ${item.concreteAction}`;
    pushParagraph(
      new Paragraph({
        children: [new TextRun({ text: actionLine })],
      }),
      actionLine
    );
  }

  const privacyNotice = 'Data Flow & Privacy Notice: PDFs are parsed in the browser. Extracted CV text and the job description are sent through the stateless Express verification proxy to the configured Google Gemini API. The application does not persist CV/JD content in browser storage, a server database, or server disk. The separate browser-based Tracker stores only application metadata (record ID, company, role, fit score, status, and timestamps) in localStorage; the theme preference is stored separately. Hosting and Gemini providers have separate retention policies; this application does not guarantee provider-side deletion or retention.';
  pushParagraph(
    new Paragraph({
      children: [new TextRun({ text: privacyNotice, italics: true, color: '475569' })],
    }),
    privacyNotice
  );

  const doc = new Document({
    sections: [
      {
        properties: {},
        children,
      },
    ],
  });

  return {
    doc,
    model,
    serializedTextPreview: textFragments.join('\n'),
  };
}

/**
 * Generates a Node.js Buffer containing the packaged .docx ZIP file.
 */
export async function generateReportDocxBuffer(report: FullAnalysisReport): Promise<{
  buffer: Buffer;
  model: VerifiedDocxDossierModel;
  serializedTextPreview: string;
}> {
  const { doc, model, serializedTextPreview } = createVerifiedReportDocxDocument(report);
  const buffer = await Packer.toBuffer(doc);
  return { buffer, model, serializedTextPreview };
}

/**
 * Generates a browser Blob and triggers a .docx file download.
 */
export async function triggerDocxDownload(
  filename: string,
  report: FullAnalysisReport
): Promise<void> {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const { doc } = createVerifiedReportDocxDocument(report);
  const blob = await Packer.toBlob(doc);
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename.endsWith('.docx') ? filename : `${filename}.docx`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
