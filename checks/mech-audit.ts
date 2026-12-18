import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type * as TS from "../../../moves-answer/node_modules/typescript";
import {readdirSync} from "node:fs";
// Run from game root. Parse TS rather than counting comments or matching 'atan' inside 'atan2'.
const requireBasis = createRequire(resolve("../../moves-answer/package.json"));
const ts: typeof TS = requireBasis("typescript");
const geometry = "../../moves-answer/packages/bim-lint/src/geometry/";
const files = ["game.ts","world.ts",...["spine","mech"].flatMap(d=>readdirSync(d).filter(f=>f.endsWith(".ts")).map(f=>d+"/"+f)),geometry+"../move-chain.ts","../../moves-answer/packages/bim-kernel/src/spatial-occlusion.ts","../../moves-answer/packages/bim-kernel/src/drawing/views.ts", ...["chain","chain-templates","swept-path", "follower", "interval"].map(x => geometry + x + ".ts")];
const stable = new Set(["abs", "min", "max", "floor", "ceil", "round", "sign", "sqrt", "PI", "SQRT1_2", "imul"]);
const reviewedLibm = new Set(["acos","asin","atan","atan2","cos","exp","hypot","log","log10","log2","pow","sin","tan"]);
const reviewedPowerFiles = new Set(["power.ts","bay.ts","door.ts","move-chain.ts","chain.ts","chain-templates.ts","swept-path.ts","follower.ts","interval.ts"]);
assert.equal(new Set(files).size,files.length,"Math audit scans duplicate files");
for(const required of ["game.ts","world.ts","spine/referee.ts","mech/door.ts",geometry+"swept-path.ts"])
  assert(files.includes(required),`Math audit omitted ${required}`);
const observed = new Set<string>();
for (const file of files) {
  const source = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true);
  assert.equal(source.parseDiagnostics.length,0,`${file} did not parse for the Math audit`);
  const sites = new Map<string, number[]>(), aliases = new Set<string>();
  function add(name: string, node: TS.Node) {
    const line = source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
    const list = sites.get(name) ?? [];
    list.push(line); sites.set(name, list);
  }
  function visit(node: TS.Node) {
    if (ts.isVariableDeclaration(node) && ts.isObjectBindingPattern(node.name) && node.initializer?.getText(source) === "Math")
      for (const el of node.name.elements) aliases.add(el.name.getText(source));
    if (ts.isPropertyAccessExpression(node) && node.expression.getText(source) === "Math") add(node.name.text, node);
    if (ts.isIdentifier(node) && aliases.has(node.text) && !ts.isBindingElement(node.parent) &&
        !(ts.isPropertyAccessExpression(node.parent) && node.parent.name === node)) add(node.text, node);
    if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.AsteriskAsteriskToken) add("**", node);
    ts.forEachChild(node, visit);
  }
  visit(source);
  for(const name of sites.keys()){
    if(name==="**")assert(reviewedPowerFiles.has(file.split("/").at(-1)!),`${file}: unreviewed exponentiation`);
    else{
      assert(stable.has(name)||reviewedLibm.has(name),`${file}: unreviewed Math.${name}`);
      observed.add(name);
    }
  }
  console.log(file.split("/").at(-1));
  for (const [name, lines] of [...sites].sort(([a], [b]) => a < b ? -1 : 1))
    console.log("  " + name + " " + (stable.has(name) ? "fixed" : name === "**" ? "power-review" : "libm") + " " + lines.join(","));
}
assert(observed.size>0,"Math audit found no operations in its deterministic source set");
console.log("Math audit scanned",files.length,"sources; all operations are classified or explicitly power-reviewed.");
