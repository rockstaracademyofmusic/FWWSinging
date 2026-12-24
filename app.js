/* ใช้ร่วมกันทุกการประกวด: หน้าเว็บบอกชื่อการประกวดผ่าน <body data-contest> */
// ลิงก์เว็บแอปของ Apps Script (ลงท้ายด้วย /exec)
const API_URL='https://script.google.com/macros/s/AKfycbzsrNqCM2UpThenFDrNPFO42V3j162NI8jJpL77MYEGzaUsSaZ-noQEhv0s9h8KqNvb/exec';
const CONTEST=document.body.dataset.contest;

const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
/* เรียก Apps Script */
async function call(fn,...args){
  let r;
  // ส่งเป็นข้อความธรรมดา เพื่อไม่ให้เบราว์เซอร์ส่ง preflight ซึ่ง Apps Script ไม่รองรับ
  try{r=await (await fetch(API_URL,{method:'POST',body:JSON.stringify({contest:CONTEST,fn,args})})).json()}
  catch(e){throw new Error('ติดต่อ Google Sheet ไม่ได้ ตรวจอินเทอร์เน็ตและลิงก์ API_URL')}
  if(r.error)throw new Error(r.error);
  return r.data;
}

let me=null,data=null,cur=null,drafts={},draft={},busy=false; // drafts เก็บคะแนนที่ยังไม่บันทึกแยกตามกรรมการ
const SKEY='contest-'+CONTEST;
const keep=()=>{try{sessionStorage.setItem(SKEY,JSON.stringify({j:me&&me.j,drafts}))}catch(e){}};
const total=v=>v.reduce((a,b)=>a+(b??0),0);
const val=no=>draft[no]||data.mine[no]||data.criteria.map(()=>null);

/* หน้าเดียว: กระดานอันดับ > รายชื่อกรรมการ > ช่องให้คะแนน */
let viewer='';
async function start(){
  $('bar').hidden=false;
  try{
    const r=await call('getLogin');
    $('title').textContent=r.title;viewer=r.judges[0];
    $('who').innerHTML=r.judges.map(j=>`<button type="button" aria-pressed="false" data-j="${esc(j)}">${esc(j)}</button>`).join('');
    $('load').hidden=true;$('login').hidden=$('board').hidden=false;
    $('binfo').textContent='กำลังโหลดคะแนน';refresh();
  }catch(e){$('load').textContent=e.message;return}
  let s=null;try{s=JSON.parse(sessionStorage.getItem(SKEY))}catch(e){}
  drafts=s&&s.drafts||{};
  const b=s&&s.j&&[...$('who').children].find(x=>x.dataset.j===s.j);if(b)openScore(b);
}
async function openScore(b){
  const all=$('who').querySelectorAll('button'),j=b.dataset.j;
  all.forEach(x=>x.disabled=true);b.textContent='กำลังเปิด';$('lerr').textContent='';
  try{
    const d=await call('login',j,'');
    data=d;me={j};draft=drafts[j]??={};
    cur=(data.people.find(p=>!data.mine[p.no])||data.people[0]).no;
    keep();document.body.classList.add('scoring');$('score').hidden=false;drawPeople();drawSheet();
    $(innerWidth<=800?'score':'board').scrollIntoView();
  }catch(x){$('lerr').textContent=x.message}
  all.forEach(x=>{x.disabled=false;x.setAttribute('aria-pressed',!!me&&x.dataset.j===me.j)});b.textContent=j;
}
function closeScore(){
  me=data=null;draft={};keep();$('score').hidden=true;document.body.classList.remove('scoring');
  $('who').querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',false));scrollTo(0,0);
}
$('who').onclick=e=>{const b=e.target.closest('button');if(!b||busy)return;me&&me.j===b.dataset.j?$('score').scrollIntoView():openScore(b)};

