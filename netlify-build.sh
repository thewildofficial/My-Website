#!/bin/bash
set -eu
node scripts/github-activity.mjs || echo "Using the bundled GitHub activity snapshot."
mkdir -p public
hugo --minify --gc --baseURL https://www.abanhasan.net
