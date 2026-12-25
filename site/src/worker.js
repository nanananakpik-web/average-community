// 평균일까 서버 (Cloudflare Workers + D1)
import indexHtml from './index.html';
import adminHtml from './admin.html';
import seed from './seed.json';

const TOPICS = ['돈', '일', '연애·결혼', '생활'];
const MIN = 60e3, HOUR = 60 * MIN, DAY = 24 * HOUR;
class Bad extends Error { constructor(msg, code = 400) { super(msg); this.code = code; } }
const wait = '조금 천천히 해주세요. 잠시 뒤에 다시 할 수 있어요.';

const midnight = t => Math.floor((t + 9 * HOUR) / DAY) * DAY - 9 * HOUR;   // 한국 시간 자정
const mins = t => Math.max(0, Math.floor((Date.now() - t) / MIN));
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const random = n => hex(crypto.getRandomValues(new Uint8Array(n)));
const dice = n => crypto.getRandomValues(new Uint32Array(1))[0] % n;
async function hmac(key, text) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(text)));
}
// 길이와 내용이 시간 차이로 새지 않게 비교
async function same(env, a, b) {
  const [x, y] = await Promise.all([hmac(env.ADMIN_KEY, 'cmp' + a), hmac(env.ADMIN_KEY, 'cmp' + b)]);
  let d = 0; for (let i = 0; i < x.length; i++) d |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return d === 0;
}

const st = (env, s, ...a) => env.DB.prepare(s).bind(...a);
const get = (env, s, ...a) => st(env, s, ...a).first();
const all = async (env, s, ...a) => (await st(env, s, ...a).all()).results;
const run = async (env, s, ...a) => (await st(env, s, ...a).run()).meta;

// 처음 열릴 때 운영자 질문 30개를 넣음. 6개는 바로 보이고 나머지는 하루에 하나씩 공개
async function plant(env) {
  const now = Date.now(), start = midnight(now), a = [st(env, "INSERT INTO meta VALUES('seeded','1')")];
  seed.forEach((s, i) => {
    const at = s.day ? start + s.day * DAY : now;
    a.push(st(env, "INSERT INTO q(id,op,name,topic,text,lo,hi,at,day,stat) VALUES(?,1,'운영자',?,?,?,?,?,?,?)", i + 1, s.topic, s.q, s.lo, s.hi, at, s.day, s.no === 1 ? 1 : 0),
      st(env, "INSERT INTO c(qid,op,name,text,at) VALUES(?,1,'운영자',?,?)", i + 1, s.first, at));
  });
  // 한 덩어리로 넣음. 동시에 두 번 불려도 seeded가 겹쳐 하나만 성공
  try { await env.DB.batch(a); return true; } catch (e) { if (await get(env, "SELECT 1 x FROM meta WHERE k='seeded'")) return false; throw e; }
}

// 도배 방지: 접속 주소는 날마다 바뀌는 암호값으로만 세고 하루 뒤 지움 (scheduled)
async function limit(env, u, what, max, span, msg = wait) {
  const now = Date.now(), k = (await hmac(env.ADMIN_KEY, `${midnight(now)}|${what}|${u.ip}`)).slice(0, 32);
  if ((await get(env, 'SELECT COUNT(*) n FROM hit WHERE k=? AND at>?', k, now - span)).n >= max) throw new Bad(msg, 429);
  await run(env, 'INSERT INTO hit VALUES(?,?)', k, now);
}

