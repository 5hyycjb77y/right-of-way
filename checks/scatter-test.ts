// N45 · Unit tests for scatter props simulation (node:test, no external dependencies)
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createScatter, type Prop, type Sweep } from "../station9/scatter";

const YARD_MIN_E = 199;
const YARD_MAX_E = 249;
const YARD_MIN_N = 49;
const YARD_MAX_N = 125;

const SHED_MIN_E = 210;
const SHED_MAX_E = 237;
const SHED_MIN_N = 87;
const SHED_MAX_N = 105;

const RECLAIM_E = 203;
const RECLAIM_N = 76;
const RECLAIM_RADIUS = 6;

function assertAllFiniteAndInBounds(props: readonly Prop[], label: string): void {
  for (const p of props) {
    assert.ok(Number.isFinite(p.id), `${label}: id finite`);
    assert.ok(Number.isFinite(p.east), `${label}: east finite`);
    assert.ok(Number.isFinite(p.north), `${label}: north finite`);
    assert.ok(Number.isFinite(p.up), `${label}: up finite`);
    assert.ok(Number.isFinite(p.yaw), `${label}: yaw finite`);
    assert.ok(Number.isFinite(p.roll), `${label}: roll finite`);
    assert.ok(Number.isFinite(p.pitch), `${label}: pitch finite`);
    assert.equal(typeof p.resting, "boolean", `${label}: resting boolean`);

    assert.ok(p.up > 0, `${label}: prop ${p.id} centre height up=${p.up} > 0`);
    assert.ok(
      p.east >= YARD_MIN_E && p.east <= YARD_MAX_E,
      `${label}: prop ${p.id} east=${p.east} inside [${YARD_MIN_E}, ${YARD_MAX_E}]`
    );
    assert.ok(
      p.north >= YARD_MIN_N && p.north <= YARD_MAX_N,
      `${label}: prop ${p.id} north=${p.north} inside [${YARD_MIN_N}, ${YARD_MAX_N}]`
    );

    const insideShed =
      p.east > SHED_MIN_E &&
      p.east < SHED_MAX_E &&
      p.north > SHED_MIN_N &&
      p.north < SHED_MAX_N;
    assert.equal(
      insideShed,
      false,
      `${label}: prop ${p.id} (${p.east}, ${p.north}) clear of shed drop box`
    );

    const reclaimDist = Math.hypot(p.east - RECLAIM_E, p.north - RECLAIM_N);
    assert.ok(
      reclaimDist >= RECLAIM_RADIUS - 1e-6,
      `${label}: prop ${p.id} reclaimDist=${reclaimDist} >= ${RECLAIM_RADIUS}`
    );
  }
}

