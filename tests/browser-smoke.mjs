import { chromium } from 'playwright';

const baseURL = process.env.BASE_URL || 'http://127.0.0.1:3456';
const browser = await chromium.launch({ headless: true });

try {
  const page = await browser.newPage({ viewport: { width: 320, height: 800 } });
  let demoAnalysisRequests = 0;
  page.on('request', (request) => {
    if (request.method() === 'POST' && request.url().endsWith('/api/analyze/stream')) demoAnalysisRequests += 1;
  });
  await page.goto(baseURL, { waitUntil: 'domcontentloaded' });
  await page.getByRole('heading', { name: /Build stronger applications/i }).waitFor();

  for (const width of [320, 375, 768, 1280]) {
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
    await nav.getByRole('link', { name: 'Home' }).waitFor();
    await nav.getByRole('link', { name: 'Analyze' }).waitFor();
  }

  await page.setViewportSize({ width: 320, height: 900 });
  await page.getByRole('navigation', { name: 'Primary Navigation' }).getByRole('link', { name: 'Analyze' }).click();
  await page.locator('#cv-textarea').waitFor();
  await page.locator('#jd-textarea').waitFor();

  // A deterministic demo report must disappear as soon as its source CV changes.
  await page.getByRole('button', { name: /Load 12-Point Judge Adversarial Proof/i }).click();
  await page.locator('#step-3-results').waitFor();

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
  await page.getByRole('status').getByText(/Requirement decisions changed/i).waitFor({ state: 'detached' });
  const recalculatedScoreLabel = await scoreTab.textContent();
  if (recalculatedScoreLabel === baselineScoreLabel) {
    throw new Error('Offline candidate review must update the displayed deterministic fit score.');
  }
  if (demoAnalysisRequests !== 0) {
    throw new Error('Offline Judge Demo recalculation must not call the Gemini analysis endpoint.');
  }

  await page.locator('#cv-textarea').fill('Updated candidate source text. This invalidates the previous evidence report.');
  await page.locator('#step-3-results').waitFor({ state: 'detached' });

  // Use explicit synthetic inputs so this test exercises the run/cancel UI,
  // independent of whichever sample data happens to be preloaded.
  await page.locator('#cv-textarea').fill(
    'TEST CANDIDATE\nBSc Computer Science\nBuilt a React application and a Node.js API.\nWrote automated tests for the application.'
  );
  await page.locator('#jd-textarea').fill(
    'Software Engineering Intern role. Required skills include React, Node.js, REST APIs, and automated testing.'
  );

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

  const runButton = page.getByRole('button', { name: /Run 8-Agent Analysis/i });
  const firstRequest = page.waitForRequest(
    (request) => request.method() === 'POST' && request.url().endsWith('/api/analyze/stream'),
    { timeout: 10000 }
  );
  await runButton.click();
  await firstRequest;
  const cancelButton = page.getByRole('button', { name: /Cancel current analysis/i });
  await cancelButton.waitFor();
  await cancelButton.click();
  await page.getByText('Analysis cancelled. You can safely retry.').waitFor();
  await runButton.waitFor();
  await runButton.click();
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

  // The same stale-stream protection must apply to JD edits, not only CV edits.
  const jdEditRequest = page.waitForRequest(
    (request) => request.method() === 'POST' && request.url().endsWith('/api/analyze/stream'),
    { timeout: 10000 }
  );
  await runButton.click();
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

  console.log('Browser smoke passed: responsive layout, navigation, requirement-review recalculation/export gating, cancellation/retry, and stale-stream invalidation after CV and JD edits.');
} finally {
  await browser.close();
}
