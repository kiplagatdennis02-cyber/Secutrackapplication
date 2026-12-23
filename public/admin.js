const $=id=>document.getElementById(id);let page=1,me,rows=[];
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
function say(t){$('m').textContent=t;setTimeout(()=>$('m').textContent='',5000)}
async function api(action,d={}){const r=await fetch('/api/admin',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...d,action})}),j=await r.json().catch(()=>({error:'Server error'}));if(!r.ok){say(j.error);if(r.status===401&&action!=='login')screen('login');throw j}return j}
function screen(id){for(const s of ['login','pw','app'])$(s).hidden=s!==id}
async function start(){try{me=await api('me')}catch{return screen('login')}if(me.must)return screen('pw');$('who').textContent='Portal · '+me.username;$('n2').hidden=me.role!=='main';screen('app');load()}
const filters=()=>({search:$('search').value,from:$('from').value,to:$('to').value,sort:$('sort').value});
const table=(el,head,body)=>el.innerHTML='<tr>'+head.map(h=>'<th>'+h+'</th>').join('')+'</tr>'+(body.join('')||'<tr><td>No records</td></tr>');
const cells=a=>a.map(v=>'<td>'+esc(v)+'</td>').join('');
const HEAD=['Serial Number','First Name','Last Name','National ID Number','Phone Number','Date Submitted'];
const vals=(r,i)=>[i,r.first_name,r.last_name,r.national_id,r.phone_number,r.submitted];
async function load(){const j=await api('list',{...filters(),page});const last=Math.max(1,Math.ceil(j.n/10));if(page>last){page=last;return load()}rows=j.rows;
$('stats').innerHTML=[['📥 Total applications','total'],['📅 Today','today'],['🗓 This week','week'],['👤 Registered applicants','people']].map(([l,k])=>`<div class="card">${l}<strong>${j.stats[k]}</strong></div>`).join('');
table($('t'),[...HEAD,'Actions'],rows.map((r,i)=>'<tr>'+cells(vals(r,(page-1)*10+i+1))+`<td><button data-v="${i}">View</button><button class="red" data-d="${r.id}">Delete</button></td></tr>`));
$('pg').textContent=`Page ${page} of ${last} (${j.n})`;$('prev').disabled=page<=1;$('next').disabled=page>=last}
async function admins(){const j=await api('admins');table($('at'),['Username','Role','Status','Actions'],j.admins.map(a=>'<tr>'+cells([a.username,a.role,a.is_active?'Active':'Inactive'])+'<td>'+(a.username===me.username?'You':`<button data-a="toggle" data-id="${a.id}">${a.is_active?'Deactivate':'Activate'}</button><button class="alt" data-a="reset" data-id="${a.id}">Reset password</button><button class="red" data-a="remove" data-id="${a.id}">Delete</button>`)+'</td></tr>'));table($('lt'),['When','Action'],j.logs.map(l=>'<tr>'+cells([l.at,l.description])+'</tr>'))}
const data=f=>Object.fromEntries(new FormData(f));
$('login').onsubmit=async e=>{e.preventDefault();await api('login',data(e.target));e.target.reset();start()};
$('pw').onsubmit=async e=>{e.preventDefault();await api('password',data(e.target));e.target.reset();await start();say('Password changed')};
$('add').onsubmit=async e=>{e.preventDefault();await api('add',data(e.target));e.target.reset();admins()};
$('out').onclick=async()=>{await api('logout');location.reload()};
function tab(a){$('apps').hidden=a;$('admins').hidden=!a;$('n1').classList.toggle('on',!a);$('n2').classList.toggle('on',a);a?admins():load()}
$('n1').onclick=()=>tab(false);$('n2').onclick=()=>tab(true);$('n3').onclick=()=>screen('pw');
let wait;for(const id of ['search','from','to','sort'])$(id).oninput=()=>{clearTimeout(wait);wait=setTimeout(()=>{page=1;load()},300)};
$('refresh').onclick=()=>load();$('prev').onclick=()=>{page--;load()};$('next').onclick=()=>{page++;load()};
$('t').onclick=async e=>{const{v,d}=e.target.dataset;if(v){$('dlg').innerHTML='<h2>Application</h2>'+vals(rows[v],rows[v].id).map((x,i)=>`<p><b>${i?HEAD[i]:'Record ID'}:</b> ${esc(x)}</p>`).join('')+'<form method="dialog"><button>Close</button></form>';$('dlg').showModal()}if(d&&confirm('Delete this application permanently?')){await api('delete',{id:d});load()}};
$('at').onclick=async e=>{const{a,id}=e.target.dataset;if(!a)return;const d={id};if(a==='reset'){d.password=prompt('New temporary password (8+, letters and numbers)');if(!d.password)return}else if(!confirm(a==='remove'?'Delete this administrator?':'Change this account’s status?'))return;await api(a,d);admins()};
$('xl').onclick=async()=>{const{rows}=await api('export',filters());const ws=XLSX.utils.aoa_to_sheet([HEAD,...rows.map((r,i)=>vals(r,i+1))]);ws['!cols']=[14,18,18,20,18,20].map(wch=>({wch}));ws['!autofilter']={ref:ws['!ref']};const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,'Applications');XLSX.writeFile(wb,`Applications_${new Date().toLocaleDateString('en-CA',{timeZone:'Africa/Nairobi'})}.xlsx`)};
start();
