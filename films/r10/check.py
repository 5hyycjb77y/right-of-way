import json,sys,subprocess as sp,pathlib
for path in sys.argv[1:]:
 def get(*args):
  return sp.run(args,text=True,capture_output=True,check=True)
 info=json.loads(get('ffprobe','-v','error','-show_entries','stream=codec_name,width,height,r_frame_rate,duration,nb_frames:format=size','-of','json',path).stdout)
 v=info['streams'][0]
 hashes=[line.split(',')[-1].strip() for line in get('ffmpeg','-loglevel','error','-threads','2','-i',path,'-map','0:v','-f','framemd5','-').stdout.splitlines() if not line.startswith('#')]
 info['repeated_decoded_pictures']=len(hashes)-len(set(hashes))
 stats=get('ffmpeg','-nostats','-i',path,'-vn','-af','loudnorm=I=-15:TP=-1.5:print_format=json','-f','null','-').stderr
 data=json.loads(stats[stats.rindex('{'):stats.rindex('}')+1])
 info.update(integrated_LUFS=float(data['input_i']),peak_dBTP=float(data['input_tp']))
 print(path,info,flush=True)
 pathlib.Path(path).with_suffix('.json').write_text(json.dumps(info,indent=2))
 assert v['r_frame_rate']=='24/1' and int(v['nb_frames'])==len(hashes)==24*float(v['duration'])
 assert int(info['format']['size'])<18000000 and abs(info['integrated_LUFS']+15)<.55
 assert not info['repeated_decoded_pictures']
