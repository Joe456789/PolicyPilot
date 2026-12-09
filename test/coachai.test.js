import test from 'node:test'
import assert from 'node:assert/strict'
import { retrieveRegs } from '../src/game/regs.js'
import { recommendNext } from '../src/game/adaptive.js'
import { newSession, clientTurn, scoreSession } from '../src/game/roleplay.js'
import { clientById, CLIENTS } from '../src/game/clients.js'

test('法規檢索:違規旗標會找出對應法規,高齡 + 投資型會找出錄音錄影規定', () => {
  const g = retrieveRegs({ flags: ['guarantee'], products: ['invlinked'] })
  assert.ok(g.some((r) => r.id === 'agent19'))
  assert.ok(g.some((r) => r.id === 'ilpcode'))
  assert.ok(retrieveRegs({ products: ['invlinked'], age: 66 }, 5).some((r) => r.id === 'elder'))
  assert.ok(!retrieveRegs({ products: ['invlinked'], age: 40 }, 5).some((r) => r.id === 'elder'))
  assert.ok(retrieveRegs({ flags: ['pressure'] }).some((r) => r.id === 'cooloff'))
  assert.equal(retrieveRegs({}).length, 0)
})

test('對練評分會附上檢索到的法規', () => {
  let s = newSession(clientById('retiree'))
  s = clientTurn(s, '這張投資型保單保證收益 6%,穩賺不賠,今天簽最划算').session
  const sc = scoreSession(s)
  assert.ok(sc.flags.includes('guarantee'))
  assert.ok(sc.regs.length > 0 && sc.regs.some((r) => r.id === 'agent19'))
})

test('自適應學習路徑:推薦能練到最弱項目的客戶', () => {
  assert.equal(recommendNext([]).client.id, 'newhome')
  const P = (o) => ({ discovery: 16, empathy: 12, objection: 12, clarity: 12, suitability: 12, compliance: 20, ...o })
  const weakDiscovery = [{ client: 'newhome', total: 60, parts: P({ discovery: 5 }), flags: [] }]
  const r = recommendNext(weakDiscovery)
  assert.equal(r.focus, 'discovery')
  assert.equal(r.client.id, 'sme')
  const flagged = [{ client: 'young', total: 0, parts: P({ compliance: 0 }), flags: ['guarantee'] }]
  assert.equal(recommendNext(flagged).focus, 'compliance')
  // 依得分率比:異議處理 6/15 比需求探詢 10/20 弱
  const weakObj = recommendNext([{ client: 'newhome', total: 70, parts: P({ discovery: 10, objection: 6 }), flags: [] }])
  assert.equal(weakObj.focus, 'objection')
  assert.match(weakObj.reason, /6\/15/)
  // 舊版 4 項 × 25 分的紀錄不拿來判斷
  assert.equal(recommendNext([{ client: 'newhome', total: 60, parts: { discovery: 5, clarity: 20, compliance: 25, suitability: 15 }, flags: [] }]).focus, null)
  assert.equal(CLIENTS.length, 6)
})
