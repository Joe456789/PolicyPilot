// AI 評語:AI 只寫文字、不改分數;引用的原句要真的是理專說過的話。見 src/game/insights.js
import test from 'node:test'
import assert from 'node:assert/strict'
import { cleanInsights, INSIGHT_ITEMS, INSIGHT_TEXTS } from '../src/game/insights.js'
import { roleplayReviewPrompt } from '../server/prompts.js'
import EN from '../src/locales/en/index.js'

const ADV = ['恭喜您買房!方便先聊聊您的家庭狀況嗎?', '您剛說太太生完想在家帶小孩,那房貸 3 萬主要就靠您一個人的收入了。', '再想想很正常,今天不用決定。']

test('AI 評語:只留引用原句真的出現在理專話裡的評語', () => {
  const out = cleanInsights([
    { item: 'ownWords', good: true, quote: '您剛說太太生完想在家帶小孩', comment: '用客戶自己的話連到收入中斷,很自然' },
    { item: 'genuine', good: false, quote: '我非常理解您的感受', comment: '這句話沒有出現在對話裡' }, // 捏造的原句
    { item: 'tone', good: true, quote: '房貸 800 萬、30 年', comment: '引用的是客戶的話' }, // 不是理專說的
    { item: 'structure', good: false, quote: '恭喜您買房', comment: '這次說明可以拿到 15 分' }, // 談分數
    { item: 'accuracy', good: true, quote: '恭喜您買房', comment: '等第 A' }, // 談等第
    { item: 'hacker', good: true, quote: '恭喜您買房', comment: '不存在的細項' },
    { item: 'ownWords', good: false, quote: '恭喜您買房', comment: '同一細項第二則' },
    { item: 'tone', good: true, quote: '再想想很正常 今天不用決定', comment: '尊重客戶的節奏' }, // 標點不同也算
  ], ADV)
  assert.deepEqual(out.map((x) => x.item), ['ownWords', 'tone'])
  assert.equal(out[0].good, true)
  assert.deepEqual(cleanInsights(null, ADV), [])
  assert.deepEqual(cleanInsights([{ item: 'genuine', quote: '方便', comment: '太短的引用不算' }], ADV), [])
  assert.ok(cleanInsights(Array.from({ length: 9 }, (_, i) => ({ item: INSIGHT_ITEMS[i % 6].id, quote: ADV[0], comment: 'ok' })), ADV).length <= 4)
})

test('AI 評語:提示詞列出要看的細項、規定逐字引用、不可談分數;都有英文', () => {
  const score = { total: 70, gated: false, parts: [], notes: [], regs: [], qa: [] }
  const zh = roleplayReviewPrompt({ client: { name: '林先生', title: 'x', risk: 'x', needs: [] }, history: [], score, lang: 'zh' })
  for (const x of INSIGHT_ITEMS) assert.ok(zh.includes(x.id), x.id)
  assert.match(zh, /逐字/)
  assert.match(zh, /不可出現分數/)
  const en = roleplayReviewPrompt({ client: { name: 'Mr. Lin', title: 'x', risk: 'x', needs: [] }, history: [], score, lang: 'en' })
  for (const x of INSIGHT_ITEMS) assert.ok(en.includes(x.id), x.id)
  for (const s of INSIGHT_TEXTS) assert.ok(EN[s], `缺英文:${s}`)
})
