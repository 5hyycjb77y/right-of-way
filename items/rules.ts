// TUNE-3. Millimetres, seconds expressed as 60 Hz ticks and km/h as mm/s.
// Per-machine beam reach and acceleration come from the shared balance table.
export const rules={
 laser:{start:2,max:3,halfCone:20,transmission:.5,warning:30,gateBuffer:18000,cap:Math.floor(20000/3.6*1000)/1000,hold:120,immune:300,braking:1.65,flash:12},
 foam:{start:1,max:2,life:1800,perCrew:3,width:3600,depth:650,height:1400,edge:4900,halfRoad:5000,
  throw:34000,snap:5000,spacing:65000,radius:40000,angle:12,straight:12000,pace:.68,brushSpeed:3600,brushFront:3550},
 pad:{respawn:480,one:1,fillFrom:5,preview:40000,halfWidth:2600,
  // [gate, line, metres from start, resource]. Extra stops favour bypasses and hazard exits.
  circuit:[[1,0,75,0],[1,1,83,0],[1,1,183,1],[1,1,299,0],[2,0,12,1],[4,1,60,0],[5,0,17,0],[5,0,65,1],[6,1,61,1],[7,0,18,0],[8,1,66,0],[9,0,23,1],[9,0,95,0],[10,0,12,0]],
  bell:[[1,0,38,0],[3,0,10,1],[4,0,81,0],[4,1,80,0],[4,1,187,1],[4,1,302,0],[5,0,20,1],[5,0,83,0],[7,1,50,1],[8,0,14,0],[8,1,49,0],[9,1,55,1],[10,0,9,0]]},
 bots:{scan:53,laserDelay:390,foamDelay:840,foamPeriod:107,laserFirst:420,foamFirst:630},
 keys:{laser:32768,front:65536,back:131072},late:1800
} as const;
