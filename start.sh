#!/bin/sh
command -v node >/dev/null || { echo "Install Node.js first: https://nodejs.org"; exit 1; }
[ -d node_modules ] || npm install
echo "Game starting at http://localhost:3000"
node server.js
