#!/bin/sh
# Full publish test: admin → (fake) GitHub → site on 8 screen sizes. The real repo/site is never touched.
# Usage (from the repo root): sh tests/publish/run.sh      Screenshots: /tmp/lina-publish-shots (SHOTS_DIR=...)
set -e
cd "$(dirname "$0")"
node admin-steps.mjs | grep -v '"event"'
KEEP_SITE=1 node site-check.mjs
KEEP_SITE=1 node admin-steps2.mjs | grep -v '"event"'
