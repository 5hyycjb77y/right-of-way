#!/bin/zsh
# Run through heavy.sh. Three 12-second captures of the same Share timeline.
set -eu
cd "${0:A:h}/.."
ffmpeg -loglevel error -y -i checks/out/part1.webm -i checks/out/part2.webm -i checks/out/part3.webm \
 -filter_complex '[0:v]setpts=PTS-STARTPTS,fps=24,tpad=stop_mode=clone:stop_duration=1,trim=duration=12[v0];[0:a]asetpts=PTS-STARTPTS,apad,atrim=duration=12[a0];[1:v]setpts=PTS-STARTPTS,fps=24,tpad=stop_mode=clone:stop_duration=1,trim=duration=12[v1];[1:a]asetpts=PTS-STARTPTS,apad,atrim=duration=12[a1];[2:v]setpts=PTS-STARTPTS,fps=24,tpad=stop_mode=clone:stop_duration=1,trim=duration=12[v2];[2:a]asetpts=PTS-STARTPTS,apad,atrim=duration=12[a2];[v0][a0][v1][a1][v2][a2]concat=n=3:v=1:a=1[v][a];[a]loudnorm=I=-18:TP=-2:LRA=10,aresample=48000[sound]' \
 -map '[v]' -map '[sound]' -c:v libvpx-vp9 -deadline realtime -cpu-used 6 -threads 3 -row-mt 1 -crf 25 -b:v 3900k -pix_fmt yuv420p -c:a libopus -b:a 144k Finish.webm
ffprobe -v error -show_entries stream=codec_type,codec_name,width,height,r_frame_rate:format=duration,size -of json Finish.webm > proof/clip.json
ffmpeg -hide_banner -i Finish.webm -vn -af ebur128=peak=true -f null - 2>&1 | tail -13 > proof/loudness.log
cat proof/{clip.json,loudness.log}
