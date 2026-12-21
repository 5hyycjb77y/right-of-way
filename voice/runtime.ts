// Build-time opt-in for a single-file playtest with local recordings.
// The web build uses its existing asset-backed player. Node checks stay DOM-free.
declare const ROW_INLINE_VOICE:boolean;
export const voice:import("./player").VoicePlayer|undefined=
 typeof ROW_INLINE_VOICE!=="undefined"&&ROW_INLINE_VOICE?require("./player").voice:undefined;
