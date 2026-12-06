# Deploying the Sprint Suite hub to sprintsuite.uk (IONOS, Apache, systemd, Let's Encrypt)

One-time setup on the IONOS box. Subsequent deploys are `git pull && sudo systemctl restart suite-hub`.

The hub follows the same pattern as raid/scrumpoker/signal/retrospective:
**you** own the code under `/var/www/suite`, the system user `suite-hub` only
reads it (plus a small `ReadWritePaths` carve-out for the SQLite DB and logs).

## Go-live status (2026-05-29)

The hub is **LIVE and fully operational** at https://sprintsuite.uk. All steps
below are done: service + Apache + TLS up, admin user bootstrapped, Resend
verified (region `eu-west-1`; DKIM `resend._domainkey` + SPF on `send` —
Resend did not require DMARC), real API key in `.env`, hourly prune cron
running, and **end-to-end magic-link login confirmed working**.

Remaining project work is **Phase 3** — wiring the four apps
(`raid → signal → retro → poker`) to `@suite/auth-client`; see
`~/suite-archive/docs/superpowers/archive/plans/2026-05-28-sprint-suite-auth-hub.md`.

Operational gotchas learned during deploy:
- **Magic-link verify is a GET→confirm-page→POST flow** (see step 10) so mailbox
  scanners can't consume the one-time token.