const ADJ = ['졸린', '느긋한', '부지런한', '조용한', '배고픈', '수줍은', '산책하는', '월세사는', '커피든', '새벽', '이불속', '짐싸는', '혼자노는', '지하철', '씩씩한', '생각많은', '퇴근한', '노래하는', '엉뚱한', '다정한'];
const PET = ['곰', '토끼', '여우', '두더지', '너구리', '다람쥐', '부엉이', '햄스터', '수달', '고슴도치', '고래', '거북', '오리', '펭귄'];
const newName = i => `${ADJ[dice(ADJ.length)]} ${PET[dice(PET.length)]}${i > 5 ? 2 + dice(9998) : ''}`;
// 별명은 글마다 새로 붙음: 다른 글에 쓴 내용끼리 이어지지 않게
async function nick(env, qid, uid) {
  for (let i = 0; i < 30; i++) {
    const old = await get(env, 'SELECT name FROM nick WHERE qid=? AND uid=?', qid, uid);
    if (old) return old.name;
    await run(env, 'INSERT OR IGNORE INTO nick VALUES(?,?,?)', qid, uid, newName(i));
  }
  throw new Error('nick');
}

function clean(v, max, lines) {
  const t = typeof v === 'string' ? v.normalize('NFC').replace(/\r\n?/g, '\n').replace(lines ? /[^\P{Cc}\n]|[\p{Zl}\p{Zp}\u200b\u202a-\u202e\u2066-\u2069\ufeff]/gu : /[\p{Cc}\p{Zl}\p{Zp}\u200b\u202a-\u202e\u2066-\u2069\ufeff]/gu, ' ')
    .replace(lines ? /[^\S\n]+/g : /\s+/g, ' ').replace(/\n\s*\n\s*/g, '\n\n').trim() : '';
  if (!t) throw new Bad('내용을 적어주세요.');
  if ([...t].length > max) throw new Bad(`${max}자까지 쓸 수 있어요.`);
  if (/https?:|www\.|[a-z0-9-]\.(com|net|org|kr|io|me|co|shop|xyz|link|site)(?![a-z])/i.test(t)) throw new Bad('광고를 막으려고 링크는 올릴 수 없게 했어요.');
  if (/01[016789][-.\s]?\d{3,4}[-.\s]?\d{4}(?!\d)|\d{6}-[1-8]\d{6}/.test(t)) throw new Bad('전화번호나 주민번호는 올릴 수 없어요.');
  return t;
}
const num = v => { if (!Number.isSafeInteger(v) || v < 1) throw new Bad('잘못된 요청이에요.'); return v; };
const kindOf = k => { if (k !== 'q' && k !== 'c') throw new Bad('잘못된 요청이에요.'); return k; };
async function openQ(env, id) {
  const q = await get(env, 'SELECT * FROM q WHERE id=? AND hidden=0 AND at<=?', num(id), Date.now());
  if (!q) throw new Bad('지워졌거나 없는 글이에요.', 404);
  return q;
}
async function openC(env, id) {
  const c = await get(env, 'SELECT * FROM c WHERE id=? AND hidden=0 AND gone=0', num(id));
  if (!c) throw new Bad('지워졌거나 없는 댓글이에요.', 404);
  await openQ(env, c.qid); return c;
}
async function todayId(env) {
  const now = Date.now(), pin = JSON.parse((await get(env, "SELECT v FROM meta WHERE k='pin'"))?.v || 'null');
  if (pin?.day === midnight(now) && await get(env, 'SELECT 1 x FROM q WHERE id=? AND hidden=0', pin.id)) return pin.id;
  return (await get(env, 'SELECT id FROM q WHERE day IS NOT NULL AND hidden=0 AND at<=? ORDER BY day DESC LIMIT 1', now)
    || await get(env, 'SELECT id FROM q WHERE hidden=0 AND at<=? ORDER BY at DESC, id DESC LIMIT 1', now))?.id ?? null;
}

const viewQ = (q, uid) => ({
  id: q.id, topic: q.topic, q: q.text, more: q.more, opt: [q.lo, q.hi], min: mins(q.at), last: q.last > q.at ? mins(q.last) : null, by: q.name, op: !!q.op, own: q.uid === uid, stat: !!q.stat,
  total: q.lo_n + q.hi_n, mine: q.mine, v: q.mine === null ? null : [q.lo_n, q.hi_n], talk: q.talk,   // 답하기 전에는 결과를 보내지 않음
});
const FEED = `SELECT q.*, v.pick mine, b.name bn, b.text bt FROM q LEFT JOIN vote v ON v.qid=q.id AND v.uid=?1
  LEFT JOIN c b ON b.id=(SELECT id FROM c WHERE qid=q.id AND parent IS NULL AND hidden=0 AND gone=0 ORDER BY l DESC, op, id DESC LIMIT 1)`;
