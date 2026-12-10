// 工作坊房間:講師開房拿到邀請碼,學員用邀請碼加入,分成「玩家」與「理專」。
// 資料只放在伺服器記憶體裡(重開就清空),只收暱稱、不收真實個資;房間 24 小時後自動刪除。
import crypto from 'node:crypto'

const TTL = 24 * 60 * 60 * 1000
const MAX_ROOMS = 300
const MAX_MEMBERS = 60
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789' // 去掉容易看錯的 0/O、1/I/L
export const ROLES = ['player', 'advisor']
export const TEAMS = ['A', 'B', 'C', 'D', 'E', 'F']

const rooms = new Map()
const str = (v, n) => String(v ?? '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, n)
const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d)
const token = () => crypto.randomBytes(16).toString('hex')

function newCode() {
  for (let k = 0; k < 50; k++) {
    let c = ''
    for (let i = 0; i < 5; i++) c += CODE_CHARS[crypto.randomInt(CODE_CHARS.length)]
    if (!rooms.has(c)) return c
  }
  throw Object.assign(new Error('no code'), { code: 'busy' })
}

function sweep(now = Date.now()) {
  for (const [c, r] of rooms) if (now - r.touched > TTL) rooms.delete(c)
}

// 姓名遮罩:只留第一個字和最後一個字,中間用 ○;英文名只留字首
export function maskName(name) {
  const s = String(name || '').trim()
  if (!s) return ''
  if (/^[\x00-\x7f]+$/.test(s)) return s.split(/\s+/).map((w) => w[0] + '*'.repeat(Math.max(1, w.length - 1))).join(' ')
  const a = [...s]
  if (a.length === 1) return a[0]
  if (a.length === 2) return a[0] + '○'
  return a[0] + '○'.repeat(a.length - 2) + a[a.length - 1]
}

export function createRoom({ title, checkpoints, years } = {}, now = Date.now()) {
  sweep(now)
  if (rooms.size >= MAX_ROOMS) throw Object.assign(new Error('too many rooms'), { code: 'busy' })
  const cps = (Array.isArray(checkpoints) ? checkpoints : [10, 20]).map((x) => Math.round(num(x))).filter((x) => x >= 2 && x <= 40)
  const room = {
    code: newCode(), hostKey: token(), title: str(title, 30) || '保險大富翁工作坊', // i18n-ignore
    checkpoints: [...new Set(cps)].sort((a, b) => a - b).slice(0, 4),
    years: [12, 20, 30].includes(num(years)) ? num(years) : 20,
    status: 'lobby', created: now, touched: now, members: new Map(), log: [], appeals: [],
  }
  rooms.set(room.code, room)
  return { code: room.code, hostKey: room.hostKey }
}

const getRoom = (code) => rooms.get(str(code, 8).toUpperCase()) || null

function auth(room, id, tok) {
  const m = room.members.get(str(id, 40))
  return m && tok && m.token === str(tok, 64) ? m : null
}

function note(room, text, now) {
  room.log.unshift({ at: now, text: str(text, 80) })
  room.log = room.log.slice(0, 40)
}

export function joinRoom(code, { name, team, role } = {}, now = Date.now()) {
  const room = getRoom(code)
  if (!room) throw Object.assign(new Error('no room'), { code: 'not_found' })
  // 講師宣布結束後,邀請碼與 QR code 就失效,不再接受新學員
  if (room.status === 'ended') throw Object.assign(new Error('closed'), { code: 'closed' })
  if (room.members.size >= MAX_MEMBERS) throw Object.assign(new Error('full'), { code: 'full' })
  const nm = str(name, 12)
  if (!nm) throw Object.assign(new Error('name'), { code: 'bad_request' })
  const m = {
    id: crypto.randomBytes(6).toString('hex'), token: token(), name: nm,
    team: TEAMS.includes(str(team, 2).toUpperCase()) ? str(team, 2).toUpperCase() : 'A', role: ROLES.includes(role) ? role : 'player',
    joined: now, seen: now, snap: null, learner: null, checkpoints: {},
  }
  room.members.set(m.id, m)
  room.touched = now
  note(room, `${maskName(nm)} 加入第 ${m.team} 組(${m.role === 'advisor' ? '理專' : '玩家'})`, now) // i18n-ignore
  return { id: m.id, token: m.token, room: viewRoom(room, { self: m.id }) }
}

