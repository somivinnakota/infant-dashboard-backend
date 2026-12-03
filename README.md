# INFANT engagement dashboard: backend

The server behind the INFANT Research Centre engagement dashboard (https://dashboard.infantcentre.ie).
It pulls figures from Facebook, Instagram, LinkedIn, Eventbrite, Mailchimp, Scopus and PubMed,
stores the sheets and exports staff upload, and writes the AI reports with Groq.

The website itself (React) is in a separate repo: `somivinnakota/frontend`.

**Contents**
1. [How it fits together](#how-it-fits-together)
2. [Where things are](#where-things-are)
3. [Running it on a laptop](#running-it-on-a-laptop)
4. [Putting a change live](#putting-a-change-live)
5. [When something stops working](#when-something-stops-working)
6. [Common changes](#common-changes)
7. [Setting up the server (first time only)](#setting-up-the-server-first-time-only)

## How it fits together

```
Browser ──HTTPS──> AWS load balancer ──HTTP──> nginx on the Ubuntu server (AWS)
                  (holds the certificate)           ├── /          the website: frontend/build
                                                    └── /api/...   this backend, running on 127.0.0.1:5000
```

- The backend only listens on `127.0.0.1`, so it can only be reached through nginx.
- Everyone logs in with a username and password before seeing anything (see [Logins](#logins)).
- Everything the dashboard saves (uploaded exports and sheets, saved reports, hand-picked
  publications) is kept in the data folder, `/var/lib/infant-dashboard` on the server, and it is
  the one thing to back up. `publication-overrides.json` (the hand-picked publications) and
  `social-data.json` are also in git as a starting copy: the server copies them into the data
  folder the first time it starts, and from then on uses the data folder's copy.
- Keys and passwords are in `.env` on the server, never in git. `.env.example` lists them all.

## Where things are

| File | What it does |
|---|---|
| `server.js` | Starts the server and holds most of the `/api` routes: impact figures, social media, Facebook, Eventbrite |
| `social-import.js` | Reads uploaded social media exports (Meta CSVs, LinkedIn spreadsheets) |
| `sheets.js` | Saves the uploaded sheets (KPI tracker, press, events, conferences) and merges new uploads into them |
| `publications.js` | Builds the INFANT publication list from Scopus, PubMed, Crossref and OpenAlex, and applies the counting rules |
| `meta-insights.js` | Live Facebook and Instagram figures from Meta |
| `linkedin.js` | Live LinkedIn figures |
| `mailchimp.js` | Mailchimp newsletter figures |
| `quarterly-report.js` | The quarterly report (this quarter vs the same quarter last year) |
| `executive/` | The AI executive reports: figures, prompts, checks on the AI's answer, saved reports |
| `pdf.js` | Turns a report on screen into a PDF |
| `glossary.js`, `glossary/engagement_glossary.json` | Definitions of every metric, used by the reports and the tooltips. Edit the JSON to change a definition |
| `impact-data.json` | The hand-entered figures on the Overview page, and the list of researchers for publications (see [Common changes](#common-changes)) |
| `data-dir.js` | Decides where saved data goes (`DATA_DIR`) |
| `cache.js`, `time.js`, `format.js` | Small shared helpers |
| `tests/`, `executive/tests/` | Automatic tests (`npm test`) |
| `deploy/` | Files for the Ubuntu server: nginx site (`nginx-dashboard-alb.conf` is the one in use), systemd service, update script |

## Running it on a laptop

Needs Node.js 22 (the version is in `.nvmrc`). Works on Windows, Mac and Linux.

```bash
git clone https://github.com/somivinnakota/infant-dashboard-backend.git
cd infant-dashboard-backend
cp .env.example .env     # then fill in the keys you have; blank ones switch that part off
npm install
npm start                # http://127.0.0.1:5000
```

Then start the frontend (see its README) and open http://localhost:3000.

**Tests:** `npm test` runs 33 tests in a few seconds. They need no keys or internet. Run them
before every push; GitHub also runs them on every push and shows a red cross if one fails.

## Putting a change live

1. Make the change on your laptop, run `npm test`, then commit and push to GitHub.
2. On the server, run:
   ```bash
   sudo /opt/infant-dashboard/backend/deploy/update.sh
   ```
   It downloads the latest code for both repos, installs, runs the tests, builds the website and
   restarts the backend. If a test or the build fails it stops, and the live dashboard keeps
   running the previous version.

## When something stops working

First look at the backend's log on the server:

```bash
journalctl -u infant-dashboard -n 100      # the last 100 lines
journalctl -u infant-dashboard -f          # follow it live (Ctrl+C to stop)
```

| What you see | Likely cause | Fix |
|---|---|---|
| Facebook or Instagram figures missing; log says the token is invalid or expired | The Meta token ran out. It renews itself when it has 10 days left, but only if `FACEBOOK_APP_ID` and `FACEBOOK_APP_SECRET` are set and correct | Make a new long-lived Page token at https://developers.facebook.com/tools/explorer, put it in `FACEBOOK_ACCESS_TOKEN` in `.env`, restart |
| LinkedIn figures missing; log shows a 401 error | The LinkedIn token ran out (they last 60 days) | Make a new token in the LinkedIn developer portal (app → Auth → token generator), put it in `LINKEDIN_ACCESS_TOKEN`, restart. The log says when a refresh token renewed it |
| Events page empty; log says "Eventbrite error" | Eventbrite token revoked or wrong organisation ID | New private token at https://www.eventbrite.com/platform/api-keys → `EVENTBRITE_TOKEN`, restart |
| Mailchimp tab empty | Mailchimp key revoked | New key in Mailchimp (Account → Extras → API keys) → `MAILCHIMP_API_KEY`, restart |
| AI reports fail | Groq key revoked, or the free plan's limit reached | New key at https://console.groq.com/keys → `GROQ_API_KEY`, restart. Limits reset after a while |
| Publications page says Scopus failed | Elsevier key missing or refused | Check `ELSEVIER_API_KEY` (and `ELSEVIER_INSTTOKEN` off UCC's network) at https://dev.elsevier.com |
| The whole dashboard is down | The backend crashed or the server restarted | `sudo systemctl status infant-dashboard`, then `sudo systemctl restart infant-dashboard`, then check the log |
| Overview figures missing; log says it could not read impact-data.json | A typo in `impact-data.json` | Fix the file (paste it into https://jsonlint.com to find the error), push, update |

To edit `.env` on the server and restart:

```bash
sudo -u infant-dashboard nano /opt/infant-dashboard/backend/.env
sudo systemctl restart infant-dashboard
```

## Logins

Everyone logs in with a username and password before seeing the dashboard. nginx asks for them,
so it covers every page and all the data. The accounts are in `/etc/nginx/infant-dashboard.users`
on the server (never in git). Changes take effect straight away.

```bash
sudo htpasswd /etc/nginx/infant-dashboard.users NAME       # add someone, or change their password
sudo htpasswd -D /etc/nginx/infant-dashboard.users NAME    # remove someone
sudo cut -d: -f1 /etc/nginx/infant-dashboard.users         # list who has an account
```

Give each person their own account, so it can be removed when they leave. The browser remembers
the login until it's closed; there is no "log out" button.

## Common changes

**The figures on the Overview page** (2 million infants, €80 million funding and so on) are typed
into `impact-data.json`, under `headlines`, `impactScores`, `sdgs` and the sections below them.
Edit the file, update `lastUpdated`, push, and run the update script.

**The list of researchers for publications** is in `impact-data.json`: `researcherIds` (Scopus
author IDs) and `investigators` (named people, with their Scopus IDs). After changing it, raise
`LIST_VERSION` by one near the top of `publications.js`, so the list rebuilds on the next start.
The counting rules are explained at the top of `publications.js`.

**Adding or removing a single publication** is done on the Publications page ("Organise"), not
in git. Those choices are saved in the data folder on the server.

**A metric's definition** (shown in tooltips and report glossaries): edit
`glossary/engagement_glossary.json`. It takes effect without a restart.

## Setting up the server (first time only)

The server is Ubuntu 26.04 on AWS (54.217.188.62), set up by UCC IT, with Node.js 22 and nginx
installed. It sits behind an AWS load balancer, which holds the HTTPS certificate. Log in from
eduroam (UCC IT can open this up) with your own key, and run these as your own user (with sudo):

```bash
ssh -i ~/.ssh/id_ed25519 YOUR-USERNAME@54.217.188.62
```

### 1. Check Node.js

```bash
node --version     # should say v22 or later
which node         # should say /usr/bin/node
```

If `which node` shows a different path, put that path in the `ExecStart=` line of
`deploy/infant-dashboard.service` before step 7.

### 2. Create the dashboard's own user and folders

The app runs as its own user, which can't touch the rest of the server.

```bash
sudo useradd --system --create-home --home-dir /home/infant-dashboard --shell /usr/sbin/nologin infant-dashboard
sudo mkdir -p /opt/infant-dashboard /var/lib/infant-dashboard
sudo chown infant-dashboard:infant-dashboard /opt/infant-dashboard /var/lib/infant-dashboard
sudo chmod 750 /var/lib/infant-dashboard
```

### 3. Get the code

If the repos are public:

```bash
cd /opt/infant-dashboard
sudo -u infant-dashboard git clone https://github.com/somivinnakota/infant-dashboard-backend.git backend
sudo -u infant-dashboard git clone https://github.com/somivinnakota/frontend.git frontend
```

If the repos are private, the server needs a read-only "deploy key" for each one:

```bash
sudo -u infant-dashboard ssh-keygen -t ed25519 -N "" -f /home/infant-dashboard/.ssh/backend_key
sudo -u infant-dashboard ssh-keygen -t ed25519 -N "" -f /home/infant-dashboard/.ssh/frontend_key
sudo -u infant-dashboard tee /home/infant-dashboard/.ssh/config > /dev/null <<'EOF'
Host github-backend
  HostName github.com
  IdentityFile ~/.ssh/backend_key
Host github-frontend
  HostName github.com
  IdentityFile ~/.ssh/frontend_key
EOF
sudo cat /home/infant-dashboard/.ssh/backend_key.pub /home/infant-dashboard/.ssh/frontend_key.pub
```

On GitHub, add the first key to the backend repo and the second to the frontend repo
(Settings → Deploy keys → Add deploy key; leave "Allow write access" off). Then:

```bash
cd /opt/infant-dashboard
sudo -u infant-dashboard git clone git@github-backend:somivinnakota/infant-dashboard-backend.git backend
sudo -u infant-dashboard git clone git@github-frontend:somivinnakota/frontend.git frontend
```

### 4. Copy the existing data across (once)

`publication-overrides.json` and `social-data.json` come with the code and are copied into the
data folder automatically on the first start. Copy the rest from the laptop's backend folder
(whichever exist) into `/var/lib/infant-dashboard` on the server, with these names:

| On the laptop (backend folder) | On the server (`/var/lib/infant-dashboard/`) |
|---|---|
| `social-data.json` | `social-data.json` |
| `publication-overrides.json` | `publication-overrides.json` |
| `publications-cache.json` | `publications-cache.json` |
| `linkedin-history.json` | `linkedin-history.json` |
| `meta-history.json` | `meta-history.json` |
| `executive/saved-reports/` | `saved-reports/` |
| `sheets/` | `sheets/` |

For example, from the laptop:

```bash
scp social-data.json publication-overrides.json publications-cache.json YOU@SERVER:/tmp/infant-data/
scp -r executive/saved-reports sheets YOU@SERVER:/tmp/infant-data/
```

Then on the server:

```bash
sudo cp -r /tmp/infant-data/. /var/lib/infant-dashboard/
sudo chown -R infant-dashboard:infant-dashboard /var/lib/infant-dashboard
rm -rf /tmp/infant-data
```

### 5. Settings (.env)

```bash
cd /opt/infant-dashboard/backend
sudo -u infant-dashboard cp .env.example .env
sudo -u infant-dashboard nano .env
sudo chmod 600 .env
```

In `.env`, remove the `#` in front of `FRONTEND_ORIGIN` and `DATA_DIR`, and fill in the keys.

### 6. Install and build

```bash
cd /opt/infant-dashboard/backend  && sudo -u infant-dashboard -H npm ci --omit=dev && sudo -u infant-dashboard -H npm test
cd /opt/infant-dashboard/frontend && sudo -u infant-dashboard -H npm ci && sudo -u infant-dashboard -H npm run build
```

### 7. Start the backend as a service

```bash
sudo cp /opt/infant-dashboard/backend/deploy/infant-dashboard.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now infant-dashboard
curl http://127.0.0.1:5000/api/impact-data | head -c 200     # should show the impact figures
```

### 8. nginx and logins

The AWS load balancer handles HTTPS and passes visitors to this server on port 80, so the server
needs no certificate of its own. The load balancer's health check must use the path `/lb-health`.

First create the login file with your own account (`-c` creates the file: only use it this once):

```bash
sudo apt install -y apache2-utils
sudo htpasswd -c /etc/nginx/infant-dashboard.users YOUR-NAME
sudo chown root:www-data /etc/nginx/infant-dashboard.users && sudo chmod 640 /etc/nginx/infant-dashboard.users
```

Then switch nginx over to the dashboard:

```bash
sudo cp /opt/infant-dashboard/backend/deploy/nginx-dashboard-alb.conf /etc/nginx/sites-available/infant-dashboard
sudo ln -sf /etc/nginx/sites-available/infant-dashboard /etc/nginx/sites-enabled/infant-dashboard
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl reload nginx
```

Open https://dashboard.infantcentre.ie: it should ask for a username and password, then show the
dashboard.

The load balancer's idle timeout must be at least 180 seconds, or long AI reports are cut off.
UCC IT manages the load balancer.

(`deploy/nginx-dashboard.conf` is for a server without a load balancer, which gets its own
certificate with certbot. It isn't used on the current server.)

### 9. Backups

Ask UCC IT to include `/var/lib/infant-dashboard` in the server's backups (or take regular EBS
snapshots). `.env` holds the keys, so keep a copy of it somewhere safe too, such as a password
manager.