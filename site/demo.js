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
