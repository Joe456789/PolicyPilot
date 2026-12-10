// 產品 Q&A 檢索:改寫自法巴 POC 規格的 Q&A,見 src/game/qa.js
import test from 'node:test'
import assert from 'node:assert/strict'
import { QA, QA_TEXTS, answerFor, retrieveQA } from '../src/game/qa.js'
import { readSignals, newSession, clientTurn, scoreSession, offlineFeedback, CLIENT_LIST } from '../src/game/roleplay.js'
import { CLIENTS } from '../src/game/clients.js'
import EN from '../src/locales/en/index.js'

test('Q&A 不含真實商品名稱、費率與金額門檻;答案本身不會踩到紅線;都有英文', () => {
  for (const q of QA) {
    const s = q.q + q.a
    assert.doesNotMatch(s, /華利|鴻運|活力成家|法巴|巴黎|cardif|u81|UL00/i, q.id)
    assert.doesNotMatch(s, /\d+(\.\d+)?\s*[%％]|萬元|億|\d[\d,]*\s*(元|美元)/, q.id)
    assert.deepEqual(readSignals(q.a).flags, [], q.id)
    assert.ok(q.poc.length && q.keys.length, q.id)
  }
  for (const s of QA_TEXTS) assert.ok(EN[s], `缺英文:${s}`)
})

test('客戶對投資型、分紅、儲蓄險的疑慮,都找得到對應的標準答案', () => {
  for (const c of CLIENTS) for (const [p, text] of Object.entries(c.objections || {})) {
    if (['invlinked', 'par', 'annuity'].includes(p) && !/擔心的是房貸|保障會比較夠/.test(text)) assert.ok(answerFor(text, p, c.age), `${c.name}:${text}`)
  }
  assert.equal(answerFor('銀行是不是規定一定要買房貸壽險,才能核貸?', 'mortgage').id, 'mortgage')
  assert.equal(answerFor('這個分紅保單,錢會不會被綁住?我工廠需要週轉耶。', 'par').id, 'surrender')
  assert.equal(answerFor('失能險是什麼?跟意外險不一樣嗎?', 'disability'), null, '不相關的問題不要硬套')
  // 高齡的那一則只給 65 歲以上
  assert.ok(!retrieveQA({ clientText: '我年紀大了還可以買嗎', products: ['invlinked'], age: 50 }).some((q) => q.id === 'elder'))
  assert.ok(retrieveQA({ clientText: '我年紀大了還可以買嗎', products: ['invlinked'], age: 70 }).some((q) => q.id === 'elder'))
})

test('對練評分附上相關的 Q&A;客戶的疑慮沒被回應時,示範說法用 Q&A 的答案', () => {
  let s = newSession(CLIENT_LIST.find((c) => c.id === 'wealthy'))
  for (const l of ['吳董您好,方便先聊聊您想怎麼安排資產給孩子嗎?', '我了解。目前的資產大概怎麼配置?', '我會建議考慮分紅保單,保障終身,紅利不保證。', '再想想很正常,下週三我帶試算來。']) s = clientTurn(s, l).session
  const sc = scoreSession(s)
  assert.ok(sc.qa.length >= 1 && sc.qa.length <= 2)
  assert.ok(sc.qa.some((q) => ['dividend', 'fx', 'guaranteed', 'par_deposit'].includes(q.id)), sc.qa.map((q) => q.id).join(','))
  const fb = offlineFeedback(s, sc)
  // 吳董一次問兩件事(配息保證嗎?美元跌了怎麼辦?),示範說法兩件都回答
  assert.match(fb.betterAsk, /美元/)
  for (const id of ['dividend', 'fx']) assert.ok(fb.betterLine.includes(QA.find((q) => q.id === id).a), id)
  assert.ok(!sc.qa.some((q) => q.id === 'minor'), '成年子女不要配到「幫小孩買保單」')
  assert.deepEqual(retrieveQA({}), [])
})
