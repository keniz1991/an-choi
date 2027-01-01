import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source=fs.readFileSync(new URL('../worker/page.html',import.meta.url),'utf8');
const extract=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b));
const renameSource=extract('function renameFolderData(','function newFolder(){');
const commitSource=extract('let saveTail=Promise.resolve(),saveQueueCount=0;','async function refreshShared(){');
assert.ok(renameSource.includes('function renameFolder(oldName)'));
const fixture=()=>({
 folders:['Ăn uống Hà Nội','Huế','Danh sách trống'],
 places:[
  {id:'a',name:'A',folders:['Ăn uống Hà Nội','Huế'],favorite:true,notes:'Ghi chú riêng',lat:21.01,lng:105.84,rating:4},
  {id:'b',name:'B',folders:['Ăn uống Hà Nội']},
  {id:'c',name:'C',folders:['Huế']},
 ],
 revision:7,loaded:true,folder:'Ăn uống Hà Nội',
});
const ctx=vm.createContext({console});
vm.runInContext(renameSource,ctx);
const clone=x=>JSON.parse(JSON.stringify(x));
const rename=(d,oldName,newName)=>clone(ctx.renameFolderData(d,oldName,newName));
let d=fixture(),before=clone(d),out=rename(d,'Ăn uống Hà Nội','  Hà Nội  ');
assert.deepEqual(d,before,'input data must not be mutated');
assert.deepEqual(out.folders,['Hà Nội','Huế','Danh sách trống']);
assert.deepEqual(out.places,[{...d.places[0],folders:['Hà Nội','Huế']},{...d.places[1],folders:['Hà Nội']},d.places[2]]);
assert.deepEqual(rename(d,'Danh sách trống','Mới').folders,['Ăn uống Hà Nội','Huế','Mới']);
assert.deepEqual(rename(d,'Huế','HUẾ').folders,['Ăn uống Hà Nội','HUẾ','Danh sách trống']);
assert.deepEqual(rename(d,'Huế','Huế'),{places:d.places,folders:d.folders});
assert.throws(()=>rename(d,'Huế',''),/nhập tên/);
assert.throws(()=>rename(d,'Huế','x'.repeat(161)),/160/);
assert.throws(()=>rename(d,'Huế','ĂN UỐNG HÀ NỘI'),/đã tồn tại/);
assert.throws(()=>rename(d,'Không tồn tại','Mới'),/đã được đổi tên hoặc xóa/);
assert.throws(()=>rename({...d,folders:[...d.folders,'Đà Nẵng']},'Huế','Đa\u0300 Na\u0306\u0303ng'),/đã tồn tại/);

// Revision conflict: a second device adds a place to the old folder and edits
// a note while the rename is in progress. Recompute against latest, not stale.
let current=fixture(),latest=clone(current);
latest.revision=8;
latest.places[0].notes='Ghi chú từ thiết bị khác';
latest.places.push({id:'new',name:'D',folders:['Ăn uống Hà Nội','Huế']});
let calls=[],toasts=[];
const conflict=Object.assign(Error('conflict'),{status:409});
Object.assign(ctx,{state:current,saving:false,pendingAppWork:0,same:(a,b)=>JSON.stringify(a)===JSON.stringify(b),sync:()=>{},toast:x=>toasts.push(x),renderPreservingSearch:()=>{},applyData:x=>Object.assign(current,x),rebaseChanges:()=>{throw Error('generic rebase not allowed for rename')},api:async(path,options)=>{
 if(!options)return latest;
 const body=JSON.parse(options.body);calls.push(body);
 if(calls.length===1)throw conflict;
 return {...body,revision:9};
}});
vm.runInContext(commitSource,ctx);
let intent=ctx.renameFolderData(current,'Ăn uống Hà Nội','Hà Nội');
assert.equal(await ctx.commit(intent.places,intent.folders,x=>ctx.renameFolderData(x,'Ăn uống Hà Nội','Hà Nội')),true);
assert.equal(calls.length,2);assert.equal(calls[1].revision,8);
assert.deepEqual(calls[1].places.find(p=>p.id==='new').folders,['Hà Nội','Huế']);
assert.equal(calls[1].places[0].notes,'Ghi chú từ thiết bị khác');
assert.equal(calls[1].places[0].rating,4);assert.ok(!calls[1].folders.includes('Ăn uống Hà Nội'));

// If the other device has just created the destination, do not merge folders.
current=fixture();latest={...fixture(),revision:8,folders:['Ăn uống Hà Nội','Huế','Danh sách trống','Hà Nội']};
calls=[];toasts=[];ctx.state=current;
intent=ctx.renameFolderData(current,'Ăn uống Hà Nội','Hà Nội');
assert.equal(await ctx.commit(intent.places,intent.folders,x=>ctx.renameFolderData(x,'Ăn uống Hà Nội','Hà Nội')),false);
assert.equal(calls.length,1);assert.match(toasts[0],/đã tồn tại/);

// The live and standalone builds both expose an independent rename button, a
// prefilled form, and the same membership transform.
for(const path of ['../worker/page.html','../docs/index.html','../index.html']){
 const html=fs.readFileSync(new URL(path,import.meta.url),'utf8');
 assert.match(html,/data-rename-folder=/);assert.match(html,/id="renameFolderForm"/);
 assert.match(html,/function renameFolderData\(/);
 assert.match(html,/if\('renameFolder'in d\)\{renameFolder\(d\.renameFolder\);return\}/);
}
console.log('PASS: folder rename, empty folders, exact membership, duplicate names, Unicode, concurrent edits/new memberships/conflicts, matching generated builds.');
