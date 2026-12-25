const SEED = [{"no":3,"topic":"돈","q":"혼자 산다면 한 달 식비, 60만 원 이상 쓰나요?","lo":"60만 원 미만","hi":"60만 원 이상","first":"제일 많이 나가는 게 장보기, 외식, 배달 중 뭐예요?","day":null},{"no":6,"topic":"돈","q":"매달 나가는 구독료, 5만 원 이상인가요?","lo":"5만 원 미만","hi":"5만 원 이상","first":"안 보는데 못 끊고 있는 구독, 하나씩 고백해요","day":null},{"no":12,"topic":"일","q":"일주일에 야근, 2번 이상 하나요?","lo":"1번 이하","hi":"2번 이상","first":"야근의 진짜 이유는 일인가요, 눈치인가요?","day":null},{"no":17,"topic":"연애·결혼","q":"마지막 연애, 3년 이상 지났나요?","lo":"3년 미만","hi":"3년 이상","first":"쉬는 중인가요, 그냥 그렇게 된 건가요?","day":null},{"no":29,"topic":"생활","q":"집 청소, 일주일에 2번 이상 하나요?","lo":"1번 이하","hi":"2번 이상","first":"손님 온다고 하면 몇 분 만에 치우세요?","day":null},{"no":1,"topic":"돈","q":"29살에 모은 돈, 5천만 원 이상이었나요?","lo":"5천만 원 미만","hi":"5천만 원 이상","first":"처음으로 천만 원 모았던 게 몇 살이었나요?","day":0},{"no":4,"topic":"돈","q":"배달 음식에 한 달 30만 원 이상 쓰나요?","lo":"30만 원 미만","hi":"30만 원 이상","first":"배달 앱 지워본 적 있는 분? 며칠 갔나요?","day":1},{"no":10,"topic":"일","q":"출퇴근 왕복, 2시간 이상 걸리나요?","lo":"2시간 미만","hi":"2시간 이상","first":"그 시간에 다들 뭐 하세요?","day":2},{"no":23,"topic":"생활","q":"편하게 연락하는 친구, 3명 이상인가요?","lo":"2명 이하","hi":"3명 이상","first":"한 달에 한 번은 연락하는 사람만 세어볼까요?","day":3},{"no":7,"topic":"돈","q":"친한 친구 결혼 축의금, 20만 원 이상 내나요?","lo":"20만 원 미만","hi":"20만 원 이상","first":"금액 정하는 나만의 기준이 있나요?","day":4},{"no":26,"topic":"생활","q":"하루에 커피, 2잔 이상 마시나요?","lo":"1잔 이하","hi":"2잔 이상","first":"몇 시 이후로는 안 마신다, 기준 있으세요?","day":5},{"no":18,"topic":"연애·결혼","q":"연인과 데이트, 일주일에 2번 이상 하나요?","lo":"1번 이하","hi":"2번 이상","first":"딱 좋은 횟수는 몇 번이라고 생각하세요?","day":6}];
// 체험판: 서버 대신 이 브라우저 안에만 저장. 다른 사람에게는 보이지 않음
{
const KEY = 'average-demo-1', now = () => Date.now(), mins = t => Math.max(0, Math.floor((now()-t)/60000));
const names = ['졸린 수달','느긋한 거북','커피든 다람쥐','산책하는 오리','이불속 햄스터','수줍은 펭귄'];
let d; try { d = JSON.parse(localStorage.getItem(KEY)); } catch {}
if(!d){
  d = {next:1000, q:SEED.map((s,i) => ({id:i+1, topic:s.topic, text:s.q, more:'', lo:s.lo, hi:s.hi, at:now(), name:'운영자', op:true, stat:s.no===1, mine:null,
    c:[{id:i+1, name:'운영자', op:true, text:s.first, at:now(), on:false, parent:null}]}))};
}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch {} };
const fail = m => { throw Object.assign(new Error(m), {code:400}); };
const need = id => d.q.find(q => q.id===id) || (() => { throw Object.assign(new Error('지워졌거나 없는 글이에요.'), {code:404}); })();
const last = q => Math.max(q.at, ...q.c.map(c => c.at));
const view = q => ({last:last(q)>q.at?mins(last(q)):null, id:q.id, topic:q.topic, q:q.text, more:q.more, opt:[q.lo,q.hi], min:mins(q.at), by:q.name, op:q.op, own:!q.op, stat:q.stat,
  total:q.mine===null?0:1, mine:q.mine, v:q.mine===null?null:[+(q.mine===0),+(q.mine===1)], talk:q.c.length});
const vc = (q,c) => ({id:c.id, n:c.name, op:c.op, own:!c.op, by:!c.op&&!q.op, p:c.op?null:q.mine, t:c.text, l:+c.on, on:c.on, m:mins(c.at), r:q.c.filter(r => r.parent===c.id).map(r => vc(q,r))});
const nick = q => q.op ? names[q.id % names.length] : q.name;
const text = (v,max) => { const t = String(v||'').trim(); if(!t) fail('내용을 적어주세요.'); if([...t].length>max) fail(max+'자까지 쓸 수 있어요.'); return t; };
const does = {
  vote({id,pick}){ need(id).mine = pick; },
  ask({text:t,topic,base,more}){
    const b = String(base||'').trim().replace(/\s*(이상|이하|미만|초과)$/,'');
    if(!/\d/.test(b)) fail('기준에는 숫자가 들어가야 해요. 예: 80만 원');
    const id = d.next++; d.q.unshift({id, topic, text:text(t,60), more:String(more||'').trim().slice(0,200), lo:b+' 미만', hi:b+' 이상', at:now(), name:names[id % names.length], op:false, stat:false, mine:null, c:[]});
    return {id};
  },
  comment({id,parent,text:t}){ const q = need(id), c = {id:d.next++, name:nick(q), op:false, text:text(t,200), at:now(), on:false, parent:parent||null}; q.c.push(c); return {id:c.id}; },
  like({id}){ for(const q of d.q) for(const c of q.c) if(c.id===id) c.on = !c.on; },
  report(){ fail('체험판에서는 신고가 접수되지 않아요.'); },
  remove({kind,id}){ if(kind==='q') d.q = d.q.filter(q => q.id!==id); else for(const q of d.q) q.c = q.c.filter(c => c.id!==id && c.parent!==id); },
};
window.DEMO = async (path, data) => {
  if(data){ const o = does[path](data) || {}; save(); return o; }
  if(path==='home') return {admin:false, list:[...d.q].sort((a,b) => last(b)-last(a)).map(q => { const b = q.c.find(c => !c.parent); return {...view(q), today:q.stat, best:b?{n:b.name,t:b.text}:null}; })};
  const q = need(+path.slice(2)); return {admin:false, q:{...view(q), c:q.c.filter(c => !c.parent).map(c => vc(q,c))}};
};
}
