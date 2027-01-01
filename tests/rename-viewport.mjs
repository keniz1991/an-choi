import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const paths=['worker/page.html','docs/index.html','index.html'];
const pages=paths.map(path=>fs.readFileSync(new URL('../'+path,import.meta.url),'utf8'));
const extract=html=>html.slice(html.indexOf('function positionRenameModal(){'),html.indexOf('function topSheet(title)'));
const source=extract(pages[0]);
for(const page of pages){
 assert.equal(extract(page),source);
 assert.match(page,/#modal\.rename-modal\{inset:auto;top:var\(--rename-top/);
 assert.match(page,/#modal\.rename-modal \.sheet\{width:min\(420px,100%\);max-height:100%/);
 assert.match(page,/#modal\.rename-modal\{align-items:flex-start/);
 assert.match(page,/Lưu tên mới<\/button><\/div><\/form>','rename'\)/);
 assert.match(page,/name="folderTitle" required maxlength="160"/);
 assert.match(page,/input=f\.elements\.folderTitle/);
 assert.match(page,/input\.focus\(\{preventScroll:true\}\);try\{input\.setSelectionRange\(0,input\.value\.length\)\}/);
 assert.match(page,/setupRenameViewport\(\);startAppUpdates\(\);render\(\);load\(\)/);
 assert.doesNotThrow(()=>new vm.Script(page.match(/<script data-anchoi-app>([\s\S]*?)<\/script>/)[1]));
}
let classes=new Set(),styles=new Map(),events={},blurred=false,active={blur(){blurred=true}};
const modal={classList:{contains:x=>classes.has(x),add:(...xs)=>xs.forEach(x=>classes.add(x)),remove:(...xs)=>xs.forEach(x=>classes.delete(x)),toggle:(x,value)=>value?classes.add(x):classes.delete(x)},
 style:{setProperty:(k,v)=>styles.set(k,v),removeProperty:k=>styles.delete(k)},contains:x=>x===active};
const sheet={innerHTML:'',scrollTop:80};
const viewport={width:390,height:844,offsetTop:0,offsetLeft:0,addEventListener:(n,f)=>events[n]=f};
const doc={body:{style:{}},activeElement:active};
const window={visualViewport:viewport,addEventListener:(n,f)=>events['window-'+n]=f};
const ctx=vm.createContext({window,document:doc,$:s=>s==='#modal'?modal:sheet});
vm.runInContext(source,ctx);
ctx.setupRenameViewport();
assert.equal(typeof events.resize,'function');
assert.equal(typeof events.scroll,'function');
ctx.openSheet('Rename','rename');
assert.equal(sheet.scrollTop,0);assert.equal(sheet.innerHTML,'Rename');
assert.ok(classes.has('show')&&classes.has('rename-modal'));
assert.equal(styles.get('--rename-height'),'844px');
assert.equal(doc.body.style.overflow,'hidden');
// iPhone visual viewport shrinks/pans when keyboard opens.
viewport.height=397.7;viewport.offsetTop=43.4;events.resize();
assert.equal(styles.get('--rename-height'),'397px');
assert.equal(styles.get('--rename-top'),'43px');
viewport.offsetTop=67;events.scroll();assert.equal(styles.get('--rename-top'),'67px');
// Transient invalid viewport must not collapse the visible dialog.
viewport.height=0;events.resize();assert.equal(styles.get('--rename-height'),'397px');
ctx.closeSheet();assert.ok(blurred);assert.equal(classes.size,0);assert.equal(styles.size,0);
assert.equal(doc.body.style.overflow,'');
// Other existing sheets retain their layout; no rename-specific styles leak.
ctx.openSheet('Place editor');assert.ok(!classes.has('rename-modal'));
assert.equal(styles.size,0);ctx.closeSheet();
window.visualViewport=undefined;ctx.openSheet('Fallback','rename');
assert.ok(classes.has('rename-modal'));assert.equal(styles.size,0);
ctx.closeSheet();
console.log('PASS: compact rename sheet, visual viewport resize/scroll, keyboard pan, focus without page scroll, safe fallback and cleanup across all builds.');
