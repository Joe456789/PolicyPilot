// 產品 Q&A 檢索:法巴人壽 POC 規格(7 個情境)裡的 Q&A 標準答案與面談重點,改寫成教學用的通用版。
// 去掉真實商品名稱、費率、金額門檻與服務名稱,只留「客戶常問什麼、理專該怎麼誠實回答」。
// 用法和法規檢索(regs.js)一樣:對練評分後,依客戶問過的問題、提到的商品挑出最相關的幾則,
// 顯示在回饋裡,也送給 AI 教練當作回答客戶疑慮的依據(AI 只能引用這裡的內容)。
// 正式導入時,換成公司商品部維護的 Q&A 庫(含實際費率與條款附表)即可。
import { t } from '../i18n.js'

// q:客戶常問的問題;a:理專可以這樣回答(可以直接當示範說法);poc:出自哪個 POC 情境
// keys:比對客戶說的話;answers:可以回答哪一類疑慮(商品 id);products:相關商品
export const QA = [
  {
    id: 'ul_annuity', poc: ['UL-01'],
    q: '萬能壽險和年金險要怎麼選?',
    a: '要看您想解決什麼:想把一筆錢照比例留給家人,萬能壽險比較適合,保障可以加保,也能部分提領或借款,比較有彈性;想退休後每年穩定領一筆生活費,年金險比較適合,但它不是為了傳承。',
    keys: ['傳承', '留給', '年金', '退休後', '萬能', '分配'], answers: [], products: ['invlinked', 'annuity'], // i18n-ignore
  },
  {
    id: 'surrender', poc: ['UL-01', 'PAR-01', 'PAR-03'],
    q: '前幾年解約或提領會怎樣?錢會不會被綁住?',
    a: '要先跟您說清楚:前幾年解約或部分提領要扣費用,比例逐年降低,過了一定年期才不收;分紅或儲蓄型保單,前一兩年的解約金會明顯低於已繳保費。所以只建議放確定長期不會動用的錢,實際費率以條款附表為準。',
    keys: ['解約', '提領', '綁', '拿出來', '中途', '週轉', '周轉', '流動', '出國'], answers: ['annuity'], products: ['invlinked', 'par', 'annuity'], // i18n-ignore
  },
  {
    id: 'loan', poc: ['UL-01'],
    q: '急用錢的時候,可以用保單借款嗎?',
    a: '可以,但借款金額有上限,只能借保單價值的一定比例,而且要付利息,利率由保險公司依成本和市場利率決定。借太多或利息沒繳,保單可能停效,所以只適合短期周轉。',
    keys: ['借款', '借錢', '急用', '週轉', '周轉'], answers: [], products: ['invlinked', 'par', 'annuity'], // i18n-ignore
  },
  {
    id: 'premium', poc: ['UL-01'],
    q: '保費要怎麼繳?有沒有上下限?',
    a: '萬能型保單多半是彈性繳,有最低和最高的投保金額,之後追加保費也有每次的最低金額。我先依您的預算試算,實際金額以條款為準。',
    keys: ['繳費', '怎麼繳', '彈性', '上限', '下限', '最低', '追加', '繳別'], answers: [], products: ['invlinked'], // i18n-ignore
  },
  {
    id: 'fees', poc: ['UL-02'],
    q: '哪一張手續費最低?投資型保單的費用是不是很高?',
    a: '不能只比一項手續費。投資型保單有保費費用、保單管理費、保險成本和基金本身的費用,我用費用說明把每一項列給您比較。如果您只要投資、不需要保障,自己買 ETF 可能更省。',
    keys: ['手續費', '費用', '管理費', '成本'], answers: [], products: ['invlinked'], // i18n-ignore
  },
  {
    id: 'rider', poc: ['UL-02'],
    q: '可以加重大疾病或意外附約嗎?保費會多多少?',
    a: '可以加。保費依您的年齡、保額和附約內容計算,每個人不一樣,我不口頭估;下次帶正式的試算表,把加附約前後的保費列給您看。',
    keys: ['附約', '加保'], answers: [], products: ['critical', 'accident', 'invlinked'], // i18n-ignore
  },
  {
    id: 'ilp_return', poc: ['UL-03', 'UL-02'],
    q: '投資型保單的利率或配息是多少?',
    a: '投資型保單沒有固定利率,看的是投資報酬率,不保證,也可能虧損。每月撥回有可能來自您的本金,帳戶價值會跟著變少,所以不能拿來跟定存利率比。',
    keys: ['利率', '配息', '撥回', '本金', '報酬', '虧', '越領越少', '比較高'], answers: ['invlinked'], products: ['invlinked'], // i18n-ignore
  },
  {
    id: 'elder', poc: ['UL-03'], minAge: 65,
    q: '我年紀大了,還可以買投資型保單嗎?',
    a: '可以了解,但流程會多一些保護:銷售過程會錄音或錄影,確認您真的懂商品和風險。我們也會先看這筆錢多久會用到、能不能承受虧損,再決定適不適合,或選比較低風險的配置。',
    keys: ['年紀', '高齡', '老了', '退休'], answers: [], products: ['invlinked'], // i18n-ignore
  },
  {
    id: 'par_deposit', poc: ['PAR-01'],
    q: '分紅保單或儲蓄險,跟定存差在哪?',
    a: '定存是單純的利息,隨時可以解約,但沒有保障;分紅保單是終身保障加上不保證的紅利,公司有盈餘才分配,前幾年解約還有費用,可能拿不回本。兩個用途不一樣,不能直接比利率。',
    keys: ['定存', '利息', '比起來', '差在哪', '差別'], answers: ['annuity', 'deposit'], products: ['par', 'annuity', 'deposit'], // i18n-ignore
  },
  {
    id: 'dividend', poc: ['PAR-01', 'PAR-02'],
    q: '紅利是保證的嗎?不領可以留在保單裡生息嗎?',
    a: '紅利不保證,保險公司有盈餘才分配,試算表上的數字只是假設。美式分紅的紅利可以領現金,或留在保單裡儲存生息;英式分紅則是把紅利滾進保額,讓保障慢慢變大。要選哪一種,看您什麼時候要用這筆錢。',
    keys: ['紅利', '保證', '生息', '每年', '配息'], answers: ['par'], products: ['par'], // i18n-ignore
  },
  {
    id: 'guaranteed', poc: ['PAR-02', 'PAR-03'],
    q: '這張保單哪些是保證的?',
    a: '保證給付的是身故(或喪葬費用)、完全失能和祝壽保險金;保單紅利不保證。有些分紅保單沒有生存保險金,保額是靠紅利增加。我會把保證和不保證的部分分開列給您看。',
    keys: ['哪些是保證', '保證給付', '祝壽', '生存'], answers: [], products: ['par'], // i18n-ignore
  },
  {
    id: 'fx', poc: ['PAR-02', 'PAR-03'],
    q: '美元保單要注意什麼?美元跌了怎麼辦?',
    a: '外幣保單的匯率風險由保戶自己承擔,而且不只是匯率漲跌,政治和經濟的變動也會影響。如果您未來本來就要用美元,例如孩子要去美國念書,持有美元資產才比較有意義;要換回台幣用,就要考慮匯損。',
    keys: ['美元', '匯率', '外幣', '台幣', '美國', '幣別'], answers: [], products: ['par'], // i18n-ignore
  },
  {
    id: 'minor', poc: ['PAR-02'],
    q: '幫小孩買保單要注意什麼?長大後可以改成他當要保人嗎?',
    a: '未成年投保要法定代理人一起簽名。依保險法第 107 條,孩子未滿 15 歲身故時,除了有上限的喪葬費用,只會退還已繳保費加利息。孩子成年後可以申請變更要保人,依保險公司的規定辦理。',
    keys: ['小孩', '小朋友', '未成年', '要保人', '幫孩子買'], answers: [], products: ['par', 'life'], // i18n-ignore
  },
  {
    id: 'breakeven', poc: ['PAR-03'],
    q: '分紅保單多久可以回本?',
    a: '前一兩年的解約金會明顯低於已繳保費;要等幾年,而且紅利照假設實現,解約金加紅利才可能超過已繳保費。紅利表現不好,回本時間會拉長很多。另外,部分年齡可能出現累積保費超過身故保險金的情況,這點要先看清楚。',
    keys: ['回本', '多久', '划算', '拿得回來'], answers: [], products: ['par', 'annuity'], // i18n-ignore
  },
  {
    id: 'mortgage', poc: ['CPI-01'],
    q: '房貸壽險跟一般壽險要選哪一個?是核貸條件嗎?',
    a: '房貸壽險的保額可以選固定,或跟著房貸餘額遞減,保的是身故和完全失能,目的是萬一發生不幸時還清房貸;一般定期壽險保額固定,還能照顧生活費和教育費。它不是核貸條件,要不要買由您決定,保額和年期也可以調整,不讓保費變成壓力。',
    keys: ['房貸壽險', '核貸', '一般壽險', '定期壽險', '遞減', '貸款'], answers: ['mortgage'], products: ['mortgage', 'life'], // i18n-ignore
  },
  {
    id: 'ul_loss', poc: ['UL-01'],
    q: '萬能壽險會不會虧錢?我想要的是穩健的傳承。',
    a: '投資帳戶會隨市場漲跌,不保證。可以依您的風險屬性選比較低風險的基金組合;傳承的部分靠約定的身故保額來支撐,而不是靠投資報酬。',
    keys: ['傳承', '穩健', '怕虧', '會不會虧'], answers: [], products: ['invlinked'], // i18n-ignore
  },
]

