# InternPilot AI — Security & Privacy Architecture

InternPilot AI enforces defense-in-depth across browser data handling, API boundary validation, proxy-aware rate limiting, and deterministic output verification.

---

## 1. Zero-Server CV Persistence & Local Browser PDF Parsing

- **100% Browser-Local PDF Extraction:** When a candidate uploads a `.pdf` CV in Step 1 (`src/utils/pdfParser.ts`), the file is parsed directly in the browser using `pdfjs-dist`. The binary PDF file is never uploaded to the Express server.
- **Stateless Express Verification Proxy:** When running the 8-agent analysis, only the plain-text CV and job description are sent over HTTP `POST` to `/api/analyze/stream` (or `/api/analyze`). The Express server holds the text in transient request memory only for the duration of the Gemini API call and never writes CVs or job descriptions to disk, databases, or logs.
- **Minimized `localStorage` Application Tracker:** The browser Application Tracker (`src/utils/trackerStorage.ts`) stores only six non-sensitive metadata fields per entry (`id`, `company`, `role`, `score`, `status`, `createdAt`, `updatedAt`). Raw CV text and job descriptions are stripped and never persisted.

---

## 2. Strict RFC 6454 Serialized Origin Validation (`server.ts`)

All `/api/*` requests pass through `validateRequestOrigin()` and `parseStrictSerializedOrigin()` in `server.ts`:

- **No Whitespace Normalization Bypass:** `parseStrictSerializedOrigin()` rejects any leading, trailing, or internal whitespace (`/\s/`), empty strings, and `"null"`.
- **Strict Authority & Port Parsing:** Only `http://` and `https://` serialized origins (`scheme "://" host [ ":" port ]`) are accepted. Any `Origin` containing credentials (`user:pass@`), paths (including trailing slashes `/`), query strings (`?a=1`), fragments (`#frag`), or ports outside `1..65535` is rejected with HTTP `403 FORBIDDEN_ORIGIN`.
- **Canonical Scheme + Host + Effective-Port Comparison:** Origins are canonicalized with lowercase hostname (preserving IPv6 bracketed literals like `[::1]`) and explicit effective port (`80` for `http:`, `443` for `https:`) so default and explicit default ports match safely while scheme or port mismatches are rejected.
- **No Permissive `new URL()` Fallback on Trusted Origins:** `buildConfiguredTrustedOrigins()` uses `parseStrictSerializedOrigin()` exclusively for `APP_URL` and `TRUSTED_ORIGINS`. Malformed entries containing paths or queries are ignored rather than silently normalized.
- **No Unvalidated `Host` Header Fallback in Production:** In production mode, cross-origin `POST` requests must match a configured trusted origin; an attacker-controlled `Host` header cannot self-authorize an untrusted `Origin`.

---

## 3. Configurable Proxy Hop Trust & Rate Limiting (`TRUST_PROXY_HOPS`)

- **Bounded Proxy Hop Configuration (`TRUST_PROXY_HOPS`):**
  - By default (`TRUST_PROXY_HOPS=0` or unset), `createApp()` sets `app.set('trust proxy', false)` and rate-limits strictly by `req.socket.remoteAddress`, preventing clients from bypassing rate limits via spoofed `X-Forwarded-For` headers.
  - When deployed behind a known reverse proxy such as Render (`TRUST_PROXY_HOPS=1` or `createApp({ trustProxyHops: 1 })`), `createApp()` configures `app.set('trust proxy', trustProxyHops)` and rate-limits by `req.ip` (the proxy-resolved client address).
- **Shared In-Memory Rate Limiter:** Both `/api/analyze` and `/api/analyze/stream` share the same per-IP sliding window (`30` requests per `5` minutes by default), returning HTTP `429 RATE_LIMITED` with a `Retry-After` header when exceeded.

---

## 4. Strict RFC 9110 `Content-Type`, Payload Bounds & Secret Redaction

- **RFC 9110 `application/json` Enforcement:** `isValidJsonContentType()` requires the media type essence to be `application/json` with only valid `key=value` parameters (e.g., `charset=utf-8`), returning HTTP `415 UNSUPPORTED_MEDIA_TYPE` for `text/plain`, `application/jsonp`, or malformed parameters.
- **Payload Size Guard (`150KB`):** `express.json({ limit: '150kb' })` blocks oversized payloads with HTTP `413 PAYLOAD_TOO_LARGE` before model invocation, and `validateAnalysisInputs()` enforces character bounds (`80–35,000` chars for CV, `60–35,000` chars for Job Description).
- **Secret Redaction & Clear Error Codes (`sanitizeErrorMessage`):**
  - Outgoing error messages scrub any `AIza...` keys or token patterns (`[REDACTED_KEY]`, `[REDACTED_CREDENTIAL]`).
  - Missing API keys return `503 API_KEY_MISSING`.
  - Unavailable or misconfigured Gemini models (`GEMINI_MODEL` returning `not found` / `404`) fail fast without wasted retries and return `503 MODEL_UNAVAILABLE`.
  - Upstream rate limits return `429 QUOTA_EXCEEDED`.
- **Baseline HTTP Security Headers:** Every response sets `X-Content-Type-Options: nosniff`, `X-DNS-Prefetch-Control: off`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy: camera=(), microphone=(), geolocation=()`, with `x-powered-by` disabled.
