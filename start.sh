#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

PORT=8899
HOST=127.0.0.1
URL="http://localhost:${PORT}/web/index.html"

if command -v python3 >/dev/null 2>&1; then
  PYTHON=python3
elif command -v python >/dev/null 2>&1; then
  PYTHON=python
else
  echo "Python 3 was not found. Install it and try again." >&2
  exit 1
fi

open_browser() {
  if command -v explorer.exe >/dev/null 2>&1; then
    explorer.exe "$URL" >/dev/null 2>&1 || true
  elif command -v wslview >/dev/null 2>&1; then
    wslview "$URL" >/dev/null 2>&1 || true
  elif command -v xdg-open >/dev/null 2>&1; then
    xdg-open "$URL" >/dev/null 2>&1 || true
  else
    echo "Open this URL in your browser: $URL"
  fi
}

echo "Starting CharacterForge..."
echo "URL: $URL"
echo "Press Ctrl+C to stop the local server."

(sleep 1; open_browser) &
exec "$PYTHON" tools/hair_studio_server.py --host "$HOST" --port "$PORT"