/* ให้คะแนน */
function drawPeople(){
  $('people').innerHTML=data.people.map(p=>{const m=data.mine[p.no];
    return `<button data-no="${p.no}" aria-current="${p.no===cur}"><b>${p.no}. ${esc(p.name)}</b><span>${draft[p.no]?'ยังไม่บันทึก':m?'บันทึกแล้ว '+total(m)+' คะแนน':'ยังไม่ให้คะแนน'}</span></button>`}).join('');
}
function drawSheet(msg=''){
  const p=data.people.find(x=>x.no===cur),v=val(cur),full=data.criteria.reduce((a,c)=>a+c.max,0);
  $('sheet').innerHTML=`<div class="sh"><p class="muted">${esc(me.j)} กำลังให้คะแนน</p><button class="btn" id="close">ปิด</button></div><h2>${esc(p.name)}</h2>${p.song?`<p>เพลง ${esc(p.song)}</p>`:''}
  <div>${data.criteria.map((c,i)=>`<div class="crit"><label for="n${i}">${i+1}. ${esc(c.name)}</label><span class="box"><button type="button" class="step" data-s="${i}" data-d="-0.5" aria-label="ลดคะแนน ${esc(c.name)}">▼</button><input id="n${i}" type="number" inputmode="decimal" min="0" max="${c.max}" step="0.5" data-i="${i}" value="${v[i]??''}" placeholder="–"><button type="button" class="step" data-s="${i}" data-d="0.5" aria-label="เพิ่มคะแนน ${esc(c.name)}">▲</button><span class="max">/ ${c.max}</span></span>
  <input type="range" min="0" max="${c.max}" step="0.5" data-i="${i}" value="${v[i]??0}" aria-label="เลื่อนให้คะแนน ${esc(c.name)}"></div>`).join('')}
  <div class="save"><span class="t"><span id="tot"></span> <small>/ ${full}</small></span><button class="btn" id="next">${document.body.dataset.next}</button><button class="btn main" id="save"></button><p id="msg" role="status"></p></div></div>`;
  $('next').hidden=data.people[data.people.length-1].no===cur;
  drawSave(msg);
}
function drawSave(msg='',bad=false){
  const v=val(cur),left=v.filter(x=>x===null).length;
  $('tot').textContent=total(v);
  $('save').textContent=busy?'กำลังบันทึก':left===0&&!total(v)?'ลบคะแนน':data.mine[cur]?'บันทึกการแก้ไข':'บันทึกคะแนน';
  $('save').disabled=busy||!draft[cur]||left>0;
  $('msg').className=bad?'err':'muted';
  $('msg').textContent=msg||(draft[cur]?(left?`เหลืออีก ${left} ข้อจึงจะบันทึกได้`:'กรอกครบแล้ว อย่าลืมกดบันทึก'):data.mine[cur]?'บันทึกแล้ว':'');
}
$('people').onclick=e=>{const b=e.target.closest('[data-no]');if(b&&!busy){cur=+b.dataset.no;drawPeople();drawSheet()}};
$('sheet').oninput=e=>{
  const i=e.target.dataset.i;if(i===undefined||busy)return;
  const v=[...val(cur)];v[i]=e.target.value===''?null:Math.min(data.criteria[i].max,Math.max(0,Math.round(+e.target.value*2)/2));
  draft[cur]=v;keep();
  $('sheet').querySelectorAll(`input[data-i="${i}"]`).forEach(x=>{if(x!==e.target)x.value=v[i]??(x.type==='range'?0:'')});
  drawPeople();drawSave();
};
$('sheet').onchange=e=>{const i=e.target.dataset.i;if(i!==undefined&&e.target.type==='number')e.target.value=val(cur)[i]??''};
$('sheet').onclick=async e=>{
  if(busy)return;
  const st=e.target.closest('[data-s]');
  if(st){const n=$('n'+st.dataset.s);n.value=Math.min(+n.max,Math.max(0,+n.value+ +st.dataset.d));n.dispatchEvent(new Event('input',{bubbles:true}));return}
  if(e.target.id==='next'){cur=data.people[data.people.findIndex(p=>p.no===cur)+1].no;drawPeople();drawSheet();if($('score').getBoundingClientRect().top<0)$('score').scrollIntoView()}
  if(e.target.id==='close')return closeScore();
  if(e.target.id!=='save')return;
  const no=cur,inputs=$('sheet').querySelectorAll('input');
  busy=true;inputs.forEach(x=>x.disabled=true);drawSave('กำลังส่งคะแนน');
  let err='',done='บันทึกแล้ว';
  try{const r=await call('saveScore',me.j,'',no,draft[no]);if(total(r.values))data.mine[no]=r.values;else{delete data.mine[no];done='ลบคะแนนแล้ว'}
    delete draft[no];keep()}
  catch(x){err='บันทึกไม่สำเร็จ: '+x.message+' คะแนนที่กรอกยังอยู่ กดบันทึกได้อีกครั้ง'}
  busy=false;inputs.forEach(x=>x.disabled=false);drawPeople();if(done==='ลบคะแนนแล้ว')drawSheet(done);else drawSave(err||done,!!err);if(!err)refresh();
};

/* กระดานอันดับ: ดึงข้อมูลใหม่ทุก 4 วินาที */
let boardOn=0,prev={},moves={},sig='';
function drawBoard(b){
  const s=JSON.stringify(b);if(s===sig)return;
  const first=!sig;sig=s;
  const ol=$('rows'),old={};[...ol.children].forEach(li=>old[li.dataset.no]=li.getBoundingClientRect().top);
  moves={};
  b.rows.forEach(r=>{const p=prev[r.no];if(!first&&p&&r.rank&&p!==r.rank)moves[r.no]=p-r.rank;prev[r.no]=r.rank});
  $('bstate').textContent=b.final?'ผลสุดท้าย':'คะแนนระหว่างแข่ง';
  ol.innerHTML=b.rows.map(r=>{const m=moves[r.no];return `<li data-no="${r.no}" class="${r.rank===1?'first':r.rank?'':'none'}">
    <span class="rk">${r.rank??'–'}</span><span class="mv ${m>0?'up':'down'}">${m?`${m>0?'▲':'▼'} ${Math.abs(m)}`:''}</span>
    <span class="n">${esc(r.name)}<small>${r.song?'เพลง '+esc(r.song)+' · ':''}กรรมการให้คะแนนแล้ว ${r.done}/${b.judges}${r.tie?' · คะแนนเท่ากัน ดูเกณฑ์ข้อ 1–3':''}</small></span>
    <span class="sc">${r.avg===null?'–':r.avg.toFixed(2)}</span></li>`}).join('');
  if(!matchMedia('(prefers-reduced-motion:reduce)').matches)[...ol.children].forEach(li=>{
    const d=(old[li.dataset.no]??NaN)-li.getBoundingClientRect().top;
    if(d)li.animate([{transform:`translateY(${d}px)`},{transform:'none'}],{duration:900,easing:'cubic-bezier(.3,0,.2,1)'})});
}
async function poll(id){
  if(boardOn!==id)return;
  try{const b=await call('getBoard',me?me.j:viewer,'');if(boardOn!==id)return;drawBoard(b);$('binfo').textContent='อัปเดตล่าสุด '+new Date().toLocaleTimeString('th-TH')}
  catch(e){if(boardOn!==id)return;$('binfo').textContent='เชื่อมต่อไม่ได้ กำลังลองใหม่ ('+e.message+')'}
  setTimeout(()=>poll(id),4000);
}
const refresh=()=>poll(boardOn=Date.now()+Math.random());

start();
