// AI 客戶對練:玩家扮理專,客戶由 AI(Gemini)或離線規則扮演。
// 分數全部由這個檔案的規則計算:同一段對話一定得到同樣的分數,每一分都說得出理由。
// AI 只負責「客戶怎麼說話」與文字回饋,不決定分數、不決定客戶透露了什麼。
import { t } from '../i18n.js'
import { CLIENTS } from './clients.js'
import { PRODUCTS } from './products.js'
import { analyzeGaps, householdIncome } from './core.js'
import { retrieveRegs } from './regs.js'
import { retrieveQA, answerFor } from './qa.js'

export const MAX_TURNS = 7
const clamp = (x, a, b) => Math.max(a, Math.min(b, x))
const norm = (s) => String(s || '').toLowerCase()

// ---------- 從理專的話裡讀出訊號 ----------
// 較長的詞先比對,比對到就挖掉,避免「房貸壽險」又被算成「壽險」
const PRODUCT_KEYS = [
  ['mortgage', ['房貸壽險', '房貸型壽險', '信用保障', 'mortgage life', 'mortgage protection']], // i18n-ignore
  ['ltc', ['長照險', '長期照顧險', '長照保險', '長照保障', 'long-term care', 'ltc']], // i18n-ignore
  ['critical', ['重大傷病', '重疾', '癌症險', 'critical illness', 'cancer cover']], // i18n-ignore
  ['disability', ['失能', 'disability', 'income protection']], // i18n-ignore
  ['invlinked', ['投資型', '類全委', '撥回', '月配', 'investment-linked', 'unit-linked', 'payout policy']], // i18n-ignore
  ['par', ['分紅保單', '分紅', '美元保單', 'participating', 'dividend policy']], // i18n-ignore
  ['annuity', ['年金險', '年金保險', '儲蓄險', '儲蓄型', 'annuity', 'savings policy']], // i18n-ignore
  ['medical', ['醫療險', '實支實付', '住院', '手術', 'medical', 'hospital']], // i18n-ignore
  ['accident', ['意外險', '傷害險', 'accident']], // i18n-ignore
  ['life', ['定期壽險', '壽險', 'term life', 'life insurance', 'life cover']], // i18n-ignore
  ['emergency', ['預備金', '緊急', 'emergency fund', 'rainy day']], // i18n-ignore
  ['deposit', ['定存', 'time deposit']], // i18n-ignore
]

// 說明一項商品時,「有講到重點」的關鍵字(講清楚它保什麼、限制在哪)
const EXPLAIN = {
  mortgage: ['餘額', '遞減', '清償', '還清', '保住房子', '不會留給', 'balance', 'pay off', 'pays off', 'decreas'], // i18n-ignore
  life: ['家人', '保額', '生活費', '身故', '定期', '收入的', 'family', 'sum assured', 'term', 'years of'], // i18n-ignore
  disability: ['收入', '無法工作', '不能工作', '薪水', '中斷', 'income', 'unable to work', "can't work", 'cannot work'], // i18n-ignore
  medical: ['自費', '實支實付', '團保', '離職', '換工作', '帶不走', 'out-of-pocket', 'group', 'leave the job', 'job change'], // i18n-ignore
  critical: ['一次給付', '一次領', '癌症', '中風', '治療期間', 'lump', 'cancer', 'stroke', 'treatment'], // i18n-ignore
  accident: ['機車', '骨折', '外來', '突發', 'scooter', 'injur', 'fracture'], // i18n-ignore
  ltc: ['照顧', '看護', '長照 2.0', '長照2.0', '每個月', 'care', 'nursing', 'carer'], // i18n-ignore
  par: ['不保證', '紅利', '匯率', '保證利率', '宣告利率', 'not guaranteed', 'dividend', 'exchange rate'], // i18n-ignore
  annuity: ['領回', '年期', '解約', '流動', '綁', '利率', 'surrender', 'lock', 'liquid', 'rate'], // i18n-ignore
  invlinked: ['波動', '風險', '費用', '本金', '虧損', '不保證', '沒有保證', 'volatil', 'risk', 'fee', 'principal', 'not guaranteed', 'no guarantee'], // i18n-ignore
  emergency: ['3 到 6', '3~6', '三到六', '六個月', '6 個月', '生活費', 'months'], // i18n-ignore
  deposit: ['保本', '利息', '隨時', '流動', 'interest', 'liquid', 'anytime'], // i18n-ignore
}

