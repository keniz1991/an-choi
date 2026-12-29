import fs from 'node:fs';
const html=fs.readFileSync('worker/page.html','utf8').replace(/\/\/ The fragment[\s\S]*?function norm/, `const storageKey='anchoi-v1';
const sharedMode=false;
const familyKey='';
async function load(){try{let d=JSON.parse(localStorage.getItem(storageKey)||'{"places":[],"folders":[],"revision":0}');Object.assign(state,d,{loaded:true});sync('Lưu trên thiết bị',true)}catch{sync('Không đọc được dữ liệu trên trình duyệt.',false)}render()}
async function commit(places,folders){try{let d={places,folders,revision:state.revision+1};if(JSON.parse(localStorage.getItem(storageKey)||'{"revision":0}').revision!==state.revision)throw Error('Tải lại trước khi lưu.');localStorage.setItem(storageKey,JSON.stringify(d));Object.assign(state,d);render();return true}catch(e){toast('Chưa lưu được. '+e.message);return false}}
function norm`).replace('Hai thiết bị dùng cùng một kho dữ liệu trực tuyến, tự cập nhật khi app đang mở.', 'Bản này lưu riêng trong trình duyệt hiện tại. Xóa dữ liệu trình duyệt sẽ mất các địa điểm.').replace('☁ Sao lưu dữ liệu','Sao lưu dữ liệu').replace(/l=\(await api\('\/api\/resolve'.*?f.elements.link.value=l/, "throw Error('Hãy mở liên kết rút gọn rồi dán URL Google Maps đầy đủ.')").replace('startSharedRefresh();','').replace('<link rel="manifest" href="/manifest.webmanifest?v=7">','').replaceAll('="/icons/','="./assets/icons/');
fs.writeFileSync('index.html',html);
