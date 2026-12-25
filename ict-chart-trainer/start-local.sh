#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

if ! command -v node >/dev/null 2>&1; then
  echo "Error: Node.js is not installed. Please install Node.js 20 or 22 from https://nodejs.org/"
  exit 1
fi

echo "Node.js version: $(node -v)"

if [ ! -d "node_modules" ]; then
  echo "Installing dependencies (first run)..."
  npm install
fi

if [ ! -d ".next" ]; then
  echo "Building ICT Chart Trainer (first run)..."
  npm run build
fi

echo ""
echo "Starting ICT Chart Trainer at http://localhost:3000"
echo "Press Ctrl+C to stop the server."
echo ""

npm run start
