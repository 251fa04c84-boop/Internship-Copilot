# InternPilot Supabase Auth — Implementation Contract

Status: implemented on the draft feature branch; production authentication is not yet enabled or verified. The application code now includes Supabase PKCE magic-link sign-in and server-side bearer-token verification. This document records the implementation contract and outstanding production release gates.

## Isolated provider project

- Project: `internpilot-auth`
- Project ref: `jrhmtqwihmrefuvfdivf`
- Region: `ap-south-1` (Mumbai)
- API URL: `https://jrhmtqwihmrefuvfdivf.supabase.co`
- Creation quote: $0/month at time of creation.
- This project is separate from the unrelated `jalsakhi` project.

## Architecture decision

Use Supabase Auth with email magic-link / OTP sign-in through the official `@supabase/supabase-js` client. The official SDK should manage PKCE, session persistence, refresh, and sign-out; do not hand-roll JWT parsing or refresh-token handling.

The Node/Express API must independently verify each bearer token against Supabase Auth (for example, `auth.getUser(token)` / the documented verified-user endpoint). Never trust a decoded JWT or a client-side session object as authorization. Fail closed when provider configuration is absent or verification fails.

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

The server must fail closed for analysis if its provider settings are missing. Do not set production values until the draft implementation has passed CI and the owner explicitly approves the Render change.

## Dashboard setup still required

Before a real sign-in can complete, configure Supabase Auth URL settings:
- Site URL: the exact production application origin.
- Additional redirect URL: the exact production callback origin/path used by the application.
- Add the local development callback separately if needed.
- Confirm the email provider and its delivery limits. For production reliability, configure a trusted SMTP sender rather than assuming the default shared mail service is suitable.

Do not use wildcard redirect URLs.

## Required test coverage

- No bearer token -> 401 on both analysis endpoints.
- Malformed, expired, revoked, and invalid tokens -> 401; provider outage -> fail closed with a non-sensitive 503.
- Valid token -> request proceeds; client-supplied identity cannot override verified identity.
- Two distinct verified users remain isolated in rate-limit/authorization identity.
- No Gemini live call in tests; use deterministic generators and synthetic fixtures only.
- Existing origin validation, request limits, stream cancellation, and privacy tests must continue passing.

## Release gates

1. Implement the SDK-backed sign-in UI and server verification middleware on a dedicated feature branch.
2. Pin the SDK dependency and update the lockfile with npm; run typecheck, full tests, production build, and CI.
3. Review the exact Supabase redirect and email-delivery settings.
4. Add Render environment values only after explicit production approval.
5. Keep the PR draft and unmerged until all gates pass.

No database schema, RLS policies, production environment variables, or live deployment changes are part of this initial authentication slice.
