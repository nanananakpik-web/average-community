'use strict';
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => '&#'+c.charCodeAt(0)+';');
async function call(path, data){
  const r = await fetch('/api/admin/'+path, data && {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(data)});
  const o = await r.json(); if(!r.ok) throw Object.assign(new Error(o.error), {code:r.status}); return o;
}
const day = t => new Date(t).toLocaleString('ko-KR', {month:'long', day:'numeric', hour:'2-digit', minute:'2-digit', timeZone:'Asia/Seoul'});
let today;
const item = x => `<li><div>${x.title?`<p class="soft">${esc(x.title)}</p>`:''}<p><a href="/q/${x.qid}">${esc(x.text)}</a></p>${x.more?`<p class="story">${esc(x.more)}</p>`:''}
  <p class="soft">${x.k==='q'?'질문':'댓글'}${x.op?', 운영자':''}, ${day(x.at)}${x.reports?`, 신고 ${x.reports}건`:''}${x.hidden?', 가려짐':''}${x.k==='q'&&x.id===today?', 오늘의 질문':''}</p></div>
  ${x.k==='q'&&!x.hidden&&x.id!==today?`<button data-do="pin,${x.id}">오늘의 질문으로</button>`:''}
  ${x.hidden?`<button data-do="show,${x.k},${x.id}">되살리기</button>`:`${x.reports&&!x.checked?`<button data-do="show,${x.k},${x.id}">문제없음</button>`:''}<button data-do="hide,${x.k},${x.id}">가리기</button>`}</li>`;
const part = (t, a, none) => `<h2>${t}</h2>${a.length?`<ul>${a.map(item).join('')}</ul>`:`<p class="soft">${none}</p>`}`;
async function load(){
  try {
    const o = await call('list'); today = o.today; $('out').hidden = false;
    $('app').innerHTML = `<h1>운영자 화면</h1><p class="soft">로그인한 동안 사이트에 쓰는 글과 댓글은 "운영자"로 올라갑니다.</p>`
      + part('확인할 글', o.check, '신고되거나 가려진 글이 없어요.') + part('질문', o.q, '없어요.') + part('최근 댓글', o.c, '없어요.')
      + `<h2>앞으로 나올 오늘의 질문</h2><ul>${o.next.map(x=>`<li><div><p>${esc(x.text)}</p><p class="soft">${day(x.at)}</p></div></li>`).join('')}</ul>`;
  } catch(e) {
    $('out').hidden = true;
    $('app').innerHTML = e.code===401 ? `<h1>운영자 화면</h1><p class="soft">data 폴더의 admin-key.txt에 있는 열쇠를 넣어주세요.</p><form class="key" id="key"><input type="password" id="k" aria-label="운영자 열쇠" autocomplete="current-password" required><button class="fill">들어가기</button></form>` : `<p>${esc(e.message)}</p>`;
  }
}
const say = t => { $('toast').textContent = t; setTimeout(() => $('toast').textContent = '', 3500); };
document.addEventListener('submit', async e => { e.preventDefault(); try { await call('login', {key:$('k').value.trim()}); load(); } catch(x) { say(x.message); } });
document.addEventListener('click', async e => {
  const d = e.target.closest('[data-do]')?.dataset.do.split(',');
  try {
    if(e.target.id==='out'){ await call('logout', {}); return load(); }
    if(!d) return;
    if(d[0]==='pin') await call('pin', {id:+d[1]}); else await call('hide', {kind:d[1], id:+d[2], on:d[0]==='hide'});
    load();
  } catch(x) { say(x.message); }
});
load();
