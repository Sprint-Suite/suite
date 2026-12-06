// config.js
import { APP_ORIGIN } from './lib/apps.js';

const LAUNCHED_ORIGINS = new Set(Object.values(APP_ORIGIN));
const required = (name) => {
  const v = process.env[name];
  if (!v) throw new Error(`Missing required env: ${name}`);
  return v;
};

const config = {
  port: parseInt(process.env.PORT || '3000', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  // Every link is built as `${baseUrl}/path`, so a trailing slash would yield //path.
  baseUrl: required('BASE_URL').replace(/\/+$/, ''),
  dbPath: required('DB_PATH'),
  resendApiKey: required('RESEND_API_KEY'),
  fromEmail: required('FROM_EMAIL'),
  // Optional: where new access-request notifications are sent. If unset, no
  // operator notification is sent (the request is still recorded as normal).
  adminEmail: process.env.ADMIN_EMAIL || null,
  // Optional: GA4 measurement id for the public pages. Unset ⇒ analytics are off
  // entirely (no tag, no consent bar), which is the default for dev and tests so
  // they never pollute the property. Prod sets GA_MEASUREMENT_ID=G-6FJLV7EE1X.
  gaMeasurementId: (process.env.GA_MEASUREMENT_ID || '').trim() || null,
  cookieSecret: required('COOKIE_SECRET'),
  // Only launched apps: a return_to for any other domain has no launch to land on.
  allowedAppDomains: required('ALLOWED_APP_DOMAINS')
    .split(',')
    .map((s) => s.trim())
    .filter((d) => LAUNCHED_ORIGINS.has(d)),
  apiKeys: {
    raid: required('HUB_API_KEY_RAID'),
    signal: required('HUB_API_KEY_SIGNAL'),
    poker: required('HUB_API_KEY_POKER'),
  },
  sessionIdleMs: 30 * 60 * 1000,
  sessionMaxMs: 30 * 24 * 60 * 60 * 1000,
  magicLinkTtlMs: 15 * 60 * 1000,
  inviteTtlMs: 7 * 24 * 60 * 60 * 1000,
  launchTokenTtlMs: 30 * 1000,
};

export default config;
