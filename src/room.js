// 工作坊房間(前端):講師開房、學員用邀請碼加入,定時回報進度與訓練成績。
// 身分存在 sessionStorage:同一個分頁重新整理還在,關掉分頁就離開房間。
import { useEffect, useRef, useState } from 'react'
import { loadTraining, updateTraining } from './training.js'
import { gradeOf } from './game/roleplay.js'
import { loadRecords } from './game/records.js'
import { learnerFromLocal } from './game/team.js'

const STATIC = !!import.meta.env?.VITE_STATIC
const KEY = 'policypilot.room.v1'

export function loadRoomId() {
  try { const v = JSON.parse(sessionStorage.getItem(KEY) || 'null'); return v && v.code ? v : null } catch { return null }
}
export function saveRoomId(v) {
  try { if (v) sessionStorage.setItem(KEY, JSON.stringify(v)); else sessionStorage.removeItem(KEY) } catch { /* 忽略 */ }
  window.dispatchEvent(new Event('pp-room'))
}

async function call(path, body) {
  if (STATIC) return { ok: false, error: 'static' }
  try {
    const res = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}) })
    const j = await res.json().catch(() => ({ ok: false, error: 'bad_json' }))
    return j
  } catch {
    return { ok: false, error: 'offline' }
  }
}

const enc = (c) => encodeURIComponent(String(c || '').trim().toUpperCase())
export const roomApi = {
  create: (opts) => call('/api/rooms', opts),
  join: (code, who) => call(`/api/rooms/${enc(code)}/join`, who),
  read: (id) => call(`/api/rooms/${enc(id.code)}/read`, id.hostKey ? { hostKey: id.hostKey } : { id: id.id, token: id.token }),
  snap: (id, snap, client) => call(`/api/rooms/${enc(id.code)}/snap`, { id: id.id, token: id.token, snap, client }),
  learner: (id, learner) => call(`/api/rooms/${enc(id.code)}/learner`, { id: id.id, token: id.token, learner }),
  checkpoint: (id, body) => call(`/api/rooms/${enc(id.code)}/checkpoint`, { id: id.id, token: id.token, ...body }),
  host: (id, action, extra = {}) => call(`/api/rooms/${enc(id.code)}/host`, { hostKey: id.hostKey, action, ...extra }),
  appeal: (id, appeal) => call(`/api/rooms/${enc(id.code)}/appeal`, { id: id.id, token: id.token, appeal }),
}

export const ROOM_ERRORS = {
  not_found: '找不到這個邀請碼,請確認大小寫與數字',
  full: '這場工作坊人數已滿',
  closed: '這場工作坊已經結束,邀請碼已失效',
  forbidden: '身分驗證失敗,請重新加入',
  static: '網頁版(GitHub Pages)沒有伺服器,工作坊要用本機或雲端部署的完整版',
  offline: '連不到伺服器,請確認網路',
  rate_limited: '操作太頻繁,請稍等一下',
  bad_request: '請填寫暱稱',
  busy: '伺服器忙碌中,請稍後再試',
}

// 定時讀取房間狀態(預設每 3 秒);id 為 null 時不動作
export function useRoom(id, ms = 3000) {
  const [room, setRoom] = useState(null)
  const [error, setError] = useState(null)
  const key = id ? `${id.code}:${id.id || id.hostKey}` : ''
  const idRef = useRef(id)
  idRef.current = id
  useEffect(() => {
    if (!key) { setRoom(null); return undefined }
    let alive = true
    let timer = null
    const tick = async () => {
      const r = await roomApi.read(idRef.current)
      if (!alive) return
      if (r.ok) { setRoom(r.data); setError(null); applyReviews(r.data.appeals) } else setError(r.error)
      timer = setTimeout(tick, document.hidden ? ms * 3 : ms)
    }
    tick()
    const onPush = (e) => { if (e.detail) setRoom(e.detail) }
    window.addEventListener('pp-room-data', onPush)
    return () => { alive = false; clearTimeout(timer); window.removeEventListener('pp-room-data', onPush) }
  }, [key, ms])
  return [room, error]
}
// 送出資料後伺服器會回傳最新房間狀態,直接更新畫面,不用等下一次讀取
export const pushRoomData = (data) => { if (data) { applyReviews(data.appeals); window.dispatchEvent(new CustomEvent('pp-room-data', { detail: data })) } }

// 講師覆核有結果了:更新這台裝置上的申請紀錄;改判的話,把那次對練的分數改回來(主管後台、班級後台跟著更新)
export function applyReviews(appeals) {
  if (!Array.isArray(appeals) || !appeals.length) return
  const mine = loadTraining().appeals.filter((x) => x.serverId && x.status === 'pending')
  for (const a of appeals) {
    if (a.status === 'pending') continue
    const local = mine.find((x) => x.serverId === a.id)
    if (!local) continue
    updateTraining('appeals', (x) => x.serverId === a.id, { status: a.status, total: a.total })
    if (!local.rid) continue
    updateTraining('roleplay', (r) => r.at === local.rid, (r) => (a.status === 'overturned'
      ? { total: a.total, grade: gradeOf(a.total), flags: [], parts: { ...(r.parts || {}), compliance: 20 }, reviewed: 'overturned' }
      : { reviewed: 'upheld' }))
  }
}

export const ROLE_LABEL = { player: '玩家', advisor: '理專' }

// 學員的訓練成績(只算加入這場工作坊之後的紀錄)送到講師後台
export async function syncLearner() {
  const id = loadRoomId()
  if (!id?.id) return
  const since = id.joined || 0
  const tr = loadTraining()
  const recent = (xs) => xs.filter((x) => (x.at || 0) >= since)
  const train = { ...tr, roleplay: recent(tr.roleplay), tests: recent(tr.tests), cases: recent(tr.cases), classroom: recent(tr.classroom || []) }
  const rec = loadRecords()
  const games = (rec.games || []).filter((g) => (g.t || 0) >= since)
  const l = learnerFromLocal(train, { ...rec, games }, id.name)
  await roomApi.learner(id, l)
}
export function useLearnerSync() {
  useEffect(() => {
    const on = () => { syncLearner() }
    window.addEventListener('pp-training', on)
    window.addEventListener('pp-room', on)
    on()
    return () => { window.removeEventListener('pp-training', on); window.removeEventListener('pp-room', on) }
  }, [])
}
