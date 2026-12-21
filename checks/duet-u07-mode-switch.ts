// checks/duet-u07-mode-switch.ts · U07 launcher: clean mode and pack changes at every stage of a cue.
// Usage: zsh heavy.sh zsh checks/run.sh duet-u07-mode-switch   (no browser, no audio device)
// Body: checks/duet-u07-web.ts, bundled with the web voice swap. Writes checks/out/duet-u07-mode-switch.json.
import {launch} from "./duet-web-launch";
launch("duet-u07-web").catch(e=>{console.error(e);process.exit(1)});
