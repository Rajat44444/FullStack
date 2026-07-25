Demo capture instructions

1) Start backend and frontend:

```bash
cd server
npm start

cd ../frontend
npm install
npm start
```

2) Screenshots: use macOS `screencapture` or `ffmpeg`.

Example screenshot command (macOS):
```bash
screencapture -x demo-screenshot-1.png
```

3) Quick recording script (uses ffmpeg). Records the main display for 20 seconds:
```bash
# record 20s full screen (macOS)
ffmpeg -f avfoundation -framerate 30 -i "1" -t 20 demo-record.mp4
```

Replace the input device as appropriate for your system. If you prefer interactive recording with cursor, use QuickTime Player.

4) Recommended screenshots to take:
- Login screen
- Admin users list
- Tasks grid with filters applied
- Task create modal open
- Task audit modal (or audit list)

5) Short recording script (automated steps) — manual steps are recommended for a polished demo.
