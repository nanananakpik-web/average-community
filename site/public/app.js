'use strict';
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => '&#'+c.charCodeAt(0)+';');
const R = window.DEMO ? '#' : '';   // 체험판은 주소를 #/q/1 모양으로 씀
const TOPICS = ['돈','일','연애·결혼','생활'];

let list = [], cur = null, admin = false, view = null, topic = '전체', feedSort = '방금 댓글 달린 순', sort = '공감순', replyTo = null, fresh = null, missing = '';

async function call(path, data){
  if(window.DEMO) return window.DEMO(path, data);
  let r, o;
  try {
    r = await fetch('/api/'+path, data && {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(data)});
    o = await r.json();
  } catch { throw new Error('연결이 끊겼어요. 잠시 뒤에 다시 해주세요.'); }
  if(!r.ok) throw Object.assign(new Error(o.error), {code:r.status});
  return o;
}
let timer;
function toast(t){ clearTimeout(timer); $('toast').textContent = t; timer = setTimeout(() => $('toast').textContent = '', 3500); }
function sure(title, text, yes, act){
  $('sureTitle').textContent = title; $('sureText').textContent = text; $('sureYes').textContent = yes;
  $('sureYes').onclick = () => { $('sure').close(); act(); };
  $('sure').showModal();
}

const ago = m => m < 1 ? '방금' : m < 60 ? m+'분 전' : m < 1440 ? Math.floor(m/60)+'시간 전' : Math.floor(m/1440)+'일 전';
// 질문 속 마지막 숫자(5천만 원)가 두 줄로 갈라지지 않게 묶음
function title(q){
  const n = q.q.match(/\d[\d,.]*\s?[천백만억]*\s?(?:원|명|번|시간|개월|개|년|살|잔|권|일|kg|cm|%)?/g)?.at(-1).trim();
  if(!n) return esc(q.q);
  const i = q.q.lastIndexOf(n);
  return esc(q.q.slice(0,i))+'<nobr>'+esc(n)+'</nobr>'+esc(q.q.slice(i+n.length));
}
// 두 갈래 투표: 동그라미 크기가 답한 비율. 답하기 전에는 결과가 없음
function line(q){
  const sum = q.v && q.v[0]+q.v[1], hi = sum && Math.round(q.v[1]/sum*100), p = sum && [100-hi, hi];
  return `<div class="line" role="group" aria-label="투표">${q.opt.map((o,i)=>{ const s = p ? Math.round(16+Math.sqrt(p[i])*4.8) : 30;
    return `<button type="button" id="v${q.id}-${i}" class="${i===q.mine?'me':''}" data-vote="${q.id},${i}" aria-pressed="${i===q.mine}"><i style="width:${s}px;height:${s}px"></i><span>${esc(o)}${p?`<b>${p[i]}%</b>`:''}</span></button>`; }).join('')}</div>`;
}
const voted = q => q.v ? `${q.total}명이 답했어요. 다른 쪽을 누르면 바꿀 수 있어요.` : q.total ? `${q.total}명이 답했어요. 답하면 몇 %인지 보여요.` : '아직 아무도 답하지 않았어요. 첫 번째로 답해보세요.';

// 동물 얼굴: 별명에 맞춰 귀 모양과 색을 고름
const EARS = {
  bear:'<circle cx="12" cy="14" r="8"/><circle cx="38" cy="14" r="8"/>',
  small:'<circle cx="8" cy="22" r="5"/><circle cx="42" cy="22" r="5"/>',
  fox:'<path d="M6 25 9 3 25 14Z"/><path d="M44 25 41 3 25 14Z"/>',
  rabbit:'<ellipse cx="17" cy="12" rx="5.5" ry="12"/><ellipse cx="33" cy="12" rx="5.5" ry="12"/>',
  none:''
};
const PETS = {곰:['bear','#b98a63'],토끼:['rabbit','#f7c6d4'],여우:['fox','#ff9a52'],두더지:['small','#8d8a99'],너구리:['bear','#a5a29b'],다람쥐:['fox','#d99a5b'],부엉이:['fox','#c4a484'],햄스터:['bear','#ffd9a8'],수달:['small','#c49a76'],고슴도치:['small','#b7a08c'],고래:['none','#8fc0ea'],거북:['none','#9ccb8f'],오리:['none','#ffd75e'],펭귄:['none','#7f93ad'],운영자:['small','#ffd9a8']};
function face(name, size = 44){
  const [e,c] = PETS[name.split(' ').at(-1).replace(/\d+$/,'')] || ['small','#c49a76'];
  return `<svg width="${size}" height="${size}" viewBox="0 0 50 50" aria-hidden="true"><g fill="${c}">${EARS[e]}<ellipse cx="25" cy="30" rx="20" ry="18"/></g><ellipse cx="25" cy="36" rx="9" ry="7" fill="#fff" opacity=".85"/><g fill="#26211e"><circle cx="16.5" cy="28" r="2.4"/><circle cx="33.5" cy="28" r="2.4"/><ellipse cx="25" cy="33" rx="3" ry="2.1"/></g><path d="M21 37.5q2 2.5 4 0q2 2.5 4 0" fill="none" stroke="#26211e" stroke-width="1.5" stroke-linecap="round"/></svg>`;
}

