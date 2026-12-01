#!/usr/bin/env bash
# Puts the latest code from GitHub live: pulls both repos, installs, tests, builds and restarts.
# Run on the server:  sudo /opt/infant-dashboard/backend/deploy/update.sh
# If a test or the build fails it stops, and the live dashboard keeps running the old version.
set -euo pipefail

APP=/opt/infant-dashboard
RUN="sudo -u infant-dashboard -H"

echo "== Backend: download, install, test"
cd "$APP/backend"
$RUN git pull --ff-only
$RUN npm ci --omit=dev
$RUN npm test

echo "== Frontend: download, install, test, build"
cd "$APP/frontend"
$RUN git pull --ff-only
$RUN npm ci
$RUN env CI=true npx react-scripts test --watchAll=false
# Built into a new folder first, so the live site keeps working until the new build is ready.
$RUN env BUILD_PATH=build-new npm run build
rm -rf build-old
if [ -d build ]; then mv build build-old; fi
mv build-new build

echo "== Restart the backend"
systemctl restart infant-dashboard
sleep 3
if curl -fsS -o /dev/null http://127.0.0.1:5000/api/impact-data; then
  echo "Done: the dashboard is running the latest code."
else
  echo "The backend did not start. See what went wrong with: journalctl -u infant-dashboard -n 50" >&2
  exit 1
fi