// 玩家定時回報進度(只收遊戲裡的數字與對練用的客戶設定,不收其他資料)
const cleanSnap = (s = {}) => ({
  age: num(s.age), turn: num(s.turn), years: num(s.years), pos: num(s.pos), net: num(s.net), cash: num(s.cash),
  covered: num(s.covered), phase: str(s.phase, 10), married: !!s.married, kids: num(s.kids), house: !!s.house,
  look: s.look && typeof s.look === 'object' ? Object.fromEntries(Object.entries(s.look).slice(0, 12).map(([k, v]) => [str(k, 12), str(v, 24)])) : null,
  waiting: num(s.waiting), // 正在等第幾年的對練(0 = 沒有)
  ended: !!s.ended,
})
const cleanClient = (c) => {
  if (!c || typeof c !== 'object') return null
  const S = (v, n) => str(v, n)
  return {
    id: S(c.id, 24), icon: [...S(c.icon, 16)].slice(0, 6).join(''), name: S(c.name, 12), age: num(c.age, 30), risk: S(c.risk, 8), title: S(c.title, 30),
    brief: S(c.brief, 120), goal: S(c.goal, 80), opening: S(c.opening, 160),
    facts: (Array.isArray(c.facts) ? c.facts : []).slice(0, 6).map((f) => ({ id: S(f?.id, 16), label: S(f?.label, 16), text: S(f?.text, 120), keys: (Array.isArray(f?.keys) ? f.keys : []).slice(0, 16).map((k) => S(k, 12)) })),
    needs: (Array.isArray(c.needs) ? c.needs : []).slice(0, 5).map((n) => ({ id: S(n?.id, 16), label: S(n?.label, 20), any: (Array.isArray(n?.any) ? n.any : []).slice(0, 4).map((k) => S(k, 16)) })),
    avoid: (Array.isArray(c.avoid) ? c.avoid : []).slice(0, 4).map((k) => S(k, 16)),
    objections: {},
  }
}
export function postSnap(code, { id, token: tok, snap, client } = {}, now = Date.now()) {
  const room = getRoom(code)
  const m = room && auth(room, id, tok)
  if (!m) throw Object.assign(new Error('auth'), { code: 'forbidden' })
  const prev = m.snap
  m.snap = cleanSnap(snap)
  if (client) m.client = cleanClient(client)
  m.seen = now
  room.touched = now
  if (m.snap.waiting && (!prev || prev.waiting !== m.snap.waiting)) {
    m.checkpoints[m.snap.waiting] = m.checkpoints[m.snap.waiting] || { state: 'waiting', at: now }
    note(room, `${maskName(m.name)} 到了第 ${m.snap.waiting} 年,等待理專對練`, now) // i18n-ignore
  }
  if (m.snap.ended && !prev?.ended) note(room, `${maskName(m.name)} 走完了人生`, now) // i18n-ignore
  return viewRoom(room, { self: m.id })
}