const tabs = (items, now, key, label) => `<div class="tabs" role="group" aria-label="${label}">${items.map((x,i)=>`<button type="button" id="${key}${i}" data-${key}="${x}" aria-pressed="${x===now}">${x}</button>`).join('')}</div>`;
function home(){
  const t = list.find(q => q.today), feed = list.filter(q => !q.today && (topic==='전체' || q.topic===topic));
  if(feedSort==='새로 올라온 순') feed.sort((a,b) => a.min-b.min || b.id-a.id);   // 서버는 방금 댓글 달린 순으로 보냄
  return (t ? `<section class="hero" aria-label="오늘의 질문"><div class="w">
      <p class="soft">오늘의 질문</p>
      <h1><a href="${R}/q/${t.id}">${title(t)}</a></h1>
      ${line(t)}
      <p class="soft">${voted(t)}</p>
      <div class="talkin">${t.best ? face(t.best.n)+`<p>${esc(t.best.n)}: ${esc(t.best.t)}<br>` : '<p>'}<a href="${R}/q/${t.id}">${t.talk ? `댓글 ${t.talk}개 함께 보기` : '첫 댓글 남기기'}</a></p></div>
    </div></section>` : '') + `<section class="w" aria-label="지금 올라온 이야기">
      <div class="feedtop"><h2>지금 올라온 이야기</h2>${tabs(['방금 댓글 달린 순','새로 올라온 순'], feedSort, 'feed', '순서')}</div>
      <div class="topics">${tabs(['전체',...TOPICS], topic, 'topic', '주제')}</div>
      ${feed.map(q => `<article>${face(q.by)}<div>
        <p class="who"><b>${esc(q.by)}</b>${q.own?' (나)':''} ${ago(q.min)}</p>
        <h3><a href="${R}/q/${q.id}">${title(q)}</a></h3>
        ${q.more?`<p class="last peek">${esc(q.more)}</p>`:q.best?`<p class="last">${esc(q.best.n)}: ${esc(q.best.t)}</p>`:''}
        <p class="soft" style="margin-top:8px">${q.total}명이 답함, 댓글 ${q.talk}개${q.last===null?'':`, ${q.last<1?'방금':ago(q.last).replace(' 전',' 전에')} 댓글이 달렸어요`}</p>
      </div></article>`).join('') || '<p class="empty">이 주제에는 아직 질문이 없어요. 먼저 물어보세요.</p>'}
    </section>`;
}
const STAT = `<details id="stat"><summary>실제 통계로 보면 5천만 원은 중간보다 조금 많고, 평균보다 적어요</summary>
  <div class="stat"><p><span class="soft">딱 중간인 가구</span><b>4,600만 원</b></p><p><span class="soft">이 질문</span><b>5,000만 원</b></p><p><span class="soft">평균</span><b>8,417만 원</b></p></div>
  <p class="soft">가구주가 29세 이하인 가구의 순자산 기준이라, 개인이 모은 돈과는 차이가 있을 수 있어요. 출처: 2026년 가계금융복지조사, <a href="https://weekly.khan.co.kr/article/202612032048001" target="_blank" rel="noopener">주간경향 분석</a></p></details>`;

