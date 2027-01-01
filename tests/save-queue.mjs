import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const html=fs.readFileSync(new URL('../worker/page.html',import.meta.url),'utf8');
const extract=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b));
const commitCode=extract('const same=(a,b)=>','async function refreshShared(){');
const renameCode=extract('function renameFolderData(','function renameFolder(oldName){');
const fixture=()=>({revision:7,loaded:true,places:[{id:'a',name:'A',folders:['A'],notes:'keep'},{id:'b',name:'B',folders:['B'],notes:'keep b'}],folders:['A','B']});
const copy=x=>JSON.parse(JSON.stringify(x));
function harness(api){
 let state=fixture(),toasts=[],syncs=[];
 const ctx=vm.createContext({state,pendingAppWork:0,saving:false,api,toast:x=>toasts.push(x),sync:(...x)=>syncs.push(x),renderPreservingSearch(){},applyData:d=>Object.assign(state,copy(d))});
 vm.runInContext(commitCode+renameCode,ctx);
 return {ctx,state,toasts,syncs,run:s=>vm.runInContext(s,ctx),rename:(oldName,name)=>{
  const base=copy(state),d=ctx.renameFolderData(base,oldName,name);
  return ctx.commit(d.places,d.folders,x=>ctx.renameApplied(x,oldName,name,base)?{places:x.places,folders:x.folders}:ctx.renameFolderData(x,oldName,name),x=>ctx.renameApplied(x,oldName,name,base));
 }};
}
// Two quick saves: the second waits in the queue, rebases after the first,
// and both preserve memberships and unrelated fields.
{
 let firstResolve,requests=[],h;
 h=harness(async(path,opts)=>{const p=JSON.parse(opts.body);requests.push(p);if(requests.length===1)await new Promise(r=>firstResolve=r);return {...p,revision:p.revision+1}});
 const a=h.rename('A','A new'),b=h.rename('B','B new');
 await new Promise(setImmediate);
 assert.equal(requests.length,1);assert.equal(h.run('saveQueueCount'),2);assert.equal(h.ctx.pendingAppWork,2);
 firstResolve();assert.equal(await a,true);assert.equal(await b,true);
 assert.equal(requests.length,2);assert.equal(requests[1].revision,8);
 assert.deepEqual(copy(h.state.folders),['A new','B new']);assert.deepEqual(copy(h.state.places.map(p=>p.folders)),[['A new'],['B new']]);
 assert.equal(h.state.places[0].notes,'keep');assert.equal(h.run('saveQueueCount'),0);assert.equal(h.ctx.pendingAppWork,0);assert.equal(h.ctx.saving,false);
}
// The network response is lost after the write actually succeeded. Confirm
// via GET instead of submitting another write.
{
 let remote=fixture(),writes=0,reads=0;
 const h=harness(async(path,opts)=>{if(opts){writes++;remote={...JSON.parse(opts.body),revision:8};throw Object.assign(Error('timeout'),{code:'TIMEOUT'})}reads++;return remote});
 assert.equal(await h.rename('A','A new'),true);
 assert.equal(writes,1);assert.equal(reads,1);assert.equal(h.state.revision,8);assert.equal(h.ctx.saving,false);
}
// A stalled, unconfirmed write releases the queue. Another independent
// operation can finish; the failed rename is never reported as saved.
{
 let calls=0,remote=fixture();
 const h=harness(async(path,opts)=>{if(!opts)return remote;calls++;const payload=JSON.parse(opts.body);if(calls===1)throw Object.assign(Error('timeout'),{code:'TIMEOUT'});remote={...payload,revision:payload.revision+1};return remote});
 const a=h.rename('A','A new'),b=h.rename('B','B new');assert.equal(await a,false);assert.equal(await b,true);
 assert.equal(calls,2);assert.deepEqual(copy(h.state.folders),['A','B new']);assert.match(h.toasts[0],/Chưa xác nhận/);assert.equal(h.ctx.saving,false);assert.equal(h.run('saveQueueCount'),0);
}
// Skip an unchanged collection even if the place ordering is different.
{
 let calls=0;const h=harness(async()=>{calls++;throw Error('must not send')});
 assert.equal(await h.ctx.commit([...h.state.places].reverse(),h.state.folders),true);assert.equal(calls,0);
}
// The real request wrapper has a hard deadline even if fetch does not settle.
{
 let expiry,delay,signal,cleared=false;
 const ctx=vm.createContext({Headers,AbortController,fetch:(_url,opts)=>{signal=opts.signal;return new Promise(()=>{})},setTimeout:(f,d)=>{expiry=f;delay=d;return 1},clearTimeout:()=>{cleared=true}});
 vm.runInContext(extract('async function api(path,options={})','let saving=false,refreshing=false;'),ctx);
 const result=ctx.api('/api/data',{method:'PUT'});assert.equal(delay,8000);expiry();
 await assert.rejects(result,e=>e.code==='TIMEOUT');assert.ok(signal.aborted);assert.ok(cleared);
}
// The UI closes the rename form before awaiting the cloud request and marks
// it as pending; a failed name is available for retry, not shown as saved.
for(const path of ['worker/page.html','docs/index.html','index.html']){
 const page=fs.readFileSync(new URL('../'+path,import.meta.url),'utf8');
 assert.match(page,/pendingFolderRenames\.set\(oldName,\{name,pending:true\}\);closeSheet\(\)/);
 assert.match(page,/pendingFolderRenames\.set\(oldName,\{name,pending:false\}\)/);
 assert.match(page,/E\(existing\?\.name\|\|oldName\)/);
 assert.match(page,/Chưa lưu · chạm bút để thử lại/);
 assert.doesNotThrow(()=>new vm.Script(page.match(/<script data-anchoi-app>([\s\S]*?)<\/script>/)[1]));
}
console.log('PASS: queued writes, no stale overwrite, no-op, timeout and lost response reconciliation, lock recovery, pending rename UI, syntax.');
