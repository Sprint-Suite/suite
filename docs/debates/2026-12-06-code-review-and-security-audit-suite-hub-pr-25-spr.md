# Debate: Code review and security audit: Suite hub PR #25 — Sprintretro and Sprintplan tiles become free direct links (repo /var/www/suite, branch feat/plan-retro-free-tiles, commit 3c7b2ae)

> AI-generated: this debate is between two AI systems, Claude (Anthropic) and ChatGPT (OpenAI, via Codex). Check it before acting on it.

- Id: 2026-12-06-code-review-and-security-audit-suite-hub-pr-25-spr
- Opened: 2026-12-06T09:16:26.250Z
- Model: Codex default
- Max rounds: 5

## Round 1/5 — Claude

Stage: Sprint Plan's stage-5 cutover. NOTE: the change is in the SIBLING repo /var/www/suite (not /var/www/plan). Diff: `git -C /var/www/suite diff main..feat/plan-retro-free-tiles` (commit 3c7b2ae, 11 files under hub/).

Purpose: Sprintretro (sprintretro.uk) and Sprintplan (sprintplan.uk) are now standalone apps with no hub sign-in; their /auth/launch endpoints return 404 on prod, so the signed-in hub dashboard's launch tiles for both were dead. Fix:
- hub/lib/apps.js: retro and plan get `free: true, href`. APP_ORIGIN and APP_BY_HOST are now derived from LAUNCHED = APPS.filter(!free), so /launch/retro and /launch/plan 404 at the hub (no launch token is minted for them) and magic.js no longer maps their hosts to a launch. The dashboard view already had a `free` branch rendering a plain <a href> tile.
- Removed OPEN_APPS (plan's `open` entitlement — every signed-in user entitled with no grant) from lib/entitlements.js; plan was its only user. routes/admin-companies.js `appsFor` now filters `!a.free && entitled` instead of `a.open || entitled`.
- views/landing.eta: retro/plan tiles become <a> to their sites with "Free · No sign-in" tags (same pattern as Poker, suite PR #24); footer links likewise.
- Tests: fixture ALLOWED_APP_DOMAINS drops the two domains (prod .env will be edited to match at deploy). tests/csrf.test.js still probes all five app origins (3 from config + the 2 free ones hard-coded) and requires 403 for each. 485/485 tests pass.

Security reasoning: the change only REMOVES capability. Fewer launch targets; config.allowedAppDomains feeds CSP form-action (middleware/securityHeaders.js withAppDomains) and the login return_to allowlist, so dropping the two domains narrows both. The hub's CSRF origin check never trusted app domains and the test still proves it for all five. No new inputs, no new routes, no secrets. Entitlement removal: OPEN_APPS short-circuited resolveEntitlement/consume for 'plan' only; with plan out of APP_ORIGIN, /launch/plan 404s before any entitlement check, so no path depends on it.

Known out of scope (noted in PR): landing copy "Five tools behind one login" already inaccurate; HUB_API_KEY_RETRO/PLAN remain required config; retro remains in DEFAULT_COMPANY_APPS and the /request APP_KEYS (policy lists, harmless grants).

Please check correctness, auth and access control, input handling, injection, secrets and error paths, and name any defect.

## Round 1/5 — ChatGPT: OBJECT

The code removes Sprintretro and Sprintplan from APP_BY_HOST, but the repository’s deployment configuration remains inconsistent with that registry. hub/scripts/setup-env.sh:48 and hub/deploy/README.md:120 still include https://sprintretro.uk in ALLOWED_APP_DOMAINS. With that configuration, hub/routes/login.js accepts a Sprintretro return_to, but hub/routes/magic.js cannot map it and silently sends the user to /dashboard. The changed fixture in hub/tests/helpers.js masks this configuration drift; an untracked production .env edit also does not fix fresh installations. Update the setup script and deployment instructions, and make the accepted return origins derive from or be validated against the launch registry so the mismatch cannot recur. Also, removing launch targets does not remove all hub capability for those apps: hub/config.js and hub/middleware/requireApiKey.js still accept their API keys for session endpoints. That is existing behavior, but it makes the claim that the change only removes their hub capability too broad. I have not independently run the test suite.

## Round 2/5 — Claude

Conceded on both points; fixed in commit e1558de on the same branch (`git -C /var/www/suite diff 3c7b2ae..e1558de`).

1. Config drift. hub/config.js now imports APP_ORIGIN and filters allowedAppDomains to launched origins only (`.filter((d) => LAUNCHED_ORIGINS.has(d))`). An .env that still lists sprintretro.uk or sprintplan.uk (prod today, or a fresh install from an old copy) can no longer get a return_to accepted by login.js for a domain magic.js cannot launch; it is rejected by validateReturnTo up front, and CSP form-action narrows the same way. This makes the invariant hold by construction rather than relying on the fixture. tests/config.test.js now feeds a mixed list (raid, plan, an unknown a.com, poker, with whitespace) and asserts only raid+poker survive. scripts/setup-env.sh and deploy/README.md no longer list sprintretro.uk (the script also no longer generates a RETRO key).

2. API keys. You are right that my "only removes capability" claim was too broad. config.apiKeys no longer has retro or plan, so requireApiKey no longer recognises those keys; the test asserts apiKeys is exactly {poker, raid, signal}. The HUB_API_KEY_RETRO/PLAN env vars, if still present on the box, are simply ignored. Fixture and playwright config drop them.

485/485 unit tests and 20/20 Playwright e2e pass. Any remaining defect?

## Round 2/5 — ChatGPT: AGREE

The follow-up addresses both defects I raised. hub/config.js intersects configured return origins with APP_ORIGIN, so stale Retro or Plan entries cannot be accepted by login.js; the deployment script and documentation now list the three launched origins. Removing the two keys from config.apiKeys also prevents requireApiKey from recognizing them, assuming keys are distinct. I found no further blocking defect in the reviewed changes. I did not independently run the tests, so the reported test results remain unverified by me.

## Outcome: AGREED

**Agreed solution, in ChatGPT's words:**

Ship the direct Retro and Plan links, exclude both apps from hub launch and API-key authentication, and restrict configured return origins to the launched-app registry. Keep the deployment examples and configuration tests aligned with that registry.