const own = (kind, x) => x.own ? `<button type="button" data-del="${kind},${x.id}">지우기</button>` : x.op ? '' : `<button type="button" data-rep="${kind},${x.id}">신고</button>`;
const row = (c, q, parent, reply) => c.off ? `<div class="c${reply?' r':''}"><p class="off">${c.off}</p></div>`
  : `<div class="c${reply?' r':''}" id="c${c.id}">${face(c.n, reply?34:44)}<div>
  <p class="who"><b>${esc(c.n)}</b>${c.own?' (나)':c.by?' (글쓴이)':''}${c.p===null?'':', '+esc(q.opt[c.p])}, ${ago(c.m)}</p>
  <p class="txt">${esc(c.t)}</p>
  <div class="acts"><button type="button" id="l${c.id}" data-like="${c.id}" aria-pressed="${c.on}">공감 ${c.l}</button><button type="button" id="r${c.id}" data-reply="${parent}">답글</button>${own('c',c)}</div></div></div>`;

function thread(q){
  const cs = [...q.c].sort((a,b) => sort==='최신순' ? b.id-a.id : (b.id===fresh)-(a.id===fresh) || b.l-a.l || b.id-a.id);
  const to = q.c.find(c => c.id===replyTo);
  return `<div class="w thread">
    <a class="back" href="${R}/">‹ 이야기 목록</a>
    <h1>${title(q)}</h1>
    ${q.more ? `<p class="story">${esc(q.more)}</p>` : ''}
    ${line(q)}
    <p class="soft tell">${voted(q)}</p>
    <p class="soft">${esc(q.by)}${q.own?' (나)':''}, ${ago(q.min)}</p>
    <div class="acts qacts">${own('q',q)}</div>
    ${q.stat && q.mine!==null ? STAT : ''}
    <section class="talk" aria-label="대화">
      <div class="th"><h2>대화 ${q.talk}</h2>${tabs(['공감순','최신순'], sort, 'sort', '정렬')}</div>
      ${cs.length ? `<ul>${cs.map(c=>`<li>${row(c,q,c.id)}${c.r.map(r=>row(r,q,c.id,true)).join('')}</li>`).join('')}</ul>` : `<p class="empty">아직 조용해요. 첫 한마디를 남겨보세요.</p>`}
    </section></div>
    <form class="say" id="sayForm"><div class="w">
      ${to?`<p class="to">${esc(to.n||'지운 댓글')}에게 답글 쓰는 중<button type="button" data-unreply="1">취소</button></p>`:''}
      <div class="row"><input id="say" maxlength="200" autocomplete="off" aria-label="${to?'답글':'댓글'}" placeholder="${admin?'운영자 이름으로 올라가요':'편하게 한마디 해주세요'}"><button class="fill">남기기</button></div></div></form>`;
}
function render(focus){
  const text = $('say')?.value, open = $('stat')?.open, at = focus || document.activeElement?.id;
  $('app').innerHTML = missing ? `<div class="w thread"><a class="back" href="${R}/">‹ 이야기 목록</a><p class="empty">${esc(missing)}</p></div>` : view ? cur ? thread(cur) : '' : home();
  document.body.classList.toggle('in-thread', !!view);
  document.title = cur ? cur.q+' | 평균일까' : '평균일까';
  if(text && $('say')) $('say').value = text;
  if(open && $('stat')) $('stat').open = true;
  if(at && $(at)) $(at).focus({preventScroll:true});
}
async function load(focus){
  const at = view;
  try {
    const o = await call(at ? 'q/'+at : 'home');
    if(at !== view) return;
    admin = o.admin; missing = '';
    if(at) cur = o.q; else { cur = null; list = o.list; }
  } catch(e) {
    if(at !== view) return;
    if(e.code === 404 || !(at ? cur : list.length)) missing = e.message; else return toast(e.message);
  }
  render(focus);
}
const fromUrl = () => +((R ? location.hash.slice(1) : location.pathname).match(/^\/q\/(\d+)$/)?.[1] || 0) || null;
async function go(path, push = true){
  if(push) history.pushState(null, '', path);
  view = fromUrl(); cur = null; replyTo = fresh = null; missing = '';
  if($('say')) $('say').value = '';
  await load(); scrollTo(0,0);
}
addEventListener('popstate', () => go('', false));

