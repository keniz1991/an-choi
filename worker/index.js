import {page} from './page.js';
const headers={'content-type':'application/json; charset=utf-8','cache-control':'no-store','referrer-policy':'no-referrer','x-robots-tag':'noindex, nofollow, noarchive'};
const json=(v,status=200)=>new Response(JSON.stringify(v),{status,headers});
const blank={places:[],folders:[]};
const str=(v,max=500)=>typeof v==='string'?v.trim().slice(0,max):'';
const coord=(v,min,max)=>v!==null&&v!==''&&Number.isFinite(Number(v))&&Number(v)>=min&&Number(v)<=max?Number(v):null;
const wantsVisit=p=>typeof p.wantToVisit==='boolean'?p.wantToVisit:['none','want','visited'].includes(p.visitStatus)?p.visitStatus==='want':(p.folders||[]).some(f=>/muon den|want to go/i.test(geoNorm(f)));
const hasVisited=p=>typeof p.visited==='boolean'?p.visited:p.visitStatus==='visited';
const visitOf=p=>hasVisited(p)?'visited':wantsVisit(p)?'want':'none';
const clean=p=>fillGeo({id:str(p.id,120)||crypto.randomUUID(),name:str(p.name,300),category:str(p.category,40)||'Khác',type:str(p.type,180),address:str(p.address,500),city:str(p.city,180),country:str(p.country,120),folders:Array.isArray(p.folders)?[...new Set(p.folders.map(x=>str(x,160)).filter(Boolean))].slice(0,60):[],lat:coord(p.lat,-90,90),lng:coord(p.lng,-180,180),link:str(p.link,2000),notes:str(p.notes,2000),tags:str(p.tags,300),photo:str(p.photo,1500),rating:Math.min(5,Math.max(0,Number(p.rating)||0)),favorite:!!p.favorite,visitStatus:visitOf(p),wantToVisit:wantsVisit(p),visited:hasVisited(p),created:Number(p.created)||Date.now()});
function sanitize(data){
 if(!data||!Array.isArray(data.places)||!Array.isArray(data.folders)||data.places.length>3500||data.folders.length>500)throw Error('Dữ liệu không hợp lệ hoặc quá lớn.');
 const places=data.places.map(clean).filter(p=>p.name);
 const folders=[...new Set(data.folders.map(x=>str(x,160)).filter(Boolean).concat(places.flatMap(p=>p.folders)))];
 return {places,folders};
}
// A staged Takeout import is private runtime data, never included in source.
// Apply exactly once to the signed-in owner, preserving any existing collection.
const selectCollection=(db,user)=>db.prepare('SELECT revision,data,takeout_batch,geo_batch,order_batch FROM collections WHERE user_id=?').bind(user).first();
function placeKey(p){
 const m=(p.link||'').match(/!1s(0x[0-9a-f]+:0x[0-9a-f]+)/i);
 return m ? m[1].toLowerCase() : (p.link||'');
}
function mergeTakeout(current,incoming){
 const places=current.places.map(p=>({...p,folders:[...p.folders]}));
 const keys=new Map(),ids=new Map();
 for(const p of places){const k=placeKey(p);if(k)keys.set(k,p);ids.set(p.id,p);}
 for(const p of incoming.places){
  const k=placeKey(p),old=ids.get(p.id)||(k?keys.get(k):null);
  if(!old){places.push(p);ids.set(p.id,p);if(k)keys.set(k,p);continue;}
  old.folders=[...new Set([...old.folders,...p.folders])];
  old.favorite=old.favorite||p.favorite;
  old.wantToVisit=wantsVisit(old)||wantsVisit(p);old.visited=hasVisited(old)||hasVisited(p);old.visitStatus=visitOf(old);
  for(const field of ['address','city','country','link','type','photo','tags'])if(!old[field]&&p[field])old[field]=p[field];
  if(p.notes&&old.notes!==p.notes&&!old.notes?.split('\n').includes(p.notes))old.notes=[old.notes,p.notes].filter(Boolean).join('\n');
  if((old.lat===null||old.lng===null)&&p.lat!==null&&p.lng!==null){old.lat=p.lat;old.lng=p.lng;}
 }
 return sanitize({places,folders:[...new Set([...current.folders,...incoming.folders])]});
}
async function stagedTakeout(request,env,user,row){
 const batch=env.TAKEOUT_IMPORT_BATCH;
 const owner=(env.TAKEOUT_IMPORT_OWNER||'').trim().toLowerCase();
 const email=(request.headers.get('oai-authenticated-user-email')||'').trim().toLowerCase();
 if(!batch||!owner||email!==owner||row?.takeout_batch===batch)return row;
 const parts=Number(env.TAKEOUT_IMPORT_PARTS);
 if(!Number.isInteger(parts)||parts<1||parts>64)throw Error('Gói nhập chưa sẵn sàng.');
 const encoded=Array.from({length:parts},(_,i)=>env['TAKEOUT_IMPORT_'+(i+1)]||'').join('');
 const bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
 const decompressed=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
 const source=sanitize(JSON.parse(await new Response(decompressed).text()));
 for(let attempt=0;attempt<4;attempt++){
  if(row?.takeout_batch===batch)return row;
  const data=mergeTakeout(row?sanitize(JSON.parse(row.data)):blank,source);
  const serialized=JSON.stringify(data);
  if(serialized.length>1700000)throw Error('Dữ liệu nhập quá lớn.');
  let result;
  if(row){
   result=await env.DB.prepare('UPDATE collections SET revision=revision+1,data=?,takeout_batch=? WHERE user_id=? AND revision=?').bind(serialized,batch,user,row.revision).run();
  }else{
   result=await env.DB.prepare('INSERT INTO collections(user_id,revision,data,takeout_batch) VALUES(?,1,?,?) ON CONFLICT(user_id) DO NOTHING').bind(user,serialized,batch).run();
  }
  row=await selectCollection(env.DB,user);
  if(result.meta.changes||row?.takeout_batch===batch)return row;
 }
 throw Error('Dữ liệu đang được cập nhật. Hãy tải lại ứng dụng.');
}
async function stagedGeo(request,env,user,row){
 const batch=env.GEO_ENRICH_BATCH,owner=(env.GEO_ENRICH_OWNER||'').trim().toLowerCase(),email=(request.headers.get('oai-authenticated-user-email')||'').trim().toLowerCase();
 if(!row||!batch||!owner||email!==owner||row.geo_batch===batch)return row;
 const count=Number(env.GEO_ENRICH_PARTS);
 if(!Number.isInteger(count)||count<1||count>64)throw Error('Gói địa danh chưa sẵn sàng.');
 const bytes=Uint8Array.from(atob(Array.from({length:count},(_,i)=>env['GEO_ENRICH_'+(i+1)]||'').join('')),c=>c.charCodeAt(0));
 const decoded=JSON.parse(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text());
 const extra=new Map();for(const e of decoded){extra.set(e.id,{...extra.get(e.id),...e});}
 for(let attempt=0;attempt<4;attempt++){
  if(row.geo_batch===batch)return row;
  const data=JSON.parse(row.data);
  data.places=data.places.map(p=>{const e=extra.get(p.link);if(e){for(const k of ['address','city','country'])if(!p[k]&&e[k])p[k]=e[k];}return p;});
  const serialized=JSON.stringify(sanitize(data));
  const result=await env.DB.prepare('UPDATE collections SET revision=revision+1,data=?,geo_batch=? WHERE user_id=? AND revision=?').bind(serialized,batch,user,row.revision).run();
  row=await selectCollection(env.DB,user);
  if(result.meta.changes||row?.geo_batch===batch)return row;
 }
 return row;
}
// One-shot, owner-directed correction of an imported item's relative order.
// Runtime input is private; no saved place or identifier is committed to Git.
async function stagedOrder(env,user,row){
 const batch=env.ORDER_CORRECTION_BATCH,link=env.ORDER_CORRECTION_LINK,time=Number(env.ORDER_CORRECTION_TIME);
 if(!row||!batch||!link||!Number.isFinite(time)||row.order_batch===batch||user!==env.FAMILY_COLLECTION_ID)return row;
 const target=placeKey({link});
 for(let attempt=0;attempt<4;attempt++){
  if(row.order_batch===batch)return row;
  const data=JSON.parse(row.data);
  const p=data.places.find(x=>placeKey(x)===target);
  if(p&&Number(p.created)<time)p.created=time;
  const result=await env.DB.prepare('UPDATE collections SET revision=revision+1,data=?,order_batch=? WHERE user_id=? AND revision=?').bind(JSON.stringify(data),batch,user,row.revision).run();
  row=await selectCollection(env.DB,user);
  if(result.meta.changes||row?.order_batch===batch)return row;
 }
 return row;
}
// The existing owner's collection is the single shared online record.
 // The owner requested the public link work directly, without a separate access link.