// 學員的訓練成績摘要(前後測、對練、情境挑戰),給講師後台彙整
// 學員可以亂送資料(搗蛋鬼測試),所以每個數字都限制在合理範圍,避免灌爆講師後台
const fin = (v, lo = 0, hi = 100) => (v == null || !Number.isFinite(Number(v)) ? null : Math.max(lo, Math.min(hi, Number(v))))
const cnt = (v) => Math.max(0, Math.min(999, Math.round(num(v))))
const byConcept = (o) => (o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).slice(0, 12).map(([k, v]) => [str(k, 16), fin(v, 0, 1)])) : null)
const LESSON_ID = /^[a-z]{2,16}$/
const cleanLearner = (l = {}) => ({
  games: cnt(l.games), pre: fin(l.pre, 0, 1), post: fin(l.post, 0, 1),
  preBy: byConcept(l.preBy), postBy: byConcept(l.postBy),
  rpCount: cnt(l.rpCount), rpBest: fin(l.rpBest), flags: cnt(l.flags), caseBest: fin(l.caseBest),
  rpParts: l.rpParts && typeof l.rpParts === 'object' ? Object.fromEntries(Object.entries(l.rpParts).slice(0, 6).map(([k, v]) => [str(k, 16), fin(v, 0, 25)])) : {},
  mistakes: l.mistakes && typeof l.mistakes === 'object' ? Object.fromEntries(Object.entries(l.mistakes).slice(0, 20).map(([k, v]) => [str(k, 24), cnt(v)])) : {},
  cls: l.cls && typeof l.cls === 'object' && !Array.isArray(l.cls)
    ? Object.fromEntries(Object.entries(l.cls).filter(([k]) => LESSON_ID.test(k)).slice(0, 12).map(([k, v]) => {
      const total = Math.max(1, Math.min(10, Math.round(num(v?.total) || 1)))
      return [k, { correct: Math.max(0, Math.min(total, Math.round(num(v?.correct)))), total }]
    }))
    : {},
})
export function postLearner(code, { id, token: tok, learner } = {}, now = Date.now()) {
  const room = getRoom(code)
  const m = room && auth(room, id, tok)
  if (!m) throw Object.assign(new Error('auth'), { code: 'forbidden' })
  m.learner = cleanLearner(learner)
  m.seen = now
  room.touched = now
  return { ok: true }
}

// 理專完成某位玩家某一年的對練
export function postCheckpoint(code, { id, token: tok, player, year, total, grade, parts, tip, flags } = {}, now = Date.now()) {
  const room = getRoom(code)
  const m = room && auth(room, id, tok)
  if (!m) throw Object.assign(new Error('auth'), { code: 'forbidden' })
  const target = room.members.get(str(player, 40))
  if (!target) throw Object.assign(new Error('no player'), { code: 'not_found' })
  if (target.id !== m.id && target.team !== m.team) throw Object.assign(new Error('other team'), { code: 'forbidden' })
  const y = Math.round(num(year))
  target.checkpoints[y] = {
    state: 'done', at: now, by: m.id, byName: m.name, total: Math.max(0, Math.min(100, num(total))), grade: str(grade, 4),
    parts: parts && typeof parts === 'object' ? Object.fromEntries(Object.entries(parts).slice(0, 6).map(([k, v]) => [str(k, 16), num(v)])) : {},
    tip: str(tip, 160), flags: (Array.isArray(flags) ? flags : []).slice(0, 6).map((f) => str(f, 16)),
  }
  room.touched = now
  note(room, `${maskName(m.name)} 完成 ${maskName(target.name)} 第 ${y} 年的對練:${target.checkpoints[y].total} 分`, now) // i18n-ignore
  return viewRoom(room, { self: m.id })
}

// 合規紅線一票否決時,學員可以申請講師覆核(轉人工)。只收被判違規的那幾句與分數,不收其他資料。
const MAX_APPEALS = 50
const PER_MEMBER = 10
export function postAppeal(code, { id, token: tok, appeal } = {}, now = Date.now()) {
  const room = getRoom(code)
  const m = room && auth(room, id, tok)
  if (!m) throw Object.assign(new Error('auth'), { code: 'forbidden' })
  const a = appeal && typeof appeal === 'object' ? appeal : {}
  const lines = (Array.isArray(a.lines) ? a.lines : []).slice(0, 3).map((l) => ({
    turn: Math.max(1, Math.min(20, Math.round(num(l?.turn, 1)))), text: str(l?.text, 300),
    flags: (Array.isArray(l?.flags) ? l.flags : []).slice(0, 8).map((f) => str(f, 16)).filter((f) => /^[a-z]{2,16}$/.test(f)),
  })).filter((l) => l.text)
  if (!lines.length) throw Object.assign(new Error('no lines'), { code: 'bad_request' })
  room.appeals = room.appeals || []
  if (room.appeals.length >= MAX_APPEALS || room.appeals.filter((x) => x.by === m.id).length >= PER_MEMBER) throw Object.assign(new Error('too many'), { code: 'busy' })
  const player = a.player ? room.members.get(str(a.player, 40)) : null
  const ap = {
    id: crypto.randomBytes(5).toString('hex'), by: m.id, at: now, status: 'pending',
    rid: Math.round(num(a.rid)), client: str(a.client, 12), lines, reason: str(a.reason, 100),
    skill: Math.max(0, Math.min(80, Math.round(num(a.skill)))),
    pass: num(a.pass, 20) === 0 ? 0 : 20, // 沒有實質內容的對話,改判後合規也不給分
    // 工作坊階段對練:覆核改判後,同步更新那位玩家那一年的對練分數
    ...(player && (player.id === m.id || player.team === m.team) ? { player: player.id, year: Math.round(num(a.year)) } : {}),
  }
  room.appeals.unshift(ap)
  room.touched = now
  note(room, `${maskName(m.name)} 申請講師覆核一次對練的合規判定`, now) // i18n-ignore
  return viewRoom(room, { self: m.id })
}

