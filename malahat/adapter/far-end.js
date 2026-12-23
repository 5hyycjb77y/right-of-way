/* Malahat 05 · host adapter
 * The host keeps its clock, its deck, its truck and its drive law. This holds the far terminal beside them.
 *
 *   const far = new FarEnd();                                     // once, when she docks at 171 m
 *   each tick:  const { B, green, hold } = far.tick(hostBerth, truck.F, truck.tyres, truck.v);
 *               measure and carry the truck on B, not on hostBerth
 *               if (hold) keep sail() where it is                 // instead of the 360-tick dwell
 *   each truck step:  const no = far.refuse(from, to, steer);     // null, or the rule that stopped it
 *   to leave:   const why = far.sail();                           // [] accepted, else the reasons
 *
 * hostBerth is the value FC.berth(...) already gives at the docked tick. It is not changed.
 */
(function (root, make) { const node = typeof module === 'object' && module.exports, api = make(node ? require('../src/far.js') : root.FC.far); if (node) module.exports = api; else root.FC.FarEnd = api; })(typeof globalThis === 'object' ? globalThis : this, function (X) {
'use strict';
return class FarEnd {
  constructor(set = {}, note = () => {}) { this.set = X.settle(set); this.gear = new X.Terminal(this.set, note); this.trail = [null, null, null, null]; this.last = null; }
  tick(host, body, tyres = [], v = 0) {
    const g = this.gear; if (this.last) this.trail = X.mark(this.trail, host.D, tyres, g.released); g.step(host.D, body, tyres, v); this.B = X.receive(host, g, this.set); this.last = [host.D, body, tyres, v];
    return { B: this.B, green: g.released, landing: g.landing(), hold: g.hold, phase: g.mode };
  }
  /** Someone is under the steel, or she is away. The deck still moves, and nothing at the terminal does. */
  freeze(host) { this.B = X.receive(host, this.gear, this.set); return { B: this.B, green: this.gear.released, landing: this.gear.landing(), hold: this.gear.hold, phase: this.gear.mode }; }
  refuse(from, to, steer = 0) { return X.refusal({ B: this.B, released: this.gear.released, trail: this.trail, steer, study: false }, from, to); }
  sail() { return this.last ? this.gear.castOff(...this.last) : ['no tick yet']; }
};
});
