import { chromium } from 'playwright';

const baseURL = process.env.BASE_URL || 'http://127.0.0.1:3456';
const browser = await chromium.launch({ headless: true });

function buildRaceTestPdf() {
  const text = 'PDF RACE TEST CANDIDATE React Node.js automated testing';
  const stream = `BT /F1 12 Tf 72 720 Td (${text}) Tj ET`;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`,
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (let index = 0; index < objects.length; index += 1) {
    offsets.push(Buffer.byteLength(pdf));
    pdf += `${index + 1} 0 obj\n${objects[index]}\nendobj\n`;
  }
  const xrefOffset = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets.slice(1)) {
    pdf += `${String(offset).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return Buffer.from(pdf, 'ascii');
}

try {
  const page = await browser.newPage({ viewport: { width: 320, height: 800 } });
  // Seed a synthetic Supabase session so this offline browser test can exercise
  // authenticated analysis UI without contacting Supabase or using real credentials.
  await page.addInitScript(() => {
    localStorage.setItem('sb-ci-test-auth-token', JSON.stringify({
      access_token: 'ci-browser-smoke-access-token',
      token_type: 'bearer',
      expires_in: 3600,
      expires_at: 4102444800,
      refresh_token: 'ci-browser-smoke-refresh-token',
      user: {
        id: '00000000-0000-4000-8000-000000000001',
        aud: 'authenticated',
        role: 'authenticated',
        email: 'browser-smoke@example.test',
        app_metadata: { provider: 'email', providers: ['email'] },
        user_metadata: {},
        created_at: '2026-01-01T00:00:00.000Z',
      },
    }));
  });
  let demoAnalysisRequests = 0;
  page.on('request', (request) => {
    if (request.method() === 'POST' && request.url().endsWith('/api/analyze/stream')) demoAnalysisRequests += 1;
  });
  await page.goto(baseURL, { waitUntil: 'domcontentloaded' });
  await page.getByRole('heading', { name: /Tailor your internship application to the role/i }).waitFor();

  // Unauthenticated users must receive a clear sign-in prompt without fake
  // RUNNING agent states or a request to the analysis endpoint.
  const guestPage = await browser.newPage({ viewport: { width: 360, height: 900 } });
  let guestAnalysisRequests = 0;
  guestPage.on('request', (request) => {
    if (request.method() === 'POST' && request.url().endsWith('/api/analyze/stream')) guestAnalysisRequests += 1;
  });
  await guestPage.goto(baseURL, { waitUntil: 'domcontentloaded' });
  await guestPage.getByRole('button', { name: 'Analyze my CV' }).click();
  await guestPage.locator('#cv-textarea').fill('Alex Rao\\nB.Tech Computer Science student\\nSkills: Java, SQL, Git\\nBuilt a Java attendance tracker using SQL joins.');
  await guestPage.locator('#jd-textarea').fill('Software Engineering Intern. Required: Java, SQL, Git. Responsibilities include software development, testing, and code review.');
  await guestPage.getByRole('button', { name: 'Analyze my fit' }).click();
  const guestConsent = guestPage.getByRole('dialog', { name: 'Before you send your data' });
  await guestConsent.getByRole('button', { name: 'Continue and send for analysis' }).click();
  await guestPage.getByRole('heading', { name: 'Sign in to run your analysis' }).waitFor();
  await guestPage.getByRole('button', { name: 'Analyze my fit' }).waitFor({ state: 'visible' });
  if (await guestPage.getByRole('button', { name: 'Analyze my fit' }).isDisabled()) {
    throw new Error('The analysis action should be available again after the sign-in prompt.');
  }
  if (guestAnalysisRequests !== 0) {
    throw new Error('Unauthenticated analysis must not send CV/JD data to the analysis endpoint.');
  }
  if (await guestPage.getByText('Agent A', { exact: true }).count() !== 0 ||
      await guestPage.getByText('Agent B', { exact: true }).count() !== 0) {
    throw new Error('Unauthenticated analysis must not display agents as running.');
  }
  if (!(await guestPage.locator('#cv-textarea').inputValue()).includes('Alex Rao') ||
      !(await guestPage.locator('#jd-textarea').inputValue()).includes('Software Engineering Intern')) {
    throw new Error('Authentication prompt must preserve the entered CV and job description.');
  }
  await guestPage.close();

  for (const width of [320, 360, 375, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await page.waitForTimeout(100);
    const layout = await page.evaluate(() => ({
      viewport: window.innerWidth,
      document: document.documentElement.scrollWidth,
      body: document.body.scrollWidth,
      offenders: [...document.querySelectorAll('body *')]
        .map((element) => {
          const rect = element.getBoundingClientRect();
          const style = getComputedStyle(element);
          return {
            tag: element.tagName.toLowerCase(),
            className: typeof element.className === 'string' ? element.className : '',
            text: (element.textContent || '').trim().slice(0, 70),
            left: Math.round(rect.left * 100) / 100,
            right: Math.round(rect.right * 100) / 100,
            width: Math.round(rect.width * 100) / 100,
            position: style.position,
          };
        })
        .filter((item) => item.right > window.innerWidth || item.left < 0)
        .slice(0, 12),
    }));
    if (layout.document > width || layout.body > width) {
      throw new Error(`Horizontal overflow at ${width}px: ${JSON.stringify(layout)}`);
    }
    const nav = page.getByRole('navigation', { name: 'Primary Navigation' });
    if (width < 640) {
      await page.getByRole('button', { name: 'Open navigation menu' }).click();
    }
    await nav.getByRole('link', { name: 'Home' }).waitFor();
    if (await nav.getByRole('link', { name: 'Analyze' }).count() !== 1) {
      throw new Error('The Analyze navigation link must remain available alongside the Home hero action.');
    }
    if (await page.getByRole('button', { name: /Switch to (light|dark) theme/i }).count() !== 1) {
      throw new Error('The global header must contain exactly one theme toggle.');
    }
    if (await page.getByRole('button', { name: 'New Analysis' }).count() !== 0) {
      throw new Error('The duplicate New Analysis header action must be removed.');
    }
    if (width < 640) {
      await page.getByRole('button', { name: 'Close navigation menu' }).click();
    }
  }

  await page.getByRole('navigation', { name: 'Primary Navigation' }).getByRole('link', { name: 'About' }).click();
  await page.getByRole('heading', { name: 'About InternPilot AI' }).waitFor();
  await page.getByText(/After:.*420ms to 145ms/).waitFor();
  await page.getByRole('navigation', { name: 'Primary Navigation' }).getByRole('link', { name: 'Home' }).click();

  await page.setViewportSize({ width: 320, height: 900 });
  await page.getByRole('button', { name: 'Analyze my CV' }).click();
  await page.locator('#cv-textarea').waitFor();
  await page.locator('#jd-textarea').waitFor();

  // A deterministic demo report must disappear as soon as its source CV changes.
  await page.getByRole('button', { name: 'Try with a sample CV' }).click();
  await page.locator('#step-3-results').waitFor();
  await page.getByText('Sample result:', { exact: false }).waitFor();
  await page.getByRole('status').filter({ hasText: 'Sample result:' }).filter({ hasText: 'a pre-written example, not generated from your CV.' }).waitFor();

  // The results summary must explain when the displayed fit score is provisional.
  const provisionalNoticeTitle = page.locator('#step-3-results')
    .getByText('Provisional fit score — job requirements still need your review.', { exact: true });
  await provisionalNoticeTitle.waitFor();
  const provisionalNotice = provisionalNoticeTitle.locator('xpath=..');
  const initialNoticeText = await provisionalNotice.textContent();
  const initialNoticeCounts = initialNoticeText?.match(/(\d+) of 15 extracted requirements are pending review; (\d+) source-verified requirements are currently approved for skill scoring/);
  if (!initialNoticeCounts || Number(initialNoticeCounts[1]) <= 0 || Number(initialNoticeCounts[2]) <= 0) {
    throw new Error(`The provisional-score notice must show non-zero pending and approved counts; received: ${initialNoticeText}`);
  }
  const initialApprovedRequirementCount = Number(initialNoticeCounts[2]);

  await page.getByRole('heading', { name: 'Internship Eligibility Triage' }).waitFor();
  const scoreBeforeEligibilityReview = await page.getByRole('tab', { name: /Fit Score/ }).textContent();
  await page.getByRole('button', { name: 'Confirm (self-reported)' }).first().click();
  await page.getByText('Candidate self-report — not independently verified by the CV.').waitFor();
  const scoreAfterEligibilityReview = await page.getByRole('tab', { name: /Fit Score/ }).textContent();
  if (scoreAfterEligibilityReview !== scoreBeforeEligibilityReview) {
    throw new Error('Eligibility self-report must not change the deterministic fit score.');
  }

  // Detailed verification, critic, and secondary panels stay collapsed until requested.
  const auditDisclosure = page.locator('#step-3-results').locator('details').filter({ hasText: 'How this was checked' }).first();
  if (await auditDisclosure.getAttribute('open') !== null) {
    throw new Error('The detailed audit disclosure must be collapsed by default after a completed run.');
  }
  await auditDisclosure.locator('summary').filter({ hasText: /^How this was checked$/ }).first().click();
  await page.getByText('Review job requirements and scoring decisions').click();

  // Candidate review changes must invalidate the displayed report's score and exports.
  await page.getByRole('heading', { name: 'Job Description Evidence Ledger' }).waitFor();
  const scoreTab = page.getByRole('tab', { name: /Fit Score/ });
  const baselineScoreLabel = await scoreTab.textContent();
  const dockerRow = page.locator('#step-3-results')
    .getByText('Docker', { exact: true })
    .first()
    .locator('xpath=../../..');
  await dockerRow.getByRole('button', { name: 'Reject' }).click();
  await page.getByRole('status').getByText(/Requirement decisions changed/i).waitFor();
  for (const [name, label] of [
    ['TXT export', 'Export Verified Dossier as plain text file'],
    ['DOCX export', 'Export Verified Dossier as Word DOCX file'],
    ['Tracker save', 'Save to Application Tracker'],
  ]) {
    const action = page.getByRole('button', { name: label });
    if (!(await action.isDisabled())) {
      throw new Error(`${name} must be disabled while candidate requirement decisions are pending recalculation.`);
    }
  }
  const recalculateDemoButton = page.getByRole('button', { name: 'Recalculate sample score' });
  await recalculateDemoButton.waitFor();
  await recalculateDemoButton.click();

  const recalculatedNoticeText = await provisionalNotice.textContent();
  const recalculatedNoticeCounts = recalculatedNoticeText?.match(/(\d+) of 15 extracted requirements are pending review; (\d+) source-verified requirements are currently approved for skill scoring/);
  if (!recalculatedNoticeCounts
    || Number(recalculatedNoticeCounts[1]) <= 0
    || Number(recalculatedNoticeCounts[2]) !== initialApprovedRequirementCount - 1) {
    throw new Error(`The provisional-score notice must update its approved count after rejecting Docker; received: ${recalculatedNoticeText}`);
  }

  await page.getByRole('tab', { name: /Tailored Bullets/ }).click();
  await page.getByRole('button', { name: 'Copy All Verified Bullets' }).waitFor();
  await page.getByRole('button', { name: 'Download Bullets' }).waitFor();
  await page.getByRole('tab', { name: /Email \/ Message/ }).click();
  await page.getByRole('button', { name: 'Copy Email' }).waitFor();
  await page.getByRole('button', { name: 'Download Email' }).waitFor();
  await page.getByRole('tab', { name: /Fit Score/ }).click();
  await page.getByRole('status').getByText(/Requirement decisions changed/i).waitFor({ state: 'detached' });
  const recalculatedScoreLabel = await scoreTab.textContent();
  if (recalculatedScoreLabel === baselineScoreLabel) {
    throw new Error('Offline candidate review must update the displayed deterministic fit score.');
  }

  // Verify real browser download events and file extensions for both dossier formats.
  for (const [label, extension] of [
    ['Export Verified Dossier as plain text file', '.txt'],
    ['Export Verified Dossier as Word DOCX file', '.docx'],
  ]) {
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: label }).click();
    const download = await downloadPromise;
    if (!download.suggestedFilename().toLowerCase().endsWith(extension)) {
      throw new Error(`Expected ${extension} dossier download, received ${download.suggestedFilename()}.`);
    }
  }
  if (demoAnalysisRequests !== 0) {
    throw new Error('Offline Judge Demo recalculation must not call the Gemini analysis endpoint.');
  }

  await page.locator('#cv-textarea').fill('Updated candidate source text. This invalidates the previous evidence report.');
  await page.locator('#step-3-results').waitFor({ state: 'detached' });

  // Use explicit synthetic inputs so this test exercises the run/cancel UI,
  // independent of whichever sample data happens to be preloaded.
  await page.locator('#cv-textarea').fill(
    'TEST CANDIDATE\nEDUCATION\nBSc Computer Science, expected graduation 2027.\nPROJECTS\nCampus Application Portal\nBuilt a React application with reusable components and a Node.js REST API.\nImplemented API routes, input validation, and error handling for student workflows.\nWrote automated tests for core application flows and documented setup instructions.\nUsed Git for version control and collaborated through reviewed changes.'
  );
  await page.locator('#jd-textarea').fill(
    'Software Engineering Intern role. The candidate will build and maintain web application features, implement REST APIs, write automated tests, review code, debug issues, and document technical changes. Required skills include React, Node.js, JavaScript, REST APIs, Git, and automated testing.'
  );
  const analyzeReadyButton = page.getByRole('button', { name: 'Analyze my fit' });
  await analyzeReadyButton.waitFor({ state: 'visible' });
  await page.getByRole('group', { name: 'Communication Tone Selector' }).waitFor({ state: 'visible' });
  if (await analyzeReadyButton.isDisabled()) {
    throw new Error('Analyze action must be enabled after valid synthetic CV and job-description inputs are entered.');
  }
  if ((await page.locator('#cv-textarea').inputValue()).trim().length < 80 ||
      (await page.locator('#jd-textarea').inputValue()).trim().length < 60) {
    throw new Error('Synthetic CV/JD inputs must satisfy client-side minimum lengths before the request-race test.');
  }

  let requestCount = 0;
  await page.route('**/api/analyze/stream', async (route) => {
    requestCount += 1;
    if (requestCount === 1 || requestCount === 3 || requestCount === 4) {
      await new Promise((resolve) => setTimeout(resolve, requestCount === 1 ? 8000 : 1500));
      try {
        await route.fulfill({ status: 200, contentType: 'application/x-ndjson', body: '' });
      } catch {
        // Expected when the browser aborts a request during cancellation or input replacement.
      }
      return;
    }
    await route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: JSON.stringify({ error: 'Preview retry check: request reached the server.' }),
    });
  });

  const runButton = page.getByRole('button', { name: /Analyze my fit/i });
  const confirmFreshTransfer = async () => {
    const dialog = page.getByRole('dialog', { name: 'Before you send your data' });
    await dialog.waitFor();
    await dialog.getByRole('button', { name: 'Continue and send for analysis' }).click();
  };
  const firstRequest = page.waitForRequest(
    (request) => request.method() === 'POST' && request.url().endsWith('/api/analyze/stream'),
    { timeout: 10000 }
  );
  await runButton.click();
  const consentDialog = page.getByRole('dialog', { name: 'Before you send your data' });
  await consentDialog.waitFor();
  const analyzeButton = runButton;
  const consentButtons = consentDialog.getByRole('button');
  await consentButtons.first().waitFor();
  await page.keyboard.press('Shift+Tab');
  if (await consentButtons.last().evaluate((element) => element !== document.activeElement)) {
    throw new Error('Shift+Tab must wrap focus to the last control in the consent dialog.');
  }
  await page.keyboard.press('Tab');
  if (await consentButtons.first().evaluate((element) => element !== document.activeElement)) {
    throw new Error('Tab must wrap focus to the first control in the consent dialog.');
  }
  await page.keyboard.press('Escape');
  if (await consentDialog.count() !== 0 || await analyzeButton.evaluate((element) => element !== document.activeElement)) {
    throw new Error('Escape must close consent and restore focus to the Analyze button.');
  }
  await runButton.click();
  await consentDialog.waitFor();
  const consentDisclosure = await consentDialog.textContent();
  if (!consentDisclosure?.includes('not automatically saved to the Tracker or browser storage')
    || !consentDisclosure.includes('optional notes that you choose to save')
    || !consentDisclosure.includes('cannot guarantee provider-side deletion')) {
    throw new Error(`The transfer confirmation must accurately disclose app storage and provider retention boundaries; received: ${consentDisclosure}`);
  }
  if (requestCount !== 0) {
    throw new Error('CV/JD data must not be sent before explicit transfer confirmation.');
  }
  await consentDialog.getByRole('button', { name: 'Cancel' }).click();
  if (requestCount !== 0 || await consentDialog.count() !== 0) {
    throw new Error('Cancelling data-transfer confirmation must close the dialog without sending CV/JD data.');
  }
  await runButton.click();
  const confirmedDialog = page.getByRole('dialog', { name: 'Before you send your data' });
  await confirmedDialog.waitFor();
  await confirmedDialog.getByRole('button', { name: 'Continue and send for analysis' }).click();
  await firstRequest;
  const cancelButton = page.getByRole('button', { name: /Cancel current analysis/i });
  await cancelButton.waitFor();
  await cancelButton.click();
  await page.getByText('Analysis cancelled. You can safely retry.').waitFor();
  await runButton.waitFor();
  await runButton.click();
  await confirmFreshTransfer();
  await page.getByText('Preview retry check: request reached the server.').waitFor();
  if (requestCount !== 2) {
    throw new Error(`Expected 2 analysis attempts after cancellation and retry; received ${requestCount}.`);
  }

  // Editing either source while a request is in flight must abort that request,
  // clear running state, and prevent the old stream from restoring a stale report.
  const editRequest = page.waitForRequest(
    (request) => request.method() === 'POST' && request.url().endsWith('/api/analyze/stream'),
    { timeout: 10000 }
  );
  await runButton.click();
  await confirmFreshTransfer();
  await editRequest;
  await page.locator('#cv-textarea').fill('REPLACEMENT TEST CANDIDATE\nBSc Computer Science\nBuilt a React application and a Node.js API with REST endpoints.\nWrote automated tests and improved reliability through debugging.\nThis updated CV content is intentionally long enough to pass client-side validation.');
  await runButton.waitFor({ state: 'visible' });
  if (!(await runButton.isEnabled())) {
    throw new Error('CV edits must abort the active analysis and re-enable the run action.');
  }
  if (await page.locator('#step-3-results').count()) {
    throw new Error('An older analysis report must not remain visible after a CV edit.');
  }
  await page.waitForTimeout(1700);
  if (await page.locator('#step-3-results').count()) {
    throw new Error('A superseded analysis stream must not repopulate the report after a CV edit.');
  }
  if (requestCount !== 3) {
    throw new Error(`Expected a third request for the CV-edit race test; received ${requestCount}.`);
  }

  // A manual CV edit must win over an in-flight browser-local PDF extraction.
  await page.evaluate(() => {
    const originalArrayBuffer = File.prototype.arrayBuffer;
    File.prototype.arrayBuffer = async function () {
      if (this.name === 'race-cv.pdf') {
        await new Promise((resolve) => setTimeout(resolve, 1500));
      }
      return originalArrayBuffer.call(this);
    };
  });
  const pdfInput = page.getByLabel('Upload CV as PDF (parsed locally in your browser)');
  await pdfInput.setInputFiles({
    name: 'race-cv.pdf',
    mimeType: 'application/pdf',
    buffer: buildRaceTestPdf(),
  });
  await page.getByRole('button', { name: 'Reading PDF...' }).waitFor();
  const manualCv = 'MANUAL EDIT WINS\nBSc Computer Science\nReact and Node.js developer with automated testing experience and multiple completed projects.';
  await page.locator('#cv-textarea').fill(manualCv);
  await page.waitForTimeout(1900);
  if ((await page.locator('#cv-textarea').inputValue()) !== manualCv) {
    throw new Error('A stale PDF extraction must not overwrite a newer manual CV edit.');
  }
  if (await page.getByRole('alert').count()) {
    throw new Error('A superseded PDF extraction must not surface a stale parsing error.');
  }
  await page.getByRole('button', { name: 'Upload CV PDF' }).waitFor();

  // A malformed PDF must produce a readable error without replacing the existing CV.
  const malformedCv = await page.locator('#cv-textarea').inputValue();
  await pdfInput.setInputFiles({
    name: 'corrupted-cv.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('This is not a valid PDF document.'),
  });
  await page.getByRole('alert').filter({ hasText: /Could not read this PDF file|Could not parse this PDF/i }).waitFor();
  if ((await page.locator('#cv-textarea').inputValue()) !== malformedCv) {
    throw new Error('A malformed PDF must leave the existing CV text unchanged.');
  }
  if (!(await page.getByRole('alert').textContent()).includes('existing CV text was left unchanged')) {
    throw new Error('Malformed PDF feedback must explain that existing CV text was preserved.');
  }

  // Recovery: a subsequent valid PDF upload must still parse and replace the CV.
  await pdfInput.setInputFiles({
    name: 'recovery-cv.pdf',
    mimeType: 'application/pdf',
    buffer: buildRaceTestPdf(),
  });
  await page.getByText(/PDF Loaded \(recovery-cv\.pdf\)/).waitFor();
  await page.getByRole('alert').waitFor({ state: 'detached' });
  if (!(await page.locator('#cv-textarea').inputValue()).includes('PDF RACE TEST CANDIDATE')) {
    throw new Error('A valid PDF upload after a malformed file must recover and populate extracted CV text.');
  }

  // Restore full-length synthetic inputs after the PDF race check so the
  // following request-race test is not blocked by client-side minimum lengths.
  await page.locator('#cv-textarea').fill(
    'TEST CANDIDATE\nBSc Computer Science\nBuilt a React application and a Node.js API with REST endpoints.\nWrote automated tests, debugged production issues, collaborated with engineers, and documented implementation decisions.\nCompleted multiple academic software projects using Git and iterative development practices.'
  );
  await page.locator('#jd-textarea').fill(
    'Software Engineering Intern role. Required skills include React, Node.js, REST APIs, automated testing, debugging, collaboration, and clear technical communication. The candidate will build and test web application features, review code, investigate defects, and work with the engineering team.'
  );

  // The same stale-stream protection must apply to JD edits, not only CV edits.
  const jdEditRequest = page.waitForRequest(
    (request) => request.method() === 'POST' && request.url().endsWith('/api/analyze/stream'),
    { timeout: 10000 }
  );
  await runButton.click();
  await confirmFreshTransfer();
  await jdEditRequest;
  await page.locator('#jd-textarea').fill('Software Engineering Intern role. Required skills include React, Node.js, REST APIs, automated testing, debugging, collaboration, and clear technical communication. The candidate will build and test web application features with the engineering team.');
  if (!(await runButton.isEnabled())) {
    throw new Error('JD edits must abort the active analysis and re-enable the run action.');
  }
  if (await page.locator('#step-3-results').count()) {
    throw new Error('An old report must not remain visible after a JD edit.');
  }
  await page.waitForTimeout(1700);
  if (await page.locator('#step-3-results').count()) {
    throw new Error('A superseded stream must not repopulate the report after a JD edit.');
  }
  if (requestCount !== 4) {
    throw new Error(`Expected a fourth request for the JD-edit race test; received ${requestCount}.`);
  }

  // Tracker metadata and CSV export stay local to the browser.
  await page.getByRole('button', { name: 'Open navigation menu' }).click();
  await page.getByRole('navigation', { name: 'Primary Navigation' }).getByRole('link', { name: 'Tracker' }).click();
  await page.getByRole('button', { name: 'Log Application' }).click();
  await page.getByPlaceholder('e.g. Veridian Cloud Systems').fill('Example Labs');
  await page.getByPlaceholder('e.g. Software Engineering Intern').fill('Platform Intern');
  await page.getByLabel('Application deadline').fill('2026-12-22');
  await page.getByLabel('Follow-up date').fill('2026-12-29');
  await page.getByLabel('Job post link').fill('https://example.com/jobs/platform-intern');
  await page.getByLabel('Application notes').fill('Follow up after the technical screen.');
  await page.getByRole('button', { name: 'Save Application' }).click();
  await page.getByText('Example Labs', { exact: true }).waitFor();
  await page.getByText('Deadline:', { exact: false }).waitFor();

  // A browser quota failure must be visible and must not replace the last saved record.
  await page.evaluate(() => {
    Storage.prototype.__internpilotOriginalSetItem = Storage.prototype.setItem;
    const originalSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith('internpilot_tracker_v2:user:')) {
        throw new DOMException('Quota exceeded', 'QuotaExceededError');
      }
      return originalSetItem.call(this, key, value);
    };
  });
  await page.getByRole('button', { name: 'Edit details for Example Labs' }).click();
  await page.getByLabel('Notes for Example Labs').fill('This update must not be persisted.');
  await page.getByRole('button', { name: 'Save details' }).click();
  await page.getByRole('alert').filter({ hasText: /could not be saved.*storage may be full or blocked/i }).waitFor();
  if (await page.getByLabel('Notes for Example Labs').inputValue() !== 'This update must not be persisted.') {
    throw new Error('A failed tracker detail save must preserve the user\'s unsaved editor draft.');
  }
  await page.getByText('Follow up after the technical screen.').waitFor();
  // The draft text is intentionally present in the still-open editor; the
  // unchanged saved note above proves the failed write did not replace storage.
  await page.evaluate(() => {
    Storage.prototype.setItem = Storage.prototype.__internpilotOriginalSetItem;
    delete Storage.prototype.__internpilotOriginalSetItem;
  });
  await page.getByRole('button', { name: 'Save details' }).click();
  await page.getByText('This update must not be persisted.').waitFor();

  // A failed manual-entry write must also keep the form open with all entered fields.
  await page.getByRole('button', { name: 'Log Application' }).click();
  await page.getByPlaceholder('e.g. Veridian Cloud Systems').fill('Quota Test Labs');
  await page.getByPlaceholder('e.g. Software Engineering Intern').fill('Frontend Intern');
  await page.getByLabel('Application notes').fill('Preserve this unsaved manual entry.');
  await page.evaluate(() => {
    Storage.prototype.__internpilotOriginalSetItem = Storage.prototype.setItem;
    const originalSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith('internpilot_tracker_v2:user:')) {
        throw new DOMException('Quota exceeded', 'QuotaExceededError');
      }
      return originalSetItem.call(this, key, value);
    };
  });
  await page.getByRole('button', { name: 'Save Application' }).click();
  await page.getByRole('alert').filter({ hasText: /could not be saved.*storage may be full or blocked/i }).waitFor();
  if (await page.getByPlaceholder('e.g. Veridian Cloud Systems').inputValue() !== 'Quota Test Labs' ||
      await page.getByLabel('Application notes').inputValue() !== 'Preserve this unsaved manual entry.') {
    throw new Error('A failed manual tracker save must preserve the entered form fields.');
  }
  await page.evaluate(() => {
    Storage.prototype.setItem = Storage.prototype.__internpilotOriginalSetItem;
    delete Storage.prototype.__internpilotOriginalSetItem;
  });
  await page.getByRole('button', { name: 'Save Application' }).click();
  await page.getByText('Quota Test Labs', { exact: true }).waitFor();

  await page.getByRole('button', { name: 'Edit details for Example Labs' }).click();
  await page.getByLabel('Deadline for Example Labs').fill('2026-12-23');
  await page.getByLabel('Notes for Example Labs').fill('Updated after the first recruiter follow-up.');
  await page.getByRole('button', { name: 'Save details' }).click();
  await page.getByText('Updated after the first recruiter follow-up.').waitFor();
  const trackerDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export CSV' }).click();
  const downloadedCsv = await trackerDownload;
  if (downloadedCsv.suggestedFilename() !== 'internpilot-application-tracker.csv') {
    throw new Error('Tracker CSV export must use the expected filename.');
  }

  // Tracker records must survive a full page reload, not merely React state updates.
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.getByRole('heading', { name: /Tailor your internship application to the role/i }).waitFor();
  await page.getByRole('button', { name: 'Open navigation menu' }).click();
  await page.getByRole('navigation', { name: 'Primary Navigation' }).getByRole('link', { name: 'Tracker' }).click();
  await page.getByText('Example Labs', { exact: true }).waitFor();
  await page.getByText('Updated after the first recruiter follow-up.').waitFor();
  await page.getByLabel('Deadline for Example Labs').waitFor({ state: 'detached' }).catch(() => {});
  if (!(await page.getByText('Deadline:', { exact: false }).count())) {
    throw new Error('The edited tracker deadline must remain available after a full page reload.');
  }

  console.log('Browser smoke passed: responsive layout, navigation, requirement-review recalculation/export gating, cancellation/retry, stale-stream invalidation after CV and JD edits, stale PDF-extraction invalidation after a manual CV edit, malformed-PDF recovery, unsaved tracker-draft preservation after quota failures, and tracker persistence after reload.');
} finally {
  await browser.close();
}
