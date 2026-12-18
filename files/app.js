const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let DATA=null;
function render(q=''){
 const box=document.getElementById('sections');let shown=0;
 box.innerHTML=DATA.sections.map(s=>{
  const files=s.files.filter(f=>f.name.toLowerCase().includes(q));
  if(!files.length)return'';
  shown+=files.length;
  return `<section class="partition"><div class="phead"><span class="num">${esc(s.id)}</span><div><h2>${esc(s.title.slice(3))}</h2><p>${esc(s.desc)}</p></div><span class="count">${s.count} ملف</span></div>`+
   files.map(f=>`<div class="file"><span class="ficon">▤</span><div class="grow"><h3>${esc(f.name)}</h3><p>${esc(f.type)} · آخر تعديل ${esc(f.modified)}</p></div><a class="open" href="${esc(f.url)}" target="_blank" rel="noopener">فتح</a></div>`).join('')+'</section>';
 }).join('');
 document.getElementById('empty').hidden=shown>0;
}
fetch('data.json',{cache:'no-store'}).then(r=>r.json()).then(d=>{DATA=d;document.getElementById('updated').textContent=d.updated;document.getElementById('reportBtn').href=d.report.url;render();});
document.getElementById('q').addEventListener('input',e=>render(e.target.value.trim().toLowerCase()));
if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js',{scope:'./',updateViaCache:'none'});
