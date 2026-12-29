import {page} from './page.js';
const headers={'content-type':'application/json; charset=utf-8','cache-control':'no-store'};
const json=(v,status=200)=>new Response(JSON.stringify(v),{status,headers});
const blank={places:[],folders:[]};
const str=(v,max=500)=>typeof v==='string'?v.trim().slice(0,max):'';
const coord=(v,min,max)=>v!==null&&v!==''&&Number.isFinite(Number(v))&&Number(v)>=min&&Number(v)<=max?Number(v):null;
const clean=p=>({id:str(p.id,120)||crypto.randomUUID(),name:str(p.name,300),category:str(p.category,40)||'Khác',type:str(p.type,180),address:str(p.address,500),city:str(p.city,180),country:str(p.country,120),folders:Array.isArray(p.folders)?[...new Set(p.folders.map(x=>str(x,160)).filter(Boolean))].slice(0,60):[],lat:coord(p.lat,-90,90),lng:coord(p.lng,-180,180),link:str(p.link,2000),notes:str(p.notes,2000),tags:str(p.tags,300),photo:str(p.photo,1500),rating:Math.min(5,Math.max(0,Number(p.rating)||0)),favorite:!!p.favorite,visited:!!p.visited,created:Number(p.created)||Date.now()});
function sanitize(data){
 if(!data||!Array.isArray(data.places)||!Array.isArray(data.folders)||data.places.length>3500||data.folders.length>500)throw Error('Dữ liệu không hợp lệ hoặc quá lớn.');
 const places=data.places.map(clean).filter(p=>p.name);
 const folders=[...new Set(data.folders.map(x=>str(x,160)).filter(Boolean).concat(places.flatMap(p=>p.folders)))];
 return {places,folders};
}
export default {
 async fetch(request,env) {
  const u=new URL(request.url);
  if(u.pathname==='/')return new Response(page,{headers:{'content-type':'text/html;charset=UTF-8','cache-control':'no-cache'}});
  if(u.pathname==='/manifest.webmanifest')return json({name:'Ăn Chơi',short_name:'Ăn Chơi',start_url:'/',display:'standalone',theme_color:'#f3f7ff',background_color:'#f3f7ff',icons:[]});
  if(!u.pathname.startsWith('/api/'))return new Response('Không tìm thấy',{status:404});
  const user=request.headers.get('oai-authenticated-user-id');
  if(!user)return json({error:'Vui lòng đăng nhập ChatGPT để lưu dữ liệu.'},401);
  if(!env.DB)return json({error:'Cơ sở dữ liệu chưa sẵn sàng.'},503);
  try{
   if(u.pathname==='/api/data'&&request.method==='GET'){
    let row=await env.DB.prepare('SELECT revision,data FROM collections WHERE user_id=?').bind(user).first();
    return json(row?{revision:row.revision,...JSON.parse(row.data)}:{revision:0,...blank});
   }
   if(u.pathname==='/api/data'&&request.method==='PUT'){
    if(Number(request.headers.get('content-length'))>2000000)return json({error:'Dữ liệu quá lớn.'},413);
    let body=await request.json(),data=sanitize(body),serialized=JSON.stringify(data);
    if(serialized.length>1700000)return json({error:'Dữ liệu quá lớn. Hãy bỏ bớt ghi chú hoặc URL dài.'},413);
    let rev=Number(body.revision);
    if(!Number.isInteger(rev)||rev<0)return json({error:'Phiên bản không hợp lệ.'},400);
    let result=await env.DB.prepare('INSERT INTO collections(user_id,revision,data) VALUES(?,1,?) ON CONFLICT(user_id) DO UPDATE SET revision=revision+1,data=excluded.data WHERE collections.revision=?').bind(user,serialized,rev).run();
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