function sharedCollection(request,env){
 return env.FAMILY_COLLECTION_ID||request.headers.get('oai-authenticated-user-id')||null;
}
const app = {
 async fetch(request,env) {
  const u=new URL(request.url);
  if(u.pathname==='/')return new Response(page,{headers:{'content-type':'text/html;charset=UTF-8','cache-control':'no-store','referrer-policy':'no-referrer','x-robots-tag':'noindex, nofollow, noarchive'}});
  if(u.pathname==='/manifest.webmanifest')return new Response(JSON.stringify({name:'Ăn Chơi',short_name:'Ăn Chơi',start_url:'/',scope:'/',display:'standalone',theme_color:'#FFFAF9',background_color:'#FFFAF9',icons:[{src:'/icons/map-pin-v7-192.png',sizes:'192x192',type:'image/png',purpose:'any'},{src:'/icons/map-pin-v7-512.png',sizes:'512x512',type:'image/png',purpose:'any'}]}),{headers:{'content-type':'application/manifest+json;charset=UTF-8','cache-control':'no-cache'}});
  if(u.pathname.startsWith('/icons/')){
   const name=u.pathname.slice('/icons/'.length);
   if(Object.hasOwn(iconAssets,name))return new Response(Uint8Array.from(atob(iconAssets[name]),c=>c.charCodeAt(0)),{headers:{'content-type':'image/png','cache-control':'public,max-age=86400','x-content-type-options':'nosniff'}});
   return new Response('Không tìm thấy',{status:404});
  }
  if(!u.pathname.startsWith('/api/'))return new Response('Không tìm thấy',{status:404});
  const user=sharedCollection(request,env);
  if(!user)return json({error:'Kho dữ liệu trực tuyến chưa được cấu hình. Hãy thử lại sau.'},401);
  if(!env.DB)return json({error:'Cơ sở dữ liệu chưa sẵn sàng.'},503);
  try{
   if(u.pathname==='/api/data'&&request.method==='GET'){
    let row=await selectCollection(env.DB,user);
    row=await stagedTakeout(request,env,user,row);
    row=await stagedGeo(request,env,user,row);
    row=await stagedOrder(env,user,row);
    if(env.FAMILY_COLLECTION_ID&&!row)return json({error:'Kho dữ liệu chung chưa sẵn sàng. Vui lòng thử lại sau.'},503);
    if(u.searchParams.has('revision')&&row&&Number(u.searchParams.get('revision'))===row.revision)return json({revision:row.revision,unchanged:true});
    return json(row?{revision:row.revision,...sanitize(JSON.parse(row.data))}:{revision:0,...blank});
   }
   if(u.pathname==='/api/data'&&request.method==='PUT'){
    if(Number(request.headers.get('content-length'))>2000000)return json({error:'Dữ liệu quá lớn.'},413);
    let body=await request.json(),data=sanitize(body),serialized=JSON.stringify(data);
    if(serialized.length>1700000)return json({error:'Dữ liệu quá lớn. Hãy bỏ bớt ghi chú hoặc URL dài.'},413);
    let rev=Number(body.revision);
    if(!Number.isInteger(rev)||rev<0)return json({error:'Phiên bản không hợp lệ.'},400);
    const prior=await selectCollection(env.DB,user);
    if(env.FAMILY_COLLECTION_ID&&!prior)return json({error:'Kho dữ liệu chung chưa sẵn sàng. Vui lòng thử lại sau.'},503);
    if(prior&&prior.revision!==rev||!prior&&rev!==0)return json({error:'Dữ liệu đã thay đổi trên thiết bị khác. Hãy tải lại trước khi lưu.'},409);
    if(prior){
     const remaining=new Set(data.places.map(p=>p.id)),removed=JSON.parse(prior.data).places.filter(p=>!remaining.has(p.id)).length;
     // The UI deletes one place at a time. Block bulk destructive replacement.
     if(removed>10)return json({error:'Không thể xóa hàng loạt địa điểm trong một lần lưu.'},400);
    }
    const backup=env.DB.prepare('INSERT OR IGNORE INTO collection_backups(user_id,revision,data) SELECT user_id,revision,data FROM collections WHERE user_id=? AND revision=?').bind(user,rev);
    const update=env.FAMILY_COLLECTION_ID?env.DB.prepare('UPDATE collections SET revision=revision+1,data=? WHERE user_id=? AND revision=?').bind(serialized,user,rev):env.DB.prepare('INSERT INTO collections(user_id,revision,data) VALUES(?,1,?) ON CONFLICT(user_id) DO UPDATE SET revision=revision+1,data=excluded.data WHERE collections.revision=?').bind(user,serialized,rev);
    // Atomically keep the previous revision before updating, plus retain the
    // oldest snapshot and up to 50 most recent snapshots for recovery.
    const prune=env.DB.prepare('DELETE FROM collection_backups WHERE user_id=? AND revision NOT IN (SELECT revision FROM collection_backups WHERE user_id=? ORDER BY revision DESC LIMIT 50) AND revision != (SELECT MIN(revision) FROM collection_backups WHERE user_id=?)').bind(user,user,user);
    const [,result]=await env.DB.batch([backup,update,prune]);
    if(!result.meta.changes)return json({error:'Dữ liệu đã thay đổi trên thiết bị khác. Hãy tải lại trước khi lưu.'},409);
    return json({revision:rev+1,...data});
   }
   if(u.pathname==='/api/resolve'&&request.method==='POST'){
    const {url}=await request.json();
    let current=new URL(url);
    const allowed=host=>host==='maps.app.goo.gl'||host==='goo.gl'||host==='google.com'||host.endsWith('.google.com')||host==='google.com.vn'||host.endsWith('.google.com.vn');
    if(current.protocol!=='https:'||!allowed(current.hostname))return json({error:'Vui lòng nhập liên kết Google Maps.'},400);
    for(let i=0;i<5;i++){
     if(current.hostname!=='maps.app.goo.gl'&&current.hostname!=='goo.gl')break;
     const r=await fetch(current,{redirect:'manual',headers:{'user-agent':'AnChoi/1.0'}});
     const loc=r.headers.get('location');
     if(!loc)break;
     const next=new URL(loc,current);if(next.protocol!=='https:'||!allowed(next.hostname))break;
     current=next;
    }
    return json({url:current.href});
   }
   return json({error:'Không tìm thấy chức năng.'},404);
  }catch(e){return json({error:'Không thực hiện được yêu cầu. '+(e.message||'Hãy thử lại.')},400);}
 }
};

// GitHub Pages serves only the UI. The existing Worker still owns the shared
// data; the public frontend loads the existing shared collection directly.
const pagesOrigin='https://keniz1991.github.io';
const corsHeaders={'access-control-allow-origin':pagesOrigin,'access-control-allow-methods':'GET, PUT, POST, OPTIONS','access-control-allow-headers':'content-type, x-anchoi-key','access-control-max-age':'86400','vary':'Origin'};
export default {
 async fetch(request,env){
  const path=new URL(request.url).pathname,origin=request.headers.get('origin');
  const api=path.startsWith('/api/'),fromPages=api&&origin===pagesOrigin;
  if(api&&request.method==='OPTIONS'){
   if(!fromPages)return new Response(null,{status:403,headers:{'cache-control':'no-store'}});
   return new Response(null,{status:204,headers:corsHeaders});
  }
  const response=await app.fetch(request,env);
  if(!fromPages)return response;
  const h=new Headers(response.headers);for(const [k,v] of Object.entries(corsHeaders))h.set(k,v);
  return new Response(response.body,{status:response.status,statusText:response.statusText,headers:h});
 }
};