let busy = false;
async function act(fn){
  if(busy) return; busy = true;
  try { await fn(); } catch(e) { toast(e.message); } finally { busy = false; }
}
document.addEventListener('click', e => {
  const a = e.target.closest(`a[href^="${R}/"]`);
  if(a && !(e.ctrlKey||e.metaKey||e.shiftKey)){ e.preventDefault(); return go(a.getAttribute('href')); }
  const el = e.target.closest('button'); if(!el) return;
  const d = el.dataset;
  if('close' in d) return el.closest('dialog').close();
  if(d.topic){ topic = d.topic; return render(); }
  if(d.feed){ feedSort = d.feed; return render(); }
  if(d.sort){ sort = d.sort; return render(); }
  if(d.reply || d.unreply){ replyTo = +d.reply || null; return render('say'); }
  if(d.vote) return act(async () => { const [id,pick] = d.vote.split(',').map(Number); await call('vote',{id,pick}); await load(); });
  if(d.like) return act(async () => { await call('like',{id:+d.like}); await load(); });
  if(d.rep){ const [kind,id] = d.rep.split(',');
    return sure('이 글을 신고할까요?', '욕설, 비하, 광고, 개인정보가 있으면 신고해주세요. 운영자가 확인합니다.', '신고하기', () => act(async () => { await call('report',{kind,id:+id}); toast('신고했어요. 확인할게요.'); await load(); })); }
  if(d.del){ const [kind,id] = d.del.split(',');
    return sure(kind==='q'?'질문을 지울까요?':'댓글을 지울까요?', kind==='q'?'투표와 댓글도 모두 사라지고 되돌릴 수 없어요.':'지우면 되돌릴 수 없어요.', '지우기', () => act(async () => { await call('remove',{kind,id:+id}); toast('지웠어요.'); if(kind==='q') await go(R+'/'); else { if(replyTo===+id) replyTo = null; await load(); } })); }
});
document.addEventListener('submit', e => {
  e.preventDefault();
  if(e.target.id === 'askForm') return act(async () => {
    $('askErr').textContent = '';
    try {
      const {id} = await call('ask', {text:$('askText').value, topic:new FormData(e.target).get('topic'), base:$('askBase').value, more:$('askMore').value});
      e.target.reset(); typed = false; preview(); $('ask').close(); topic = '전체'; await go(R+'/q/'+id);
    } catch(x) { $('askErr').textContent = x.message; }
  });
  const text = $('say').value.trim();
  if(!text) return $('say').focus();
  act(async () => {
    const {id} = await call('comment', {id:view, parent:replyTo, text});
    fresh = id; replyTo = null; $('say').value = '';
    await load(); $('c'+id)?.scrollIntoView({block:'center'});
  });
});
$('askTopics').insertAdjacentHTML('beforeend', TOPICS.map((t,i)=>`<label class="pick"><input type="radio" name="topic" value="${t}"${i?'':' checked'}><span>${t}</span></label>`).join(''));
// 질문에서 기준 숫자를 찾아 미리 채움. 나이나 연차보다 금액, 횟수를 먼저 고름
let typed = false;
function guess(t){
  const n = [...t.matchAll(/\d[\d,.]*\s?[천백만억]*\s?(?:개월|시간|분|원|명|번|개|년|살|세|잔|권|일|통|kg|cm|평|%)?(\s?차)?/g)].map(m => m[0].trim());
  return n.filter(x => !/(살|세|차)$/.test(x)).at(-1) || n.at(-1) || '';
}
function preview(){
  if(!typed) $('askBase').value = guess($('askText').value);
  const b = $('askBase').value.trim().replace(/\s*(이상|이하|미만|초과)$/,'');
  $('askSee').textContent = /\d/.test(b) ? `투표는 "${b} 미만"과 "${b} 이상"으로 나뉘어요.` : '숫자를 기준으로 투표가 둘로 나뉘어요.';
}
$('askText').addEventListener('input', preview);
$('askBase').addEventListener('input', () => { typed = $('askBase').value !== ''; const v = $('askBase').value; preview(); $('askBase').value = v; });
$('askOpen').addEventListener('click', () => { $('askErr').textContent = ''; $('ask').showModal(); });
// 새 댓글이 보이도록 1분마다 새로 읽음. 글을 쓰는 중에는 건드리지 않음
const idle = () => !document.hidden && !busy && !document.querySelector('dialog[open]') && document.activeElement?.id !== 'say';
setInterval(() => idle() && load(), 60000);
document.addEventListener('visibilitychange', () => idle() && load());
view = fromUrl();
load();
