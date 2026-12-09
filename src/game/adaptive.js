// 自適應學習路徑:看學員最近幾次對練「哪一項最弱」,推薦下一位最能練到這一項的客戶。
// 純規則,不需要 AI;講師後台與學員端共用。
import { CLIENTS } from './clients.js'
import { t } from '../i18n.js'

import { SCORE_PARTS } from './roleplay.js'

const PARTS = SCORE_PARTS.map((p) => p.id)
const PART_LABEL = Object.fromEntries(SCORE_PARTS.map((p) => [p.id, p.label]))
const PART_MAX = Object.fromEntries(SCORE_PARTS.map((p) => [p.id, p.max]))
// 每一項弱點,最適合拿來練習的客戶(依序)
const TRAINS = {
  discovery: ['sme', 'newhome', 'retiree'],
  empathy: ['retiree', 'newhome', 'wealthy'],
  objection: ['wealthy', 'family', 'young'],
  clarity: ['family', 'wealthy', 'young'],
  compliance: ['retiree', 'wealthy', 'family'],
  suitability: ['young', 'sme', 'retiree'],
}
const WHY = {
  discovery: '這位客戶不會主動說出狀況,要靠開放式問題問出來',
  empathy: '這位客戶很擔心、容易說「再想想」,要先接住情緒、給台階',
  objection: '這位客戶疑慮很多,要先釐清他真正在意的點,再誠實說明限制',
  clarity: '這位客戶對商品有誤解,要用白話和數字說清楚差別',
  compliance: '這位客戶會被「高配息、保本」吸引,最容易說出違規話術',
  suitability: '這位客戶容易被推銷不適合的商品,要先確認需求再建議',
}

// rows:訓練紀錄 roleplay(新的在前),每筆 { client, total, parts: { discovery, ... }, flags }
export function recommendNext(rows = []) {
  // 只看新版評分(6 項)的紀錄;舊版 4 項 × 25 分的紀錄格式不同
  const recent = rows.filter((r) => r && r.parts && Number.isFinite(r.parts.empathy)).slice(0, 5)
  if (!recent.length) {
    const c = CLIENTS.find((x) => x.id === 'newhome')
    return { client: c, focus: null, reason: t('第一次練習,先從最常見的「剛辦房貸的新手爸爸」開始') }
  }
  const avg = Object.fromEntries(PARTS.map((p) => [p, recent.reduce((a, r) => a + (Number(r.parts[p]) || 0), 0) / recent.length]))
  // 有違規話術時,合規一律優先
  const flagged = recent.some((r) => (r.flags || []).length)
  const focus = flagged ? 'compliance' : PARTS.filter((p) => p !== 'compliance').reduce((a, b) => (avg[b] / PART_MAX[b] < avg[a] / PART_MAX[a] ? b : a))
  const done = new Map()
  for (const r of rows) if (!done.has(r.client) || done.get(r.client) < r.total) done.set(r.client, r.total)
  // 先挑還沒練過的,再挑分數最低的
  const cands = TRAINS[focus].map((id) => CLIENTS.find((c) => c.id === id)).filter(Boolean)
  const pick = cands.find((c) => !done.has(c.id)) || [...cands].sort((a, b) => (done.get(a.id) ?? 0) - (done.get(b.id) ?? 0))[0]
  return {
    client: pick, focus, avg: Math.round(avg[focus]),
    reason: t('你最近「{part}」平均 {n}/{m},推薦練習:{why}', { part: t(PART_LABEL[focus]), n: Math.round(avg[focus]), m: PART_MAX[focus], why: t(WHY[focus]) }),
  }
}
export const ADAPTIVE_TEXTS = [...Object.values(PART_LABEL), ...Object.values(WHY)]
