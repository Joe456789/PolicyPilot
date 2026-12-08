import test from 'node:test'
import assert from 'node:assert/strict'
import { createRoom, joinRoom, readRoom, postSnap, postLearner, postCheckpoint, hostAction, maskName, resetRooms } from '../server/rooms.js'
import { checkpointClient } from '../src/game/roleplay.js'
import { createGame, roll, choose, endYear } from '../src/game/engine.js'

test('姓名遮罩:只留頭尾,英文只留字首', () => {
  assert.equal(maskName('王小明'), '王○明')
  assert.equal(maskName('歐陽小明'), '歐○○明')
  assert.equal(maskName('林'), '林')
  assert.equal(maskName('林一'), '林○')
  assert.equal(maskName('Amy Chen'), 'A** C***')
})

test('工作坊:開房、加入、同組理專完成玩家的階段對練', () => {
  resetRooms()
  const { code, hostKey } = createRoom({ title: '測試', years: 30, checkpoints: [10, 20] })
  assert.match(code, /^[A-Z2-9]{5}$/)
  const p = joinRoom(code.toLowerCase(), { name: '王小明', team: 'A', role: 'player' })
  const a = joinRoom(code, { name: '陳大文', team: 'A', role: 'advisor' })
  const x = joinRoom(code, { name: '李四', team: 'B', role: 'advisor' })

  // 學員看到的別人名字是遮罩過的,自己的名字不遮
  const seen = readRoom(code, { id: a.id, token: a.token })
  assert.equal(seen.members.find((m) => m.id === p.id).name, '王○明')
  assert.equal(seen.members.find((m) => m.id === a.id).name, '陳大文')
  // 講師看得到暱稱
  assert.equal(readRoom(code, { hostKey }).members.find((m) => m.id === p.id).name, '王小明')
  assert.throws(() => readRoom(code, { id: a.id, token: 'wrong' }), (e) => e.code === 'forbidden')

  // 玩家到第 10 年,送出等待狀態與客戶設定
  let g = createGame({ name: '王小明', career: 'office', background: 'normal', style: '穩健型', length: 'long' }, 7)
  for (let i = 0; i < 3; i++) { g = roll(g, {}); g = choose(g, 0); g = endYear(g) }
  const client = checkpointClient(g, 10)
  postSnap(code, { id: p.id, token: p.token, snap: { age: g.age, turn: 10, years: 30, pos: 5, net: 1234567, waiting: 10 }, client })
  const view = readRoom(code, { id: a.id, token: a.token })
  const pm = view.members.find((m) => m.id === p.id)
  assert.equal(pm.checkpoints[10].state, 'waiting')
  assert.ok(pm.client && pm.client.facts.length > 0, '同組理專拿得到客戶設定')
  // 別組看不到這位玩家的客戶設定
  assert.equal(readRoom(code, { id: x.id, token: x.token }).members.find((m) => m.id === p.id).client, undefined)

  // 別組理專不能幫他評分,同組可以
  assert.throws(() => postCheckpoint(code, { id: x.id, token: x.token, player: p.id, year: 10, total: 80 }), (e) => e.code === 'forbidden')
  postCheckpoint(code, { id: a.id, token: a.token, player: p.id, year: 10, total: 78, grade: 'B', parts: { discovery: 20 }, tip: '先問家庭狀況', flags: ['guarantee'] })
  const done = readRoom(code, { id: p.id, token: p.token }).members.find((m) => m.id === p.id).checkpoints[10]
  assert.equal(done.state, 'done')
  assert.equal(done.total, 78)

  // 講師:開始 / 結束,學員成績摘要只有講師看得到
  postLearner(code, { id: p.id, token: p.token, learner: { pre: 0.4, post: 0.7, rpCount: 1, rpBest: 78 } })
  assert.equal(hostAction(code, { hostKey, action: 'start' }).status, 'playing')
  assert.equal(readRoom(code, { hostKey }).members.find((m) => m.id === p.id).learner.post, 0.7)
  assert.equal(readRoom(code, { id: a.id, token: a.token }).members.find((m) => m.id === p.id).learner, undefined)
  assert.throws(() => hostAction(code, { hostKey: 'nope', action: 'end' }), (e) => e.code === 'forbidden')
  assert.throws(() => joinRoom('ZZZZZ', { name: 'x' }), (e) => e.code === 'not_found')
  assert.throws(() => joinRoom(code, { name: '  ' }), (e) => e.code === 'bad_request')
})

test('講師宣布結束後,邀請碼失效(QR code 是臨時的)', () => {
  resetRooms()
  const { code, hostKey } = createRoom({ title: 'T' })
  joinRoom(code, { name: '小明', team: 1, role: 'player' })
  const v = hostAction(code, { hostKey, action: 'end' })
  assert.ok(v.expires > Date.now())
  assert.throws(() => joinRoom(code, { name: '小華', team: 1, role: 'player' }), (e) => e.code === 'closed')
})

test('搗蛋鬼:學員亂送的成績會被限制在合理範圍,組別只能是 A~F', () => {
  resetRooms()
  const { code, hostKey } = createRoom({ title: 'T' })
  const j = joinRoom(code, { name: '小強', team: 99, role: 'admin' })
  postLearner(code, { id: j.id, token: j.token, learner: {
    games: 1e9, pre: 5, post: -3, rpBest: 9999, flags: -7, rpParts: { needs: 80 }, preBy: { kyc: 7 },
    cls: { claim: { correct: 99, total: 3 }, 'x<y>': { correct: 1, total: 1 } },
  } })
  const m = readRoom(code, { hostKey }).members[0]
  assert.equal(m.team, 'A')
  assert.equal(m.role, 'player')
  const l = m.learner
  assert.equal(l.games, 999)
  assert.equal(l.pre, 1)
  assert.equal(l.post, 0)
  assert.equal(l.rpBest, 100)
  assert.equal(l.flags, 0)
  assert.equal(l.rpParts.needs, 25)
  assert.equal(l.preBy.kyc, 1)
  assert.deepEqual(l.cls, { claim: { correct: 3, total: 3 } })
  assert.throws(() => postLearner(code, { id: j.id, token: 'nope', learner: {} }), (e) => e.code === 'forbidden')
})
