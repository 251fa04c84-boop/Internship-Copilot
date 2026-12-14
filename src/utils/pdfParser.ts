import * as pdfjsLib from 'pdfjs-dist';
import { MAX_INPUT_LENGTH } from './validation.ts';

// Configure browser web worker using Vite URL asset resolution when running in a browser context
if (typeof window !== 'undefined' && pdfjsLib.GlobalWorkerOptions) {
  try {
    pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
      'pdfjs-dist/build/pdf.worker.min.mjs',
      import.meta.url
    ).toString();
  } catch {
    // Fallback if worker URL resolution is unavailable in test environment
  }
}

export interface PdfExtractionResult {
  success: boolean;
  extractedText: string;
  pageCount: number;
  notice?: string;
  error?: string;
}

export const MAX_PDF_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB browser-local guard
export const MAX_PDF_PAGES = 100; // Bound client-side parsing work for unusually large PDFs

/**
 * Validates and evaluates extracted text from a PDF document.
 * Detects empty or scanned/image-only PDFs where selectable text is missing.
 */
export function evaluateExtractedPdfPages(pageTexts: string[]): PdfExtractionResult {
  if (pageTexts.length > MAX_PDF_PAGES) {
    return {
      success: false,
      extractedText: '',
      pageCount: pageTexts.length,
      error: `PDF contains more than ${MAX_PDF_PAGES} pages. Please upload a shorter CV or paste the relevant text directly.`,
    };
  }

  const cleanedPages = pageTexts
    .map((page) =>
      page
        .replace(/\r\n/g, '\n')
        .replace(/[ \t]+/g, ' ')
        .replace(/[ \t]*\n[ \t]*/g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim()
    )
    .filter((page) => page.length > 0);

  const combinedText = cleanedPages.join('\n\n').trim();
  if (combinedText.length > MAX_INPUT_LENGTH) {
    return {
      success: false,
      extractedText: '',
      pageCount: pageTexts.length,
      error: `Extracted PDF text exceeds the ${MAX_INPUT_LENGTH}-character CV limit. Please upload a shorter CV or paste a concise version.`,
    };
  }

  const nonWhitespaceLength = combinedText.replace(/\s+/g, '').length;

  if (nonWhitespaceLength < 25) {
    return {
      success: false,
      extractedText: '',
      pageCount: pageTexts.length,
      error:
        'No selectable text was found in this PDF. It appears to be a scanned image or empty PDF—please paste your CV text directly into the box below.',
    };
  }

  return {
    success: true,
    extractedText: combinedText,
    pageCount: pageTexts.length,
    notice: `Extracted text from ${pageTexts.length} PDF page${
      pageTexts.length === 1 ? '' : 's'
    } directly in your browser (the PDF file is never uploaded to the server). Please review and check the extracted text below for formatting before running analysis.`,
  };
}

/**
 * Parses a PDF ArrayBuffer purely in the browser using pdfjs-dist without sending the file to the server.
 */
export async function extractTextFromPdfArrayBuffer(
  buffer: ArrayBuffer
): Promise<PdfExtractionResult> {
  if (!buffer || buffer.byteLength === 0) {
    return {
      success: false,
      extractedText: '',
      pageCount: 0,
      error: 'The selected PDF file is empty. Please choose a valid PDF or paste your CV text.',
    };
  }

  if (buffer.byteLength > MAX_PDF_FILE_SIZE_BYTES) {
    return {
      success: false,
      extractedText: '',
      pageCount: 0,
      error: 'PDF file exceeds 10 MB. Please upload a smaller PDF or paste your CV text directly.',
    };
  }

  let loadingTask: ReturnType<typeof pdfjsLib.getDocument> | null = null;
  try {
    loadingTask = pdfjsLib.getDocument({
      data: new Uint8Array(buffer),
    });
    const pdfDoc = await loadingTask.promise;
    const numPages = pdfDoc.numPages;
    if (numPages > MAX_PDF_PAGES) {
      return {
        success: false,
        extractedText: '',
        pageCount: numPages,
        error: `PDF contains more than ${MAX_PDF_PAGES} pages. Please upload a shorter CV or paste the relevant text directly.`,
      };
    }

    const pageTexts: string[] = [];
    for (let pageNum = 1; pageNum <= numPages; pageNum++) {
      const page = await pdfDoc.getPage(pageNum);
      try {
        const textContent = await page.getTextContent();
        const lines: string[] = [];
        let currentLine = '';
        let lastY: number | null = null;

        for (const item of textContent.items) {
          if ('str' in item) {
            const textItem = item as { str: string; transform?: number[]; hasEOL?: boolean };
            const y = Array.isArray(textItem.transform) ? textItem.transform[5] : null;
            if (lastY !== null && y !== null && Math.abs(y - lastY) > 3) {
              if (currentLine.trim()) {
                lines.push(currentLine.trim());
              }
              currentLine = textItem.str;
            } else {
              currentLine += (currentLine && !currentLine.endsWith(' ') && !textItem.str.startsWith(' ') ? ' ' : '') + textItem.str;
            }
            if (textItem.hasEOL) {
              if (currentLine.trim()) {
                lines.push(currentLine.trim());
              }
              currentLine = '';
              lastY = null;
            } else {
              lastY = y;
            }
          }
        }
        if (currentLine.trim()) {
          lines.push(currentLine.trim());
        }
        pageTexts.push(lines.join('\n'));
      } finally {
        page.cleanup();
      }
    }

    return evaluateExtractedPdfPages(pageTexts);
  } catch {
    return {
      success: false,
      extractedText: '',
      pageCount: 0,
      error:
        'Could not read this PDF file. It may be password-protected or corrupted—please paste your CV text directly.',
    };
  } finally {
    if (loadingTask) {
      try {
        await loadingTask.destroy();
      } catch {
        // Cleanup is best-effort and must not replace the extraction result.
      }
    }
  }
}

/**
 * Browser File helper that validates file type and extracts text purely client-side.
 */
export async function extractTextFromPdfFile(file: File): Promise<PdfExtractionResult> {
  const isPdfMime = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
  if (!isPdfMime) {
    return {
      success: false,
      extractedText: '',
      pageCount: 0,
      error: 'Please select a valid .pdf file or paste your CV text directly.',
    };
  }
  // Check File.size before allocating an ArrayBuffer for an oversized upload.
  if (file.size > MAX_PDF_FILE_SIZE_BYTES) {
    return {
      success: false,
      extractedText: '',
      pageCount: 0,
      error: 'PDF file exceeds 10 MB. Please upload a smaller PDF or paste your CV text directly.',
    };
  }
  const buffer = await file.arrayBuffer();
  return extractTextFromPdfArrayBuffer(buffer);
}
