// Centre samples in projected game metres. All exterior edges can drain away.
// Only cells whose routed path reaches the drawn 2 m half-width bed contribute.
import assert from "node:assert/strict";

const flow = Object.freeze({ detentionS: 30, slopeMps: 0.5, streamMps: 2, lossPercent: 25 });
const ro = n => Math.round(n * 1e6) / 1e6;
const sum = xs => xs.reduce((a, b) => a + b, 0);
function priorityQueue(z) {
  // FIFO at equal levels. Newly discovered flat cells follow their parent.
  const heap = [], stamp = new Uint32Array(z.length);
  let serial = 0;
  const earlier = (a, b) => z[a] < z[b] || (z[a] === z[b] && stamp[a] < stamp[b]);
  return {
    push(id) {
      stamp[id] = serial++;
      let i = heap.length;
      while (i && earlier(id, heap[(i - 1) >> 1])) {
        heap[i] = heap[(i - 1) >> 1];
        i = (i - 1) >> 1;
      }
      heap[i] = id;
    },
    pop() {
      const first = heap[0], last = heap.pop();
      if (heap.length) {
        let i = 0, j;
        while ((j = 2 * i + 1) < heap.length) {
          if (j + 1 < heap.length && earlier(heap[j + 1], heap[j])) j++;
          if (!earlier(heap[j], last)) break;
          heap[i] = heap[j];
          i = j;
        }
        heap[i] = last;
      }
      return first;
    }
  };
}

