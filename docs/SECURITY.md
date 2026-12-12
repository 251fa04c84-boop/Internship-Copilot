# InternPilot AI — Security & Privacy Architecture

InternPilot AI enforces defense-in-depth across browser data handling, API boundary validation, proxy-aware rate limiting, and deterministic output verification.

---

## 1. Data Flow, Non-Persistence & Browser-Side PDF Text Extraction

- **Browser-Side PDF Text Extraction:** When a candidate uploads a `.pdf` CV in Step 1 (`src/utils/pdfParser.ts`), the PDF binary is parsed in the browser using `pdfjs-dist` and is not uploaded to the Express server. This works for selectable-text PDFs; scanned/image-only PDFs are detected and require the candidate to provide text or use a separate OCR process. The browser parser rejects files larger than `10 MB`, documents over `100` pages, and extracted text above the same `35,000`-character CV input limit used by analysis. It releases each processed page and destroys the PDF.js loading task on success and error paths.
- **Transient Analysis Processing:** When running the 8-agent analysis, the plain-text CV and job description are sent over HTTP `POST` to `/api/analyze/stream` (or `/api/analyze`). The Express application processes this text in request memory and forwards it to the configured Google Gemini model. The analysis workflow does not write CV/JD text or uploaded PDF binaries to browser `localStorage`, a server database, or server disk. Inputs and generated reports are held in application memory while the page is in use; refreshing the page resets that React state. This describes application behavior; hosting-provider and model-provider processing or retention policies are separate and are not guaranteed by this repository.
- **Minimized `localStorage` Application Tracker:** The browser Application Tracker (`src/utils/trackerStorage.ts`) stores application metadata only: required `id`, `company`, `role`, `score`, `status`, `createdAt`, and `updatedAt`, plus optional `deadline`, `followUpDate`, `jobLink`, and `notes`. It never stores CV/JD text or analysis-report contents. Its loader rebuilds each record from this explicit allowlist and drops unexpected fields. Tracker storage is bounded to 250 records and a 1,500,000-character serialized payload; IDs, company names, role names, scores, statuses, ISO timestamps, optional dates, HTTP(S) job links, and notes (maximum 2,000 characters) are validated, duplicate IDs are discarded, and oversized/corrupted data is handled without crashing the application. The app separately stores only the `internpilot_theme` display preference in `localStorage`.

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
  - When deployed behind a reverse-proxy chain whose exact hop count and header behavior have been verified, set `TRUST_PROXY_HOPS` to that measured count; `createApp()` then configures `app.set('trust proxy', trustProxyHops)` and rate-limits by `req.ip`. Do not assume a one-hop Render path: Render documents Cloudflare and its load balancer in the inbound path, and Express warns that hop-count trust is safe only when the application has a consistent path length and the trusted proxies sanitize forwarded headers.
- **Shared In-Memory Rate Limiter:** Both `/api/analyze` and `/api/analyze/stream` share the same per-IP fixed-window counter (`30` requests per `5` minutes by default). A client's counter resets when its window expires; requests beyond the limit receive HTTP `429 RATE_LIMITED` with a `Retry-After` header. The limiter is process-local and is not distributed across multiple server instances.
- **Bounded Key Capacity:** The process-local map has a hard cap of `10,000` distinct client keys by default (`maxTrackedClients` is configurable in tests/embedded use). Expired keys are swept before rejecting a new key at capacity. Active counters are not evicted to make room, so unique-IP churn cannot reset an existing client's quota; new client keys receive `429` while the map is full. This is a bounded single-process safeguard, not a substitute for a shared store.

---

## 4. Strict RFC 9110 `Content-Type`, Payload Bounds & Secret Redaction

- **RFC 9110 `application/json` Enforcement:** `isValidJsonContentType()` requires the media type essence to be `application/json` with only valid `key=value` parameters (e.g., `charset=utf-8`), returning HTTP `415 UNSUPPORTED_MEDIA_TYPE` for `text/plain`, `application/jsonp`, or malformed parameters.
- **Payload Size Guard (`512KB`):** `express.json({ limit: '512kb' })` bounds the complete JSON request body and blocks larger payloads with HTTP `413 PAYLOAD_TOO_LARGE` before model invocation. This byte limit leaves room for maximum-length CV and job-description fields containing multi-byte UTF-8 characters or JSON escaping; `validateAnalysisInputs()` separately enforces character bounds (`80–35,000` UTF-16 code units for CV, `60–35,000` for Job Description).
- **Secret-Safe Error Mapping (`sanitizeErrorMessage`):**
  - Known actionable categories map to generic user-facing messages and stable codes (missing key, unavailable model, authentication, quota, timeout, and cancellation).
  - Unknown provider/server errors return a generic fallback rather than echoing arbitrary diagnostic text that might contain CV/JD fragments or unrecognized secrets.
  - Missing API keys return `503 API_KEY_MISSING`; unavailable models return `503 MODEL_UNAVAILABLE`; upstream rate limits return `429 QUOTA_EXCEEDED`.
- **Request Deadlines & Cancellation:** Both analysis endpoints have a configurable request deadline (90 seconds by default). The JSON endpoint returns HTTP `504 REQUEST_TIMEOUT`; the streaming endpoint emits a terminal NDJSON timeout event. Client disconnects and timeout events abort the pipeline, and the Gemini SDK receives the `AbortSignal` for client-side transport cancellation. This cannot guarantee that provider-side processing stops or prevent charges for work already received.
- **Baseline HTTP Security Headers:** Every response sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY` (prevents the app from being framed by other sites), `X-DNS-Prefetch-Control: off`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy: camera=(), microphone=(), geolocation=()`, with `x-powered-by` disabled.


## 5. Authentication, Rate-Limit Scope & Deployment Boundaries

- **No End-User Authentication Yet:** The current application does not implement user accounts, authenticated sessions, or account-scoped authorization for the analysis endpoints. The strict `Origin` policy is a browser request-origin/CSRF control; it is not proof of user identity and must not be treated as authentication because a non-browser HTTP client can supply an allowed `Origin` header. Do not present the current service as a private multi-tenant workspace. Add authentication and server-side ownership checks before introducing user-specific server-side records, saved reports, or private account data.
- **Single-Process Rate-Limit Boundary:** The fixed-window limiter is an in-memory `Map` shared by the two analysis routes inside one Node.js process. Its counters reset when that process restarts and are not coordinated across multiple instances. This is an abuse-control baseline, not durable per-user quota enforcement. A shared store (for example Redis) or an edge/platform rate limit becomes necessary before horizontally scaling to multiple application instances; it is not required merely to keep the current single-instance deployment architecture.
- **Health Endpoint Disclosure:** `GET /api/health` returns operational status, a boolean indicating whether the Gemini key is configured, the configured model identifier, and a timestamp. It never returns the API key value. Treat the model identifier as operational metadata, not a secret.