- **Cached GitHub PATs expire**, breaking `git pull` on the box with "Password
  authentication is not supported". Re-auth with `git config credential.helper
  store` then a `git pull` (username + fresh PAT) — it re-caches.

## Prerequisites

- Apache 2.4+ with `proxy`, `proxy_http`, `headers`, `ssl`, `rewrite` modules enabled:
  ```bash
  sudo a2enmod proxy proxy_http headers ssl rewrite
  ```
- Node.js 20+ (`node --version`) — needed for `--env-file` flag and Express 5.
- `certbot` (`sudo apt install certbot python3-certbot-apache`).
- DNS for `sprintsuite.uk` and `www.sprintsuite.uk` already pointing at this box.
- A Resend account with API key; domain verification done separately (step 4).

## 1. Create the service user

```bash
sudo useradd --system --no-create-home --shell /usr/sbin/nologin suite-hub
```

## 2. Clone the repo and install

The repo is private but cloning works over **HTTPS** because the IONOS box
already has a credential helper / `gh auth` set up for `github.com/davidmjackson/*`
(same pattern used to clone raid, scrumpoker, etc. directly into their
`/var/www/...` dirs).

`/var/www/suite/` already exists but is empty. Take ownership first so you
don't have to `sudo` the clone (sudo runs as root, which has no GitHub auth):

```bash
sudo chown -R $USER:$USER /var/www/suite
cd /var/www/suite
git clone https://github.com/davidmjackson/suite.git .
git checkout feat/auth-hub   # until this merges to main

# Now hand the group over to suite-hub so the service can read everything:
sudo chown -R $USER:suite-hub /var/www/suite
sudo chmod -R g+rX /var/www/suite

cd /var/www/suite/hub
npm install --omit=dev
```

If `git clone` prompts for a username/password, the credential helper isn't
finding a cached token. Easiest fix:

```bash
gh auth login                              # if gh is installed; pick HTTPS
# OR set up a Personal Access Token once:
git config --global credential.helper store
# Then re-run the clone; enter your username + PAT when prompted; it'll be
# cached in ~/.git-credentials for next time.
```

Either way, avoid `sudo git clone` — root has no GitHub auth.

## 3. Create the `.env` file

Generate strong secrets first (one 32-byte hex string per `HUB_API_KEY_*`
plus `COOKIE_SECRET` — five separate values):

```bash
# Run this 5 times, paste each result into the appropriate slot below.
openssl rand -hex 32
```

```bash
# Owned by you (so you can edit), readable by suite-hub, nobody else.
sudo touch /var/www/suite/hub/.env
sudo chown $USER:suite-hub /var/www/suite/hub/.env
sudo chmod 640 /var/www/suite/hub/.env
sudo tee /var/www/suite/hub/.env >/dev/null <<'EOF'
# Server
PORT=3004
NODE_ENV=production
BASE_URL=https://sprintsuite.uk

# DB
DB_PATH=./data/suite.db

# Email — set RESEND_API_KEY after step 4
RESEND_API_KEY=re_xxxxxxxxxxxxxxxxxxxxxxxxxxxxx
FROM_EMAIL=david.jackson@sprintsuite.uk

# Per-app API keys (each must match the app's own HUB_API_KEY env)
HUB_API_KEY_RAID=paste-32-byte-hex
HUB_API_KEY_SIGNAL=paste-32-byte-hex
HUB_API_KEY_POKER=paste-32-byte-hex

# Cookie secret (reserved for v2, but required by config validator)
COOKIE_SECRET=paste-32-byte-hex

# Allowed app domains (used to validate return_to params)
ALLOWED_APP_DOMAINS=https://sprintraid.uk,https://sprintsignal.uk,https://sprintpoker.uk
EOF
```

Keep a copy of the three `HUB_API_KEY_*` values somewhere safe — each app's
`.env` will need the matching value during Phase 3 wiring.

## 4. Set up Resend domain verification

1. Log in to https://resend.com → Domains → Add Domain → `sprintsuite.uk`.
2. Resend returns 3-4 TXT records (DKIM × 2, SPF, DMARC). At Ionos DNS, add each one exactly as shown.
3. Wait a few minutes, click Verify in Resend.
4. Create an API key and paste it into `/var/www/suite/hub/.env` as `RESEND_API_KEY`.

Record the records added in `/var/www/suite/infrastructure/README.md` for audit.

## 5. Install the systemd service

```bash
# data/ must be writable by suite-hub before first start.
sudo mkdir -p /var/www/suite/hub/data
sudo chown -R suite-hub:suite-hub /var/www/suite/hub/data

sudo cp /var/www/suite/hub/deploy/systemd/suite-hub.service /etc/systemd/system/suite-hub.service
sudo systemctl daemon-reload
sudo systemctl enable suite-hub
sudo systemctl start suite-hub
sudo systemctl status suite-hub    # confirm it's active (running)
```

Smoke-test the Node app behind localhost before Apache is wired up:

```bash
curl -s http://127.0.0.1:3004/healthz
# Expected: {"ok":true}
```

## 6. Bootstrap your admin user

```bash
sudo -u suite-hub /usr/bin/node /var/www/suite/hub/scripts/create-admin.js you@yourdomain.example
```

## 7. Wire up Apache (HTTP first, then TLS)

```bash
sudo cp /var/www/suite/hub/deploy/apache/sprintsuite.conf /etc/apache2/sites-available/sprintsuite.conf
sudo a2ensite sprintsuite
sudo apache2ctl configtest
sudo systemctl reload apache2
```

Test it works over plain HTTP:

```bash
curl -s -H "Host: sprintsuite.uk" http://localhost/healthz
# Expected: {"ok":true}
```

## 8. Issue the TLS certificate

```bash
sudo certbot --apache -d sprintsuite.uk -d www.sprintsuite.uk
```

Pick "Redirect HTTP to HTTPS" when prompted. certbot will rewrite the vhost
in place (or create `sprintsuite-le-ssl.conf`).

## 9. Schedule pruning

The hub ships a prune script that removes expired sessions, expired
magic/launch tokens, and audit events older than 90 days.

Run it as the **`suite-hub`** user (the DELETEs need write access to the DB, which `suite-hub` owns). Hourly is ample — sessions live 30 days, audit rows 90 days, tokens ~15 min; there's no need for the every-5-minutes the design draft suggested.

First create the log file `suite-hub` will append to (it can't create a file in `/var/log` itself):

```bash
sudo touch /var/log/suite-hub-prune.log
sudo chown suite-hub:suite-hub /var/log/suite-hub-prune.log
```

Then install the cron non-interactively (avoids the `crontab -e` editor) and verify:

```bash
printf '%s\n' '0 * * * * cd /var/www/suite/hub && /usr/bin/node --env-file=.env scripts/prune.js >> /var/log/suite-hub-prune.log 2>&1' | sudo crontab -u suite-hub -
sudo crontab -u suite-hub -l
systemctl is-active cron     # the daemon must be active or the crontab never fires
```

Sanity-check the script once by hand before relying on the schedule:
`sudo -u suite-hub bash -c 'cd /var/www/suite/hub && node --env-file=.env scripts/prune.js'`

## 10. Verify end-to-end

Visit `https://sprintsuite.uk/`:

- Landing page renders, four tiles visible.
- Click "Sign in" → enter your admin email.
- Inbox: magic-link email arrives via Resend.
- Click the link → a **Confirm sign in** page appears → click the **Sign in** button → land on `/dashboard`.
  (The link GET is deliberately side-effect-free: mailbox URL scanners such as Microsoft/Outlook "Safe Links" pre-fetch every link in an email, and if the GET consumed the one-time token they'd burn it before you clicked — "expired or already used". The token is consumed by the POST behind the button instead, which scanners don't submit. See commit `244ba6b`.)
- Bottom of dashboard: "Admin" link visible (because you bootstrapped admin in step 6).
- `/admin` shows your user; `/admin/sessions` shows your live session; `/admin/audit` shows the events emitted so far.

If any of those fail, see Troubleshooting below.

## Subsequent deploys

You own the code, `suite-hub` only reads it. Deploys are plain `git pull`
under your own login.

```bash
cd /var/www/suite
git pull                                          # your gh-authenticated git, no sudo
cd hub && npm install --omit=dev                  # only if package.json changed
sudo systemctl restart suite-hub
```

In-memory rate limiter and login bucket counts reset on restart — that's by
design. Central sessions live in sqlite and survive restarts.

## Troubleshooting

- `systemctl status suite-hub` — see startup errors.
- `journalctl -u suite-hub -n 100 --no-pager` — recent logs.
- `tail -f /var/log/apache2/sprintsuite-error.log` — Apache-side errors.
- 502 from Apache → check the Node service is up on `127.0.0.1:3004`.
- "Missing required env: X" on boot → `.env` file isn't being read; confirm
  `EnvironmentFile=` path in the systemd unit and that the file is readable
  by the `suite-hub` user.
- Magic-link email never arrives → check Resend dashboard for the send (it
  may have been rejected by SPF/DKIM if step 4 wasn't completed). Also check
  `journalctl -u suite-hub` for any Resend SDK errors.
- "Permission denied" writing to data/ → the directory must be owned by
  `suite-hub:suite-hub` (see step 5).
- `git pull` says "Permission denied" → the working tree is owned by
  `suite-hub`, not by you. Fix once:
  `sudo chown -R $USER:suite-hub /var/www/suite && sudo chmod -R g+rX /var/www/suite`.
- `git clone` prompts for username/password every time → credential helper
  isn't cached. Run `gh auth login` (pick HTTPS), or set up a PAT once with
  `git config --global credential.helper store` and enter it on the next pull.