async function viewHome(env, uid) {
  const read = () => all(env, `${FEED} WHERE q.hidden=0 AND q.last<=?2 AND q.at<=?2 ORDER BY q.last DESC, q.id DESC LIMIT 60`, uid, Date.now());
  let list = await read();
  if (!list.length && await plant(env)) list = await read();
  const today = await todayId(env);
  if (today && !list.some(q => q.id === today)) list.push(await get(env, `${FEED} WHERE q.id=?2`, uid, today));
  return list.map(q => ({ ...viewQ(q, uid), today: q.id === today, best: q.bn ? { n: q.bn, t: q.bt } : null }));
}
async function viewThread(env, id, uid) {
  const q = await get(env, 'SELECT q.*, v.pick mine FROM q LEFT JOIN vote v ON v.qid=q.id AND v.uid=? WHERE q.id=? AND hidden=0 AND at<=?', uid, id, Date.now());
  if (!q) throw new Bad('지워졌거나 없는 글이에요.', 404);
  const kids = new Map(), tops = [];
  // 댓글이 아주 많은 글은 최근 500개까지만
  const rows = (await all(env, `SELECT c.*, v.pick, k.uid liked FROM c LEFT JOIN vote v ON v.qid=c.qid AND v.uid=c.uid LEFT JOIN likes k ON k.cid=c.id AND k.uid=?
    WHERE c.qid=? ORDER BY c.at DESC, c.id DESC LIMIT 500`, uid, id)).sort((a, b) => a.id - b.id);
  for (const c of rows) {
    const off = c.gone ? '지운 댓글이에요' : c.hidden ? '가려진 댓글이에요' : null;
    const o = off ? { id: c.id, off, l: 0, m: mins(c.at), r: [] }
      : { id: c.id, n: c.name, op: !!c.op, own: c.uid === uid, by: !c.op && !q.op && c.uid === q.uid, p: c.op ? null : c.pick, t: c.text, l: c.l, on: !!c.liked, m: mins(c.at), r: [] };
    if (c.parent) { if (!off) kids.get(c.parent)?.r.push(o); } else { kids.set(c.id, o); tops.push(o); }
  }
  return { ...viewQ(q, uid), c: tops.filter(c => !c.off || c.r.length) };
}

