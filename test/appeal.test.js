import test from 'node:test'
import assert from 'node:assert/strict'
import { createRoom, joinRoom, readRoom, postCheckpoint, postAppeal, hostAction, resetRooms } from '../server/rooms.js'

// 瀏覽器的 localStorage 在 node 裡沒有,給一個最簡單的替身
const store = new Map()
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) }
const { addTraining, loadTraining } = await import('../src/training.js')
const { applyReviews } = await import('../src/room.js')
const { newSession, clientTurn, scoreSession, offlineFeedback, CLIENT_LIST } = await import('../src/game/roleplay.js')

test('講師覆核(轉人工):學員申請 → 講師只看得到原句與分數 → 改判後階段對練分數改回來;學員只看到自己的申請', () => {
  resetRooms()
  const { code, hostKey } = createRoom({ title: 'T' })
  const p = joinRoom(code, { name: '王小明', team: 'A', role: 'player' })
  const a = joinRoom(code, { name: '林小華', team: 'A', role: 'advisor' })
  const o = joinRoom(code, { name: '陳大同', team: 'B', role: 'advisor' })
  postCheckpoint(code, { id: a.id, token: a.token, player: p.id, year: 10, total: 0, grade: 'D', parts: { discovery: 15, compliance: 0 }, flags: ['churn'] })
  const v = postAppeal(code, { id: a.id, token: a.token, appeal: {
    rid: 123, client: '王小明', skill: 58, reason: '我是在勸他不要解約', player: p.id, year: 10,
    lines: [{ turn: 3, text: '先不要急著把舊保單解約', flags: ['churn', 'BAD!'] }],
  } })
  assert.equal(v.appeals.length, 1)
  assert.deepEqual(v.appeals[0].lines[0].flags, ['churn'], '只收合法的紅線代號')
  assert.equal(readRoom(code, { id: o.id, token: o.token }).appeals.length, 0, '其他學員看不到別人的申請')
  assert.throws(() => postAppeal(code, { id: a.id, token: a.token, appeal: { lines: [] } }), (e) => e.code === 'bad_request')
  assert.throws(() => hostAction(code, { hostKey: 'x', action: 'review', appeal: v.appeals[0].id, decision: 'overturned' }), (e) => e.code === 'forbidden')

  const h = hostAction(code, { hostKey, action: 'review', appeal: v.appeals[0].id, decision: 'overturned' })
  assert.equal(h.appeals[0].status, 'overturned')
  assert.equal(h.appeals[0].total, 78)
  assert.equal(h.appeals[0].name, '林小華', '講師看得到暱稱(畫面依遮罩設定顯示)')
  const cp = h.members.find((m) => m.id === p.id).checkpoints[10]
  assert.equal(cp.total, 78)
  assert.deepEqual(cp.flags, [])
  assert.equal(cp.parts.compliance, 20)
  assert.equal(readRoom(code, { id: a.id, token: a.token }).appeals[0].status, 'overturned')

  // 沒有實質內容的對話(pass 0):改判後只拿回技巧分,合規仍然不給
  const v2 = postAppeal(code, { id: o.id, token: o.token, appeal: { client: 'X', skill: 5, pass: 0, lines: [{ turn: 1, text: '保證不會虧', flags: ['guarantee'] }] } })
  const h2 = hostAction(code, { hostKey, action: 'review', appeal: v2.appeals[0].id, decision: 'overturned' })
  assert.equal(h2.appeals.find((x) => x.id === v2.appeals[0].id).total, 5)
})

test('講師覆核:改判結果套用到這台裝置的對練紀錄,主管後台跟著更新;維持判定只標記', () => {
  store.clear()
  addTraining('roleplay', { at: 111, client: 'newhome', total: 0, grade: 'D', flags: ['churn'], parts: { discovery: 15, compliance: 0 } })
  addTraining('roleplay', { at: 222, client: 'young', total: 0, grade: 'D', flags: ['overstate'], parts: { compliance: 0 } })
  addTraining('appeals', { rid: 111, serverId: 's1', status: 'pending' })
  addTraining('appeals', { rid: 222, serverId: 's2', status: 'pending' })
  applyReviews([{ id: 's1', status: 'overturned', total: 78 }, { id: 's2', status: 'upheld', total: 0 }, { id: 'zz', status: 'overturned', total: 99 }])
  const tr = loadTraining()
  const r1 = tr.roleplay.find((r) => r.at === 111)
  assert.equal(r1.total, 78)
  assert.equal(r1.grade, 'B')
  assert.deepEqual(r1.flags, [])
  assert.equal(r1.parts.compliance, 20)
  assert.equal(tr.roleplay.find((r) => r.at === 222).reviewed, 'upheld')
  assert.equal(tr.roleplay.find((r) => r.at === 222).total, 0)
  assert.deepEqual(tr.appeals.map((x) => x.status).sort(), ['overturned', 'upheld'])
  // 再套用一次不會重複改
  applyReviews([{ id: 's1', status: 'overturned', total: 50 }])
  assert.equal(loadTraining().roleplay.find((r) => r.at === 111).total, 78)
})

test('示範說法:有紅線就示範合規的改寫(涵蓋同一句的每條紅線);沒有紅線就示範最弱的那一項', () => {
  const c = CLIENT_LIST.find((x) => x.id === 'newhome')
  let s = newSession(c)
  for (const l of ['您好,家裡幾個人呢?', '這張房貸壽險什麼都賠,現在買我送您兩張禮券!']) s = clientTurn(s, l).session
  let sc = scoreSession(s)
  let fb = offlineFeedback(s, sc)
  assert.equal(fb.betterFor, '合規紅線')
  assert.match(fb.betterFix, /禮券/)
  assert.match(fb.betterLine, /契約以外/)
  assert.match(fb.betterLine, /不賠的情況/)
  assert.deepEqual(sc.flagLines, [{ turn: 2, text: '這張房貸壽險什麼都賠,現在買我送您兩張禮券!', flags: ['rebate', 'overstate'] }])

  s = newSession(c)
  for (const l of ['我建議您買房貸壽險,萬一不幸可以清償房貸', '說說您的家庭狀況?']) s = clientTurn(s, l).session
  sc = scoreSession(s)
  fb = offlineFeedback(s, sc)
  const weakest = sc.parts.filter((p) => p.id !== 'compliance').reduce((a, b) => (b.score / b.max < a.score / a.max ? b : a))
  assert.equal(fb.betterFor, weakest.label)
  assert.equal(fb.betterFix, '')
})
