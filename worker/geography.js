// Approximate offline administrative lookup; never infer geography from folder titles.
const geoNorm=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/đ/g,'d').replace(/[^a-z0-9]+/g,' ').trim();
const geoHas=(s,k)=>!!geoNorm(k)&&(' '+s+' ').includes(' '+geoNorm(k)+' ');
const geoNames=new Intl.DisplayNames(['vi'],{type:'region'});
const geoCountryName=code=>({'CZ':'Séc','DE':'Đức','HU':'Hungary','TH':'Thái Lan','CN':'Trung Quốc','VN':'Việt Nam'}[code]||(/^[A-Z]{2}$/.test(code)?geoNames.of(code):''));
const geoAliases={'Hòa Bình':'Phú Thọ','Vĩnh Phúc':'Phú Thọ','Hà Nam':'Ninh Bình','Nam Định':'Ninh Bình','Hải Dương':'Hải Phòng','Thái Bình':'Hưng Yên','Bắc Giang':'Bắc Ninh','Bình Định':'Gia Lai','Quảng Nam':'Đà Nẵng','Thừa Thiên Huế':'Huế','Bà Rịa Vũng Tàu':'TP. Hồ Chí Minh','Bình Dương':'TP. Hồ Chí Minh','Hồ Chí Minh':'TP. Hồ Chí Minh','Sài Gòn':'TP. Hồ Chí Minh','Nha Trang':'Khánh Hòa','Hạ Long':'Quảng Ninh','Sầm Sơn':'Thanh Hóa','Quy Nhơn':'Gia Lai'};
const geoForeign=[['CZ','Praha',['praha','prague','můstek']],['DE','Frankfurt',['frankfurt']],['HU','Budapest',['budapest']],['TH','Bangkok',['bangkok','krung thep']],['CN','Nam Ninh',['nanning','nam ninh']],['JP','Tokyo',['tokyo']],['KR','Seoul',['seoul']],['SG','Singapore',['singapore']],['FR','Paris',['paris']],['GB','London',['london']]];
function geoRing(x,y,r){let inside=false;for(let i=0,j=r.length-1;i<r.length;j=i++){const [a,b]=r[i],[c,d]=r[j];if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)inside=!inside;}return inside;}
function geoPoint(p){
 if(!Number.isFinite(p.lat)||!Number.isFinite(p.lng))return {};
 const {lat:y,lng:x}=p;
 if(x>=102&&x<=110&&y>=8&&y<=24){const vn=geoData.vn.find(([,rings])=>rings.some(r=>geoRing(x,y,r)));if(vn)return {city:vn[0],country:'Việt Nam'};}
 const w=geoData.world.find(([, ,rings])=>rings.some(r=>geoRing(x,y,r)));return w?{country:geoCountryName(w[0])||w[1]}:{};
}
function fillGeo(p){
 if(p.city&&p.country)return p;
 const a=geoNorm(p.address),point=geoPoint(p);let country=p.country,city=p.city;
 const explicit=geoData.world.find(([code,name])=>geoHas(a,name)||geoHas(a,geoCountryName(code)));
 const fc=geoForeign.find(([code,,keys])=>(!explicit||explicit[0]===code)&&keys.some(k=>geoHas(a,k)));
 const vnCities=[...geoData.vn.map(([n])=>[n,n]),...Object.entries(geoAliases)];
 // Prefer the last matching administrative token to avoid streets named after a province.
 const segments=(p.address||'').split(',').reverse().map(geoNorm);
 let vn;for(const s of segments){vn=vnCities.find(([k])=>s===geoNorm(k)||s.startsWith(geoNorm(k)+' ')&&/^[0-9]+$/.test(s.slice(geoNorm(k).length+1)));if(vn)break;}
 if(!country)country=explicit?(geoCountryName(explicit[0])||explicit[1]):fc?geoCountryName(fc[0]):point.country||(vn?'Việt Nam':'');
 if(!city){
  if(geoNorm(country)==='viet nam')city=(vn&&vn[1])||(geoNorm(point.country)==='viet nam'?point.city:'')||'';
  else if(fc&&geoNorm(country)===geoNorm(geoCountryName(fc[0])))city=fc[1];
 }
 return {...p,city:city||'',country:country||''};
}
