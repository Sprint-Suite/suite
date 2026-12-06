// tests/config.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';

test('config rejects when required env missing', async () => {
  process.env.BASE_URL = 'https://sprintsuite.uk';
  process.env.DB_PATH = ':memory:';
  process.env.FROM_EMAIL = 'a@b';
  process.env.COOKIE_SECRET = 'x';
  process.env.ALLOWED_APP_DOMAINS = 'https://a.com';
  process.env.HUB_API_KEY_RAID = 'k1';
  process.env.HUB_API_KEY_SIGNAL = 'k2';
  process.env.HUB_API_KEY_POKER = 'k4';
  const prev = process.env.RESEND_API_KEY;
  delete process.env.RESEND_API_KEY;
  await assert.rejects(
    async () => (await import('../config.js?t=' + Date.now())).default,
    /RESEND_API_KEY/,
  );
  if (prev !== undefined) process.env.RESEND_API_KEY = prev;
});

test('config parses ALLOWED_APP_DOMAINS to the launched app origins', async () => {
  process.env.RESEND_API_KEY = 'test';
  process.env.FROM_EMAIL = 'a@b';
  process.env.COOKIE_SECRET = 'x';
  process.env.DB_PATH = ':memory:';
  process.env.BASE_URL = 'https://sprintsuite.uk';
  process.env.ALLOWED_APP_DOMAINS =
    'https://sprintraid.uk, https://sprintplan.uk,https://a.com,https://sprintpoker.uk';
  process.env.HUB_API_KEY_RAID = 'k1';
  process.env.HUB_API_KEY_SIGNAL = 'k2';
  process.env.HUB_API_KEY_POKER = 'k4';
  const cfg = (await import('../config.js?t=' + Date.now())).default;
  // Domains with no launched app (a free app, an unknown one) are dropped.
  assert.deepEqual(cfg.allowedAppDomains, ['https://sprintraid.uk', 'https://sprintpoker.uk']);
  assert.equal(cfg.apiKeys.raid, 'k1');
  assert.deepEqual(Object.keys(cfg.apiKeys).sort(), ['poker', 'raid', 'signal']);
});

// Near misses: one slash, several, and a bare origin that must come through intact.
test('config strips trailing slashes from BASE_URL so built links never read //auth', async () => {
  for (const [raw, want] of [
    ['https://sprintsuite.uk/', 'https://sprintsuite.uk'],
    ['https://sprintsuite.uk///', 'https://sprintsuite.uk'],
    ['https://sprintsuite.uk', 'https://sprintsuite.uk'],
  ]) {
    process.env.BASE_URL = raw;
    const cfg = (await import('../config.js?t=' + Date.now() + raw.length)).default;
    assert.equal(cfg.baseUrl, want);
  }
  process.env.BASE_URL = 'https://sprintsuite.uk';
});
