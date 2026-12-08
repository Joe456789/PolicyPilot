import test from 'node:test'
import assert from 'node:assert/strict'
import { createGame, roll, choose, endYear, netWorth } from '../src/game/engine.js'
import { explainProduct } from '../src/game/explain.js'
import { PRODUCT_ORDER, payoutFor } from '../src/game/products.js'
import { evalQuests } from '../src/game/quests.js'

const play = (g, n) => { for (let i = 0; i < n; i++) { g = roll(g, {}); while (g.phase === 'scene') g = choose(g, 0); g = endYear(g) } return g }

test('看懂這張保單:每個商品都有說明,範例金額和理賠規則一致', () => {
  for (const id of PRODUCT_ORDER) {
    const e = explainProduct(id, 0, { income: 800000, age: 35 })
    assert.ok(e.how.length > 5, id)
    assert.ok(e.premium > 0, id)
  }
  const m = explainProduct('medical', 1, {})
  assert.equal(m.examples[0].amount, payoutFor({ medical: 1 }, { cat: 'medical', medicalCost: 300000 }).total)
  // 美元分紅保單會多一列匯率風險
  assert.equal(explainProduct('par', 2, {}).examples.length, 3)
  assert.equal(explainProduct('par', 1, {}).examples.length, 2)
})

test('分紅保單:有保單價值、計入淨資產;美元保單會記錄匯率', () => {
  let g = createGame({ name: 'A', career: 'office', background: 'normal', style: '穩健型', length: 'short' }, 11)
  g = { ...g, coverage: { ...g.coverage, par: 2 } }
  g = play(g, 3)
  assert.ok(g.parv > 150000, `parv ${g.parv}`)
  assert.equal(g.parCur, 'USD')
  const without = netWorth({ ...g, parv: 0 })
  assert.equal(netWorth(g) - without, g.parv)
})

test('許願:創角選的願望一定會列入人生任務', () => {
  const g = createGame({ name: 'A', career: 'office', background: 'normal', style: '穩健型', length: 'standard', wish: 'w_world' }, 5)
  const qs = evalQuests(g)
  assert.equal(qs[0].id, 'w_world')
  assert.ok(qs[0].wish)
  assert.equal(qs.length, 4)
})

test('每次擲骰走 5 年:擲一次骰就結算 5 年,最後一回合不會超過人生長度', () => {
  let g = createGame({ name: 'A', career: 'office', background: 'normal', style: '穩健型', length: 'short', stride: 5 }, 3)
  assert.equal(g.stride, 5)
  g = play(g, 1)
  assert.equal(g.turn, 5)
  assert.equal(g.lastStride.n, 5)
  assert.equal(g.history.length, 5)
  g = play(g, 1)
  g = play(g, 1)
  assert.equal(g.turn, g.years)
  assert.equal(g.phase, 'ended')
  const one = play(createGame({ name: 'A', career: 'office', background: 'normal', style: '穩健型', length: 'short' }, 3), 1)
  assert.equal(one.turn, 1)
  assert.equal(one.lastStride, null)
})

test('朗讀:依客戶挑自然的聲音,年輕人音調高、長輩慢一點', async () => {
  const { voiceProfile, pickVoice } = await import('../src/components/voice.js')
  const young = voiceProfile({ name: '王小姐', age: 26, gender: 'f' })
  const old = voiceProfile({ name: '陳阿姨', age: 63 })
  assert.ok(young.pitch > old.pitch && young.rate > old.rate)
  assert.equal(old.gender, 'f')
  const voices = [{ name: 'Microsoft Yunjhe Online (Natural)', lang: 'zh-TW' }, { name: 'Microsoft HsiaoChen Online (Natural)', lang: 'zh-TW' }, { name: 'Google 國語', lang: 'zh-TW' }, { name: 'Samantha', lang: 'en-US' }]
  assert.match(pickVoice(voices, 'zh-TW', 'f').name, /HsiaoChen/)
  assert.match(pickVoice(voices, 'zh-TW', 'm').name, /Yunjhe/)
  assert.equal(pickVoice([{ name: 'X', lang: 'fr-FR' }], 'zh-TW', 'f'), null)
})

test('每位 AI 客戶對練完都有第 2 步「配置保障」,而且最佳配置在預算內、不含不適合的商品', async () => {
  const { CLIENT_LIST } = await import('../src/game/roleplay.js')
  const { CASES, searchPlans } = await import('../src/game/cases.js')
  for (const c of CLIENT_LIST) {
    const cs = CASES.find((x) => x.clientId === c.id)
    assert.ok(cs, `${c.id} 沒有配置案例`)
    const r = searchPlans(cs)
    assert.ok(r.best.ev.premium <= cs.budget)
    assert.ok(r.best.ev.total > 50 && r.best.ev.total < 100)
    for (const id of cs.avoid || []) assert.equal(r.best.plan[id] || 0, 0)
    for (const sc of cs.scenarios) assert.ok(sc.basis, `${cs.id}/${sc.id} 缺少損失估算說明`)
  }
})

test('保險小教室:每一課都有依據、題目答案合法,排序題打亂後不會剛好是正確順序', async () => {
  const { LESSONS, checkOrder, shuffled, lessonScore } = await import('../src/game/classroom.js')
  assert.ok(LESSONS.length >= 6)
  for (const l of LESSONS) {
    assert.ok(l.source && l.tip && l.intro, l.id)
    l.steps.forEach((st, i) => {
      assert.ok(st.why, `${l.id}#${i}`)
      if (st.type === 'choice') assert.ok(st.answer >= 0 && st.answer < st.options.length)
      if (st.type === 'order') {
        const sh = shuffled(st.items, l.id.length * 31 + i)
        assert.notDeepEqual(sh, st.items)
        assert.deepEqual([...sh].sort(), [...st.items].sort())
        assert.ok(checkOrder(st, st.items))
        assert.ok(!checkOrder(st, sh))
      }
    })
  }
  const l = LESSONS[0]
  assert.deepEqual(lessonScore(l, { 0: true, 1: false, 2: true }), { correct: 2, total: 3 })
})
