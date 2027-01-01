import {firecrawlEnabled,firecrawlSearch} from "./firecrawl.mjs";
// Ăn Chơi: resolve user-supplied Maps links, then search Google via Serper.
// No database writes; this is a separate Worker, not Kho Phim or the family API.
const ORIGINS=new Set(['https://keniz1991.github.io','https://an-choi-linh.shadyskunk2.chatgpt.site']);
const MAX_URL=8192;
const tidy=(v,n=500)=>typeof v==='string'?v.trim().slice(0,n):'';
const norm=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/đ/g,'d').replace(/[^a-z0-9]+/g,' ').trim();
const number=(v,min,max)=>v!=null&&v!==''&&Number.isFinite(Number(v))&&Number(v)>=min&&Number(v)<=max?Number(v):null;
const point=(a,b)=>{const lat=number(a,-90,90),lng=number(b,-180,180);return lat!==null&&lng!==null?{lat,lng}:{}};
const hasPoint=p=>Number.isFinite(p.lat)&&Number.isFinite(p.lng);
const pair=/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/;
const safeDecode=s=>{try{return decodeURIComponent(s.replace(/\+/g,' '))}catch{return s}};
const hostOK=h=>['google.com','google.com.vn','google.co.uk','google.co.jp','google.co.kr','google.de','google.fr','google.co.th','google.com.au','google.com.sg','google.com.tw','google.com.hk','google.cz','google.hu','google.it','google.es','google.nl','google.ca','google.co.in'].some(d=>h===d||h==='www.'+d||h==='maps.'+d);
const short=u=>u.hostname==='maps.app.goo.gl'||(u.hostname==='goo.gl'&&u.pathname.startsWith('/maps/'));
function checkedURL(s){
 if(typeof s!=='string'||s.length>MAX_URL)throw Error('Liên kết quá dài hoặc không hợp lệ.');
 const u=new URL(s.trim());
 if(u.protocol!=='https:'||u.username||u.password||u.port||!(short(u)||hostOK(u.hostname)&&(u.hostname.startsWith('maps.')||/^\/maps(?:\/|$)/.test(u.pathname))))throw Error('Vui lòng dán liên kết chia sẻ Google Maps hợp lệ.');
 u.hash='';return u;
}
export async function resolveLink(s,fetcher=fetch){
 let u=checkedURL(s);
 for(let i=0;short(u)&&i<5;i++){
  const r=await fetcher(u.href,{redirect:'manual',signal:AbortSignal.timeout(5000),headers:{'user-agent':'AnChoi/2.0'}});
  const loc=r.headers.get('location');if(!loc||r.status<300||r.status>=400)break;
  u=checkedURL(new URL(loc,u).href);
 }
 if(short(u))throw Error('Không mở được link rút gọn. Mở Google Maps rồi sao chép lại liên kết.');
 return u;
}
export function parseLink(input){
 const u=checkedURL(input),path=safeDecode(u.pathname),q=tidy(u.searchParams.get('query')||u.searchParams.get('q'),500);
 // The @lat,lng segment is a camera center; never use it as a saved pin.
 if(/\/maps\/dir(?:\/|$)/.test(path))throw Error('Link chỉ đường có nhiều điểm. Hãy chia sẻ riêng địa điểm.');
 const raw=safeDecode(u.href),m=raw.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/);
 const namePath=path.match(/\/(?:place|search)\/([^/]+)/)?.[1]||'';
 const pin=pair.exec(q)||pair.exec(namePath);
 const explicit=m?point(m[1],m[2]):pin?point(pin[1],pin[2]):{};
 const camera=raw.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
 const bias=hasPoint(explicit)?explicit:camera?point(camera[1],camera[2]):{};
 const placeId=tidy(u.searchParams.get('query_place_id')||u.searchParams.get('place_id')||q.match(/^place_id:(.+)$/i)?.[1]||raw.match(/!1s(ChI[A-Za-z0-9_-]+)/)?.[1],200);
 let cid=tidy(u.searchParams.get('cid')||u.searchParams.get('ludocid'),30);
 if(!/^\d{1,20}$/.test(cid)){const hex=raw.match(/!1s0x[\da-f]+:0x([\da-f]{1,16})/i)?.[1];cid=hex?BigInt('0x'+hex).toString():''}
 const query=tidy(!pin&&!/^place_id:/i.test(q)?q:(!pair.test(namePath)?namePath:''),500);
 const name=tidy(namePath&&!pair.test(namePath)?namePath:query.split(',')[0],300);
 return {url:u.href,query,name,placeId,cid,...explicit,bias};
}
const vnNames=['Hà Nội','Hải Phòng','Huế','Đà Nẵng','TP. Hồ Chí Minh','Cần Thơ','An Giang','Bắc Ninh','Cà Mau','Cao Bằng','Đắk Lắk','Điện Biên','Đồng Nai','Đồng Tháp','Gia Lai','Hà Tĩnh','Hưng Yên','Khánh Hòa','Lai Châu','Lâm Đồng','Lạng Sơn','Lào Cai','Nghệ An','Ninh Bình','Phú Thọ','Quảng Ngãi','Quảng Ninh','Quảng Trị','Sơn La','Tây Ninh','Thái Nguyên','Thanh Hóa','Tuyên Quang','Vĩnh Long'];
const aliases={'Hà Nam':'Ninh Bình','Nam Định':'Ninh Bình','Hòa Bình':'Phú Thọ','Vĩnh Phúc':'Phú Thọ','Hải Dương':'Hải Phòng','Thái Bình':'Hưng Yên','Bắc Giang':'Bắc Ninh','Bình Định':'Gia Lai','Quảng Nam':'Đà Nẵng','Thừa Thiên Huế':'Huế','Bà Rịa Vũng Tàu':'TP. Hồ Chí Minh','Bình Dương':'TP. Hồ Chí Minh','Hồ Chí Minh':'TP. Hồ Chí Minh','Sài Gòn':'TP. Hồ Chí Minh','Nha Trang':'Khánh Hòa','Hạ Long':'Quảng Ninh','Quy Nhơn':'Gia Lai','Bình Phước':'Đồng Nai','Bình Thuận':'Lâm Đồng','Đắk Nông':'Lâm Đồng','Phú Yên':'Đắk Lắk','Hà Giang':'Tuyên Quang','Yên Bái':'Lào Cai','Bắc Kạn':'Thái Nguyên','Quảng Bình':'Quảng Trị','Long An':'Tây Ninh','Bến Tre':'Vĩnh Long','Trà Vinh':'Vĩnh Long','Tiền Giang':'Đồng Tháp','Kiên Giang':'An Giang','Bạc Liêu':'Cà Mau','Hậu Giang':'Cần Thơ','Sóc Trăng':'Cần Thơ','Kon Tum':'Quảng Ngãi','Ninh Thuận':'Khánh Hòa'};
const provinces=new Map([...vnNames.map(x=>[norm(x),x]),...Object.entries(aliases).map(([k,v])=>[norm(k),v])]);
const stripProvince=s=>norm(s).replace(/^(?:tinh|thanh pho|tp) /,'').replace(/ \d{4,6}$/,'');
const vnProvince=s=>provinces.get(norm(s))||provinces.get(stripProvince(s))||'';
const countryNames=new Map([['vietnam','Việt Nam'],['viet nam','Việt Nam'],['usa','Hoa Kỳ'],['uk','Vương quốc Anh']]);
const displayVI=new Intl.DisplayNames(['vi'],{type:'region',fallback:'none'}),displayEN=new Intl.DisplayNames(['en'],{type:'region',fallback:'none'});
for(const a of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ')for(const b of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'){
 const code=a+b;try{const vi=displayVI.of(code),en=displayEN.of(code);if(vi&&en){countryNames.set(norm(vi),vi);countryNames.set(norm(en),vi);countryNames.set(norm(code),vi)}}catch{}
}
function geography(row,address){
 const segments=address.split(',').map(x=>x.trim()).reverse();
 const explicit=tidy(row.country,120),country=countryNames.get(norm(explicit))||explicit||(norm(segments[0]).length>2?countryNames.get(norm(segments[0])):'')||'';
 const vnp=vnProvince(tidy(row.state||row.city,180))||segments.map(vnProvince).find(Boolean)||'';
 if(norm(country)==='viet nam'||(!country&&vnp))return {city:vnp,country:'Việt Nam'};
 return {city:tidy(row.city||row.state,180),country};
}
function classify(type,name){
 const t=norm(type),s=t||norm(name);
 const match=r=>r.test(s);
 if(match(/\b(coffee|cafe|ca phe|cafe shop|tea house|tra sua|bubble tea)\b/))return 'Cà phê';
 if(match(/\b(hotel|resort|homestay|hostel|lodging|motel|khach san|nha nghi)\b/))return 'Lưu trú';
 if(match(/\b(amusement|theme park|water park|playground|entertainment|cinema|bowling|arcade|vui choi|giai tri|rap phim|cong vien nuoc|khu vui choi)\b/))return 'Vui chơi';
 if(match(/\b(restaurant|eatery|food|bakery|bar|pub|diner|steak|pizza|ramen|pho|bun|nha hang|quan an|an uong|am thuc|hai san|banh mi)\b/))return 'Ăn uống';
 if(match(/\b(mall|shop|shopping|market|supermarket|store|mua sam|sieu thi|cho|trung tam thuong mai)\b/))return 'Mua sắm';
 if(match(/\b(tourist|museum|beach|temple|pagoda|park|landmark|attraction|du lich|bao tang|bai bien|di tich|chua|cong vien)\b/))return 'Du lịch';
 return t?'Khác':'';
}
const translatedTypes={'restaurant':'Nhà hàng','cafe':'Quán cà phê','coffee shop':'Quán cà phê','hotel':'Khách sạn','resort hotel':'Khu nghỉ dưỡng','amusement park':'Khu vui chơi','theme park':'Công viên chủ đề','water park':'Công viên nước','tourist attraction':'Điểm du lịch','shopping mall':'Trung tâm thương mại','park':'Công viên','museum':'Bảo tàng','bakery':'Tiệm bánh'};
function httpURL(s){try{const u=new URL(s);return /^https?:$/.test(u.protocol)?u.href:''}catch{return ''}}
const named=o=>tidy(o.title||o.name,300);
function candidate(row,source){
 const name=named(row);if(!name)return null;
 const address=tidy(row.address||row.formattedAddress,500);
 const rawType=tidy(row.type||row.category||(Array.isArray(row.types)?row.types[0]:''),180);
 const type=translatedTypes[norm(rawType)]||rawType;
 const pos=point(row.latitude??row.lat,row.longitude??row.lng??row.lon);
 const phone=tidy(row.phoneNumber||row.phone,100),website=httpURL(row.website||row.websiteUrl);
 const rating=number(row.rating,0,5);
 const cid=tidy(typeof row.cid==='string'||Number.isSafeInteger(row.cid)?String(row.cid):'',30),placeId=tidy(row.placeId,200);
 const hours=typeof row.openingHours==='string'?tidy(row.openingHours,400):row.openingHours&&typeof row.openingHours==='object'&&!Array.isArray(row.openingHours)?Object.entries(row.openingHours).slice(0,7).map(([day,h])=>tidy(day,20)+': '+tidy(h,80)).join('; '):'';
 const extras=[phone&&'Điện thoại: '+phone,website&&'Website: '+website,hours&&'Giờ mở cửa: '+hours,rating!==null&&rating>0&&'Đánh giá công khai: '+rating+'/5'].filter(Boolean);
 // Avoid unstable/protected image URLs and do not overwrite the owner's personal star rating.
 const notes=extras.length?'Thông tin tra cứu ('+source+'):\n'+extras.join('\n'):'';
 return {name,address,...geography(row,address),...pos,category:classify(rawType,name),type,notes,source,cid,placeId};
}
const km=(a,b)=>{const r=Math.PI/180,v=Math.sin((a.lat-b.lat)*r/2)**2+Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin((a.lng-b.lng)*r/2)**2;return 12742*Math.asin(Math.sqrt(Math.min(1,v)))};
const exactName=(p,q)=>norm(p.name)&&norm(p.name)===norm(q.name);
function exactID(p,q){return !!((q.placeId&&q.placeId===p.placeId)||(q.cid&&q.cid===p.cid))}
function addressMatches(p,q){
 const context=q.query.split(',').slice(1).map(s=>s.trim()).filter(s=>norm(s).length>=3);
 const a=' '+norm(p.address)+' ';
 return context.length>0&&context.every(part=>{
  const s=norm(part);
  if(a.includes(' '+s+' '))return true;
  // A share link may use English country names, unaccented names or older
  // Vietnamese province names, while Maps returns the localized new address.
  const country=countryNames.get(s);
  if(country&&p.country&&norm(country)===norm(countryNames.get(norm(p.country))||p.country))return true;
  const province=vnProvince(part);
  return !!(province&&p.city&&norm(p.country)==='viet nam'&&vnProvince(p.city)===province);
 });
}
function score(p,q){
 return (exactID(p,q)?100:0)+(exactName(p,q)?30:0)+(hasPoint(q)&&hasPoint(p)&&km(p,q)<0.25?25:0)+(addressMatches(p,q)?20:0);
}
function samePlace(a,b){
 return exactID(a,b)||norm(a.name)===norm(b.name)&&((a.address&&b.address&&norm(a.address)===norm(b.address))||(hasPoint(a)&&hasPoint(b)&&km(a,b)<0.15));
}
function mergeCandidates(rows){
 const result=[];
 for(const p of rows.filter(Boolean)){
  const old=result.find(x=>samePlace(x,p));
  if(old){let filled=false;for(const k of ['address','country','city','type','category','notes','cid','placeId'])if(!old[k]&&p[k]){old[k]=p[k];filled=true}if(!hasPoint(old)&&hasPoint(p)){Object.assign(old,{lat:p.lat,lng:p.lng});filled=true}if(filled&&old.source!==p.source)old.source=[...new Set([old.source,p.source])].join(' + ')}
  else result.push(p);
 }
 return result;
}
export function selectCandidates(rows,parsed){
 const result=mergeCandidates(rows).sort((a,b)=>score(b,parsed)-score(a,parsed)).slice(0,5);
 const top=result[0];
 // Never silently select a nearby business from bare coordinates or an ambiguous name.
 const trusted=top&&(exactID(top,parsed)||(exactName(top,parsed)&&((hasPoint(parsed)&&hasPoint(top)&&km(parsed,top)<0.25)||addressMatches(top,parsed))));
 const tied=result.length>1&&score(result[1],parsed)>=score(top,parsed);
 return {candidates:result,autoIndex:trusted&&!tied?0:-1};
}
async function serper(endpoint,payload,env,fetcher){
 const r=await fetcher('https://google.serper.dev/'+endpoint,{method:'POST',headers:{'X-API-KEY':env.SERPER_API_KEY,'Content-Type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(9000)});
 if(!r.ok)throw Error('Dịch vụ tra Google chưa sẵn sàng.');
 return r.json();
}
// Search snippets are unverified: require exact title and explicit address, never infer a pin.
export function firecrawlPlace(row,parsed){
 const title=String(row.title||'').split(/\s*[|｜]\s*|\s+[–—-]\s+/)[0].trim();
 if(!parsed.name||norm(title)!==norm(parsed.name))return null;
 const source=httpURL(row.url);if(!source||!source.startsWith('https://'))return null;
 const parsedSource=new URL(source);if(parsedSource.username||parsedSource.password||parsedSource.port)return null;
 const snippet=tidy(row.description,1000);
 const explicit=(pattern)=>tidy(snippet.match(pattern)?.[1],300);
 const address=explicit(/(?:địa chỉ|address)\s*[:：]\s*([^;|\n]{5,250})(?=;|\||\n|$)/i);
 if(!address)return null;
 const hours=explicit(/(?:giờ mở cửa|opening hours)\s*[:：]\s*([^;|\n]{3,100})(?=;|\||\n|$)/i);
 const price=explicit(/(?:giá tham khảo|price range)\s*[:：]\s*([^;|\n]{3,80})(?=;|\||\n|$)/i);
 const p=candidate({title,address},'Firecrawl (tham khảo)');
 p.notes=['Nguồn tham khảo: '+source,hours&&'Giờ mở cửa: '+hours,price&&'Giá tham khảo: '+price].filter(Boolean).join('\n');
 return p;
}
export async function lookup(parsed,env,fetcher=fetch,deep=false){
 const base={hl:'vi'};if(parsed.query)base.q=parsed.query;else if(hasPoint(parsed)&&!parsed.placeId&&!parsed.cid)base.q=parsed.lat+','+parsed.lng;
 const maps=parsed.placeId?{hl:base.hl,placeId:parsed.placeId}:parsed.cid?{hl:base.hl,cid:parsed.cid}:{...base};
 if(maps.q&&hasPoint(parsed.bias))maps.ll='@'+parsed.bias.lat+','+parsed.bias.lng+',16z';
 if(!maps.q&&!maps.placeId&&!maps.cid)return {candidates:[],autoIndex:-1,message:'Link chỉ chứa tọa độ hoặc không có tên/ID; không thể xác định chính xác tên địa điểm.'};
 let rows=[],failed=false;
 try{const data=await serper('maps',maps,env,fetcher);rows=(Array.isArray(data.places)?data.places:data.place?[data.place]:[]).map(x=>candidate(x,'Google Maps')).filter(Boolean)}catch{failed=true}
 let result=selectCandidates(rows,parsed);
 const top=result.candidates[0];
 // Only one fallback request, and only when missing/uncertain. Structured facts only.
 if(base.q&&(result.autoIndex<0||!top?.address||!top?.type||!hasPoint(top)||!top?.city||!top?.country||!top?.notes)){
  try{const data=await serper('search',{q:base.q+' địa chỉ',hl:'vi',num:5},env,fetcher);
   const list=[...(Array.isArray(data.places)?data.places:[]),...(data.knowledgeGraph?[data.knowledgeGraph]:[])];
   rows.push(...list.map(x=>candidate(x,'Google Search')).filter(Boolean));result=selectCandidates(rows,parsed)
  }catch{failed=true}
 }
 // Only explicit button lookups can spend extra Firecrawl credits.
 const best=result.candidates[0];
 const q=tidy(parsed.name,140);
 const city=tidy(best?.city||parsed.query.split(',').slice(1).map(vnProvince).find(Boolean),50);
 if(deep&&firecrawlEnabled(env)&&parsed.name&&norm(parsed.name).length>=3&&q&&!/https?:|@|\b(?:lat|lng)\b|\d+\.\d+\s*,\s*-?\d+\.\d+/i.test(q)&&(result.autoIndex<0||!best?.address||!best?.notes)){
  const hits=await firecrawlSearch([q,city,'địa chỉ giờ mở cửa'].filter(Boolean).join(' '),'web',env,fetcher);
  const extra=hits.map(x=>firecrawlPlace(x,parsed)).filter(Boolean);
  if(extra.length){result=selectCandidates([...rows,...extra],parsed);result.autoIndex=-1}
 }
 return {...result,message:result.candidates.length?'':failed?'Không tra cứu được Google. Kiểm tra mạng hoặc hạn mức rồi thử lại.':'Không có kết quả trùng khớp; kiểm tra lại liên kết hoặc tìm trên Google.'};
}
function reply(data,status,origin){return new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','Access-Control-Allow-Origin':origin,'Vary':'Origin','Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type'}})}
export default {async fetch(request,env,ctx){
 const origin=request.headers.get('Origin')||'';
 if(!ORIGINS.has(origin))return reply({error:'Không được phép.'},403,'null');
 if(request.method==='OPTIONS')return reply({},200,origin);
 if(request.method!=='POST')return reply({error:'Phương thức không hợp lệ.'},405,origin);
 if(!env.SERPER_API_KEY||!env.LOOKUP_LIMITER)return reply({error:'Tra Google chưa được cấu hình.'},503,origin);
 try{
  // Public service: origin is not auth, so fail closed if the rate limiter fails.
  const ip=request.headers.get('CF-Connecting-IP')||'unknown';
  if(!(await env.LOOKUP_LIMITER.limit({key:'ip:'+ip})).success)return reply({error:'Quá nhiều lượt tra cứu, vui lòng thử lại sau.'},429,origin);
  if(Number(request.headers.get('Content-Length'))>MAX_URL*2)return reply({error:'Liên kết quá dài.'},413,origin);
  const raw=await request.text();if(raw.length>MAX_URL*2)return reply({error:'Liên kết quá dài.'},413,origin);
  const body=JSON.parse(raw),url=await resolveLink(body.url),parsed=parseLink(url.href);
  const cache=typeof caches!=='undefined'?caches.default:null;
  const deep=body.deep===true&&firecrawlEnabled(env);
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(url.href+(deep?'|deep-v1':'')));
  const cacheKey=new Request(new URL('/cache/maps-v2/'+Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join(''),request.url));
  if(cache){const cached=await cache.match(cacheKey).catch(()=>null);if(cached)return reply(await cached.json(),200,origin)}
  if(!(await env.LOOKUP_LIMITER.limit({key:'new-lookups'})).success)return reply({error:'Đã đạt giới hạn lượt tra cứu, vui lòng thử lại sau.'},429,origin);
  const result=await lookup(parsed,env,fetch,deep),data={...result,parsed};
  if(cache&&result.candidates.length){const p=cache.put(cacheKey,new Response(JSON.stringify(data),{headers:{'Content-Type':'application/json','Cache-Control':'public, max-age=3600'}})).catch(()=>{});if(ctx?.waitUntil)ctx.waitUntil(p);else await p;}
  return reply(data,200,origin)
 }catch(e){return reply({error:'Không đọc được liên kết. Kiểm tra URL Google Maps và thử lại.'},400,origin)}
}};