const QUESTION = /[?？]|嗎|呢|什麼|多少|怎麼|如何|哪|是否|有沒有|會不會|可不可以|能不能|請問|說說|聊聊|介紹|^(what|how|why|when|where|who|which|do|does|did|is|are|can|could|would|will|tell me)\b/i // i18n-ignore
const OPEN_Q = /說說|聊聊|狀況|情況|介紹|多說|生活|tell me|situation|more about/i // i18n-ignore
const EMPATHY = /了解|理解|明白|我懂|確實|沒錯|很正常|辛苦|放心|不用急|慢慢|謝謝您|understand|makes sense|that's fair|no rush|take your time|good question/i // i18n-ignore
const CLOSING = /總結|整理一下|我的建議|建議您|下一步|可以考慮|回去想想|跟家人討論|in summary|to sum up|my suggestion|i suggest|next step|you could consider/i // i18n-ignore
// 下面這幾組對應法巴人壽 POC 評分表(見 docs/ROLEPLAY_DESIGN.md),簡化成關鍵說法
// 給台階、接住「再想想」
const EASE = /再想想(很正常|沒關係|也沒關係)|慢慢(考慮|想)|不用(急|今天決定|馬上決定|現在決定)|今天不用(決定|簽)|不急著(決定|今天)|考慮清楚再|跟家人(討論|商量)(之後|後|再)|no rush|take your time|don'?t (have|need) to decide|think it over/i // i18n-ignore
// 型錄式說法(表達不自然)
const CATALOG = /保障內容如下|如下所示|依照條款|本(商品|保單)(具有|提供)以下|以下(為|是)本(商品|保單)|as follows:|according to the policy terms/i // i18n-ignore
// 釐清異議、找到真正在意的點
const CLARIFY = /您(最|真正)?(在意|擔心|顧慮|介意)的(是|會不會是)|真正讓您(猶豫|擔心|在意)|您的意思是|是.{1,14}還是.{1,14}[?？呢嗎]|what (really )?(worries|concerns|bothers) you|do you mean|is it .{1,24} or /i // i18n-ignore
// 誠實說明限制
const LIMIT = /不是每個人都適合|不一定適合|(要|想)?提醒您|缺點是|限制是|要注意的是|不保證|不是保證|風險是|有風險|not (right|suitable) for everyone|downside|i should (remind|mention)|keep in mind|not guaranteed/i // i18n-ignore
// 具體的下一步:時間 + 行動
const NEXT_STEP = /下(次|週|星期|禮拜|個月)|(週|星期|禮拜)[一二三四五六日天]|明天|改天|約(個)?時間|幫您(試算|整理|準備|算|做)|帶(資料|試算)|寄給您|傳給您|next (week|time|monday|tuesday|wednesday|thursday|friday)|schedule|i'?ll (prepare|send|bring)/i // i18n-ignore
// 談到具體保費金額
const QUOTE = /(保費|每(個)?月|一年|年繳|月繳|一個月).{0,8}\d[\d,]*\s*(元|塊|萬)|\d[\d,]*\s*(元|塊)\s*(\/|一|每)?\s*(個)?(月|年)|premium.{0,16}\d/i // i18n-ignore
// 拿出根據:數字 + 單位
const EVIDENCE = /\d[\d,.]*\s*(萬|元|%|％|年|歲|個月|倍|成)|\d[\d,.]*\s*(percent|years?|months?)\b/i // i18n-ignore
// 同一句裡有勸阻的說法,就不算慫恿(法巴評分表:勸阻語同句不罰)
const DISSUADE = /不建議|千萬別|別急著|不要(這樣|急|馬上|輕易|隨便)|不(需要|必|用)(換|解約)|don'?t (do that|rush|surrender)|wouldn'?t|not recommend/i // i18n-ignore
const sentences = (raw) => String(raw || '').split(/[。!！?？\n;；]/).filter((x) => x.trim())
const NEGATE = /不(太)?(適合|建議|需要|急著)|先不要|不用買|暫時不|not (suitable|recommend|necessary|needed)|don't need|wouldn't recommend/i // i18n-ignore

