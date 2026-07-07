#!/bin/bash
# Auto-restart dev server — runs `bun run dev` in a loop.
# Used by sandbox to keep Next.js dev server alive.
cd /home/z/my-project

LOG_FILE="/tmp/dev-persistent.log"
PID_FILE="/tmp/dev-persistent.pid"

# Kill any existing dev process
if [ -f "$PID_FILE" ]; then
  OLD_PID=$(cat "$PID_FILE")
  if kill -0 "$OLD_PID" 2>/dev/null; then
    kill -9 "$OLD_PID" 2>/dev/null || true
  fi
  rm -f "$PID_FILE"
fi

# Also kill any next-server processes
pkill -9 -f "next-server" 2>/dev/null || true
pkill -9 -f "next dev" 2>/dev/null || true
sleep 2

echo "[$(date)] Starting persistent dev server..." > "$LOG_FILE"

# Loop: run dev, restart if exits
while true; do
  bun run dev >> "$LOG_FILE" 2>&1
  EXIT_CODE=$?
  echo "[$(date)] Dev server exited with code $EXIT_CODE, restarting in 3s..." >> "$LOG_FILE"
  sleep 3
done &
PERSISTENT_PID=$!
echo "$PERSISTENT_PID" > "$PID_FILE"

echo "Started persistent dev watcher (PID: $PERSISTENT_PID)"
echo "Log: $LOG_FILE"

# Wait for server to be ready (max 30s)
for i in $(seq 1 60); do
  if curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:3000/api/health 2>/dev/null | grep -q "200"; then
    echo "✓ Server is ready at http://localhost:3000"
    exit 0
  fi
  sleep 0.5
done

echo "✗ Server did not become ready in 30s"
exit 1
