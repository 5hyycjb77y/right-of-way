#!/bin/bash
set -e
K=${KIT:-/workspace/film/HYPE-KIT}
cd "$K"
out=$1
len=$2
shift 2
inputs=()
filter=""
chain=""
i=0
for sound;do
 IFS=, read -r src start secs vol skip <<< "$sound"
 case $src in
  tone*) inputs+=(-f lavfi -i "sine=frequency=${src#tone}:duration=$secs");;
  *) inputs+=(-stream_loop -1 -ss "${skip:-0}" -t "$secs" -i "$src");;
 esac
 filter+="[$i:a]aresample=48000,volume=$vol,afade=t=in:d=0.035,afade=t=out:st=$(awk "BEGIN{print $secs-0.2}"):d=0.2,adelay=${start}:all=1[a$i];"
 chain+="[a$i]";i=$((i+1))
done
ffmpeg -threads 2 -v error -y "${inputs[@]}" -filter_complex "$filter${chain}amix=inputs=$i:normalize=0,alimiter=limit=0.92,apad" -ac 2 -t "$len" "$out"
