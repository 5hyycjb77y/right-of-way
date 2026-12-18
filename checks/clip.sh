#!/bin/zsh
# Call inside heavy.sh after the real-time Watch bots recording.
set -euo pipefail
cd "${0:A:h}/.."
ffmpeg -hide_banner -loglevel error -y -f concat -safe 0 -i checks/out/clip-frames/frames.txt \
 -an -vf 'fps=24,format=yuv420p' -c:v libx264 -threads 3 -preset fast -crf 22 -maxrate 1750k -bufsize 2800k -movflags +faststart results/Works-watch.mp4
ffprobe -v error -show_entries stream=codec_type,codec_name,width,height,nb_frames:format=duration,size -of json results/Works-watch.mp4 > results/clip.json
python3 -I - <<'PY'
import json
d=json.load(open('results/clip.json'))
assert [s["codec_type"] for s in d["streams"]]==["video"]
assert 30 <= float(d['format']['duration']) <= 60
assert int(d['format']['size'])<10_000_000
print(d)
PY