describe("scatter simulation (N42–N44)", () => {
  it("starts with 12–24 resting props in 3 valid edge clusters", () => {
    const scatter = createScatter(42);
    const props = scatter.snapshot();

    assert.ok(props.length >= 12 && props.length <= 24, `count=${props.length}`);
    const ids = new Set(props.map((p) => p.id));
    assert.equal(ids.size, props.length, "unique prop ids");

    for (const p of props) {
      assert.ok(
        p.kind === "cone" || p.kind === "drum" || p.kind === "pallet",
        `valid kind ${p.kind}`
      );
      assert.equal(p.resting, true, `prop ${p.id} starts resting`);
    }

    assertAllFiniteAndInBounds(props, "initial");

    // Verify all 3 target cluster neighbourhoods are populated
    const clusters: readonly [number, number][] = [
      [209, 58],
      [242, 81],
      [220, 115],
    ];
    for (const [ce, cn] of clusters) {
      const near = props.filter((p) => Math.hypot(p.east - ce, p.north - cn) < 4);
      assert.ok(near.length >= 3, `cluster near (${ce}, ${cn}) has >= 3 props`);
    }
  });

  it("is deterministic for same seed and invariant to rig array ordering", () => {
    const a = createScatter(1337);
    const b = createScatter(1337);

    const rig1: Sweep = { id: 1, from: [204, 57.5], to: [214, 58.2], radius: 1.5 };
    const rig2: Sweep = { id: 2, from: [238, 80.5], to: [246, 81.5], radius: 1.5 };
    const rig3: Sweep = { id: 3, from: [216, 114.5], to: [224, 116.2], radius: 1.5 };

    a.step([rig1, rig2, rig3]);
    b.step([rig3, rig1, rig2]);
    assert.deepEqual(a.snapshot(), b.snapshot());

    for (let t = 0; t < 120; t++) {
      a.step([]);
      b.step([]);
    }
    assert.deepEqual(a.snapshot(), b.snapshot());
  });

  it("reset(seed) matches a fresh createScatter(seed) before and after steps", () => {
    const reused = createScatter(101);
    // Disturb state heavily, including leaving an overlapping rig active
    const target = reused.snapshot()[0];
    reused.step([
      {
        id: 7,
        from: [target.east - 2, target.north],
        to: [target.east, target.north],
        radius: 1.8,
      },
    ]);
    for (let t = 0; t < 30; t++) {
      reused.step([]);
    }

    const freshSeed = 2026;
    reused.reset(freshSeed);
    const fresh = createScatter(freshSeed);

    assert.deepEqual(reused.snapshot(), fresh.snapshot());

    const sweep: Sweep = {
      id: 7,
      from: [205, 58],
      to: [215, 58],
      radius: 1.4,
    };
    reused.step([sweep]);
    fresh.step([sweep]);
    assert.deepEqual(reused.snapshot(), fresh.snapshot());

    for (let t = 0; t < 90; t++) {
      reused.step([]);
      fresh.step([]);
    }
    assert.deepEqual(reused.snapshot(), fresh.snapshot());
  });

  it("ignores missed sweeps and stationary rigs parked on props", () => {
    const scatter = createScatter(77);
    const before = scatter.snapshot();

    // Missed sweep well away from all 3 clusters
    scatter.step([{ id: 1, from: [200, 120], to: [208, 122], radius: 1.2 }]);
    assert.deepEqual(scatter.snapshot(), before);

    // Stationary rig parked directly on prop 0
    const p0 = before[0];
    for (let t = 0; t < 15; t++) {
      scatter.step([
        {
          id: 2,
          from: [p0.east, p0.north],
          to: [p0.east, p0.north],
          radius: 1.8,
        },
      ]);
    }
    assert.deepEqual(scatter.snapshot(), before);
  });

  it("detects fast single-tick swept hits without tunneling and settles back to rest", () => {
    const scatter = createScatter(9001);
    const initial = scatter.snapshot();
    const target = initial[1]; // drum near (209.2, 57.6)

    // Fast 30 m single-tick sweep passing straight through target
    scatter.step([
      {
        id: 1,
        from: [target.east - 15, target.north],
        to: [target.east + 15, target.north],
        radius: 1.2,
      },
    ]);

    const afterHit = scatter.snapshot();
    const hitProp = afterHit.find((p) => p.id === target.id)!;
    assert.equal(hitProp.resting, false, "fast swept hit wakes prop");
    assert.ok(
      Math.hypot(hitProp.east - target.east, hitProp.north - target.north) > 0.01 ||
        hitProp.up > target.up,
      "fast swept hit imparts motion"
    );

    let peakUp = hitProp.up;
    for (let t = 0; t < 600; t++) {
      scatter.step([]);
      const cur = scatter.snapshot();
      assertAllFiniteAndInBounds(cur, `settle tick ${t}`);
      const curTarget = cur.find((p) => p.id === target.id)!;
      if (curTarget.up > peakUp) peakUp = curTarget.up;
    }

    assert.ok(peakUp > target.up + 0.05, "prop hops into the air on impact");

    const settled = scatter.snapshot();
    for (const p of settled) {
      assert.equal(p.resting, true, `prop ${p.id} rests after settling`);
    }

    // Once resting, additional empty ticks produce zero drift
    scatter.step([]);
    scatter.step([]);
    assert.deepEqual(scatter.snapshot(), settled);
  });

  it("keeps props inside yard bounds and outside exclusions under extreme sweeps", () => {
    const scatter = createScatter(555);

    // Repeated high-speed sweeps aimed toward shed, reclaim target, and yard walls
    const sweeps: Sweep[] = [
      { id: 1, from: [206, 56], to: [215, 62], radius: 2.0 },
      { id: 2, from: [246, 81], to: [236, 82], radius: 2.0 },
      { id: 3, from: [220, 120], to: [220, 108], radius: 2.0 },
    ];

    for (let wave = 0; wave < 12; wave++) {
      scatter.step(sweeps);
      for (let t = 0; t < 15; t++) {
        scatter.step([]);
        assertAllFiniteAndInBounds(scatter.snapshot(), `wave ${wave} tick ${t}`);
      }
    }
  });

  it("does not repeatedly launch a prop while a rig stays overlapping", () => {
    const scatter = createScatter(31415);
    const p0 = scatter.snapshot()[0]; // pallet near (207.8, 56.8)

    // First moving contact enters overlap
    scatter.step([
      {
        id: 10,
        from: [p0.east - 0.8, p0.north],
        to: [p0.east, p0.north],
        radius: 3.0,
      },
    ]);
    const afterFirst = scatter.snapshot().find((p) => p.id === p0.id)!;
    assert.equal(afterFirst.resting, false);

    // Compare against a control instance that receives NO further rig contact
    const control = createScatter(31415);
    control.step([
      {
        id: 10,
        from: [p0.east - 0.8, p0.north],
        to: [p0.east, p0.north],
        radius: 3.0,
      },
    ]);

    // Keep rig 10 moving slowly while continuously overlapping p0 for 10 ticks
    let curE = p0.east;
    for (let t = 0; t < 10; t++) {
      const nextE = curE + 0.05;
      scatter.step([
        {
          id: 10,
          from: [curE, p0.north],
          to: [nextE, p0.north],
          radius: 3.0,
        },
      ]);
      control.step([]);
      curE = nextE;
    }

    const overlappedProp = scatter.snapshot().find((p) => p.id === p0.id)!;
    const controlProp = control.snapshot().find((p) => p.id === p0.id)!;
    assert.deepEqual(
      overlappedProp,
      controlProp,
      "continuous overlap must not re-launch prop"
    );
  });

  it("handles invalid/non-finite sweeps safely and returns defensive snapshots", () => {
    const scatter = createScatter(88);
    const snap = scatter.snapshot();
    snap[0].east = -9999;
    snap[0].resting = false;

    const freshSnap = scatter.snapshot();
    assert.notEqual(freshSnap[0].east, -9999);
    assert.equal(freshSnap[0].resting, true);

    scatter.step([
      { id: Number.NaN, from: [209, 58], to: [210, 58], radius: 2 },
      { id: 1, from: [Number.POSITIVE_INFINITY, 58], to: [210, 58], radius: 2 },
      { id: 2, from: [209, 58], to: [210, 58], radius: -1 },
      { id: 3, from: [209, 58], to: [210, 58], radius: 0 },
    ]);

    assertAllFiniteAndInBounds(scatter.snapshot(), "after invalid sweeps");
  });
});
