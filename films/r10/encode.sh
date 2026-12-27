set -eu
export XDG_CACHE_HOME=/tmp
case "$1" in
 s) n=01-Sam; len=22; frames=528
 bash mix.sh "$PWD/s.wav" 22 music/cue.night.m4a,0,22,.32,14 sfx/creek-flood.ogg,500,20,.24 sfx/chair-roll.ogg,0,22,.26 sfx/rain-heavy.ogg,0,22,.21;;
 l) n=02-Ladder; len=21.5; frames=516
bash mix.sh "$PWD/l.wav" 21.5 music/cue.final-leg.m4a,0,6.6,.38 sfx/boot-gravel-1.ogg,0,0.43,.76 sfx/boot-gravel-2.ogg,480,0.43,.78 sfx/boot-gravel-3.ogg,960,0.43,.84 sfx/boot-gravel-4.ogg,1440,0.43,.75 sfx/glide-wind.ogg,2100,6.4,.16 sfx/glide-open.ogg,9480,1.5,1 music/cue.reel-b.m4a,9500,12,.41 sfx/glide-wind.ogg,9570,11.2,.72 sfx/boot-gravel-1.ogg,20770,0.56,1 sfx/boot-gravel-2.ogg,21100,0.38,.9;;
 b) n=08-Follow-the-Dirt;len=20;frames=480
 bash mix.sh "$PWD/b.wav" 20 music/cue.reel-b.m4a,0,20,.31 sfx/hydraulics.ogg,0,3.2,.34 sfx/dig-bite-1.ogg,2640,1.5,.45 sfx/dig-dump-1.ogg,6490,1.6,.48 sfx/dig-bite-1.ogg,9300,1.75,.48 sfx/engine-pull.ogg,11000,2.8,.33 sfx/hydraulics.ogg,13500,1.5,.39 sfx/dig-dump-1.ogg,15000,1.7,.51 sfx/engine-pull.ogg,18000,2,.52;;
 t) n=10-Everything-Turns;len=20;frames=480
 bash mix.sh "$PWD/t.wav" 20 music/chump.03.forklift-certified.m4a,0,20,.37,132.124 sfx/engine-pull.ogg,0,4,.25 sfx/mixer-drum.ogg,4000,6,.5 sfx/engine-pull.ogg,10000,6,.4 sfx/engine-pull.ogg,16000,4,.25;;
 h) n=First-Shift; len=30;frames=720;bash trailer-mix.sh;;
esac
titles=$(python3 titles.py "$1")
python3 loud.py "$1"
size=960:540;cell=288:162;tile=3x4
case "$1" in t|l) size=540:960;cell=162:288;tile=4x3;;esac
ffmpeg -v error -y -threads 2 -framerate 24 -i "rush/$1%d.jpg" -i "$1.wav" -vf "scale=$size:flags=lanczos${titles:-}" -c:v libx264 -crf 18 -threads 2 -preset fast -maxrate 1320k -bufsize 1800k -pix_fmt yuv420p -movflags +faststart -c:a aac -b:a 144k "out/$n.mp4"
ffmpeg -v error -y -threads 2 -i "out/$n.mp4" -vf "fps=12/($len),scale=$cell,tile=$tile:padding=3:margin=3" -frames:v 1 -q:v 3 "out/$n.jpg"
python3 check.py "out/$n.mp4"
test "$(ffprobe -v error -select_streams v -show_entries stream=nb_frames -of default=nw=1:nk=1 "out/$n.mp4")" = "$frames"
