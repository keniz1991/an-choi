import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const files=['worker/page.html','docs/index.html','index.html'];
const pages=files.map(p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8'));
const getUpdater=html=>html.slice(html.indexOf('// Check the published HTML itself:'),html.indexOf('function toast(t)'));
const code=getUpdater(pages[0]);
for(const page of pages){
 assert.equal(getUpdater(page),code);
 assert.match(page,/<script data-anchoi-app>/);
 assert.match(page,/startAppUpdates\(\);render\(\);load\(\)/);
 assert.match(page,/pendingAppWork\+\+;toggleQueue=/);
 assert.match(page,/finally\(\(\)=>pendingAppWork--\)/);
 assert.match(page,/async function handleFiles\(files\)\{if\(!files.length\)return;pendingAppWork\+\+;try/);
 assert.match(page,/pendingAppWork\+\+;toast\('Đang xác định vị trí/);
 const inline=page.match(/<script data-anchoi-app>([\s\S]*?)<\/script>/)[1];
 assert.doesNotThrow(()=>new vm.Script(inline));
}

function fakeDocument(build,style='original',shell='original'){
 const el=x=>({outerHTML:x});
 const script=el('<script data-anchoi-app>'+build+'</script>');
 const app=el('<div class="app">'+shell+'</div>');
 const meta=[el('<title>Ăn Chơi</title>'),el('<style>'+style+'</style>'),script];
 return {hidden:false,activeElement:{matches:()=>false},addEventListener(){},
  querySelector(selector){if(selector==='script[data-anchoi-app]')return build?script:null;if(selector==='.app')return app;return null},
  querySelectorAll(){return meta}};
}
function harness({shared=true,url='https://keniz1991.github.io/an-choi/?v=old#original',candidate='new',style='original',modal=false,tab='home',saving=false,refreshing=false,offline=false,status=200,contentType='text/html',fail=false}={}){
 let now=1000000,nextTimer=0,modalOpen=modal,online=!offline,fetchCount=0,candidateDoc=fakeDocument(candidate,style),timers=new Map(),intervals=[],events={},reloads=[],messages=[],storage=new Map();
 const doc=fakeDocument('current'),state={tab};
 const ctx=vm.createContext({console,URL,AbortController,Date:{now:()=>now},document:doc,navigator:{get onLine(){return online}},
  window:{addEventListener:(name,fn)=>events[name]=fn},sharedMode:shared,saving,refreshing,state,nav:[['home'],['folder'],['settings']],
  location:{href:url,protocol:'https:',replace:u=>reloads.push(u)},sessionStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},
  fetch:async (u,opts)=>{fetchCount++;assert.equal(opts.cache,'no-store');assert.equal(opts.redirect,'error');assert.equal(new URL(u).hash,'');if(fail)throw Error('offline');return {ok:status===200,headers:{get:()=>contentType},text:async()=>''}},
  DOMParser:class{parseFromString(){return candidateDoc}},$:()=>({classList:{contains:()=>modalOpen}}),toast:t=>messages.push(t),
  setTimeout:(fn,delay)=>{timers.set(++nextTimer,{fn,delay});return nextTimer},clearTimeout:id=>timers.delete(id),setInterval:(fn,delay)=>intervals.push({fn,delay})
 });
 vm.runInContext(code,ctx);
 vm.runInContext("runningBuild=readAppBuild(document)",ctx);
 return {ctx,doc,state,reloads,storage,messages,intervals,events,timers,get fetchCount(){return fetchCount},advance:ms=>now+=ms,modal:v=>modalOpen=v,online:v=>online=v,setCandidate:(v,s='original')=>candidateDoc=fakeDocument(v,s),run:js=>vm.runInContext(js,ctx),check:()=>ctx.checkAppUpdate(),apply:()=>ctx.applyAppUpdate()};
}
// Same build, invalid response, network failure: no forced reopen.
for(const options of [{candidate:'current'},{candidate:''},{status:503},{contentType:'application/json'},{fail:true},{offline:true},{shared:false}]){
 const h=harness(options);h.advance(3000);await h.check();assert.equal(h.reloads.length,0);
}
// New code or CSS is detectable; no version number required.
for(const options of [{candidate:'new'},{candidate:'current',style:'new-style'}]){
 const h=harness(options);h.advance(3000);await h.check();
 assert.equal(h.reloads.length,1);assert.equal(h.storage.get('anchoi-update-tab'),'home');
 const u=new URL(h.reloads[0]);assert.equal(u.pathname,'/an-choi/');assert.equal(u.searchParams.get('v'),'old');assert.equal(u.hash,'#original');assert.ok(u.searchParams.has('ac_update'));
 await h.check();assert.equal(h.reloads.length,1);
}
// Open edit modal, saving, pending import or focused form: wait, then resume.
for(const mode of ['modal','saving','refreshing','busy','focused','settings','idle']){
 const h=harness({modal:mode==='modal',saving:mode==='saving',refreshing:mode==='refreshing',tab:mode==='settings'?'settings':'folder'});
 if(mode!=='idle')h.advance(3000);
 if(mode==='busy')h.run('pendingAppWork=1');
 if(mode==='focused')h.doc.activeElement.matches=()=>true;
 await h.check();
 assert.equal(h.reloads.length,0,mode);
 h.modal(false);h.run('saving=false;refreshing=false;pendingAppWork=0');h.doc.activeElement.matches=()=>false;h.state.tab='folder';h.advance(3000);h.apply();
 assert.equal(h.reloads.length,1,mode);assert.equal(h.storage.get('anchoi-update-tab'),'folder');
}
for(const mode of ['hidden','offline']){
 const h=harness();await h.check();assert.equal(h.reloads.length,0);
 if(mode==='hidden')h.doc.hidden=true;else h.online(false);
 h.advance(3000);h.apply();assert.equal(h.reloads.length,0);
 h.doc.hidden=false;h.online(true);h.apply();assert.equal(h.reloads.length,1);
}
// Ignore a stale available update after a long edit; recheck the release.
{
 const h=harness({modal:true});h.advance(3000);await h.check();h.advance(61000);h.modal(false);h.setCandidate('current');h.apply();await new Promise(setImmediate);
 assert.equal(h.fetchCount,2);assert.equal(h.reloads.length,0);
}
// Prevent reload loops even if inconsistent caches serve different builds.
{
 const h=harness({url:'https://keniz1991.github.io/an-choi/?ac_update=999000'});h.advance(3000);await h.check();assert.equal(h.reloads.length,0);
}
// Throttle repeated focus checks and keep offline standalone mode unchanged.
{
 const h=harness({candidate:'current'});await h.check();await h.check();assert.equal(h.fetchCount,1);
 h.advance(31000);await h.check();assert.equal(h.fetchCount,2);
 const local=harness({shared:false});local.ctx.startAppUpdates();assert.equal(local.fetchCount,0);
}
console.log('PASS: app auto-update; code and CSS changes, safe idle, modal/save/import/GPS guards, offline, stale checks, loop prevention, URL/fragment preservation, standalone isolation.');
