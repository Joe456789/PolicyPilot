// 「看懂這張保單」:每個商品用白話說明 + 規則引擎算出的理賠範例(不是 AI 編的數字)。
// 範例金額一律呼叫 payoutFor(),和遊戲裡實際理賠用同一套規則。
import { PRODUCTS, payoutFor, premiumFor, hospitalDays } from './products.js'
import { wan } from './format.js'
import { t } from '../i18n.js'

const first = (id) => PRODUCTS[id].tiers.findIndex((x, i) => i > 0)
const pay = (id, tier, shock) => payoutFor({ [id]: tier }, shock).total

// 累積試算:每年存 inAmt,年報酬 r,n 年後的價值
const grow = (n, inAmt, r) => { let v = 0; for (let i = 0; i < n; i++) v = v * (1 + r) + inAmt; return Math.round(v) }

export function explainProduct(id, tierIdx, s = {}) {
  const p = PRODUCTS[id]
  if (!p) return null
  const tier = tierIdx > 0 ? tierIdx : first(id)
  const tl = p.tiers[tier]
  const income = s.income || 600000
  const ex = []
  const add = (scene, amount, note) => ex.push({ scene, amount, note })
  const watch = []
  let how = ''
  switch (id) {
    case 'medical':
      how = t('看病花多少、報多少:實際醫療費的 {r}%,每次最多 {cap}。', { r: Math.round(tl.rate * 100), cap: wan(tl.cap) })
      add(t('住院開刀花了 30 萬'), pay(id, tier, { cat: 'medical', medicalCost: 300000 }))
      add(t('重大手術花了 150 萬'), pay(id, tier, { cat: 'medical', medicalCost: 1500000 }), t('超過上限的部分要自己付'))
      watch.push(t('要有收據才能報;同一筆費用不能重複報兩次。'))
      break
    case 'critical':
      how = t('確診重大傷病就一次給 {n},錢怎麼用自己決定。', { n: wan(tl.lump) })
      add(t('確診癌症'), pay(id, tier, { cat: 'critical', medicalCost: 600000 }), t('另外醫療費由醫療險報'))
      watch.push(t('要符合條款定義的疾病才賠,感冒、小手術不算。'))
      break
    case 'cancer':
      how = t('確診癌症一次給 {n},可以和重大傷病險疊加。', { n: wan(tl.lump) })
      add(t('確診癌症'), pay(id, tier, { cat: 'critical', cancer: true, medicalCost: 600000 }))
      watch.push(t('通常有等待期:剛投保的前 90 天確診不賠。'))
      break
    case 'daily':
      how = t('住院一天給 {n} 元,不管實際花多少。', { n: tl.perDay.toLocaleString() })
      add(t('住院 {d} 天', { d: hospitalDays(250000) }), pay(id, tier, { cat: 'medical', medicalCost: 250000 }))
      watch.push(t('門診、在家休養不算住院。'))
      break
    case 'disability':
      how = t('失能不能工作時,每年給年收入的 {r}%,最多 3 年。', { r: Math.round(tl.ratio * 100) })
      add(t('年收 {n} 的人失能', { n: wan(income) }), pay(id, tier, { cat: 'disability', income, years: 3 }), t('3 年合計'))
      watch.push(t('看的是「不能工作」,不是看病花多少。'))
      break
    case 'accident':
      how = t('意外受傷給 {a},意外失能或身故給 {b}。', { a: wan(tl.injury), b: wan(tl.lump) })
      add(t('騎車摔車骨折'), pay(id, tier, { cat: 'medical', accident: true, medicalCost: 80000 }))
      add(t('意外導致失能'), pay(id, tier, { cat: 'disability', accident: true, income, years: 3 }))
      watch.push(t('只賠「意外」;生病不算。'))
      break
    case 'life':
      how = t('身故時給家人 {n},保費便宜、沒有還本。', { n: wan(tl.lump) })
      add(t('不幸身故'), pay(id, tier, { cat: 'death' }), t('給家人的生活費、房貸、教育金'))
      watch.push(t('期滿沒事不會退錢,這是它便宜的原因。'))
      break
    case 'mortgage': {
      const bal = s.house?.balance || 6000000
      how = t('身故時直接還清剩下的房貸,保額跟著房貸變少。')
      add(t('房貸還剩 {n} 時身故', { n: wan(bal) }), pay(id, tier, { cat: 'death', mortgage: bal }))
      watch.push(t('不能被當成核貸條件,要不要買由你決定。'))
      break
    }
    case 'ltc':
      how = t('需要長期照顧時,每年給 {n},最多 {y} 年。', { n: wan(tl.perYear), y: tl.years })
      add(t('中風需要長期照顧'), pay(id, tier, { cat: 'ltc' }))
      watch.push(t('要符合失能等級的認定才賠。'))
      break
    case 'home':
      how = t('房子因火災、地震、颱風受損,補償 {r}% 修繕費,上限 {cap}。', { r: Math.round(tl.rate * 100), cap: wan(tl.cap) })
      add(t('颱風淹水修繕 100 萬'), pay(id, tier, { cat: 'home', otherCost: 1000000 }))
      break
    case 'auto':
      how = t('撞傷別人時補貼賠償;選「車體」還補貼自己的修車費。')
      add(t('撞傷別人要賠 80 萬'), pay(id, tier, { cat: 'liability', otherCost: 800000 }))
      watch.push(t('強制險只賠基本額度,不夠的要靠任意險。'))
      break
    case 'travel':
      how = t('旅途中受傷、行李遺失、班機取消時補貼 90%。')
      add(t('班機取消多花 5 萬'), pay(id, tier, { cat: 'trip', otherCost: 50000 }))
      break
    case 'annuity': {
      const v = grow(10, Math.round(tl.premium * 0.9), 0.02)
      how = t('每年存 {n},約 2% 慢慢累積,中途不能動用。', { n: wan(tl.premium) })
      add(t('繳 10 年(共 {n})', { n: wan(tl.premium * 10) }), v, t('約 9 成進帳戶,其餘是費用'))
      watch.push(t('提早解約可能拿不回全部保費。'))
      break
    }
    case 'par': {
      const usd = tl.par === 'USD'
      const inAmt = Math.round(tl.premium * 0.9)
      const base = grow(10, inAmt, tl.guar)
      const good = grow(10, inAmt, tl.guar + 0.025)
      how = usd
        ? t('美元計價:保證利率 {g}%,另有不保證紅利;領回時換成台幣,會受匯率影響。', { g: Math.round(tl.guar * 100) })
        : t('台幣計價:保證利率 {g}%,公司經營好時另配紅利,但紅利不保證。', { g: Math.round(tl.guar * 100) })
      add(t('10 年後:紅利都掛零(只有保證)'), base)
      add(t('10 年後:每年紅利 2.5%'), good, t('紅利是「可能」,不是承諾'))
      if (usd) add(t('同上,但美元貶值 10%'), Math.round(good * 0.9), t('匯率風險由你承擔'))
      watch.push(t('業務員不能把紅利說成保證,也不能拿來和定存比。'))
      break
    }
    case 'invlinked': {
      const keep = Math.round(tl.premium * 0.45)
      const later = Math.round(tl.premium * 0.75)
      how = t('每年繳 {n}:前 2 年只有約 {a} 進投資帳戶,之後約 {b};帳戶跟著股市漲跌。', { n: wan(tl.premium), a: wan(keep), b: wan(later) })
      const sim = (r) => { let v = 0; for (let i = 1; i <= 10; i++) v = v * (1 + r * 0.9 - 0.015) + (i <= 2 ? keep : later); return Math.round(Math.max(0, v)) }
      add(t('10 年後:每年漲 8%'), sim(0.08))
      add(t('10 年後:每年跌 5%'), sim(-0.05), t('不保本,虧損自己承擔'))
      add(t('身故保障'), pay(id, tier, { cat: 'death' }))
      watch.push(t('65 歲以上買投資型保單,業務員要錄音錄影、確認你真的懂。'))
      break
    }
    default:
      how = t(p.blurb)
  }
  const prem = premiumFor(id, tier, s.age || 30, { mortgage: s.house?.balance || 6000000 })
  return { id, tierLabel: tl.label, premium: prem, how, examples: ex, watch }
}
