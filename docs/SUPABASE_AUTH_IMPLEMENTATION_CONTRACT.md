# InternPilot Supabase Auth — Implementation Contract

Status: implemented on the draft feature branch; production authentication is not yet enabled or verified. The application code includes Supabase PKCE magic-link sign-in and server-side bearer-token verification. This document records the implementation contract and outstanding production release gates.

## Isolated provider project

- Project: `internpilot-auth`
- Project ref: `jrhmtqwihmrefuvfdivf`
- Region: `ap-south-1` (Mumbai)
- API URL: `https://jrhmtqwihmrefuvfdivf.supabase.co`
- Creation quote: $0/month at time of creation.
- This project is separate from the unrelated `jalsakhi` project.

## Architecture decision

Use Supabase Auth with email magic-link / OTP sign-in through the official `@supabase/supabase-js` client. The official SDK manages PKCE, session persistence, refresh, and sign-out; do not hand-roll JWT parsing or refresh-token handling.

The Node/Express API independently verifies each bearer token against Supabase Auth using `auth.getUser(token)`. Never trust a decoded JWT or a client-side session object as authorization. Fail closed when provider configuration is absent or verification fails.

## Authorization boundary

- Require a verified authenticated user for both `POST /api/analyze` and `POST /api/analyze/stream`.
- Bind rate-limit identity to the verified Supabase user ID, while retaining a network-level abuse guard.
- Do not accept user IDs, roles, or ownership claims from request bodies or editable user metadata.
- Keep the application tracker browser-local for this first release; do not add CV, job-description, report, or tracker persistence to Supabase.
- Keep `/api/health` free of secrets and do not expose provider keys.
- The public publishable key may be used in the browser. A service-role/secret key must never be placed in Vite variables or browser bundles.

## Required environment configuration

Frontend build:
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`

Render server:
- `SUPABASE_URL`
- `SUPABASE_PUBLISHABLE_KEY`

The server fails closed for analysis if its provider settings are missing. Do not change production values or deploy the draft implementation until the owner explicitly approves the production change.

## Dashboard configuration status

The owner confirmed these Supabase Auth dashboard settings were saved:
- Site URL: `https://internship-copilot-sz6x.onrender.com`.
- Additional redirect URL: `https://internship-copilot-sz6x.onrender.com` (the client sets `emailRedirectTo` to `window.location.origin`).
- Email provider enabled.
- Magic-link / email OTP option enabled and saved.

A separate Render Free staging service has now been created:
- URL: `https://internpilot-auth-staging.onrender.com`.
- Service: `internpilot-auth-staging` (Render service ID `srv-dcfam17b9u1s738unrag`).
- Current staging branch (verified 2026-12-14): `feature/eligibility-triage-engine-2026-12-14`, which includes the dependent authentication and account-isolation work.
- Auto-deploy is disabled; staging is isolated from the existing production service.
- Staging has its own `APP_URL`, `TRUSTED_ORIGINS`, Supabase URL, and publishable-key environment entries configured. The key is public/publishable, not a service-role secret.
- The latest verified staging deployment reached `live` on commit `0daed59da35b23d7d51434663909d516126272da` (2026-12-14); Render independently reported deployment `dep-dcfqgn7f3r2c739pb40g` as live.
- The staging `/api/health` response reported `status: ok`, `geminiConfigured: true`, and model `gemini-4-hydrogen`. This confirms configuration presence only; a real Gemini analysis request has not yet been accepted end-to-end.
- Live unauthenticated requests to both analysis endpoints returned HTTP 401 with `AUTH_REQUIRED`; live malformed bearer-token requests returned HTTP 401 with `AUTH_INVALID`. These checks used empty request bodies and did not invoke Gemini.
- The Supabase redirect allowlist has not been independently rechecked for the staging URL. Confirm the exact staging origin as an Additional Redirect URL before requesting a staging magic link. Keep the existing production Site URL unchanged.

Still outstanding:
- A real magic-link email and PKCE callback on the current staging deployment have not yet been freshly verified.
- Successful PKCE callback/session establishment has not been verified in a browser.
- Email delivery limits and production deliverability have not been validated. For production reliability, configure a trusted SMTP sender rather than assuming the default shared mail service is suitable.
- Do not use wildcard redirect URLs.

## Required test coverage

- No bearer token -> 401 on both analysis endpoints.
- Missing/malformed/invalid bearer tokens -> 401 in deterministic API tests; live staging checks have now also confirmed missing and invalid bearer tokens are rejected on both endpoints. Expired and revoked token behavior remains to be tested with real provider-issued tokens. Provider outage -> fail closed with a non-sensitive 503.
- Valid token -> request proceeds; client-supplied identity cannot override verified identity.
- Two distinct verified users remain isolated in rate-limit/authorization identity, including a regression check that the same user's quota is shared across `/api/analyze` and `/api/analyze/stream`.
- No Gemini live call in tests; use deterministic generators and synthetic fixtures only.
- Existing origin validation, request limits, stream cancellation, and privacy tests must continue passing.

## Release gates

1. [x] Implement the SDK-backed sign-in UI and server verification middleware on the dedicated feature branch.
2. [x] Pin the SDK dependency, update the lockfile, and pass typecheck, lint, deterministic/adversarial tests, production build, server readiness, and Playwright browser smoke CI. Latest verified PR #6 CI run: `49243241658`, successful on commit `ae3287ca732fafbe6fd13f986ad4cb5e5747e3d3`.
3. [x] Configure the Supabase Site URL, production redirect allowlist, email provider, and magic-link / OTP option.
4. [x] Create an isolated Render Free staging service and verify its latest dependent-branch deployment reaches live status; Auto-Deploy remains disabled.
5. [ ] Reconfirm `https://internpilot-auth-staging.onrender.com` in Supabase Auth Additional Redirect URLs; then request and receive a real magic-link email and verify the PKCE callback/session on the current staging deployment.
6. [ ] Verify the production Render Supabase URL/key values match the intended project. Their hidden values have not been independently inspected by the assistant.
7. [ ] Run live authenticated acceptance tests, including two independent accounts and cross-endpoint user quota isolation; separately run one controlled synthetic-CV/JD Gemini analysis and verify eligibility triage plus TXT/DOCX exports.
8. [ ] After explicit production approval, apply any required production Render configuration and run live authenticated acceptance tests.
9. [ ] Keep the PR draft and unmerged until all release gates pass.

No database schema, RLS policies, production environment variables, or live production deployment changes are part of this initial authentication slice.
