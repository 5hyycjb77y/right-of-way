import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import ts from "typescript";

const args = process.argv.slice(2);
const arg = (name: string, fallback: string) => {
  const i = args.indexOf(name);
  if (i < 0) return fallback;
  if (!args[i + 1] || args[i + 1].startsWith("--")) throw Error("Missing value for " + name);
  return args[i + 1]!;
};
const root = resolve(arg("--game", "."));
const engine = realpathSync(resolve(root, arg("--engine", "../../moves-answer")));
const rev = (cwd: string) => execFileSync("git", ["rev-parse", "HEAD"], { cwd, encoding: "utf8" }).trim();
const expected = "2b4b21b94df56fccb876ae29353712f6add1e1a6";
assert.equal(rev(engine), expected, "The referee source pin must match");
const engineBytes = (p: string) => execFileSync("git", ["show", expected + ":" + p], { cwd: engine, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
const tracked = execFileSync("git", ["ls-files", "-z"], { cwd: root, encoding: "utf8" }).split("\0");
const sources = tracked.filter(p => /\.ts$/.test(p) && !/\.d\.ts$|^(checks|scripts)\//.test(p));
const program = ts.createProgram(sources.map(p => resolve(root, p)), {
  target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler,
  skipLibCheck: true, noEmit: true, strict: true, types: [],
});
const checker = program.getTypeChecker();
const dedup = <T>(xs: T[]) => [...new Set(xs)];
const line = (sf: ts.SourceFile, n: ts.Node) => sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1;
function walk(n: ts.Node, f: (node: ts.Node) => void) {
  f(n);
  ts.forEachChild(n, child => walk(child, f));
}
function unwrap(x: ts.Expression): ts.Expression {
  while (ts.isParenthesizedExpression(x) || ts.isAsExpression(x) || ts.isSatisfiesExpression(x) || ts.isNonNullExpression(x)) x = x.expression;
  return x;
}
function strings(expr: ts.Expression | undefined, depth = 0): string[] {
  if (!expr || depth > 12) return [];
  const x = unwrap(expr);
  if (ts.isStringLiteralLike(x)) return [x.text];
  if (ts.isConditionalExpression(x)) return dedup([...strings(x.whenTrue, depth + 1), ...strings(x.whenFalse, depth + 1)]);
  if (ts.isIdentifier(x)) {
    const d = checker.getSymbolAtLocation(x)?.valueDeclaration;
    if (d && ts.isVariableDeclaration(d) && d.initializer) return strings(d.initializer, depth + 1);
  }
  const t = checker.getTypeAtLocation(x);
  return (t.isUnion() ? t.types : [t]).flatMap(y => y.isStringLiteral() ? [y.value] : []);
}
function property(n: ts.ObjectLiteralExpression, key: string): ts.Expression | undefined {
  const p = n.properties.find(v => (ts.isPropertyAssignment(v) || ts.isShorthandPropertyAssignment(v)) && v.name.getText().replace(/^["']|["']$/g, "") === key);
  return p && (ts.isPropertyAssignment(p) ? p.initializer : ts.isShorthandPropertyAssignment(p) ? p.name : undefined);
}
function spreadValues(o: ts.ObjectLiteralExpression, key: string): ts.Expression[] {
  const direct = property(o, key);
  if (direct) return [direct];
  return o.properties.flatMap(p => ts.isSpreadAssignment(p) ? inObject(p.expression) : []);
  function inObject(expr: ts.Expression): ts.Expression[] {
    const x = unwrap(expr);
    if (ts.isObjectLiteralExpression(x)) return spreadValues(x, key);
    return ts.isConditionalExpression(x) ? [...inObject(x.whenTrue), ...inObject(x.whenFalse)] : [];
  }
}
function forwardedValues(expr: ts.Expression): string[] {
  if (!ts.isPropertyAccessExpression(expr) || !ts.isIdentifier(expr.expression)) return strings(expr);
  const decl = checker.getSymbolAtLocation(expr.expression)?.valueDeclaration;
  if (!decl || !ts.isVariableDeclaration(decl) || !decl.initializer) return strings(expr);
  const initializer = unwrap(decl.initializer);
  if (!ts.isCallExpression(initializer)) return strings(expr);
  const d = checker.getSymbolAtLocation(initializer.expression)?.valueDeclaration;
  if (!d || !ts.isFunctionDeclaration(d) || !d.body) return strings(expr);
  const values: string[] = [];
  walk(d.body, n => {
    if (ts.isReturnStatement(n) && n.expression && ts.isObjectLiteralExpression(n.expression))
      values.push(...strings(property(n.expression, expr.name.text)));
  });
  return dedup([...strings(expr), ...values]);
}
type Target = { path: string; symbol: string; line: number };
const sourceCache = new Map<string, ts.SourceFile | null>();
function sourceFile(path: string) {
  if (!sourceCache.has(path)) {
    let sf = null;
    try {
      const content = engineBytes(path);
      // Read immutable Git bytes, and refuse a dirty file rather than resolving against different code.
      if (readFileSync(resolve(engine, path), "utf8") !== content) throw Error("Engine file differs from the pin: " + path);
      sf = ts.createSourceFile(path, content, ts.ScriptTarget.Latest, true);
    } catch (e) {
      if (!String(e).includes("does not exist") && !String(e).includes("exists on disk") && !String(e).includes("ENOENT")) throw e;
    }
    sourceCache.set(path, sf);
  }
  return sourceCache.get(path);
}
function definitions(path: string): Target[] {
  const sf = sourceFile(path), out: Target[] = [];
  if (sf) walk(sf, n => {
    if (ts.isFunctionDeclaration(n) && n.name && n.body) out.push({ path, symbol: n.name.text, line: line(sf, n) });
    if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.initializer && (ts.isArrowFunction(n.initializer) || ts.isFunctionExpression(n.initializer))) {
      out.push({ path, symbol: n.name.text, line: line(sf, n) });
    }
  });
  return out;
}
function enclosing(n: ts.Node): ts.Node {
  while (n.parent && !ts.isSourceFile(n) && !ts.isFunctionLike(n)) n = n.parent;
  return n;
}
function pathInEngine(sf: ts.SourceFile): string | undefined {
  try {
    const p = relative(engine, realpathSync(sf.fileName));
    return p.startsWith("packages/") ? p : undefined;
  } catch { return undefined; }
}
type Calls = { engineHits: Set<string>; gameHits: Set<string> };
function called(n: ts.Node, callers: ReadonlyMap<ts.Node, readonly ts.CallExpression[]>, maxDepth = 7): Calls {
  const engineHits = new Set<string>(), gameHits = new Set<string>(), seen = new Set<ts.Node>();
  function follow(scope: ts.Node, depth: number) {
    if (seen.has(scope) || depth > maxDepth) return;
    seen.add(scope);
    const visit = (node: ts.Node) => {
      if (node !== scope && ts.isFunctionLike(node) && !ts.isArrowFunction(node) && !ts.isFunctionExpression(node)) return;
      if (ts.isCallExpression(node)) {
        const name = ts.isPropertyAccessExpression(node.expression) ? node.expression.name : node.expression;
        if (ts.isIdentifier(name)) {
          let s = checker.getSymbolAtLocation(name);
          if (s?.flags && s.flags & ts.SymbolFlags.Alias) s = checker.getAliasedSymbol(s);
          for (const d of s?.declarations ?? []) {
            const sf = d.getSourceFile();
            const enginePath = pathInEngine(sf);
            const sym = s!.getName();
            if (enginePath) {
              // Calls through a typed engine interface (e.g. rayTransmittance) still need the
              // named implementation in the pinned file; an interface alone isn't sufficient.
              engineHits.add(enginePath + "#" + sym);
              continue;
            }
            if (!sf.fileName.startsWith(root + "/")) continue;
            const p = relative(root, sf.fileName);
            gameHits.add(p + "#" + sym);
            if (ts.isFunctionLike(d) || ts.isVariableDeclaration(d) || ts.isPropertyAssignment(d)) follow(d, depth + 1);
          }
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(scope);
  }
  follow(n, 0);
  // A formatter can receive a witness. Follow only its own resolved callers, and
  // inspect their scope, not all functions elsewhere in the file.
  for (const invocation of callers.get(n) ?? []) follow(enclosing(invocation), 1);
  return { engineHits, gameHits };
}
type Row = {
  site: string; mode: string; basis: string; ref: string | null; symbol?: string; resolved?: string;
  status: "pass" | "warn" | "fail"; reason: string; check: string;
};
const modes = (p: string) => {
  if (p.startsWith("works") || p === "earthwork.ts") return "The Works";
  if (p.includes("boxedin") || p.includes("glass")) return "Beacon / Yard Tag";
  if (p.startsWith("prix/")) return "Grand Prix";
  if (p.startsWith("royale/")) return "Royale";
  if (p === "world-shed.ts" || p.includes("door") || p.includes("safety")) return "Crossdock / Commissioning";
  return "Shared yard checks";
};
const plain: Record<string,string> = {
  checkSweptPath: "Checks whether the whole movement fits, not just where it starts and ends.",
  checkStraightMove: "Checks whether a moving part has room to slide.",
  checkTurnMove: "Checks whether a turning part clears nearby objects.",
  checkChainMoveCached: "Checks whether the moving door links clear obstructions.",
  rayIntersectsAabb: "Checks whether the line of sight crosses a solid box.",
  rayTransmittance: "Checks how much of the survey beam passes through the scene.",
  checkPaveMove: "Checks the full range of the parked digging motion against the modeled ground and obstacles.",
  sureOverlap: "Tests a definite contact inside the swept-path checker.",
};
const refPattern = /^(?:packages\/)?(bim-[a-z-]+\/src\/[a-z0-9_.\/-]+\.ts)(?::([1-9]\d*))?$/i;
function resolveRef(base: Omit<Row, "status"|"reason"|"check">, trail: Calls): Row {
  const result = (status: Row["status"], reason: string, target?: Target): Row =>
    ({ ...base, status, reason, ...(target ? { symbol: target.symbol, resolved: target.path + ":" + target.line } : {}),
      check: target ? plain[target.symbol] ?? "Checks a modeled condition using the cited engine function." : "The claimed check could not be tied to an engine function." });
  if (!base.ref) return result("fail", "missing or not statically resolvable");
  const segments = base.ref.split(/\s*·\s*/);
  const refs = segments.map(s => s.match(refPattern)).filter(m => m !== null);
  if (refs.length !== 1 || segments.some(s => s.includes(".."))) return result("fail", "expected one engine path and line");
  const [_, suffix, num] = refs[0]!;
  const path = "packages/" + suffix;
  const sf = sourceFile(path);
  if (!sf) return result("fail", "engine file not found");
  if (num && Number(num) > sf.getLineStarts().length) return result("fail", "line outside pinned file");
  const defs = definitions(path);
  const hits = defs.filter(d => trail.engineHits.has(path + "#" + d.symbol));
  if (!num) return result("fail", "missing line", hits.length === 1 ? hits[0] : undefined);
  const nearby = defs.filter(d => Math.abs(d.line - Number(num)) <= 3);
  const winners = nearby.filter(d => hits.includes(d));
  if (winners.length === 1 && segments.length === 1) return result("pass", "pinned declaration and game call agree", winners[0]);
  if (winners.length === 1) return result("warn", "composite reference: use the canonical engine path only", winners[0]);
  if (hits.length === 1 && nearby.length === 0) return result("warn", "line drift; a unique called function remains in this file", hits[0]);
  return result("fail", nearby.length ? "cited function not shown to be called by this site" : "no unique called function at or near the cited declaration");
}

if (args.includes("--self-test")) {
  const path = "packages/bim-lint/src/geometry/swept-path.ts";
  const symbol = "checkSweptPath";
  const at = definitions(path).find(d => d.symbol === symbol)!.line;
  const fake: Calls = { engineHits: new Set([path + "#" + symbol]), gameHits: new Set() };
  const empty: Calls = { engineHits: new Set(), gameHits: new Set() };
  const check = (ref: string | null, trail = fake) => resolveRef({ site: "fixture", basis: "certified", mode: "fixture", ref }, trail);
  assert.equal(check(path + ":" + at).status, "pass");
  assert.equal(check(path + ":" + at, empty).status, "fail"); // valid citation, but no actual call
  assert.equal(check(path + ":" + (at - 40)).status, "warn");
  assert.equal(check(path + ":999999").reason, "line outside pinned file");
  assert.equal(check("packages/bim-lint/src/not-a-ref-lint-file.ts:1").reason, "engine file not found");
  assert.equal(check(path).reason, "missing line");
  assert.equal(check(null).status, "fail");
  assert.equal(check(path + ":569").status, "fail"); // nearby real but different private routine
  assert.equal(check("mech/trap.ts:130 · " + path + ":" + at).status, "warn");
  console.log("PASS 9 pinned-reference controls");
  process.exit(0);
}
const callers = new Map<ts.Node, ts.CallExpression[]>();
for (const p of sources) {
  const sf = program.getSourceFile(resolve(root, p));
  if (!sf) continue;
  walk(sf, n => {
    if (!ts.isCallExpression(n)) return;
    const name = ts.isPropertyAccessExpression(n.expression) ? n.expression.name : n.expression;
    if (!ts.isIdentifier(name)) return;
    let symbol = checker.getSymbolAtLocation(name);
    if (symbol?.flags && symbol.flags & ts.SymbolFlags.Alias) symbol = checker.getAliasedSymbol(symbol);
    for (const declaration of symbol?.declarations ?? []) {
      if (!declaration.getSourceFile().fileName.startsWith(root + "/")) continue;
      const list = callers.get(declaration) ?? [];
      list.push(n); callers.set(declaration, list);
    }
  });
}
const rows: Row[] = [];
for (const p of sources) {
  const sf = program.getSourceFile(resolve(root, p));
  if (!sf) throw Error("Could not read tracked source " + p);
  walk(sf, n => {
    if (!ts.isObjectLiteralExpression(n)) return;
    const basis = strings(property(n, "basis")).filter(b => b === "certified" || b === "sampled");
    const text = property(n, "text");
    const refs = spreadValues(n, "ref");
    // Call is a different contract from a game rule, a pose or a scoring receipt.
    // world-shed exposes a movement verdict instead of a text-bearing Call.
    if (!basis.length || (!text && !(p === "world-shed.ts" && refs.length))) return;
    // Distinguish actual Call production from presentation copies that omit the ref by design.
    if (ts.isArrowFunction(n.parent) || (ts.isParenthesizedExpression(n.parent) && ts.isArrowFunction(n.parent.parent))) {
      const x = n.parent.getText(sf);
      if (/\.call!?\.basis/.test(x) && /\.call!?\.text/.test(x)) return;
    }
    if (p === "works-patches/d16.ts" && property(n, "basis")?.getText(sf) === "last.basis" &&
        property(n, "text")?.getText(sf) === "last.text") return;
    const refStrings = dedup(refs.flatMap(forwardedValues));
    const trail = called(enclosing(n), callers);
    for (const b of basis) for (const r of refStrings.length ? refStrings : [null])
      rows.push(resolveRef({ basis: b, ref: r, mode: modes(p), site: p + ":" + line(sf, n) }, trail));
  });
}
rows.sort((a,b) => a.site.localeCompare(b.site, "en", {numeric:true}) || String(a.ref).localeCompare(String(b.ref)));
const dynamic = arg("--sample", "");
const samples: { mode:string; seed:number; ticks:number; calls:{basis:string; ref:string|null}[] }[] =
  dynamic ? JSON.parse(readFileSync(dynamic, "utf8")) : [];
const sampleRows = samples.map(s => ({ ...s, unseen: s.calls.filter(c => !rows.some(r => r.basis === c.basis && r.ref === c.ref)) }));
const failures = rows.filter(r => r.status === "fail").length + sampleRows.reduce((n,s) => n + s.unseen.length, 0);
const warnings = rows.filter(r => r.status === "warn").length;
const report = { game: rev(root), engine: expected, files: sources.length, failures, warnings, rows, sampleRows };
const output = arg("--report", "");
if (output) writeFileSync(output, JSON.stringify(report, null, 2) + "\n");
const doc = arg("--docs", "");
if (doc) {
  const col = (s: string) => s.replaceAll("|", "\\|");
  const groups = dedup(rows.map(r => r.mode)).sort();
  writeFileSync(doc, "# How the referee works\n\nCertified means the game asked the modeled engine for a verdict; sampled means it tried selected moves and did not prove every possible move. Neither is approval for a real machine or job site. A flagged source means the game has not substantiated that label with a traceable call.\n\n" + groups.map(mode =>
    "## " + mode + "\n\n| Basis | Check | Engine function | Source status |\n|---|---|---|---|\n" +
    dedup(rows.filter(r => r.mode === mode).map(r =>
      "| " + r.basis + " | " + col(r.check) + " | " + (r.symbol ? "`" + r.symbol + "`" : "Not verified") + " | " + r.status + " |")).join("\n") + "\n").join("\n"));
}
for (const r of rows) console.log(r.status.toUpperCase(), r.site, r.basis, r.ref ?? "(none)", r.resolved ?? "", "·", r.reason);
console.log(JSON.stringify({ files: report.files, sites: dedup(rows.map(r=>r.site)).length, references: rows.length, warnings, failures, samples: samples.length }));
process.exitCode = failures ? 1 : 0;
