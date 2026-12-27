import sys
entries={
 'h':[(0,74,'THE FIRST SHIFT'),(90,178,'Load up'),(198,273,'Beat the storm'),(366,415,'Find the crane'),(531,613,'Fly home'),(663,719,'THE FIRST SHIFT')],
 'b':[(0,59,'FOLLOW THE DIRT'),(88,119,'Cut'),(138,191,'Sidecast'),(232,275,'Scoop'),(321,389,'Tip'),(435,477,'Haul')]
}
for a,b,t in entries.get(sys.argv[1],[]):
 print(f",drawtext=font='Liberation Sans Bold':text='{t}':fontsize=28:fontcolor=white:x=47:y=47:box=1:boxcolor=0x091e30@0.94:boxborderw=14:enable='between(n,{a},{b})'",end='')
