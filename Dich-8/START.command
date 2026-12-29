#!/bin/bash
cd "$(dirname "$0")" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node >/dev/null; then
  echo 'Установи Node.js LTS с https://nodejs.org/ и запусти снова.'
  read -r
  exit 1
fi
node server.cjs --open
