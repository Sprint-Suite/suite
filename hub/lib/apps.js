// lib/apps.js — the canonical list of apps the hub shows. A `free` app is a
// standalone site with no hub sign-in: its tile is a plain link to `href`, and it
// is never launched, so it is absent from APP_ORIGIN and APP_BY_HOST.
//
// One fact, one place. Three route modules each kept their own copy of it:
// launch.js needed key→origin, magic.js needed host→key (literally the inverse),
// dashboard.js needed key+display. They drifted — sprintplan.uk was in two of the
// three, so a Sprintplan magic link silently landed on /dashboard. All three now
// derive from APPS below.
//
// 🚨 Not every app enumeration belongs here. lib/provisioning.js, lib/entitlements.js
// MEMBER_APPS and schemas/request.js APP_KEYS look like more copies but are
// deliberate policy SUBSETS — what a new company gets by default, what is granted
// per member, and what the /request form offers. Folding them in
// would silently change behaviour.

export const APPS = [
  {
    key: 'raid',
    name: 'Sprintraid',
    icon: '🛡',
    desc: 'Risks/Issues',
    origin: 'https://sprintraid.uk',
  },
  {
    key: 'signal',
    name: 'Sprintsignal',
    icon: '📡',
    desc: 'Team signals',
    origin: 'https://sprintsignal.uk',
  },
  {
    key: 'retro',
    name: 'Sprintretro',
    icon: '🔄',
    desc: 'Retrospectives',
    free: true,
    href: 'https://sprintretro.uk/',
  },
  {
    key: 'poker',
    name: 'Sprintpoker',
    icon: '🎴',
    desc: 'Planning poker',
    origin: 'https://sprintpoker.uk',
  },
  {
    key: 'plan',
    name: 'Sprintplan',
    icon: '📋',
    desc: 'Delivery planning board',
    free: true,
    href: 'https://sprintplan.uk/',
  },
];

const LAUNCHED = APPS.filter((a) => !a.free);

// key → origin, for building the /auth/launch redirect.
export const APP_ORIGIN = Object.fromEntries(LAUNCHED.map((a) => [a.key, a.origin]));

// host → key, for turning a stored return_to back into a launch. Derived from the
// same list as APP_ORIGIN, so the two can no longer disagree.
export const APP_BY_HOST = Object.fromEntries(LAUNCHED.map((a) => [new URL(a.origin).host, a.key]));