const hits = (q, text) => q.keys.filter((k) => text.includes(k.toLowerCase())).length
const out = (q) => ({ id: q.id, q: t(q.q), a: t(q.a), poc: q.poc })

// 客戶提出某個疑慮時,最適合拿來回答的那一則(先比對客戶原話,再看疑慮類別)
export function answerFor(question, product, age = 0) {
  const low = String(question || '').toLowerCase()
  const ok = QA.filter((q) => !q.minAge || age >= q.minAge)
  // 只用客戶原話比對:同一類商品的疑慮可能問的是完全不同的事(「投資型會不會虧?」和「我比較擔心房貸」)
  const ranked = ok.map((q) => ({ q, s: hits(q, low) + (q.answers.includes(product) ? 0.5 : 0) })).filter((x) => x.s >= 1).sort((a, b) => b.s - a.s)
  if (!ranked.length) return null
  // 客戶一次問兩件事(「配息保證嗎?美元跌了怎麼辦?」)時,兩則都回答
  // 第二則要比對到第一則沒有的關鍵詞,而且跟同一類商品有關,才算是另一個問題
  const [first] = ranked
  const used = first.q.keys.filter((k) => low.includes(k.toLowerCase()))
  const second = ranked.slice(1).find((x) => x.q.products.includes(product) && x.q.keys.some((k) => low.includes(k.toLowerCase()) && !used.includes(k)))
  return { ...out(first.q), also: second ? out(second.q) : null }
}

// 對練後的 Q&A 檢索:客戶說過的話最重要,其次是客戶提出疑慮的商品、對話提到的商品
export function retrieveQA({ clientText = '', advisorText = '', raised = [], products = [], age = 0 } = {}, k = 2) {
  const c = String(clientText || '').toLowerCase()
  const a = String(advisorText || '').toLowerCase()
  return QA.filter((q) => !q.minAge || age >= q.minAge)
    .map((q) => ({ q, s: hits(q, c) * 3 + hits(q, a) + q.answers.filter((p) => raised.includes(p)).length * 4 + q.products.filter((p) => products.includes(p)).length }))
    .filter((x) => x.s >= 3)
    .sort((x, y) => y.s - x.s)
    .slice(0, k)
    .map(({ q }) => out(q))
}

// 給翻譯檢查用
export const QA_TEXTS = QA.flatMap((q) => [q.q, q.a])
