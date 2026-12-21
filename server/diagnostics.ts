export type ProviderFailureCategory =
  | 'quota_exhausted'
  | 'authentication'
  | 'model_unavailable'
  | 'timeout'
  | 'provider_unavailable'
  | 'invalid_response'
  | 'cancelled'
  | 'unknown';

export interface SafeProviderFailureMetadata {
  category: ProviderFailureCategory;
  status?: number;
}

/**
 * Extracts only an allowlisted category and a valid HTTP status from an
 * upstream error. Never returns provider messages, response bodies, headers,
 * stack traces, prompts, CV/JD content, credential values, or project IDs.
 */
export function getSafeProviderFailureMetadata(error: unknown): SafeProviderFailureMetadata {
  const record = typeof error === 'object' && error !== null
    ? error as {
        status?: unknown;
        statusCode?: unknown;
        code?: unknown;
        message?: unknown;
        response?: { status?: unknown } | null;
      }
    : undefined;
  const statusCandidate = [record?.status, record?.statusCode, record?.response?.status]
    .find((value) =>
      (typeof value === 'number' && Number.isInteger(value) && value >= 100 && value <= 599)
      || (typeof value === 'string' && /^\\d{3}$/.test(value.trim())
        && Number(value.trim()) >= 100 && Number(value.trim()) <= 599)
    );
  const status = statusCandidate === undefined ? undefined : Number(statusCandidate);
  const code = typeof record?.code === 'string' ? record.code : '';
  const message = typeof record?.message === 'string'
    ? record.message
    : typeof error === 'string' ? error : '';
  const signal = `${code} ${message}`;

  let category: ProviderFailureCategory = 'unknown';
  if (/cancelled by client|request cancelled/i.test(signal)) category = 'cancelled';
  else if (status === 429 || /RESOURCE_EXHAUSTED|\\b429\\b/i.test(signal)) category = 'quota_exhausted';
  else if (status === 403 || /PERMISSION_DENIED|API_KEY_INVALID|\\b403\\b/i.test(signal)) category = 'authentication';
  else if (status === 404 || /NOT_FOUND|model.{0,20}not found|\\b404\\b/i.test(signal)) category = 'model_unavailable';
  else if (status === 408 || status === 504 || /timed out|deadline exceeded/i.test(signal)) category = 'timeout';
  else if ((status !== undefined && status >= 500) || /UNAVAILABLE|service unavailable/i.test(signal)) category = 'provider_unavailable';
  else if (/malformed JSON|invalid JSON|parse error|schema validation/i.test(signal)) category = 'invalid_response';

  return status === undefined ? { category } : { category, status };
}
