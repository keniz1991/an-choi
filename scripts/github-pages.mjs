import fs from 'node:fs';
// Generate a static frontend that uses the same online collection; no data
// or family access key is included in public GitHub Pages files.
const origin='https://an-choi-linh.shadyskunk2.chatgpt.site';
const source=fs.readFileSync('worker/page.html','utf8');
const html=source.replace('href="/manifest.webmanifest?v=6"','href="./manifest.webmanifest?v=6"')
 .replaceAll('="/icons/','="./icons/')
 .replace('fetch(path,{...options,headers:h,cache:',"fetch("+JSON.stringify(origin)+"+path,{...options,headers:h,credentials:'omit',cache:")
 .replace('Hãy mở đường dẫn Ăn Chơi dùng chung được gửi riêng.', 'Hãy mở đường dẫn Ăn Chơi dùng chung được gửi riêng.');
if(!html.includes(origin+'"+path')||html===source)throw Error('Unable to configure Pages API origin');
fs.mkdirSync('docs',{recursive:true});
fs.writeFileSync('docs/index.html',html);
fs.writeFileSync('docs/manifest.webmanifest',JSON.stringify({name:'Ăn Chơi',short_name:'Ăn Chơi',start_url:'./',scope:'./',display:'standalone',theme_color:'#FFFAF9',background_color:'#FFFAF9',icons:[{src:'./icons/folded-map-192.png',sizes:'192x192',type:'image/png',purpose:'any'},{src:'./icons/folded-map-512.png',sizes:'512x512',type:'image/png',purpose:'any'}]},null,2));
fs.writeFileSync('docs/.nojekyll','');

fs.cpSync('assets/icons','docs/icons',{recursive:true});

fs.copyFileSync('assets/icons/folded-map-180.png','docs/apple-touch-icon.png');