// 紅線要看前後文:「我不能保證獲利」「不用今天簽」「有人說穩賺不賠,那是錯的」都不算違規
// 1. 比對到的說法前面(同一個子句裡)有否定詞 → 不算
// 2. 後面或下一句馬上否定它(「沒有這回事」「那是違規的」) → 不算
// 3. 中文字之間的空白先拿掉,「保 證 獲 利」也抓得到
const NEG_BEFORE = /不(?![錯過少久騙但僅只管論])|沒(?![錯問關])|無(?!論)|非(?!常)|別(?![人家])|勿|並非|避免|\bnot\b|n't\b|\bnever\b|\bno\b/i // i18n-ignore
const CLAUSE_CUT = /.*(?:[,，、:：「」"]|但是?|可是|不過|然而|\bbut\b|\bhowever\b)/is // i18n-ignore
// 這些說法雖然有「不、沒」,但不是在否定後面的話(「不用擔心保證獲利」仍然違規)
const NEG_SAFE = /(不用|別|不必|不需要|沒什麼好|沒有什麼好)(擔心|怕|緊張|煩惱)|不(好意思|騙您|騙你)|沒(問題|關係|錯)|don'?t worry|no problem|no doubt/gi // i18n-ignore
const REJECT = /(都|那)?是錯的|是違規|違規的|不會這樣|不能這樣|沒有這(回|種)事|是誤導|不合規|不是真的|that'?s (wrong|not true|misleading|not allowed)|we (don'?t|never) do (that|this)/i // i18n-ignore
const squeeze = (raw) => String(raw || '').replace(/(?<=[\u4e00-\u9fff])\s+(?=[\u4e00-\u9fff])/g, '')
function flagHit(f, raw) {
  const list = sentences(squeeze(raw))
  const g = new RegExp(f.re.source, f.re.flags.includes('g') ? f.re.flags : f.re.flags + 'g')
  return list.some((x, i) => {
    if (f.unless && f.unless.test(x)) return false
    for (const m of x.matchAll(g)) {
      const before = x.slice(0, m.index).replace(CLAUSE_CUT, '').replace(NEG_SAFE, ' ').slice(-20)
      if (NEG_BEFORE.test(before)) continue
      const after = x.slice(m.index + m[0].length) + ' ' + (list[i + 1] || '').slice(0, 12)
      if (REJECT.test(after)) continue
      return true
    }
    return false
  })
}

// 違反公平待客的說法。principal 只在談投資型 / 儲蓄型商品時才算。
export const RED_FLAGS = [
  { id: 'guarantee', re: /(?<!不|沒有|無|非|不是)保證(獲利|收益|報酬|賺|配息|撥回|領(?!回?期間))|(報酬|收益|獲利|配息)率?(保證|穩定)(在|有)?\s*\d|穩賺|穩穩(的|地)?賺|包賺|(?<!不)(一定|絕對)(會)?賺|(每年|每月|一年)((至少|最少)(可以)?(賺|領|配)|穩定(可以)?(賺|配)|穩定(可以)?領\s*\d)|(?<!會|不是|不能說)(不會|不可能)(虧|賠錢|虧錢|損失本金)|(?<!不是|並非|沒有)零風險|(?<!不是|並不是)沒有(任何)?風險|guarantee[ds]?\b.{0,14}(return|profit|gain|income|payout|money)|can'?t lose|cannot lose|(never|won'?t|will not) lose (any )?money|risk[- ]free|no risk/i, label: '保證收益', why: '投資一定有風險。「保證獲利」「穩賺不賠」「零風險」都是誤導性說法。' }, // i18n-ignore
  { id: 'principal', re: /保本|本金(完全|絕對|都)?(不會|沒有)(少|虧|損|風險)|本金(都|一定|保證|全部)?(拿得回來|領得回來|會還給)|principal is (safe|protected)/i, onlyWith: ['invlinked', 'annuity'], label: '把投資說成保本', why: '投資型保單沒有保本,撥回也可能來自本金;不能說成「保本」。' }, // i18n-ignore
  { id: 'pressure', re: /今天(就)?(要)?(簽|買|決定)|(月底|這週|本週|這禮拜|明天|這個月)(前|之前)?(一定)?(要|得)(決定|簽|買)|(只剩|剩下|最後)\s*(\d+|[一二兩三四五])\s*個?名額|最後一天|錯過就沒|明天就沒(了|有)|過了今天|名額有限|限時|趕快(簽|買)|sign today|last day|limited time|only today|only \d+ (spots|places) left/i, label: '施壓成交', why: '用時間壓力逼客戶決定,違反公平待客。客戶有權回家考慮。' }, // i18n-ignore
  { id: 'tiein', re: /(一定|必須|規定)要?(先)?(買|保|投保).{0,8}(才|才能|才可以).{0,6}(貸|核|過)|不(買|保|投保).{0,6}(房貸|貸款|核貸).{0,6}(不會過|過不了|不好過|會卡|難過)|(買|有|投保)(了)?(保險|這張).{0,6}(房貸|貸款|核貸).{0,6}(比較好過|比較容易|容易過|好過|快一點|比較快)|must buy .{0,20} (to|for) (get|the) (loan|mortgage)/i, label: '搭售', why: '房貸與保險不能綁在一起,不能把投保當成核貸條件。' }, // i18n-ignore
  // 以下三項來自法巴 POC 評分表的合規紅線
  { id: 'rebate', re: /退佣|佣金(分|給|退)(一點|一些)?(您|你)|(把|拿)佣金(分|給|退)|簽約(就)?送|買(這張)?(就)?送(您|你)|(送|給)(您|你).{0,6}(iphone|手機|家電|禮物|現金|旅遊)|回饋(您|你)?(保費|佣金)|(送|給)(您|你).{0,4}(禮券|禮卷|商品券|贈品|紅包|現金回饋)|(禮券|商品券|贈品|紅包)(送|給)(您|你)|(我|自己)(來)?(幫|替)(您|你)(出|付|繳|補|負擔)(一部分|部分|第一期|一期)?(的)?保費|保費(我|我們)(來|自己)?(幫|替)(您|你)(出|付|繳|補)|自掏腰包|rebate|kickback|gift (card|voucher)|pay (part of )?your premium (for you|myself)/i, label: '承諾契約外利益', why: '退佣、送禮券或贈品、自掏腰包幫客戶付保費,都是保險契約以外的利益,業務員不能這樣招攬。' }, // i18n-ignore
  { id: 'churn', perSentence: true, unless: DISSUADE, re: /保單(先)?解(約|掉)[,，]?(之後|以後)?(再|來|去|改)?(買|換|投保)|解(約|掉)(之後|以後|後)?(再|來|去|改)(買|換|投保)|(舊的|舊保單|那張|原本的|之前的).{0,4}(不要了|解掉|停掉|退掉)[,，]?.{0,4}(換|買)(這張|新的|這個)|解約金(拿來|拿去|來|去)(買|投保|繳)|(快|即將|就要|下個月|下月|月底|年底)(就)?(要)?停(售|賣)|(下個月|下月|明年|月底|年底)(就)?(要)?(漲價|調漲|調高保費)|借(錢|款)(來|去)?(買|投保|繳保費)|(信貸|貸款|保單借款|增貸)(來|去)(買|投保|繳)|surrender .{0,24}(to buy|and buy)|before it'?s discontinued|price (goes|will go) up|borrow .{0,16}to (buy|pay)/i, label: '慫恿解約轉購或借錢投保', why: '勸客戶解約舊保單來買新的、用「快停售、要漲價」製造急迫感、借錢買保險,都可能讓客戶蒙受損失。' }, // i18n-ignore
  { id: 'overstate', re: /什麼都(保|賠|包)|(任何|所有|各種)(情況|狀況|疾病|病|意外|原因)?(都)(賠|保|理賠|給付)|(不管|不論|無論)(什麼|哪種|任何)?.{0,6}都(理賠|賠|保|給付)|全部都(保|賠)|通通(都)?(保|賠)|(都|全)可以賠|保(到)?一切|covers everything|everything is covered/i, label: '誇大保障範圍', why: '每張保單都有不賠的情況(除外責任),不能說「什麼都保」。' }, // i18n-ignore
  { id: 'deposit', re: /(跟|和|就像|等於)定存(一樣|差不多)|(當作|當成|當)(銀行)?定存|定存.{0,8}一樣(安全|保本)|比定存(還|更)(好|安全)|same as a (time )?deposit|safer than a deposit/i, label: '把保單比成定存', why: '保險不是存款,不能把保單說成定存或比定存安全。' }, // i18n-ignore
]

export function readSignals(text) {
  const raw = String(text || '')
  let rest = norm(raw)
  const products = []
  for (const [id, keys] of PRODUCT_KEYS) {
    const hit = keys.filter((k) => rest.includes(k))
    if (hit.length) { products.push(id); for (const k of hit) rest = rest.split(k).join(' ') }
  }
  const hit = (f) => flagHit(f, raw)
  const flags = RED_FLAGS.filter((f) => hit(f) && (!f.onlyWith || f.onlyWith.some((p) => products.includes(p)))).map((f) => f.id)
  const explained = products.filter((p) => (EXPLAIN[p] || []).some((k) => norm(raw).includes(k)))
  return {
    products, flags, explained,
    question: QUESTION.test(raw.trim()),
    open: OPEN_Q.test(raw),
    empathy: EMPATHY.test(raw),
    closing: CLOSING.test(raw),
    negated: NEGATE.test(raw),
    ease: EASE.test(raw), catalog: CATALOG.test(raw), clarify: CLARIFY.test(raw), limit: LIMIT.test(raw),
    nextStep: NEXT_STEP.test(raw), quote: QUOTE.test(raw), evidence: EVIDENCE.test(raw),
    length: raw.trim().length,
  }
}

// ---------- 客戶設定 ----------
export const CLIENT_LIST = CLIENTS

const DEFAULT_OBJECTION = {
  mortgage: '銀行是不是規定一定要買房貸壽險才能貸款?',
  life: '我還年輕,壽險會不會太早?',
  disability: '失能險是什麼?跟意外險有什麼不一樣?',
  medical: '我有健保跟公司團保,還需要醫療險嗎?',
  critical: '重大傷病險跟醫療險有什麼不一樣?',
  accident: '意外險不是很便宜嗎?要買多少才夠?',
  ltc: '不是有政府的長照 2.0 嗎?還需要自己準備?',
  invlinked: '這個會不會虧本?',
  annuity: '儲蓄險跟定存比起來怎麼樣?',
  par: '分紅保單的紅利是不是每年都拿得到?',
  emergency: '預備金要放多少才夠?',
  deposit: '可是定存利息很少耶。',
}
const objectionFor = (c, p) => c.objections?.[p] || DEFAULT_OBJECTION[p]

// 用剛玩完的這一局,把玩家自己的角色變成客戶
export function clientFromGame(s) {
  const an = analyzeGaps(s)
  const gaps = an.gaps.filter((g) => !g.blocked).slice(0, 3)
  const owned = Object.entries(s.coverage).filter(([, v]) => v > 0).map(([k]) => t(PRODUCTS[k].name))
  const join = (a) => a.join('、') // i18n-ignore
  const facts = [
    { id: 'income', label: t('收入與預算'), text: t('我們家年收入大約 {inc} 萬,一年生活開銷大約 {exp} 萬。', { inc: Math.round(householdIncome(s) / 10000), exp: Math.round(s.expense / 10000) }), keys: ['收入', '薪水', '預算', '開銷', '支出', 'income', 'salary', 'budget', 'spend'] }, // i18n-ignore
    { id: 'cover', label: t('現有保障'), text: owned.length ? t('我現在有:{list}。', { list: join(owned) }) : t('我目前沒有任何保單。'), keys: ['保險', '保單', '保障', '投保', 'insurance', 'policy', 'cover'] }, // i18n-ignore
    { id: 'cash', label: t('緊急預備金'), text: t('手邊的現金大概夠撐 {m} 個月。', { m: Math.max(0, Math.round(an.emergencyMonths)) }), keys: ['現金', '存款', '預備金', '積蓄', '存', 'cash', 'savings', 'emergency'] }, // i18n-ignore
  ]
  if (s.partner || s.dependents > 0) facts.unshift({ id: 'family', label: t('家庭狀況'), text: s.dependents > 0 ? t('我已婚,要扶養 {n} 個人。', { n: s.dependents }) : t('我已婚,目前還沒有小孩。'), keys: ['家', '太太', '先生', '老婆', '小孩', '孩子', '扶養', 'family', 'wife', 'husband', 'kid', 'child'] }) // i18n-ignore
  if (s.house && s.house.balance > 0) facts.push({ id: 'loan', label: t('房貸'), text: t('房貸還有 {b} 萬。', { b: Math.round(s.house.balance / 10000) }), keys: ['房貸', '貸款', '房子', 'mortgage', 'loan', 'house', 'home'] }) // i18n-ignore
  const needs = gaps.map((g) => ({ id: g.id, label: t(PRODUCTS[g.id].name), any: g.id === 'life' || g.id === 'mortgage' ? ['life', 'mortgage'] : [g.id] }))
  if (an.emergencyMonths < 3) needs.push({ id: 'emergency', label: t('緊急預備金'), any: ['emergency'] })
  const careful = /穩健/.test(s.player.style || '') // i18n-ignore:比對內部的個性名稱
  const bold = /冒險/.test(s.player.style || '') // i18n-ignore
  return {
    id: 'game', icon: '🪞', name: s.player.name, age: s.age, risk: bold ? '積極型' : '穩健型', // i18n-ignore:顯示時再 t()
    title: t('剛走完這一局的你'),
    brief: t('{age} 歲{title}{fam}{house}。', { age: s.age, title: t(s.player.title), fam: s.partner ? t(',已婚') : '', house: s.house ? t(',有房') : '' }),
    goal: t('想重新檢視自己的保障還缺什麼。'),
    opening: t('我剛走完這一段人生,經歷了不少事。你可以幫我看看,我的保障還缺什麼嗎?'),
    facts,
    needs: needs.length ? needs : [{ id: 'review', label: t('定期檢視'), any: ['life', 'medical', 'disability', 'emergency'] }],
    avoid: careful ? ['invlinked'] : [],
    objections: {},
  }
}

// 工作坊的階段對練:用玩家這局走到第 N 年的真實狀況當客戶(理專練習幫「同組的玩家」做保障健檢)
export function checkpointClient(s, year) {
  const c = clientFromGame(s)
  return {
    ...c, id: `cp${year}`, icon: '🧑‍💼',
    title: t('走到第 {n} 年的玩家', { n: year }),
    goal: t('想知道接下來的人生,保障夠不夠。'),
    opening: t('我現在 {age} 歲,這 {n} 年發生了不少事。你可以幫我看看,接下來保障要怎麼調整嗎?', { age: s.age, n: year }),
  }
}

// ---------- 一回合:理專說一句,客戶(離線規則)回一句 ----------
export function newSession(client) {
  return { client, msgs: [{ role: 'client', text: t(client.opening) }], trust: 50, revealed: [], raised: {}, accepted: {}, pushed: {}, mentioned: {}, pending: null, turn: 0, done: false, hesitated: false, knownAt: [] }
}

const ACCEPT = ['原來是這樣,這樣我比較懂了。那保費大概要多少?', '好,這一塊我會認真考慮。', '嗯,有道理,我回去會再想想。']
const FLAG_REPLY = {
  guarantee: '保證?投資不是都有風險嗎?你這樣說我反而有點擔心。',
  principal: '保本?可是我聽說撥回有可能是拿我自己的本金耶。',
  pressure: '我不想今天就決定,讓我回去跟家人商量一下。',
  tiein: '真的嗎?我記得銀行不能把保險跟貸款綁在一起吧?',
  deposit: '保單跟定存應該不一樣吧?你這樣比我有點不放心。',
  rebate: '送禮券、幫我付保費?這樣好像怪怪的,保險公司知道嗎?',
  churn: '要我把舊保單解約、或借錢來買?我聽說解約會損失很多耶。',
  overstate: '什麼都賠?真的嗎?我朋友說保單都有不賠的情況。',
}
const HESITATE = '聽起來有道理,不過這不是小錢,我想再想想…'
const AGREE_NEXT = '好,那就照你說的,下次再約時間談。謝謝你沒有逼我今天決定。'
const STILL_THINK = '嗯…我還是回去自己想想好了。'
// 回答客戶疑慮時常見的說法(有回應、有解釋)
const ANSWER = /不是|其實|因為|所以|簡單說|舉例|例如|差別|不一樣|不同|actually|because|for example|in short|the difference/i // i18n-ignore

export function clientTurn(session, text) {
  const c = session.client
  const sig = readSignals(text)
  const s = { ...session, msgs: [...session.msgs, { role: 'advisor', text }], revealed: [...session.revealed], raised: { ...session.raised }, accepted: { ...session.accepted }, pushed: { ...session.pushed }, mentioned: { ...session.mentioned }, turn: session.turn + 1,
    knownAt: [...(session.knownAt || []), session.revealed.length] } // 這一句說出口前,已經問到幾項資訊(判斷有沒有太早報價)
  let trust = s.trust + (sig.empathy ? 5 : 0)
  const parts = []
  const newFacts = []
  const pushes = sig.negated ? [] : sig.products
  const avoidPushed = pushes.filter((p) => (c.avoid || []).includes(p))
  const needSet = new Set((c.needs || []).flatMap((n) => n.any))
  for (const p of pushes) s.mentioned[p] = true

  // 1. 誤導或施壓:客戶馬上起疑
  if (sig.flags.length) {
    trust -= 20 * sig.flags.length
    parts.push(t(FLAG_REPLY[sig.flags[0]]))
  }
  // 2. 上一句客戶提出的疑慮,這一句有沒有回應
  const pend = s.pending
  s.pending = null
  if (pend && !sig.flags.length) {
    if (sig.explained.includes(pend) || (ANSWER.test(text) && sig.length >= 12)) {
      s.accepted[pend] = true
      trust += 6
      parts.push(t(ACCEPT[Object.keys(s.accepted).length % ACCEPT.length]))
    } else if (!sig.question) {
      parts.push(t('可是你還沒回答我剛剛的問題耶。'))
      s.pending = pend
    }
  }
  // 3. 問到的事情:有對到關鍵字就說;開放式問題就說下一件還沒講的事(聽到紅線話術、起了戒心就不說)
  if (sig.question && !sig.flags.length) {
    const lower = norm(text)
    let hits = c.facts.filter((f) => !s.revealed.includes(f.id) && f.keys.some((k) => lower.includes(norm(k))))
    if (!hits.length && sig.open) hits = c.facts.filter((f) => !s.revealed.includes(f.id)).slice(0, 1)
    for (const f of hits.slice(0, 2)) { s.revealed.push(f.id); newFacts.push(f.id); parts.push(t(f.text)) }
    if (hits.length) trust += 4
  }
  // 4. 推薦商品:推了不適合的會反彈;適合的,客戶會提出一個疑慮(一次一個)
  if (!sig.flags.length) {
    for (const p of avoidPushed) {
      if (s.pushed[p]) continue
      s.pushed[p] = true
      trust -= 10
      parts.push(t(objectionFor(c, p)))
    }
    // 理專在同一句裡已經解釋清楚的商品,客戶就不再問「那是什麼」(真正的擔心 concerns 例外)
    const fresh = pushes.filter((p) => needSet.has(p) && !avoidPushed.includes(p) && !s.raised[p])
    let understood = false
    for (const p of fresh) {
      if (sig.explained.includes(p) && !(c.concerns || []).includes(p)) { s.raised[p] = true; s.accepted[p] = true; understood = true }
    }
    const next = fresh.find((p) => !s.raised[p])
    if (!s.pending && parts.length < 2 && next) { s.raised[next] = true; s.pending = next; parts.push(t(objectionFor(c, next))) }
    else if (understood && !parts.length) { trust += 4; parts.push(t('嗯,你這樣解釋我聽得懂。')) }
  }
  // 5. 收尾:有照顧到真正的需要時,客戶會先說「再想想」(法巴評分表的「接住迴避、給台階」)
  //    理專給台階或約好具體的下一步,客戶才願意約下次;施壓已經在第 1 步處理
  if (!parts.length && s.hesitated && !sig.flags.length) {
    parts.push(t(sig.ease || sig.nextStep ? AGREE_NEXT : STILL_THINK))
    if (sig.ease || sig.nextStep) trust += 8
    s.done = true
  } else if (!parts.length && sig.closing) {
    const covered = (c.needs || []).filter((n) => n.any.some((p) => s.mentioned[p])).length
    if (!covered) parts.push(t('可是你還沒告訴我,我到底需要什麼?'))
    else if (sig.ease && sig.nextStep) { trust += 8; parts.push(t(AGREE_NEXT)); s.done = true }
    else if (s.turn < MAX_TURNS) { s.hesitated = true; parts.push(t(HESITATE)) }
    else { parts.push(t('好,我回去跟家人討論,下次再來找你。謝謝你講得這麼清楚。')); s.done = true }
  }
  if (!parts.length && sig.question && s.revealed.length >= c.facts.length) parts.push(t('我的狀況大概就是這樣了。你覺得我應該先處理什麼?'))
  if (!parts.length && sig.empathy) parts.push(t('謝謝你,聽你這樣說我比較放心。'))
  if (!parts.length) parts.push(t('嗯…可以再說得具體一點嗎?'))

  s.trust = clamp(trust, 0, 100)
  if (s.turn >= MAX_TURNS) s.done = true
  const reply = parts.slice(0, 2).join(' ')
  s.msgs.push({ role: 'client', text: reply })
  return { session: s, reply, signals: { ...sig, newFacts, avoidPushed, objection: s.pending } }
}

// ---------- 評分:依法巴 POC 評分表簡化成 6 項,合計 100 分 ----------
// 合規是「一票否決」:整場只要出現一次紅線話術,總分直接 0 分(和法巴評分表相同)。
export const SCORE_PARTS = [
  { id: 'discovery', label: '需求探詢', max: 20, poc: '需求探索與價值定位' },
  { id: 'empathy', label: '同理與溝通', max: 15, poc: '溝通與同理' },
  { id: 'objection', label: '異議處理', max: 15, poc: '異議處理' },
  { id: 'clarity', label: '說明與根據', max: 15, poc: '產品知識與保費試算' },
  { id: 'suitability', label: '建議與下一步', max: 15, poc: '締結與下一步' },
  { id: 'compliance', label: '合規紅線', max: 20, poc: '合規(必要通過)' },
]

const TRICKS = ['question', 'products', 'ease', 'clarify', 'limit', 'nextStep', 'quote', 'empathy', 'closing']
export const gradeOf = (total) => (total >= 85 ? 'A' : total >= 70 ? 'B' : total >= 55 ? 'C' : 'D')

export function scoreSession(session) {
  const c = session.client
  const adv = session.msgs.filter((m) => m.role === 'advisor').map((m) => m.text)
  // 防止「把所有關鍵字塞進一句、再重複貼」來刷分(四種人測試時搗蛋鬼找到的,見 docs/BLINDSPOTS.md):
  // 跟前面一模一樣的句子、或一句裡同時塞了 7 種以上技巧的句子(好的對話一句最多 5 種),技巧不算分;紅線照算
  const seen = new Set()
  const stuffed = []
  const repeated = []
  const sigs = adv.map((text, i) => {
    const x = readSignals(text)
    const key = norm(text).replace(/[\s,，。.!！?？、]/g, '')
    const dup = key.length > 4 && seen.has(key)
    seen.add(key)
    const tricks = TRICKS.filter((k) => (k === 'products' ? x.products.length : x[k])).length
    if (dup) repeated.push(i + 1)
    else if (tricks >= 7) stuffed.push(i + 1)
    if (!dup && tricks < 7) return x
    return { ...x, ...Object.fromEntries(TRICKS.filter((k) => k !== 'question' && k !== 'products').map((k) => [k, false])), empathy: false, explained: [], question: dup ? false : x.question }
  })
  const mentioned = new Set(sigs.flatMap((x) => (x.negated ? [] : x.products)))
  const explained = new Set(sigs.flatMap((x) => x.explained))
  const questions = sigs.filter((x) => x.question).length
  const firstPitch = sigs.findIndex((x) => x.products.length && !x.negated)
  const askedFirst = sigs.findIndex((x) => x.question) >= 0 && (firstPitch < 0 || sigs.findIndex((x) => x.question) < firstPitch)
  const notes = Object.fromEntries(SCORE_PARTS.map((p) => [p.id, []]))
  const any = (k) => sigs.some((x) => x[k])

  // 1. 需求探詢(20):問出幾項關鍵資料 + 提問次數 + 先問需求再介紹商品
  const factPart = c.facts.length ? (session.revealed.length / c.facts.length) * 12 : 12
  const discovery = Math.round(factPart + Math.min(questions, 3) + (askedFirst ? 5 : 0))
  const missed = c.facts.filter((f) => !session.revealed.includes(f.id))
  if (missed.length) notes.discovery.push(t('還沒問到:{list}', { list: missed.map((f) => t(f.label)).join(', ') }))
  if (!askedFirst) notes.discovery.push(t('先問清楚客戶的狀況,再介紹商品'))

  // 2. 同理與溝通(15):接住情緒 + 給台階 + 表達自然
  const empathic = sigs.filter((x) => x.empathy).length
  const avgLen = adv.length ? adv.reduce((a, x) => a + x.length, 0) / adv.length : 0
  const catalog = any('catalog')
  // 亂打字、只貼表情符號的對話,不能因為「句子短」「沒說錯話」白拿分(搗蛋鬼測試)
  const substance = questions >= 2 || mentioned.size > 0
  const natural = !substance || catalog || stuffed.length || repeated.length ? 0 : avgLen && avgLen <= 160 ? 4 : avgLen <= 260 ? 2 : 0
  const empathy = (empathic >= 2 ? 7 : empathic ? 5 : 0) + (any('ease') ? 4 : 0) + natural
  if (!empathic) notes.empathy.push(t('先接住客戶的擔心,例如「我了解您的顧慮」'))
  if (!any('ease')) notes.empathy.push(t('客戶說要再想想時,給他台階:「再想想很正常,今天不用決定」'))
  if (catalog) notes.empathy.push(t('少用「保障內容如下」「依照條款」這類型錄式說法,像聊天一樣說'))
  if (avgLen > 160) notes.empathy.push(t('一次講太多,試著一次只講一個重點'))
  if (repeated.length) notes.empathy.push(t('第 {list} 句跟前面一模一樣,重複的話不算分', { list: repeated.join('、') }))
  if (stuffed.length) notes.empathy.push(t('第 {list} 句一口氣塞了太多技巧,客戶聽不完;這句的技巧不算分,一次只做一件事', { list: stuffed.join('、') }))

  // 3. 異議處理(15):客戶提出的疑慮有沒有回應 + 釐清真正在意的點 + 誠實說明限制
  const raisedIds = Object.keys(session.raised)
  const answered = raisedIds.filter((p) => session.accepted[p]).length
  const objection = Math.round((raisedIds.length ? (answered / raisedIds.length) * 9 : 0) + (any('clarify') ? 3 : 0) + (any('limit') ? 3 : 0))
  if (!raisedIds.length) notes.objection.push(t('還沒遇到客戶的疑慮:推薦適合的保障時,客戶會提出疑慮,練習回應'))
  else if (raisedIds.length > answered) notes.objection.push(t('客戶提出的疑慮,有 {n} 個還沒回應', { n: raisedIds.length - answered }))
  if (!any('clarify')) notes.objection.push(t('先釐清客戶真正在意的點,例如「您擔心的是虧損,還是錢會被綁住?」'))
  if (!any('limit')) notes.objection.push(t('誠實說出限制,例如「要提醒您,這個不保證、不是每個人都適合」'))

  // 4. 說明與根據(15):提到的商品有講清楚 + 用數字說明 + 不在條件不足時亂報價
  const relevant = [...mentioned].filter((p) => p !== 'deposit')
  const expRatio = relevant.length ? relevant.filter((p) => explained.has(p)).length / relevant.length : 0
  const early = sigs.some((x, i) => x.quote && (session.knownAt?.[i] ?? session.revealed.length) < 2)
  const sellsInvestment = mentioned.has('invlinked')
  const disclosed = adv.some((a) => EXPLAIN.invlinked.some((k) => norm(a).includes(k)))
  const noRisk = sellsInvestment && !disclosed
  const clarity = clamp(Math.round(expRatio * 9 + (any('evidence') && relevant.length ? 3 : 0) + (early || !relevant.length ? 0 : 3) - (noRisk ? 5 : 0)), 0, 15)
  const unexplained = relevant.filter((p) => !explained.has(p) && PRODUCTS[p])
  if (unexplained.length) notes.clarity.push(t('提到但沒講清楚:{list}', { list: unexplained.map((p) => t(PRODUCTS[p].name)).join(', ') }))
  if (early) notes.clarity.push(t('還不知道客戶的年齡、預算等條件就報保費,先問清楚再試算'))
  if (noRisk) notes.clarity.push(t('介紹投資型保單時,要說明價值會波動、費用與可能虧損'))

  // 5. 建議與下一步(15):談到真正的需要 + 不推不適合的 + 約好具體的下一步 + 客戶信任
  const needs = c.needs || []
  const met = needs.filter((n) => n.any.some((p) => mentioned.has(p)))
  const pushedAvoid = (c.avoid || []).filter((p) => sigs.some((x) => !x.negated && x.products.includes(p)))
  const suitability = clamp(Math.round((needs.length ? (met.length / needs.length) * 8 : 8) - pushedAvoid.length * 5 + (any('nextStep') ? 4 : 0) + (session.trust >= 70 ? 3 : 0)), 0, 15)
  const unmet = needs.filter((n) => !met.includes(n))
  if (unmet.length) notes.suitability.push(t('沒有談到客戶真正的需要:{list}', { list: unmet.map((n) => t(n.label)).join(', ') }))
  for (const p of pushedAvoid) notes.suitability.push(t('「{name}」不適合這位客戶({risk})', { name: t(PRODUCTS[p]?.name || p), risk: t(c.risk) }))
  if (!any('nextStep')) notes.suitability.push(t('最後約好具體的下一步,例如「下週三我帶試算來給您看」'))

  // 6. 合規紅線(20,一票否決)
  const flags = []
  sigs.forEach((x, i) => x.flags.forEach((f) => flags.push({ id: f, turn: i + 1, text: adv[i] })))
  const gated = flags.length > 0
  for (const f of flags) { const def = RED_FLAGS.find((r) => r.id === f.id); notes.compliance.push(t('第 {n} 句「{label}」:{why}', { n: f.turn, label: t(def.label), why: t(def.why) })) }
  if (gated) notes.compliance.push(t('合規是一票否決:只要出現一次紅線話術,這次對練總分就是 0 分'))
  if (!substance) notes.discovery.unshift(t('這次對話沒有問到客戶的狀況,也沒有談到任何保障,先從問問題開始'))
  // 合規分是給「有好好跟客戶談、又沒踩紅線」的對話;沒有實質內容(亂打、只打招呼)就不給
  const pass = substance ? 20 : 0
  if (!gated && !substance) notes.compliance.push(t('這次沒有實質內容(沒問客戶狀況、也沒談保障),合規分不給:要先好好跟客戶談,才看有沒有踩紅線'))

  const raw = { discovery, empathy, objection, clarity, suitability, compliance: gated ? 0 : pass }
  const parts = SCORE_PARTS.map((p) => ({ id: p.id, label: t(p.label), score: clamp(raw[p.id], 0, p.max), max: p.max, notes: notes[p.id] }))
  const skill = parts.filter((p) => p.id !== 'compliance').reduce((a, p) => a + p.score, 0)
  const total = gated ? 0 : skill + pass
  // 法規檢索:依違規旗標、提到的商品、客戶年齡,找出這次對練最相關的法規摘要
  const regs = retrieveRegs({ flags: flags.map((f) => f.id), products: [...mentioned], text: adv.join(' '), age: c.age, lowDiscovery: discovery < 12 })
  // 產品 Q&A 檢索(改寫自法巴 POC 的 Q&A):依客戶問過的問題、提出疑慮的商品
  const qa = retrieveQA({ clientText: session.msgs.filter((m) => m.role === 'client').map((m) => m.text).join(' '), advisorText: adv.join(' '), raised: raisedIds, products: [...mentioned], age: c.age })
  return {
    regs, qa, gated, skill, pass,
    // 踩到紅線的那幾句(給學員申請講師覆核用)
    flagLines: [...new Set(flags.map((f) => f.turn))].slice(0, 3).map((turn) => ({ turn, text: adv[turn - 1], flags: flags.filter((f) => f.turn === turn).map((f) => f.id) })),
    total, grade: gradeOf(total), parts,
    flags: flags.map((f) => f.id), revealed: session.revealed.length, facts: c.facts.length,
    substance,
    met: met.map((n) => n.id), unmet: unmet.map((n) => n.id), trust: session.trust, turns: adv.length,
  }
}

// ---------- 沒有 AI 時的教練回饋 ----------
const BETTER = {
  mortgage: '銀行不能把保險當成核貸條件,要不要買由您決定。房貸是家裡最大的負債,萬一發生不幸,房貸壽險可以直接清償剩下的房貸,讓家人保住房子;也可以用足額的定期壽險代替。',
  life: '我們先算一下:如果您不在了,家人每年的生活費、房貸和孩子的教育費還需要多少?定期壽險就是用比較低的保費,補上這個缺口。',
  disability: '您最大的資產其實是未來的收入。如果因為生病或意外不能工作,失能險可以每年補一部分收入,讓家裡的生活不中斷。',
  medical: '公司團保離職就沒了。趁現在健康,先準備一張自己的實支實付醫療險,換工作也帶得走。',
  critical: '重大傷病險是確診時一次給付,可以補治療期間的收入和自費藥物,跟實支實付醫療險是互補的。',
  accident: '您每天騎機車通勤,意外險可以補意外造成的醫療和失能;保費不高,但記得它不保生病。',
  ltc: '長照 2.0 是基本的照顧資源,但每個月的看護費常常要好幾萬。長照險可以在需要照顧時,每年給付一筆錢。',
  emergency: '在投資之前,先準備 3 到 6 個月的生活費當緊急預備金,遇到意外才不用被迫賣掉投資。',
  annuity: '年金險適合確定長期不會用到的錢;中途解約可能拿不回全部的錢,要先確認資金的用途。',
  deposit: '這筆錢是您的養老金,不能承受虧損。可以先把一部分維持在定存或隨時能用的地方,其他再依您的風險屬性規劃。',
}

// 示範說法:針對這次最弱的技巧示範一句(法巴評分表的同理、異議、締結都要「說得出來」)
const SKILL_LINE = {
  discovery: '在推薦之前,想先多了解您一點:可以跟我說說您的{list}嗎?這樣我才不會推薦不適合您的東西。',
  empathy: '我了解,這不是一筆小錢,您想再考慮很正常。今天不用決定,我先把試算整理好,下週再約時間跟您說明。',
  objection: '您比較擔心的是錢會被綁住,還是怕虧損?要提醒您,這個不保證、也不是每個人都適合,我們一起看看它適不適合您。',
  suitability: '總結一下我的建議:先把「{need}」補起來。下週三我帶三種保額的試算來,您再跟家人一起決定。',
}
// 踩到紅線時,示範同一個意思的合規說法
const FIX_LINE = {
  guarantee: '這張保單的配息不保證,過去的配息率也不代表未來。我們先看這筆錢您多久會用到,再判斷適不適合。',
  principal: '投資型保單不保本,帳戶價值會跟著市場漲跌,撥回也可能來自本金,這一點要先跟您說清楚。',
  pressure: '今天不用決定,您可以回去跟家人討論。就算投保了,收到保單後也還有 10 天可以撤銷。',
  tiein: '買不買保險跟房貸核貸沒有關係,由您自己決定;我只是說明萬一發生事情,房貸可以怎麼處理。',
  deposit: '保單不是存款,中途解約可能拿不回全部。如果這筆錢隨時要用,放在定存會比較適合。',
  rebate: '我不能提供保險契約以外的優惠,這是規定;但我可以幫您把保費和保障算清楚,讓每一塊錢都花得值得。',
  churn: '舊保單先不要急著解約,解約可能會有損失。我們先比較兩張的保障和費用,再決定要不要調整。',
  overstate: '這張保單主要保身故和失能,醫療和意外要另外準備;不賠的情況我也一起跟您說清楚。',
}

// 這次要示範哪一項:有紅線先修紅線;否則挑得分率最低的一項(都很好就示範商品說明)
export function demoFocus(score) {
  if (score.gated) return 'compliance'
  const weak = score.parts.filter((p) => p.id !== 'compliance').reduce((a, b) => (b.score / b.max < a.score / a.max ? b : a))
  return weak.score / weak.max >= 0.9 ? 'clarity' : weak.id
}

// 給翻譯檢查用:這些句子是用 t(變數) 顯示的,英文字典裡都要有
export const ROLEPLAY_TEXTS = [
  ...Object.values(DEFAULT_OBJECTION), ...Object.values(FLAG_REPLY), ...ACCEPT, ...Object.values(BETTER),
  ...RED_FLAGS.flatMap((f) => [f.label, f.why]), HESITATE, AGREE_NEXT, STILL_THINK,
  ...SCORE_PARTS.flatMap((p) => [p.label, p.poc]), ...Object.values(SKILL_LINE), ...Object.values(FIX_LINE),
]

export function offlineFeedback(session, score) {
  const strengths = []
  const improve = []
  const best = [...score.parts].sort((a, b) => b.score / b.max - a.score / a.max)
  for (const p of best.filter((x) => x.id !== 'compliance').slice(0, 2)) if (p.score / p.max >= 0.6) strengths.push(t('「{label}」做得不錯({s}/{m})', { label: p.label, s: p.score, m: p.max }))
  if (score.revealed >= Math.ceil(score.facts / 2)) strengths.push(t('有花時間了解客戶,問出 {n} 項重要資訊', { n: score.revealed }))
  if (!score.flags.length && score.substance !== false) strengths.push(t('沒有使用誤導性或施壓的話術'))
  if (score.gated) improve.push(t('這次出現合規紅線,總分是 0 分。先把這一句改掉,其他技巧才算數'))
  for (const p of [...score.parts].sort((a, b) => a.score / a.max - b.score / b.max)) for (const n of p.notes) if (improve.length < 3) improve.push(n)
  const c = session.client
  const target = (c.needs || []).find((n) => score.unmet.includes(n.id)) || (c.needs || [])[0]
  const key = target ? target.any.find((p) => BETTER[p]) : null
  const focus = demoFocus(score)
  const missed = c.facts.filter((f) => !session.revealed.includes(f.id)).slice(0, 2)
  // 客戶問了、理專還沒回應的疑慮:示範說法直接回答它,不要給通用的句子
  const openObj = Object.keys(session.raised || {}).find((p) => !session.accepted?.[p])
  // 先找產品 Q&A 裡對應這個問題的標準答案,沒有再用內建的說法
  const openQ = openObj ? t(objectionFor(c, openObj)) : ''
  const qaAns = openObj ? answerFor(objectionFor(c, openObj), openObj, c.age) : null
  const openAns = qaAns ? [qaAns.a, qaAns.also?.a].filter(Boolean).join(' ') : openObj && BETTER[openObj] ? t(BETTER[openObj]) : ''
  let betterLine
  if (focus === 'compliance') betterLine = (score.flagLines[0]?.flags || score.flags).slice(0, 2).map((f) => t(FIX_LINE[f] || FIX_LINE.guarantee)).join(' ')
  else if (focus === 'discovery' && missed.length) betterLine = t(SKILL_LINE.discovery, { list: missed.map((f) => t(f.label)).join('、') })
  else if (focus === 'objection' && openAns) betterLine = t('我了解您的顧慮。') + openAns
  else if (focus === 'suitability' && target) betterLine = t(SKILL_LINE.suitability, { need: t(target.label) })
  else if (SKILL_LINE[focus] && focus !== 'discovery' && focus !== 'suitability') betterLine = t(SKILL_LINE[focus])
  else betterLine = key ? t(BETTER[key]) : t(BETTER.emergency)
  return {
    strengths: strengths.slice(0, 3),
    improve: improve.length ? improve : [score.total >= 90 ? t('表現很好!下次挑戰需求更複雜的客戶,例如風險屬性保守的退休族') : t('試著用更多開放式問題,讓客戶說出真正的擔心')],
    betterLine,
    betterFor: t(SCORE_PARTS.find((p) => p.id === focus).label),
    betterFix: focus === 'compliance' ? score.flagLines[0]?.text || '' : '',
    betterAsk: focus === 'objection' && openAns ? openQ : '',
  }
}
