import {createRequire} from 'node:module';
import {readFileSync,readdirSync} from 'node:fs';
import {resolve} from 'node:path';

const [root,pin,scope='bot-only']=process.argv.slice(2);
if(!root||!pin)throw Error('usage: lint-math.mjs /game /engine bot-only');
const ts=createRequire(resolve(pin,'node_modules','_resolver.js'))('typescript');
const scopes=JSON.parse(readFileSync(new URL('./math-scope.json',import.meta.url)));
if(!Object.hasOwn(scopes,scope))throw Error('unknown lint scope');
const banned=new Set('acos acosh asin asinh atan atan2 atanh cbrt cos cosh exp expm1 hypot log log1p log2 log10 pow random sin sinh tan tanh'.split(' '));
const failures=[];
const files=scopes[scope].flatMap(name=>name.endsWith('/')?
 readdirSync(resolve(root,name),{recursive:true}).filter(f=>/\.[cm]?[jt]s$/.test(f)).map(f=>name+f):[name]);
for(const name of files){
 const src=ts.createSourceFile(name,readFileSync(resolve(root,name),'utf8'),ts.ScriptTarget.ESNext,true);
 if(src.parseDiagnostics.length)throw Error('parse diagnostics in '+name);
 function bad(n,what){
  const p=src.getLineAndCharacterOfPosition(n.getStart(src));
  failures.push(`${name}:${p.line+1}:${p.character+1} ${what}`);
 }
 function visit(n){
  if(ts.isIdentifier(n)&&n.text==='Math'){
   const p=n.parent;
   if(ts.isPropertyAccessExpression(p)&&p.expression===n){
    if(banned.has(p.name.text))bad(p,'Math.'+p.name.text);
   } else if(ts.isElementAccessExpression(p)&&p.expression===n) {
    const key=p.argumentExpression;
    if(!ts.isStringLiteralLike(key)||banned.has(key.text))bad(p,'computed Math access');
   } else if(ts.isPropertyAccessExpression(p)&&p.name===n){
    bad(p,'indirect Math access');
   } else bad(n,'alias/destructure of Math');
  }
  if(ts.isBinaryExpression(n)&&n.operatorToken.kind===ts.SyntaxKind.AsteriskAsteriskToken)bad(n,'unversioned exponentiation');
  ts.forEachChild(n,visit);
 }
 visit(src);
}
if(failures.length){console.log(failures.join('\n'));process.exitCode=1}
else console.log('PASS '+scope+': '+files.length+' declared game files; no unchecked native Math transcendental/random/alias/** syntax');
