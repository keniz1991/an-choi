import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const html=fs.readFileSync(new URL('../worker/page.html',import.meta.url),'utf8');
const script=html.slice(html.indexOf('const MAPS_LOOKUP_ENDPOINT='),html.indexOf('function editPlace(id)'));
function makeElement(){return {value:'',textContent:'',style:{},listeners:{},children:[],disabled:false,isConnected:true,replaceChildren(){this.children=[]},append(...e){this.children.push(...e)},addEventListener(type,cb){this.listeners[type]=cb}}}
let fetchCount=0,mode='exact',state='show';
const form=makeElement(),elements={};for(const name of ['link','name','category','type','address','city','country','lat','lng','notes'])elements[name]=makeElement();form.elements=elements;
const controls=Object.fromEntries(['#parseHint','#lookupResults','#parseLink','#searchGoogle','button[type="submit"]'].map(k=>[k,makeElement()]));
form.querySelector=k=>controls[k];
const candidate={name:'Example Hotel',category:'Lưu trú',type:'Khách sạn',address:'Đường A, Ninh Bình, Việt Nam',city:'Ninh Bình',country:'Việt Nam',lat:20.51,lng:105.91,notes:'Điện thoại: 0123456789',source:'Google Maps'};
const context={URL,AbortController,AbortSignal,Number,clearTimeout,setTimeout,encodeURIComponent,decodeURIComponent,console,document:{createElement:makeElement},$:()=>({classList:{contains:x=>x===state}}),sharedMode:true,cats:['Tất cả','Ăn uống','Cà phê','Vui chơi','Du lịch','Lưu trú','Mua sắm','Khác'],
 fetch:async(u,o)=>{fetchCount++;if(mode==='slow')await new Promise(r=>setTimeout(r,400));
 if(mode==='error')return new Response(JSON.stringify({error:'Chưa cấu hình tra cứu'}),{status:503});
 return new Response(JSON.stringify({autoIndex:mode==='ambiguous'?-1:0,candidates:mode==='ambiguous'?[candidate,{...candidate,name:'Other Hotel',address:'Hà Nội',city:'Hà Nội'}]:[candidate],parsed:{name:'Example Hotel',query:'Example Hotel',lat:20.51,lng:105.91}}))},
 api:async()=>{throw new Error('offline')},form};
vm.createContext(context);vm.runInContext(script+';installMapsLookup(form)',context);
const wait=ms=>new Promise(r=>setTimeout(r,ms));
function paste(value){let prevented=false;elements.link.listeners.paste({clipboardData:{getData:()=>value},preventDefault(){prevented=true}});assert(prevented);}
paste('https://maps.app.goo.gl/test');await wait(320);
assert.equal(fetchCount,1);assert.equal(elements.name.value,'Example Hotel');assert.equal(elements.city.value,'Ninh Bình');assert.equal(elements.category.value,'Lưu trú');assert.equal(elements.lat.value,'20.51');assert.equal(controls['button[type="submit"]'].disabled,false);
mode='ambiguous';paste('https://maps.app.goo.gl/other');await wait(320);assert.equal(elements.name.value,'Example Hotel');assert.equal(controls['#lookupResults'].children.length,2);controls['#lookupResults'].children[1].onclick();assert.equal(elements.name.value,'Other Hotel');
mode='slow';elements.notes.value='Ghi chú riêng';paste('https://maps.app.goo.gl/slow');await wait(270);assert.equal(controls['button[type="submit"]'].disabled,true);elements.name.value='Tên riêng';await wait(450);assert.equal(elements.name.value,'Tên riêng');assert.equal(elements.notes.value,'Ghi chú riêng');
mode='error';elements.name.value='';paste('https://www.google.com/maps/place/Test/@21,105,16z/data=!3d20.5!4d105.9');await wait(350);assert.equal(elements.name.value,'Test');assert.equal(elements.lat.value,'20.5');assert.match(controls['#parseHint'].textContent,/Chưa cấu hình/);
const before=fetchCount;elements.link.value='https://www.google.com/maps/place/Test';elements.link.listeners.input({inputType:'insertText'});await wait(350);assert.equal(fetchCount,before);
mode='slow';paste('https://maps.app.goo.gl/closing');await wait(260);state='hide';elements.name.value='Do not overwrite';await wait(450);assert.equal(elements.name.value,'Do not overwrite');
console.log('PASS (simulated DOM): automatic paste, correct fields, candidate selection, editing and late-response protection, offline URL fallback, no lookups while typing.');
