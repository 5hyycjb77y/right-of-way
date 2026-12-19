// zsh checks/hunt/run.sh lrsame [seed]: write the one-seat Driven key tape for exploit 1 (Gas+Left+Right every tick).
import {writeFileSync} from "node:fs";
import {replayDriven} from "./royale";
import {Input} from "../../royale/driven";
const seed=Number(process.argv[2]??6950),k=Input.Gas|Input.Left|Input.Right,keys=Array(19800).fill(k);
writeFileSync("checks/out/hunt/tape-driven-lrsame-"+seed+".json",JSON.stringify({seed,seat:0,bots:"fast",version:"Driven solo, keys per 60 Hz tick: Gas=1 Left=4 Right=8 Cab=16",keys:[[k,19800]],hash:replayDriven(seed,0,keys,"fast")}));