export function derive(hills, grade, dx = 1) {
  const { west, east, south, north, stream, height, toStream, wet } = hills;
  const nx = (east - west) / dx, ny = (north - south) / dx;
  const count = nx * ny, area = dx * dx;
  assert.ok(hills.headwaters() && Number.isInteger(nx) && Number.isInteger(ny));
  const X = id => west + (id % nx + 0.5) * dx;
  const N = id => south + (Math.floor(id / nx) + 0.5) * dx;
  const receiver = { eastM: grade.X, northM: south, reach: grade.reach(south), firstRoadM: grade.roads[0] };
  assert.deepEqual(receiver, { eastM: -114, northM: 470, reach: 0, firstRoadM: 420 });
  assert.deepEqual(stream[0].slice(0, 2), [grade.X, south]);
  const station = [0];
  for (let j = 1; j < stream.length; j++) {
    const [x, y, z] = stream[j], [a, b, h] = stream[j - 1];
    assert.ok(z > h, "drawn stream must fall toward the fence");
    station.push(station[j - 1] + Math.hypot(x - a, y - b));
  }
  function project(x, y) {
    let best = { d: Infinity };
    for (let j = 1; j < stream.length; j++) {
      const [a, b] = stream[j - 1], u = stream[j][0] - a, v = stream[j][1] - b;
      const t = Math.max(0, Math.min(1, ((x - a) * u + (y - b) * v) / (u * u + v * v)));
      const q = a + t * u, r = b + t * v, d = Math.hypot(q - x, r - y);
      if (d < best.d) best = { x: q, n: r, d, j, run: station[j - 1] + t * (station[j] - station[j - 1]) };
    }
    return best;
  }
  const raw = new Float64Array(count), filled = new Float64Array(count);
  const parent = new Int32Array(count).fill(-2), terminal = new Uint8Array(count);
  const seeds = new Map(), queue = priorityQueue(filled), order = new Int32Array(count);
  const around = (id, visit) => {
    const i = id % nx, j = Math.floor(id / nx);
    for (let y = Math.max(0, j - 1); y <= Math.min(ny - 1, j + 1); y++) {
      for (let x = Math.max(0, i - 1); x <= Math.min(nx - 1, i + 1); x++) {
        if (x !== i || y !== j) visit(y * nx + x, x !== i && y !== j ? dx * Math.SQRT2 : dx);
      }
    }
  };
  for (let id = 0; id < count; id++) {
    const x = X(id), n = N(id);
    raw[id] = filled[id] = height(x, n);
    assert.ok(Number.isFinite(raw[id]) && n > south);
    if (toStream(x, n).d <= wet) {
      terminal[id] = 1;
      const p = project(x, n);
      assert.ok(p.d <= wet + 1e-9);
      seeds.set(id, p);
    } else if (id < nx || id >= count - nx || id % nx === 0 || id % nx === nx - 1) terminal[id] = 2;
    if (terminal[id]) { parent[id] = -1; queue.push(id); }
  }

  // Multi-source priority flood. No filled elevations are written to the map.
  for (let q = 0; q < count; q++) {
    const id = order[q] = queue.pop();
    assert.ok(Number.isInteger(id));
    around(id, k => {
      if (parent[k] !== -2) return;
      parent[k] = id;
      filled[k] = Math.max(raw[k], filled[id]);
      queue.push(k);
    });
  }
  const steepest = (id, z, fallback) => {
    let to = fallback, slope = 0;
    around(id, (k, ds) => {
      const s = (z[id] - z[k]) / ds;
      if (s > slope) { slope = s; to = k; }
    });
    return to;
  };
  // Dry geometry control. Stop at a true sink or unresolved flat.
  const direct = new Uint8Array(count);
  let directCells = 0;
  for (const id of Int32Array.from(order).sort((a, b) => raw[a] - raw[b])) {
    const to = terminal[id] ? -1 : steepest(id, raw, -1);
    direct[id] = terminal[id] === 1 || (to >= 0 && direct[to]) ? 1 : 0;
    directCells += direct[id];
  }

  const steps = new Int32Array(count).fill(-1), root = new Int32Array(count).fill(-2);
  const overland = new Float64Array(count), delay = new Int32Array(count), bins = new Map();
  let nRaised = 0, maxRaise = 0, capturedRaised = 0, best = -1, directRetained = 0;
  let flatEdges = 0, captured = 0, streamEdges = 0, slopeEdges = 0;
  for (const id of order) {
    const dh = filled[id] - raw[id];
    if (dh > 0) { nRaised++; maxRaise = Math.max(maxRaise, dh); }
    if (terminal[id]) {
      root[id] = terminal[id] === 1 ? id : -1;
      if (root[id] >= 0) overland[id] = seeds.get(id).d;
    } else {
      const to = steps[id] = steepest(id, filled, parent[id]);
      // Every successor is already resolved, including flat tie-breaks.
      assert.ok(root[to] >= -1 && filled[to] <= filled[id] && to !== id, "cycle or uphill edge");
      if (filled[to] === filled[id]) flatEdges++;
      root[id] = root[to];
      overland[id] = overland[to] + Math.hypot(X(id) - X(to), N(id) - N(to));
      slopeEdges++;
    }
    if (root[id] < 0) continue;
    const p = seeds.get(root[id]);
    captured++;
    if (dh > 0) capturedRaised++;
    if (direct[id]) directRetained++;
    if (best < 0 || raw[id] > raw[best]) best = id;
    const lag = delay[id] = Math.max(1, Math.ceil(overland[id] / flow.slopeMps + p.run / flow.streamMps));
    bins.set(lag, (bins.get(lag) || 0) + area);
    if (root[id] === id) streamEdges++;
  }
  const sorted = [...bins].sort((a, b) => a[0] - b[0]);
  const capturedM2 = captured * area;
  assert.ok(capturedM2 > 0 && capturedM2 < count * area);
  assert.equal(sum(sorted.map(b => b[1])), capturedM2);
  const quantile = p => {
    let n = 0;
    return sorted.find(([, a]) => (n += a) >= capturedM2 * p)[0] + flow.detentionS;
  };
  const kernel = { version: 1, receiver, ...flow, areaM2: capturedM2, travelSecondsAndAreaM2: sorted };
  const route = [], point = seeds.get(root[best]);
  let groundRun = 0;
  for (let id = best; id >= 0; id = steps[id]) {
    route.push([X(id), N(id), ro(groundRun / flow.slopeMps)]);
    const to = steps[id];
    if (to >= 0) groundRun += Math.hypot(X(id) - X(to), N(id) - N(to));
  }
  const joinS = overland[best] / flow.slopeMps;
  route.push([ro(point.x), ro(point.n), ro(joinS)]);
  for (let j = point.j - 1; j >= 0; j--) {
    route.push([...stream[j].slice(0, 2), ro(joinS + (point.run - station[j]) / flow.streamMps)]);
  }
  assert.equal(Math.ceil(route.at(-1)[2]), delay[best]);
  const tracer = { eastM: X(best), northM: N(best), zM: ro(raw[best]), gridId: best, areaM2: area,
    overlandM: ro(overland[best]), streamM: ro(point.run), joinAfterTravelS: ro(joinS),
    travelS: delay[best], arrivalS: delay[best] + flow.detentionS };
  const summary = {
    west, east, south, north, nx, ny, dx, totalCells: count, totalM2: count * area, capturedM2,
    openExitM2: (count - captured) * area, unfilledCaptureM2: directCells * area,
    unfilledStillCapturedM2: directRetained * area,
    cellsRaised: nRaised, capturedCellsRaised: capturedRaised, maxRaiseM: ro(maxRaise),
    bedSeeds: streamEdges, checkedSlopeEdges: slopeEdges, flatEdges, uphillEdges: 0, cycles: 0,
    streamLengthM: ro(station.at(-1)), streamDropM: ro(stream.at(-1)[2] - stream[0][2]),
    streamSurfaceDatumM: stream[0][2], hillBedM: height(grade.X, south),
    creekInvertM: grade.invert(south), creekBedAtSeamM: ro(grade.grade(grade.X, south)),
    lagS: { first: quantile(0), median: quantile(0.5), p95: quantile(0.95), last: quantile(1) },
    bins: sorted.length, tracer
  };
  return { kernel, summary, route, raw, delay, stream };
}
