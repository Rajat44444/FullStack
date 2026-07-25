#!/usr/bin/env bash
# Simple demo recording script (macOS with ffmpeg installed)
# Records main screen for specified seconds (default 15s)
DURATION=${1:-15}
OUT=${2:-demo-record.mp4}

if ! command -v ffmpeg >/dev/null 2>&1; then
  echo "ffmpeg not found. Install via brew: brew install ffmpeg"
  exit 1
fi

echo "Recording screen for ${DURATION}s to ${OUT}..."
# On macOS, avfoundation device index 1 is typically the main screen; adjust if needed.
ffmpeg -f avfoundation -framerate 30 -i "1" -t ${DURATION} "${OUT}"

echo "Done."
