// AI 評語:法巴 POC 評分表裡「要理解語意、規則判斷不了」的細項,交給 AI 寫成文字評語。
// 分數仍然全部由 roleplay.js 的規則計算,AI 評語不會改分數,也不會被存進分數或主管後台。
// 為了避免 AI 亂講,每則評語都要引用學員說過的原句:伺服器和瀏覽器都會檢查原句真的出現在對話裡,
// 找不到就丟掉;評語裡出現分數、等第也丟掉。
import { t } from '../i18n.js'

// poc:對應法巴 POC 評分表的面向與細項;look:請 AI 看什麼
export const INSIGHT_ITEMS = [
  { id: 'genuine', label: '同理是不是真心', poc: '溝通與同理 · 接住情緒', look: '同理是針對客戶說的事,還是套話;有沒有否定或忽略客戶的擔心' },
  { id: 'ownWords', label: '用客戶自己的話', poc: '需求探索 · 命中痛點', look: '有沒有引用客戶說過的狀況(家人、收入、房貸、想做的事),把需求和商品連起來' },
  { id: 'structure', label: '說明有沒有條理', poc: '需求探索 · 有結構地回應', look: '說明時有沒有分點、先講結論,還是一口氣堆名詞' },
  { id: 'realConcern', label: '找到真正在意的點', poc: '異議處理 · 找到真正在意的', look: '有沒有問出客戶疑慮背後真正擔心的事,並確認疑慮已經解決' },
  { id: 'accuracy', label: '數字與條款說得對不對', poc: '產品知識 · 正確處理保費', look: '提到的金額、比例、條款是否和客戶條件相符,有沒有說錯或誇大' },
  { id: 'tone', label: '推進時有沒有給壓力', poc: '締結與下一步 · 明確建議並推進', look: '客戶說要再想想之後,理專是尊重,還是繼續推' },
]
const IDS = new Set(INSIGHT_ITEMS.map((x) => x.id))

// 比對原句時忽略空白、全形半形標點的差異
const flat = (s) => String(s || '').toLowerCase().replace(/[\s,，。.!！?？、;；:：「」『』"'“”‘’()（）…~～-]/g, '')
// 評語裡不能出現分數或等第(AI 不決定分數)
const SCORE_LIKE = /\d+\s*(分|點|points?\b|pts?\b|\/\s*\d+)|[A-D]\s*級|等第|grade\s*[A-D]\b|score of/i // i18n-ignore

// 清理 AI 回傳的評語:只留已知細項、原句真的出現在理專說的話裡、沒有分數的評語;每個細項最多一則,共最多 4 則
export function cleanInsights(raw, advisorLines = [], S = (x, n) => String(x ?? '').slice(0, n)) {
  const said = flat(advisorLines.join(''))
  const seen = new Set()
  const out = []
  for (const x of Array.isArray(raw) ? raw : []) {
    const item = String(x?.item || '')
    if (!IDS.has(item) || seen.has(item)) continue
    const quote = S(x?.quote, 60).trim()
    const comment = S(x?.comment, 80).trim()
    const q = flat(quote)
    if (q.length < 4 || !said.includes(q)) continue
    if (!comment || SCORE_LIKE.test(comment)) continue
    seen.add(item)
    out.push({ item, good: x?.good === true, quote, comment })
    if (out.length >= 4) break
  }
  return out
}

export const insightLabel = (id) => t(INSIGHT_ITEMS.find((x) => x.id === id)?.label || id)

// 給翻譯檢查與提示詞用
export const INSIGHT_TEXTS = INSIGHT_ITEMS.flatMap((x) => [x.label, x.poc, x.look])
