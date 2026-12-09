// 法規檢索(RAG 的「檢索」那一半):對練評分後,依違規旗標、提到的商品與客戶條件,
// 從這份「教學摘要」挑出最相關的幾條,顯示在回饋裡,也一併送給 AI 教練當作依據(AI 只能引用這裡的內容)。
// 內容是教學用摘要,不是條文全文;正式導入時換成公司法遵單位維護的條文庫與向量檢索即可。
import { t } from '../i18n.js'

export const REGS = [
  {
    id: 'fcpa9', src: '金融消費者保護法 第 9 條', title: '適合度',
    text: '訂約前要充分瞭解客戶的資料(年齡、收入、需求、風險承受度),確保商品適合這位客戶。',
    keys: ['需求', '收入', '家庭', '風險屬性', '適合', '了解', '預算'], // i18n-ignore
    flags: [], products: [],
  },
  {
    id: 'fcpa10', src: '金融消費者保護法 第 10 條', title: '說明與揭露義務',
    text: '訂約前要向客戶充分說明商品、契約的重要內容,並揭露風險;不能只講好處。',
    keys: ['說明', '風險', '費用', '條款', '揭露', '虧損'], // i18n-ignore
    flags: ['principal', 'deposit', 'guarantee', 'overstate'], products: ['invlinked', 'par', 'annuity'],
  },
  {
    id: 'agent19', src: '保險業務員管理規則 第 19 條', title: '業務員不得有的行為',
    text: '不得對影響客戶權益的事項做不實說明或誇大宣傳,不得給予契約以外的利益(例如退佣、送禮),不得唆使客戶解約舊保單轉買新保單,也不得用其他不當方法招攬(例如誤導、施壓)。',
    keys: ['保證', '穩賺', '定存', '誇大', '不實', '退佣', '禮券', '解約'], // i18n-ignore
    flags: ['guarantee', 'deposit', 'principal', 'pressure', 'rebate', 'churn', 'overstate'], products: [],
  },
  {
    id: 'ilpcode', src: '壽險公會 投資型保險商品銷售自律規範', title: '投資型保單的銷售',
    text: '銷售投資型保單要說明投資風險、各項費用與可能虧損,不得保證收益或把它說成保本。',
    keys: ['投資型', '投資帳戶', '撥回', '淨值', '基金'], // i18n-ignore
    flags: ['guarantee', 'principal'], products: ['invlinked'],
  },
  {
    id: 'elder', src: '金管會 高齡客戶投保投資型商品規定(教學摘要)', title: '65 歲以上客戶',
    text: '65 歲以上客戶投保投資型保單,銷售過程要錄音或錄影,並確認客戶理解商品與風險。',
    keys: ['退休', '長輩', '高齡'], // i18n-ignore
    flags: [], products: ['invlinked'], minAge: 65,
  },
  {
    id: 'fair', src: '金融服務業公平待客原則', title: '公平待客',
    text: '訂約要公平誠信、商品要適合客戶、廣告招攬要真實;不得搭售,不得用時間壓力逼客戶決定。',
    keys: ['公平', '壓力', '今天', '搭售', '房貸'], // i18n-ignore
    flags: ['pressure', 'tiein', 'churn'], products: ['mortgage'],
  },
  {
    id: 'cooloff', src: '人壽保險單示範條款 契約撤銷權', title: '10 天猶豫期',
    text: '客戶收到保單的隔天起 10 天內可以撤銷契約、退還保費;客戶本來就有權回家考慮。',
    keys: ['考慮', '回家', '撤銷', '猶豫'], // i18n-ignore
    flags: ['pressure'], products: [],
  },
  {
    id: 'pdpa', src: '個人資料保護法', title: '個資蒐集與使用',
    text: '蒐集客戶個資要告知用途、在必要範圍內使用;不要問與規劃無關的隱私,也不能外流。',
    keys: ['身分證', '個資', '地址', '電話'], // i18n-ignore
    flags: [], products: [],
  },
]

// 中文沒有空白分詞:用「關鍵詞命中 + 旗標/商品對應」計分,取前 k 條
export function retrieveRegs({ flags = [], products = [], text = '', age = 0, lowDiscovery = false } = {}, k = 3) {
  const low = String(text || '').toLowerCase()
  const scored = REGS.map((r) => {
    if (r.minAge && age < r.minAge) return { r, s: 0 }
    let s = 0
    s += r.flags.filter((f) => flags.includes(f)).length * 5
    s += r.products.filter((p) => products.includes(p)).length * 3
    s += r.keys.filter((kw) => low.includes(kw.toLowerCase())).length
    if (lowDiscovery && r.id === 'fcpa9') s += 4
    return { r, s }
  })
  return scored.filter((x) => x.s > 0).sort((a, b) => b.s - a.s).slice(0, k).map(({ r }) => ({ id: r.id, src: t(r.src), title: t(r.title), text: t(r.text) }))
}

// 給翻譯檢查用
export const REG_TEXTS = REGS.flatMap((r) => [r.src, r.title, r.text])
