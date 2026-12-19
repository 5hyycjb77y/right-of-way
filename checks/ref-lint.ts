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
const options: ts.CompilerOptions = {
  target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler,
  skipLibCheck: true, noEmit: true, strict: true, types: [],
};
const fixturePath = resolve(root, ".ref-lint-contract-fixture.ts");
const fixture = args.includes("--self-test") ? `
import { checkSweptPath } from ${JSON.stringify(resolve(engine, "packages/bim-lint/src/geometry/swept-path"))};
interface Checked { prove(): void }
interface Unused { prove(): void }
function consume(reader: Checked) { reader.prove(); }
function projected(reader: Unused) { reader.prove(); }
declare const proofInput: Parameters<typeof checkSweptPath>[0];
const wired: Checked = { prove() { checkSweptPath(proofInput); } };
const irrelevant: Unused = { prove() { checkSweptPath(proofInput); } };
consume(wired);
function forward(sink: (travel: unknown) => void) { sink(checkSweptPath(proofInput)); }
const sink = (travel: unknown) => ({ basis: "certified", text: "forwarded", detail: travel });
forward(sink);
class Witness { view?: number }
function set(x: Witness) { x.view = checkSweptPath(proofInput).travelledMm; }
function show(x: Witness) { return { basis: "certified", text: "status", detail: { x: x.view } }; }
function sampleOutput() {
  function emit(basis: "sampled" | "certified" | "game-rule" = "game-rule", ref?: string) {
    return { basis, text: "status", ref };
  }
  emit("certified", "proof");
  emit("certified");
  emit();
}
` : null;
const host = ts.createCompilerHost(options);
const load = host.getSourceFile.bind(host);
// This program needs engine declarations, not entire engine bodies. Real pinned
// implementations remain the source of truth for all cited symbols and line numbers.
// Keep declaration signatures and re-exports so imported calls still resolve
// to their original path/symbol; never infer a proof from an engine signature alone.
const engineSignatures = new Map<string, string>();
function declarationsOnly(file: string): string {
  const prior = engineSignatures.get(file);
  if (prior !== undefined) return prior;
  const sf = ts.createSourceFile(file, readFileSync(file,"utf8"), ts.ScriptTarget.Latest, true);
  const keep: string[] = [];
  for (const n of sf.statements) {
    if (ts.isExportDeclaration(n) || ts.isTypeAliasDeclaration(n) || ts.isInterfaceDeclaration(n) || ts.isEnumDeclaration(n)) {
      keep.push(n.getText(sf));
    } else if (ts.isFunctionDeclaration(n) && n.name) {
      const mods = n.modifiers?.filter(m => m.kind === ts.SyntaxKind.ExportKeyword || m.kind === ts.SyntaxKind.DefaultKeyword)
        .map(m => m.getText(sf) + " ").join("") ?? "";
      const gp = n.typeParameters?.length ? "<" + n.typeParameters.map(x => x.getText(sf)).join(", ") + ">" : "";
      keep.push(mods + "declare function " + n.name.text + gp + "(...args: any[]): " + (n.type?.getText(sf) ?? "any") + ";");
    } else if (ts.isVariableStatement(n)) {
      const mods = n.modifiers?.some(m => m.kind === ts.SyntaxKind.ExportKeyword) ? "export " : "";
      for (const d of n.declarationList.declarations) if (ts.isIdentifier(d.name)) {
        keep.push(mods + "declare const " + d.name.text + ": " + (d.type?.getText(sf) ??
          (d.initializer && ts.isStringLiteralLike(d.initializer) ? d.initializer.getText(sf) : "any")) + ";");
      }
    } else if (ts.isClassDeclaration(n) && n.name) {
      const mods = n.modifiers?.some(m => m.kind === ts.SyntaxKind.ExportKeyword) ? "export " : "";
      keep.push(mods + "declare class " + n.name.text + " { [key: string]: any; }");
    }
  }
  // Always keep module scope, even for a file exporting exclusively through
  // a shape that is unsupported by the lightweight declaration reader.
  keep.push("export {};");
  const result = keep.join("\n");
  engineSignatures.set(file, result);
  return result;
}
host.getSourceFile = (file, languageVersion, onError, shouldCreateNewSourceFile) => {
  if (file === fixturePath && fixture) return ts.createSourceFile(file, fixture, languageVersion, true);
  if (file.includes("/packages/") && !file.endsWith(".d.ts")) {
    try {
      const p = realpathSync(file);
      if (p.startsWith(engine + "/packages/"))
        return ts.createSourceFile(file, declarationsOnly(file), languageVersion, true);
    } catch (e) {
      if (!String(e).includes("ENOENT")) throw e;
    }
  }
  return load(file, languageVersion, onError, shouldCreateNewSourceFile);
};
const roots = sources.filter(p => {
  const file = readFileSync(resolve(root,p),"utf8");
  return /\bbasis\b/.test(file) && /\b(?:text|ref)\b/.test(file);
});
const program = ts.createProgram(fixture ? [fixturePath] : roots.map(p => resolve(root, p)), options, host);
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
function fieldWrites(sf: ts.SourceFile, node: ts.Node): ts.Node[] {
  const reads = new Set<ts.Symbol>();
  walk(node, x => {
    if (ts.isPropertyAccessExpression(x)) {
      const s = symbolOf(x.name);
      if (s) reads.add(s);
    }
  });
  if (!reads.size) return [];
  const writes: ts.Node[] = [];
  walk(sf, x => {
    if (!ts.isBinaryExpression(x) || x.operatorToken.kind !== ts.SyntaxKind.EqualsToken ||
        !ts.isPropertyAccessExpression(x.left)) return;
    const s = symbolOf(x.left.name);
    const rhs = unwrap(x.right);
    if (s && reads.has(s) && !(ts.isIdentifier(rhs) && rhs.text === "undefined")) {
      // Only follow the write's surrounding scope when the stored value contains
      // another value, not solely an updated copy of the same witness.
      if (ts.isObjectLiteralExpression(rhs) && rhs.properties.some(y => ts.isSpreadAssignment(y) &&
          ts.isPropertyAccessExpression(y.expression) && symbolOf(y.expression.name) === s)) return;
      writes.push(enclosing(x));
    }
  });
  return dedup(writes);
}
type Calls = { engineHits: Set<string>; gameHits: Set<string> };
function symbolOf(n: ts.Node) {
  const raw = ts.isIdentifier(n) && ts.isShorthandPropertyAssignment(n.parent) && n.parent.name === n
    ? checker.getShorthandAssignmentValueSymbol(n.parent) : undefined;
  const s = raw ?? checker.getSymbolAtLocation(n);
  return s && (s.flags & ts.SymbolFlags.Alias) ? checker.getAliasedSymbol(s) : s;
}
type Callback = { owner: ts.ObjectLiteralExpression; method: ts.MethodDeclaration|ts.PropertyAssignment };
const candidates = new Map<string, Callback[]>();
const bindings = new Map<ts.Symbol, ts.Node[]>();
function callableImplementations(n: ts.CallExpression) {
  const fn = unwrap(n.expression);
  const name = ts.isPropertyAccessExpression(fn) ? fn.name : fn;
  const symbol = symbolOf(name);
  if (!symbol) return [];
  const original = symbol.declarations ?? [];
  const declarations = dedup(original.flatMap(d => ts.isShorthandPropertyAssignment(d)
    ? [d,...(checker.getShorthandAssignmentValueSymbol(d)?.declarations ?? [])] : [d]));
  // A named callback passed to a closed function is consumed by positional
  // argument, not by matching identifier spelling (or an unrelated receipt).
  const par = symbol.valueDeclaration;
  if (par && ts.isParameter(par) && par.type && ts.isFunctionTypeNode(par.type) && ts.isFunctionDeclaration(par.parent) && par.parent.name) {
    const owner = par.parent;
    const index = owner.parameters.indexOf(par);
    const ownerSymbol = symbolOf(owner.name!);
    for (const invocation of syntaxCalls.get(owner.name!.text) ?? []) {
      if (symbolOf(invocation.expression) !== ownerSymbol) continue;
      const arg = invocation.arguments[index];
      if (!arg) continue;
      const expr = unwrap(arg);
      if (ts.isFunctionLike(expr)) declarations.push(expr);
      else if (ts.isIdentifier(expr)) {
        const argDeclaration = symbolOf(expr)?.valueDeclaration;
        if (argDeclaration && ts.isFunctionLike(argDeclaration)) declarations.push(argDeclaration);
        else if (argDeclaration && ts.isVariableDeclaration(argDeclaration) && argDeclaration.initializer) {
          const value = unwrap(argDeclaration.initializer);
          if (ts.isFunctionLike(value)) declarations.push(value);
        }
      }
    }
  }
  if (!ts.isPropertyAccessExpression(fn) || !declarations.some(d => ts.isMethodSignature(d) || ts.isPropertySignature(d))) return declarations;
  if (!bindings.has(symbol)) {
    const implementations: ts.Node[] = [];
    for (const {owner, method} of candidates.get(fn.name.text) ?? []) {
      const t = checker.getContextualType(owner);
      if (t && checker.getPropertyOfType(t, fn.name.text) === symbol)
        implementations.push(ts.isMethodDeclaration(method) ? method : unwrap(method.initializer));
    }
    bindings.set(symbol, implementations);
  }
  return dedup([...declarations, ...bindings.get(symbol)!]);
}
// Index passed implementations cheaply by name, then resolve the actual TS
// contextual member symbol on demand. A same-name callback is not proof.
function indexCallbackImplementations(sf: ts.SourceFile) {
  const passed = new Map<string, ts.Identifier[]>();
  walk(sf, n => {
    if (ts.isCallExpression(n) || ts.isNewExpression(n)) {
      for (const x of n.arguments ?? []) if (ts.isIdentifier(x)) {
        const ids = passed.get(x.text) ?? [];
        ids.push(x);
        passed.set(x.text, ids);
      }
    }
  });
  walk(sf, n => {
    if (!ts.isObjectLiteralExpression(n)) return;
    const methods = n.properties.filter((p): p is ts.MethodDeclaration|ts.PropertyAssignment =>
      ts.isMethodDeclaration(p) || (ts.isPropertyAssignment(p) && ts.isFunctionLike(unwrap(p.initializer))));
    if (!methods.length) return;
    const parent = n.parent;
    const direct = (ts.isCallExpression(parent) || ts.isNewExpression(parent)) && parent.arguments?.includes(n);
    const binding = ts.isVariableDeclaration(parent) && ts.isIdentifier(parent.name) ? parent.name : undefined;
    const factory = ts.isReturnStatement(parent) ? enclosing(parent) : undefined;
    // A return may construct the receiver which later dispatches its methods.
    // Only consider a method factory with either a passed object host or an
    // explicitly implemented class contract. Still require the exact same
    // contextual member symbol when resolving a use of the returned object.
    let constructed = false;
    if (factory && ts.isMethodDeclaration(factory)) {
      const owner = factory.parent;
      if (ts.isObjectLiteralExpression(owner)) {
        const host = owner.parent;
        constructed = (ts.isCallExpression(host) || ts.isNewExpression(host)) && Boolean(host.arguments?.includes(owner));
      } else if (ts.isClassDeclaration(owner)) {
        constructed = Boolean(owner.heritageClauses?.some(h => h.token === ts.SyntaxKind.ImplementsKeyword));
      }
    }
    if (!direct && !constructed && !(binding && passed.get(binding.text)?.some(x => symbolOf(x) && symbolOf(x) === symbolOf(binding)))) return;
    for (const method of methods) {
      if (!ts.isIdentifier(method.name) && !ts.isStringLiteralLike(method.name)) continue;
      const list = candidates.get(method.name.text) ?? [];
      list.push({owner: n, method});
      candidates.set(method.name.text, list);
    }
  });
}
function called(n: ts.Node, callers: CallerLookup, reads?: ts.Node, maxDepth = 9): Calls {
  const engineHits = new Set<string>(), gameHits = new Set<string>(), seen = new Set<ts.Node>();
  function follow(scope: ts.Node, depth: number) {
    if (seen.has(scope) || depth > maxDepth) return;
    seen.add(scope);
    const visit = (node: ts.Node) => {
      if (node !== scope && ts.isFunctionLike(node) && !ts.isArrowFunction(node) && !ts.isFunctionExpression(node)) return;
      if (ts.isCallExpression(node)) {
        const fn = unwrap(node.expression);
        const name = ts.isPropertyAccessExpression(fn) ? fn.name : fn;
        if (ts.isIdentifier(name)) {
          const s = symbolOf(name);
          for (const d of callableImplementations(node)) {
            const sf = d.getSourceFile();
            const enginePath = pathInEngine(sf);
            const sym = s!.getName();
            if (enginePath) {
              engineHits.add(enginePath + "#" + sym);
              continue;
            }
            if (!sf.fileName.startsWith(root + "/")) continue;
            const p = relative(root, sf.fileName);
            gameHits.add(p + "#" + (symbolOf((d as ts.NamedDeclaration).name ?? name)?.getName() ?? sym));
            if (ts.isFunctionLike(d) || ts.isVariableDeclaration(d) || ts.isPropertyAssignment(d)) follow(d, depth + 1);
          }
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(scope);
  }
  follow(n, 0);
  if (reads) for (const write of fieldWrites(n.getSourceFile(), reads)) follow(write, 1);
  // Follow only resolved caller scopes, and only a bounded number of forwarding
  // levels. A witness can cross a checked adapter before we format its receipt.
  const upstreamSeen = new Set<ts.Node>();
  function upstream(scope: ts.Node, depth: number) {
    if (depth > 6 || upstreamSeen.has(scope)) return;
    upstreamSeen.add(scope);
    for (const invocation of callers.get(scope) ?? []) {
      const next = enclosing(invocation);
      if (next === scope || ts.isSourceFile(next)) continue;
      follow(next, depth);
      upstream(next, depth + 1);
    }
  }
  upstream(n, 1);
  return { engineHits, gameHits };
}
function closedParameter(expr: ts.Expression|undefined, callers: CallerLookup):
  {owner: ts.FunctionDeclaration; calls: readonly ts.CallExpression[]; index: number; defaultValue?: ts.Expression}|undefined {
  if (!expr || !ts.isIdentifier(expr)) return undefined;
  const parameter = symbolOf(expr)?.valueDeclaration;
  if (!parameter || !ts.isParameter(parameter) || !ts.isFunctionDeclaration(parameter.parent)) return undefined;
  const fn = parameter.parent;
  if (!fn.name || fn.modifiers?.some(m => m.kind === ts.SyntaxKind.ExportKeyword) ||
      ts.isSourceFile(fn.parent)) return undefined;
  const calls = callers.get(fn) ?? [];
  if (!calls.length) return undefined;
  let escapes = false;
  walk(fn.getSourceFile(), n => {
    if (ts.isIdentifier(n) && n !== fn.name && symbolOf(n) === symbolOf(fn.name!) &&
        !(ts.isCallExpression(n.parent) && n.parent.expression === n)) escapes = true;
  });
  if (escapes) return undefined;
  const index = fn.parameters.indexOf(parameter);
  return {owner: fn,calls,index,defaultValue: parameter.initializer};
}
function closedArguments(expr: ts.Expression|undefined, callers: CallerLookup) {
  const binding = closedParameter(expr, callers);
  return binding?.calls.map(call => call.arguments[binding.index] ?? binding.defaultValue);
}
function emittedBasis(expr: ts.Expression | undefined, callers: CallerLookup): string[] {
  const values = closedArguments(expr, callers)?.map(x => strings(x));
  return values?.every(v => v.length) ? dedup(values.flat()) : strings(expr);
}
function candidateRefs(basisExpr: ts.Expression|undefined, refs: readonly ts.Expression[], callers: CallerLookup) {
  const base = closedParameter(basisExpr, callers);
  const reference = refs.length === 1 ? closedParameter(refs[0], callers) : undefined;
  if (base && reference?.owner === base.owner) {
    const rows = base.calls.flatMap(call => {
      const bases = strings(call.arguments[base.index] ?? base.defaultValue);
      const ref = call.arguments[reference.index] ?? reference.defaultValue;
      const refStrings = ref ? forwardedValues(ref) : [];
      return bases.filter(certifies).flatMap(b => (refStrings.length ? refStrings : [null]).map(r => ({b,r})));
    });
    if (base.calls.every(call => strings(call.arguments[base.index] ?? base.defaultValue).length))
      return [...new Map(rows.map(row => [JSON.stringify(row),row])).values()];
  }
  const values = dedup(refs.flatMap(expr => [...forwardedValues(expr), ...(closedArguments(expr, callers) ?? []).flatMap(x => strings(x))]));
  return emittedBasis(basisExpr, callers).filter(certifies).flatMap(b => (values.length ? values : [null]).map(r => ({b,r})));
}
const certifies = (basis: string) => basis === "certified" || basis === "sampled";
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
// The local checker makes the verdict; separately named engine inputs provide
// evidence to it. Neither is equivalent to attributing the verdict to the latter.
const localPattern = /^local:([a-z0-9_.\/-]+\.ts):([1-9]\d*)#([a-z][a-z0-9]*)$/i;
const localSight = new Map<string, { line: number; node: ts.FunctionDeclaration }>();
function localProof(ref: string, trail: Calls, callers: CallerLookup) {
  const [refLocal, ...inputs] = ref.split(/\s*·\s*/);
  const parsed = refLocal?.match(localPattern);
  if (!parsed || !inputs.length) return undefined;
  const [, path, number, sym] = parsed;
  if (!path || path.includes("..") || !sym || !sources.includes(path)) return undefined;
  const key = path + "#" + sym;
  if (!trail.gameHits.has(key)) return undefined;
  const sf = program.getSourceFile(resolve(root, path));
  if (!sf) return undefined;
  if (!localSight.has(key)) walk(sf, n => {
    if (ts.isFunctionDeclaration(n) && n.name?.text === sym && n.body &&
        line(sf, n) === Number(number)) localSight.set(key, { line: line(sf, n), node: n });
  });
  const sight = localSight.get(key);
  if (!sight || sight.line !== Number(number)) return undefined;
  // For input validation, require a directly reachable actual call from the local
  // proof itself; a caller's separate engine activity cannot satisfy an input.
  const engineTrail = called(sight.node, new Map());
  for (const input of inputs) {
    const named = input.split("#");
    if (named.length !== 2 || !named[0] || !named[1]) return undefined;
    const engineRef = named[0].match(refPattern);
    if (!engineRef?.[2]) return undefined;
    const enginePath = "packages/" + engineRef[1];
    if (!engineTrail.engineHits.has(enginePath + "#" + named[1])) return undefined;
    const target = definitions(enginePath).find(d => d.line === Number(engineRef[2]) && d.symbol === named[1]);
    if (!target) return undefined;
  }
  void callers;
  return { path, symbol: sym, line: sight.line };
}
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
}
const proofPaths = fixture ? [fixturePath] : sources.filter(p => program.getSourceFile(resolve(root,p)));
for (const p of proofPaths) {
  const sf = program.getSourceFile(resolve(root, p));
  if (sf) indexCallbackImplementations(sf);
}
type CallerLookup = Pick<ReadonlyMap<ts.Node, readonly ts.CallExpression[]>, "get">;
const syntaxCalls = new Map<string, ts.CallExpression[]>();
const aliases = new Map<string, Set<string>>();
for (const p of proofPaths) {
  const sf = program.getSourceFile(resolve(root, p));
  if (!sf) continue;
  walk(sf, n => {
    if (ts.isImportSpecifier(n) && n.propertyName) {
      const old = aliases.get(n.propertyName.text) ?? new Set<string>();
      old.add(n.name.text);
      aliases.set(n.propertyName.text, old);
    }
    if (!ts.isCallExpression(n)) return;
    const fn = unwrap(n.expression);
    const name = ts.isPropertyAccessExpression(fn) ? fn.name : fn;
    if (!ts.isIdentifier(name)) return;
    const list = syntaxCalls.get(name.text) ?? [];
    list.push(n);
    syntaxCalls.set(name.text, list);
  });
}
const callersCache = new Map<ts.Node, ts.CallExpression[]>();
const callers: CallerLookup = {
  get(declaration) {
    if (!callersCache.has(declaration)) {
      const id = (declaration as ts.NamedDeclaration).name ??
        ((ts.isPropertyAssignment(declaration.parent) || ts.isVariableDeclaration(declaration.parent))
          ? declaration.parent.name : undefined);
      let list: ts.CallExpression[] = [];
      if (id && ts.isIdentifier(id)) {
        const names = [id.text,...(aliases.get(id.text) ?? [])];
        list = names.flatMap(name => (syntaxCalls.get(name) ?? [])
          .filter(n => callableImplementations(n).includes(declaration)));
      }
      callersCache.set(declaration,list);
    }
    return callersCache.get(declaration);
  },
};
if (fixture) {
  const sf = program.getSourceFile(fixturePath)!;
  const node = (name: string) => sf.statements.find((n): n is ts.FunctionDeclaration =>
    ts.isFunctionDeclaration(n) && n.name?.text === name)!;
  const hit = "packages/bim-lint/src/geometry/swept-path.ts#checkSweptPath";
  assert(called(node("consume"), callers).engineHits.has(hit), "checked object adapter was wired");
  assert(!called(node("projected"), callers).engineHits.has(hit), "unused same-name implementation must not prove a call");
  let verified = false, foundFormatter = false;
  walk(node("show"), n => {
    if (ts.isObjectLiteralExpression(n) && property(n, "basis")) {
      assert(called(node("show"), callers, n).engineHits.has(hit), "stored field must link to the witness writer");
      verified = true;
    }
  });
  walk(node("sampleOutput"), n => {
    if (ts.isObjectLiteralExpression(n) && property(n, "basis")) {
      assert.deepEqual(emittedBasis(property(n, "basis"), callers).sort(), ["certified", "game-rule"]);
      assert.deepEqual(candidateRefs(property(n,"basis"),spreadValues(n,"ref"),callers),
        [{b:"certified",r:"proof"},{b:"certified",r:null}], "a second certified caller without a reference is not masked");
      foundFormatter = true;
    }
  });
  assert(verified && foundFormatter);
  let foundPositional = false;
  walk(sf, n => {
    if (!ts.isVariableDeclaration(n) || !ts.isIdentifier(n.name) || n.name.text !== "sink" || !n.initializer) return;
    assert(called(n.initializer, callers).engineHits.has(hit), "positional callback must trace to its actual caller");
    foundPositional = true;
  });
  assert(foundPositional);
  console.log("PASS 5 TS provenance controls (typed callback, unused adapter, stored witness, closed formatter, positional callback)");
  process.exit(0);
}
const rows: Row[] = [];
for (const p of roots) {
  const sf = program.getSourceFile(resolve(root, p));
  if (!sf) throw Error("Could not read tracked source " + p);
  walk(sf, n => {
    if (!ts.isObjectLiteralExpression(n)) return;
    const text = property(n, "text");
    const refs = spreadValues(n, "ref");
    if (!text && !(p === "world-shed.ts" && refs.length)) return;
    const basis = emittedBasis(property(n, "basis"), callers).filter(b => b === "certified" || b === "sampled");
    if (!basis.length) return;
    // Distinguish actual Call production from presentation copies that omit the ref by design.
    if (ts.isArrowFunction(n.parent) || (ts.isParenthesizedExpression(n.parent) && ts.isArrowFunction(n.parent.parent))) {
      const x = n.parent.getText(sf);
      if (/\.call!?\.basis/.test(x) && /\.call!?\.text/.test(x)) return;
    }
    if (p === "works-patches/d16.ts" && property(n, "basis")?.getText(sf) === "last.basis" &&
        property(n, "text")?.getText(sf) === "last.text") return;
    const candidates = candidateRefs(property(n,"basis"), refs, callers);
    const trail = called(enclosing(n), callers, n);
    for (const {b,r} of candidates) {
      const base = { basis: b, ref: r, mode: modes(p), site: p + ":" + line(sf, n) };
      if (r?.startsWith("local:")) {
        const t = localProof(r, trail, callers);
        rows.push(t ? { ...base, status: "pass", reason: "local checker and named engine inputs resolve", symbol: t.symbol,
          resolved: t.path + ":" + t.line, check: "Local game proof uses the separately cited engine inputs." }
          : { ...base, status: "fail", reason: "could not trace the local checker and each engine input",
            check: "The claimed local proof does not resolve." });
      } else {
        rows.push(resolveRef(base, trail));
      }
    }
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