const recent = async (env, table, u, span) => (await get(env, `SELECT COUNT(*) n FROM ${table} WHERE uid=? AND at>?`, u.uid, Date.now() - span)).n;
const api = {
  async vote(env, { id, pick }, u) {
    if (pick !== 0 && pick !== 1) throw new Bad('잘못된 요청이에요.');
    await openQ(env, id);
    // 쿠키를 지우고 반복 투표하는 것을 늦춤. 통신사는 여러 사람이 주소를 같이 쓰므로 넉넉하게 둠
    const old = await get(env, 'SELECT pick FROM vote WHERE qid=? AND uid=?', id, u.uid);
    if (old?.pick === pick) return {};
    await limit(env, u, old ? 'change' : 'v' + id, 30, HOUR);
    await run(env, 'INSERT INTO vote VALUES(?,?,?) ON CONFLICT DO UPDATE SET pick=excluded.pick', id, u.uid, pick);
    return {};
  },
  async ask(env, { text, topic, base, more }, u) {
    const t = clean(text, 60), story = typeof more === 'string' && more.trim() ? clean(more, 200, true) : '';
    if (!TOPICS.includes(topic)) throw new Bad('주제를 골라주세요.');
    let b; try { b = clean(base, 16).replace(/\s*(이상|이하|미만|초과)$/, ''); } catch (e) { throw new Bad(base ? '기준 숫자: ' + e.message : '나눌 기준 숫자를 적어주세요. 예: 80만 원'); }
    if (!/\d/.test(b)) throw new Bad('기준에는 숫자가 들어가야 해요. 예: 80만 원');
    if (!u.admin) {
      if (await get(env, 'SELECT 1 x FROM q WHERE uid=? AND text=? AND at>?', u.uid, t, Date.now() - DAY)) throw new Bad('같은 질문을 이미 올렸어요.');
      if (await recent(env, 'q', u, HOUR) >= 3) throw new Bad('질문은 한 시간에 3개까지 올릴 수 있어요.', 429);
      await limit(env, u, 'ask', 15, HOUR);
    }
    const name = u.admin ? '운영자' : newName(0);
    const id = (await run(env, 'INSERT INTO q(uid,op,name,topic,text,more,lo,hi,at) VALUES(?,?,?,?,?,?,?,?,?)', u.uid, +u.admin, name, topic, t, story, b + ' 미만', b + ' 이상', Date.now())).last_row_id;
    if (!u.admin) await run(env, 'INSERT INTO nick VALUES(?,?,?)', id, u.uid, name);
    return { id };
  },
  async comment(env, { id, parent, text }, u) {
    await openQ(env, id); const t = clean(text, 200);
    if (parent) { const p = await openC(env, parent); if (p.qid !== id || p.parent) throw new Bad('잘못된 요청이에요.'); }
    if (!u.admin) {
      if (await get(env, 'SELECT 1 x FROM c WHERE uid=? AND text=? AND at>?', u.uid, t, Date.now() - 10 * MIN)) throw new Bad('같은 말을 방금 남겼어요.');
      if (await recent(env, 'c', u, MIN) >= 5) throw new Bad(wait, 429);
      await limit(env, u, 'say', 60, 10 * MIN);
    }
    const name = u.admin ? '운영자' : await nick(env, id, u.uid);
    return { id: (await run(env, 'INSERT INTO c(qid,parent,uid,op,name,text,at) VALUES(?,?,?,?,?,?,?)', id, parent || null, u.uid, +u.admin, name, t, Date.now())).last_row_id };
  },
  async like(env, { id }, u) {
    await openC(env, id);
    if (await get(env, 'SELECT 1 x FROM likes WHERE cid=? AND uid=?', id, u.uid)) await run(env, 'DELETE FROM likes WHERE cid=? AND uid=?', id, u.uid);
    else { await limit(env, u, 'l' + id, 30, HOUR); await run(env, 'INSERT OR IGNORE INTO likes VALUES(?,?)', id, u.uid); }
    return {};
  },
  async report(env, { kind, id }, u) {
    const x = kindOf(kind) === 'q' ? await openQ(env, id) : await openC(env, id);
    if (x.uid === u.uid) throw new Bad('내가 쓴 글은 신고 대신 지울 수 있어요.');
    if (await get(env, 'SELECT 1 x FROM report WHERE kind=? AND id=? AND uid=?', kind, id, u.uid)) return {};
    // 한 곳에서 쿠키만 바꿔 혼자 가리지 못하게 함. 세 번 모이면 가리는 일은 DB가 처리
    await limit(env, u, 'r' + kind + id, 2, DAY, '이미 신고가 접수됐어요.');
    await limit(env, u, 'report', 20, HOUR);
    await run(env, 'INSERT OR IGNORE INTO report VALUES(?,?,?,?)', kind, id, u.uid, Date.now());
    return {};
  },
  async remove(env, { kind, id }, u) {
    kindOf(kind);
    const x = await get(env, `SELECT * FROM ${kind} WHERE id=? AND uid=?`, num(id), u.uid);
    if (!x) throw new Bad('내가 쓴 글만 지울 수 있어요.', 403);
    const a = [st(env, 'DELETE FROM report WHERE kind=? AND id=?', kind, id)];
    if (kind === 'q') a.unshift(st(env, "DELETE FROM report WHERE kind='c' AND id IN (SELECT id FROM c WHERE qid=?)", id));
    if (kind === 'c' && await get(env, 'SELECT 1 x FROM c WHERE parent=?', id))
      a.push(st(env, 'DELETE FROM likes WHERE cid=?', id), st(env, "UPDATE c SET gone=1, text='', name='', uid=NULL WHERE id=?", id));
    else a.push(st(env, `DELETE FROM ${kind} WHERE id=?`, id));
    await env.DB.batch(a);
    return {};
  },
};
const adminApi = {
  async list(env) {
    const now = Date.now(), Q = "SELECT 'q' k, id, id qid, NULL title, text, op, hidden, checked, at, reports, more FROM q";
    const C = "SELECT 'c' k, id, qid, (SELECT text FROM q WHERE id=c.qid) title, text, op, hidden, checked, at, reports, '' more FROM c";
    const [q1, c1, q, c, next] = (await env.DB.batch([
      st(env, `${Q} WHERE hidden=1 OR (reports>0 AND checked=0) ORDER BY at DESC LIMIT 100`),
      st(env, `${C} WHERE gone=0 AND (hidden=1 OR (reports>0 AND checked=0)) ORDER BY at DESC LIMIT 100`),
      st(env, `${Q} WHERE hidden=0 AND at<=? ORDER BY at DESC, id DESC LIMIT 100`, now),
      st(env, `${C} WHERE gone=0 AND hidden=0 AND at<=? ORDER BY at DESC LIMIT 100`, now),
      st(env, 'SELECT id, text, at FROM q WHERE at>? AND hidden=0 ORDER BY at', now),
    ])).map(r => r.results);
    return { today: await todayId(env), check: [...q1, ...c1].sort((a, b) => a.hidden - b.hidden || b.reports - a.reports), q, c, next };
  },
  async hide(env, { kind, id, on }) { await run(env, `UPDATE ${kindOf(kind)} SET hidden=?, checked=1 WHERE id=?`, on ? 1 : 0, num(id)); return {}; },
  async pin(env, { id }) {
    await openQ(env, id);
    await run(env, "INSERT INTO meta VALUES('pin',?) ON CONFLICT DO UPDATE SET v=excluded.v", JSON.stringify({ id, day: midnight(Date.now()) })); return {};
  },
};

