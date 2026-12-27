import subprocess as sp,json,sys,os
for name in sys.argv[1:]:
 src=name+".wav"
 def run(af,*args):
  return sp.run(["ffmpeg","-nostdin","-nostats","-y","-i",src,"-af",af,*args],check=True,capture_output=True,text=True).stderr
 target="loudnorm=I=-15:TP=-1.6:LRA=8"
 s=run(target+":print_format=json","-f","null","-")
 r=json.loads(s[s.rindex("{"):s.rindex("}")+1])
 f=target+":measured_I={input_i}:measured_TP={input_tp}:measured_LRA={input_lra}:measured_thresh={input_thresh}:offset={target_offset}:linear=true".format(**r)
 run(f,"-ar","48000","-c:a","pcm_s24le",src+".tmp.wav")
 os.replace(src+".tmp.wav",src)
