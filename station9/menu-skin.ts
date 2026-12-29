// Visual treatment only. The drawer owns layout, hit targets and visibility.
const pane = ":is(#free.roam[data-tray=drive] > footer section,#free.roam[data-tray=drive] #walkUI,#free.roam[data-tray=town] #xlPanels,#free.roam[data-tray=more] > nav)";
const bar = "#free.roam[data-tray] #xlBar";
const toggle = "#free.roam:not([data-tray]) #xlMenu";
const material = `:is(${bar},${pane},${toggle})`;
const control = `:is(${bar} button,${pane} :is(button,select,summary),${toggle})`;

export const menuSkin=`
${material} {
  --xl-face:-apple-system,BlinkMacSystemFont,"SF Pro Text","Helvetica Neue",system-ui,sans-serif;
  --xl-ink:#f7f8fa;
  --xl-soft:#c2cbd4;
  --xl-tide:#9ee8dc;
  --xl-touch:rgb(212 232 246 / .105);
  --xl-rule:rgb(216 233 250 / .13);
  --xl-glass:rgb(21 28 37 / .94);
  color-scheme:dark;
  color:var(--xl-ink);
  font-family:var(--xl-face);
  font-size:13px;
  font-weight:480;
  letter-spacing:-.012em;
  font-variant-numeric:tabular-nums;
  text-shadow:none;
  background:linear-gradient(135deg,#d5e7fa0c,transparent 55%),var(--xl-glass);
  border-color:transparent;
  border-radius:20px;
  box-shadow:inset 0 0 0 1px #ffffff1c,inset 0 1px #ffffff12,0 2px 5px #060c1626,0 13px 34px #02081633;
  -webkit-backdrop-filter:saturate(130%) blur(24px);
  backdrop-filter:saturate(130%) blur(24px);
  scrollbar-color:#81909d69 transparent;
}
${bar} {border-radius:21px;--xl-glass:rgb(26 34 44 / .95)}
${toggle} {border-radius:50%;--xl-glass:rgb(23 31 40 / .95)}
${control} {
  font-family:var(--xl-face);
  font-size:13px;
  font-weight:560;
  letter-spacing:-.012em;
  color:var(--xl-ink);
  text-shadow:none;
  text-transform:none;
  border-color:transparent;
  filter:none;
}
${bar} button,${pane} :is(button,summary) {
  background:transparent;
  box-shadow:none;
  border-radius:11px;
}
${bar} button[data-xl-tab] {border-radius:14px;color:var(--xl-soft)}
${bar} [data-xl-tab] span {font-size:12px;font-weight:600;letter-spacing:-.015em}
${bar} #xlMenu {border-radius:50%;color:var(--xl-soft);background:#e3efff0e}
${bar} button[data-xl-tab][aria-pressed=true] {
  background:linear-gradient(150deg,#bcf2e8,#91dacc);
  color:#0f3433;
  box-shadow:inset 0 1px #ffffff57,0 1px 3px #020b132b;
}
${pane} select {
  background-color:#e2efff12;
  border-radius:10px;
  box-shadow:inset 0 0 0 1px var(--xl-rule);
}
${pane} option {color:var(--xl-ink);background:#222d38}
${pane} :is(input,progress) {accent-color:var(--xl-tide)}
${pane} :is(button.on,button[aria-pressed=true],button[aria-current=true],button[aria-expanded=true]) {
  color:var(--xl-tide);
  background:#79d8c81c;
  border-color:transparent;
  box-shadow:inset 0 0 0 1px #9ce9db26;
}
${pane} :is(.speedrow strong,#stairName) {
  font-family:-apple-system,BlinkMacSystemFont,"SF Pro Display",system-ui,sans-serif;
  color:var(--xl-ink);
  font-size:18px;
  letter-spacing:-.035em;
  font-weight:660;
}
${pane} :is(.readout,#rise) {
  color:var(--xl-soft);
  font:570 12px/1.3 var(--xl-face);
  font-variant-numeric:tabular-nums;
  letter-spacing:0;
  text-transform:none;
}
${pane} :is(.speedrow .readout,#rise):not(:empty) {
  color:#b2f1e5;
  background:#263f43;
  border-radius:999px;
  box-shadow:0 0 0 4px #263f43;
  font-weight:620;
}
${pane} :is(.guide,.hillNote,#cabForecast small,#ridesBox p,#radioBox p) {
  color:var(--xl-soft);
  font:450 12px/1.42 var(--xl-face);
  letter-spacing:0;
}
${pane} :is(.prompt,.gates>span,.stow) {color:var(--xl-tide);font-weight:550}
${pane} #progress {background:var(--xl-tide);border-radius:4px}
${pane} :is(#goWalk,#goDrive,#digAct,#liftAct,#climbUp,#glide,.use):enabled:not([inert],[aria-disabled=true]) {
  color:#103632!important;
  background:#a5e6da!important;
  font-weight:650!important;
  box-shadow:inset 0 1px #ffffff38;
  border-radius:13px;
}
#free.roam[data-tray=town] #xlPanels :is(#xlWest,#xlEast) >
:is(#ridesBox,#radioBox,#cabForecast,#firstShift,#xlCaption,#bankAction,#bayDoor,#apron,details),
#free.roam[data-tray=town] #xlPanels :is(#hillGauge,#hillGauge section) {
  background:transparent!important;
  border-color:transparent!important;
  border-radius:0;
  box-shadow:none;
  color:var(--xl-ink)!important;
  font-family:var(--xl-face)!important;
  letter-spacing:-.01em;
}
#free.roam[data-tray=town] #xlPanels :is(#cabForecast,#firstShift,#bankAction,#apron,#bayDoor,details[open]) {
  box-shadow:inset 0 1px var(--xl-rule)!important;
}
${pane} :is(#firstShift b,#cabForecast b) {
  color:var(--xl-tide);
  font:650 11px/1.35 var(--xl-face);
  text-transform:uppercase;
  letter-spacing:.065em;
}
${pane} :is(#ridesBox,#radioBox) button :is(b,i,span,small,strong) {
  color:inherit;
  font-family:var(--xl-face);
  font-style:normal;
  letter-spacing:-.01em;
}
${pane} :is(#ridesBox,#radioBox) button :is(i,small) {color:var(--xl-soft);font-weight:450}
${pane} #ridesBox button :is(b,span) {color:var(--xl-tide);font-variant-numeric:tabular-nums}
${pane} details summary::marker {color:var(--xl-soft)}
${pane} details[open]>summary {color:var(--xl-tide)}
${pane} :is(button,select):is(:disabled,[inert],[aria-disabled=true]) {
  color:#b1bcc7;
  background:transparent;
  box-shadow:none;
  border-color:transparent;
}
@media (hover:hover) and (pointer:fine) {
  ${control}:not(:disabled,[inert],[aria-disabled=true]):hover {filter:brightness(1.09)}
  :is(${bar} button,${pane} :is(button,summary)):not(:disabled,[inert],[aria-disabled=true],[aria-pressed=true],[aria-current=true],.on):hover {
    color:var(--xl-ink);background-color:var(--xl-touch);
  }
}
${control}:not(:disabled,[inert],[aria-disabled=true]):active {filter:brightness(.88)}
${control}:focus-visible,${pane} input:focus-visible {
  outline:2px solid #8cccff;
  outline-offset:-3px;
  box-shadow:inset 0 0 0 4px #112439;
}
@media (prefers-reduced-motion:no-preference) {
  ${control} {transition:background-color .15s ease,color .15s ease,box-shadow .15s ease,filter .1s ease}
}
@media (prefers-reduced-transparency:reduce),(prefers-contrast:more) {
  ${material} {background:#141c25;--xl-soft:#e4ebf3;-webkit-backdrop-filter:none;backdrop-filter:none}
}
@media (forced-colors:active) {
  ${material} {border-color:CanvasText}
  ${control}:is([aria-current=true],[aria-pressed=true],.on) {outline:2px solid Highlight;outline-offset:-4px}
  ${control}:focus-visible,${pane} input:focus-visible {outline:2px solid ButtonText;outline-offset:-2px}
}
`;