const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
function page(q) {
  const title = q ? q.text : '평균일까', desc = q ? `${q.lo}, ${q.hi}. 답하면 다른 사람은 몇 %인지 보여요.` : '나만 이런가 싶을 때, 물어보고 투표하는 곳';
  return indexHtml.replace('<!--head-->', () => `<title>${esc(title)}${q ? ' | 평균일까' : ''}</title><meta name="description" content="${esc(desc)}"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}">`);
}
async function body(req) {
  if (+req.headers.get('content-length') > 8192) throw new Bad('내용이 너무 길어요.', 413);
  const t = await req.text();
  if (t.length > 8192) throw new Bad('내용이 너무 길어요.', 413);
  try { const o = JSON.parse(t); if (o && typeof o === 'object') return o; } catch {}
  throw new Bad('잘못된 요청이에요.');
}
// IPv6는 한 집이 주소를 수없이 바꿀 수 있어 앞부분만 봄
const net = ip => ip.includes(':') && !ip.includes('.') ? ip.split('::')[0].split(':').slice(0, 4).join(':') + '::' : ip;

async function handle(req, env, headers) {
  if (!env.ADMIN_KEY || env.ADMIN_KEY.length < 16) throw new Error('ADMIN_KEY(16자 이상)를 설정해야 합니다.');
  const url = new URL(req.url), p = url.pathname, secure = url.protocol === 'https:' ? '; Secure' : '';
  const send = (type, data, code = 200) => { headers.set('Content-Type', type + '; charset=utf-8'); return new Response(data, { status: code, headers }); };
  const json = o => send('application/json', JSON.stringify(o));
  const jar = Object.fromEntries((req.headers.get('cookie') || '').split(/;\s*/).map(x => { const i = x.indexOf('='); return [x.slice(0, i), x.slice(i + 1)]; }));
  const known = /^[0-9a-f]{32}$/.test(jar.uid || ''), [until, sign] = (jar.adm || '').split('.');
  const u = {
    uid: known ? jar.uid : random(16), ip: net(req.headers.get('cf-connecting-ip') || 'local'),
    admin: +until > Date.now() && await same(env, sign, await hmac(env.ADMIN_KEY, 'admin' + until)),
  };
  if (!known) headers.append('Set-Cookie', `uid=${u.uid}; Path=/; Max-Age=31536000; HttpOnly; SameSite=Lax${secure}`);

  if (req.method === 'GET' || req.method === 'HEAD') {
    let m;
    if (p === '/') return send('text/html', page());
    if (m = p.match(/^\/q\/(\d{1,12})$/)) { const q = await get(env, 'SELECT text,lo,hi FROM q WHERE id=? AND hidden=0 AND at<=?', +m[1], Date.now()); return send('text/html', page(q), q ? 200 : 404); }
    if (p === '/admin') return send('text/html', adminHtml);
    if (p === '/api/home') return json({ admin: u.admin, list: await viewHome(env, u.uid) });
    if (m = p.match(/^\/api\/q\/(\d{1,12})$/)) return json({ admin: u.admin, q: await viewThread(env, +m[1], u.uid) });
    if (p === '/api/admin/list') { if (!u.admin) throw new Bad('운영자만 볼 수 있어요.', 401); return json(await adminApi.list(env)); }
    throw new Bad('없는 페이지예요.', 404);
  }
  if (req.method !== 'POST') throw new Bad('잘못된 요청이에요.', 405);
  // 다른 사이트가 방문자 몰래 글을 올리지 못하게 막음
  if (req.headers.get('origin') !== url.origin || !/^application\/json\b/.test(req.headers.get('content-type') || '')) throw new Bad('잘못된 요청이에요.', 403);
  const b = await body(req);
  if (p === '/api/admin/login') {
    await limit(env, u, 'login', 10, 10 * MIN, '열쇠를 여러 번 넣었어요. 10분 뒤에 다시 해주세요.');
    if (!await same(env, String(b.key), env.ADMIN_KEY)) throw new Bad('열쇠가 맞지 않아요.', 401);
    const t = Date.now() + 12 * HOUR;
    headers.append('Set-Cookie', `adm=${t}.${await hmac(env.ADMIN_KEY, 'admin' + t)}; Path=/; Max-Age=43200; HttpOnly; SameSite=Strict${secure}`);
    return json({});
  }
  if (p === '/api/admin/logout') { headers.append('Set-Cookie', 'adm=; Path=/; Max-Age=0'); return json({}); }
  const name = p.match(/^\/api\/(admin\/)?([a-z]+)$/), set = name?.[1] ? adminApi : api;
  if (!name || !Object.hasOwn(set, name[2])) throw new Bad('잘못된 요청이에요.', 404);
  if (name[1] && !u.admin) throw new Bad('운영자만 할 수 있어요.', 401);
  return json(await set[name[2]](env, b, u));
}

export default {
  async fetch(req, env) {
    const headers = new Headers({
      'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin',
      'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; font-src https://cdn.jsdelivr.net; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    });
    try { return await handle(req, env, headers); } catch (e) {
      if (!(e instanceof Bad)) console.error(e.stack || e);
      headers.set('Content-Type', 'application/json; charset=utf-8');
      return new Response(JSON.stringify({ error: e instanceof Bad ? e.message : '문제가 생겼어요. 잠시 뒤에 다시 해주세요.' }), { status: e instanceof Bad ? e.code : 500, headers });
    }
  },
  async scheduled(_, env) { await run(env, 'DELETE FROM hit WHERE at<?', Date.now() - DAY); },
};