export function hostAction(code, { hostKey, action, appeal, decision } = {}, now = Date.now()) {
  const room = getRoom(code)
  if (!room || room.hostKey !== str(hostKey, 64)) throw Object.assign(new Error('auth'), { code: 'forbidden' })
  if (action === 'review') {
    const ap = (room.appeals || []).find((x) => x.id === str(appeal, 16))
    if (!ap || !['upheld', 'overturned'].includes(decision)) throw Object.assign(new Error('bad review'), { code: 'bad_request' })
    ap.status = decision
    ap.decidedAt = now
    ap.total = decision === 'overturned' ? ap.skill + (ap.pass ?? 20) : 0
    const cp = ap.player && room.members.get(ap.player)?.checkpoints?.[ap.year]
    if (cp && cp.state === 'done') {
      cp.total = ap.total
      if (decision === 'overturned') { cp.flags = []; cp.parts = { ...cp.parts, compliance: ap.pass ?? 20 }; cp.reviewed = true }
    }
    room.touched = now
    return viewRoom(room, { host: true })
  }
  if (action === 'start') room.status = 'playing'
  else if (action === 'end') room.status = 'ended'
  else if (action === 'lobby') room.status = 'lobby'
  else throw Object.assign(new Error('bad action'), { code: 'bad_request' })
  room.touched = now
  note(room, { playing: '講師宣布開始', ended: '講師宣布結束', lobby: '回到等待室' }[room.status], now) // i18n-ignore
  return viewRoom(room, { host: true })
}

// 給前端看的房間資料:學員看到的其他人一律遮罩姓名;講師可以看到暱稱(畫面上預設仍遮罩)
export function viewRoom(room, { self = null, host = false } = {}) {
  const members = [...room.members.values()].map((m) => ({
    id: m.id, name: host || m.id === self ? m.name : maskName(m.name), masked: maskName(m.name),
    team: m.team, role: m.role, snap: m.snap, checkpoints: m.checkpoints,
    online: Date.now() - m.seen < 20000,
    ...(host ? { learner: m.learner } : {}),
    // 對練用的客戶設定只給同組的人(理專要用)
    ...(m.client && (host || (self && room.members.get(self)?.team === m.team)) ? { client: m.client } : {}),
  }))
  // 覆核申請:講師看全部(名字依講師畫面的遮罩設定顯示),學員只看自己的
  const appeals = (room.appeals || []).filter((a) => host || a.by === self).map((a) => {
    const who = room.members.get(a.by)
    return { ...a, name: who ? (host ? who.name : maskName(who.name)) : '', masked: who ? maskName(who.name) : '' }
  })
  return { code: room.code, title: room.title, status: room.status, expires: room.touched + TTL, checkpoints: room.checkpoints, years: room.years, members, log: room.log.slice(0, 12), appeals }
}

export function readRoom(code, { id, token: tok, hostKey } = {}) {
  const room = getRoom(code)
  if (!room) throw Object.assign(new Error('no room'), { code: 'not_found' })
  if (hostKey && room.hostKey === str(hostKey, 64)) return viewRoom(room, { host: true })
  const m = auth(room, id, tok)
  if (!m) throw Object.assign(new Error('auth'), { code: 'forbidden' })
  m.seen = Date.now()
  return viewRoom(room, { self: m.id })
}

export function resetRooms() { rooms.clear() }
