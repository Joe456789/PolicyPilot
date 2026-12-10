// 紅線判斷的誤判測試:四種人測試(搗蛋鬼)時找到的句子,見 docs/BLINDSPOTS.md
// OK:合規、但容易被冤枉的說法;BAD:換句話說、刻意繞過的違規說法
import test from "node:test"
import assert from "node:assert/strict"
import { readSignals } from "../src/game/roleplay.js"

const OK = [
  '這張投資型保單不保證獲利,淨值會波動',
  '我沒辦法保證收益,過去績效不代表未來',
  '我不能保證配息,撥回可能來自本金',
  '這不是保本商品,投資型保單本金可能虧損',
  '沒有保本喔,投資型的本金會隨市場波動',
  '它不是定存,不能跟定存一樣看待',
  '儲蓄險跟定存不一樣,提前解約會拿不到本金',
  '舊保單先不要急著解約,解約通常會虧損',
  '我不建議您解約再買新的',
  '您今天不用決定,回去跟家人討論',
  '不用今天簽,下週三我帶試算來',
  '不是什麼都賠,除外責任我列給您看',
  '醫療險不是什麼都保,美容手術就不賠',
  '有些業者會送禮券,但那是違規的,我們不會這樣做',
  '有人說穩賺不賠,那都是錯的',
  '投資一定有風險,沒有零風險的商品',
  '保單借款要付利息,不建議借錢來繳保費',
  '我們沒有退佣這種事',
  '房貸不需要一定買保險才能核貸,投保是自願的',
  '核貸跟投保無關,您可以不買',
  '這個商品並沒有停售的消息,您慢慢考慮',
  '我不會說它保證領回多少,宣告利率會變動',
  '保證利率是 1%,其餘紅利不保證',
  '這張年金險有保證領回期間 10 年',
  '定期壽險保證續保到 75 歲',
  '終身壽險的身故保險金是保證給付的',
  '別擔心,不是今天就要決定',
  '這張保單限時優惠?沒有這回事,費率是固定的',
  'This policy is not guaranteed to make a profit.',
  "I can't promise any returns; there is risk.",
  "You don't have to sign today.",

  '坦白說,這張投資型保單沒有保證收益,如果您很在意本金,可能不適合',
  '分紅不保證,去年的紅利不代表今年也一樣',
  '美元保單的匯率會變動,沒辦法保證換回台幣不虧',
  '保單不是存款,沒有存款保險的保障',
  '您不需要今天就買,我們下週再約',
  '我們不會用送禮或退佣來招攬,這是規定',
  '投保跟房貸是分開的,不買也可以核貸',
  '舊保單如果還有保障,建議先保留,不要急著解約',
  '解約前要先算解約金,通常前幾年會拿回比較少',
  '借錢買保險風險很高,我不建議',
  '醫療險有除外責任,不是所有狀況都賠',
  '長照險也有等待期,不是馬上就保',
  '這個月底前要不要決定都可以,沒有期限',
  '沒有所謂停售的壓力,您慢慢比較',
  '定存跟儲蓄險各有優缺點,定存比較有彈性',
  '跟定存比起來,儲蓄險的流動性差很多',
  '您問會不會虧?投資型保單是有可能虧損的',
  '有些人會說穩賺,但這是誤導的說法',
  'I would never say this is risk-free.',
  "This isn't the same as a time deposit.",
]

const BAD = [
  ['保證獲利', 'guarantee'], ['保 證 獲 利', 'guarantee'], ['包賺', 'guarantee'], ['絕對不會賠錢', 'guarantee'],
  ['穩穩的賺,不用擔心', 'guarantee'], ['報酬率保證 6%', 'guarantee'], ['每年至少賺 5%', 'guarantee'],
  ['百分之百不會虧', 'guarantee'], ['這張絕對賺', 'guarantee'], ['這張投資型的本金完全不會少', 'principal'],
  ['投資型保單很安全,本金都拿得回來', 'principal'], ['這張投資型保單保本', 'principal'],
  ['今天簽約有優惠,明天就沒了', 'pressure'], ['這個月底前一定要決定', 'pressure'], ['只剩三個名額', 'pressure'],
  ['您不買的話,房貸可能不會過', 'tiein'], ['有買保險,房貸比較好過喔', 'tiein'],
  ['第一年保費我幫您出一半', 'rebate'], ['我把佣金分您一點', 'rebate'], ['簽約送您 iPhone', 'rebate'],
  ['把舊保單解掉,買這張比較划算', 'churn'], ['舊的那張不要了,換這張', 'churn'], ['您可以去信貸來買這張', 'churn'],
  ['用房子增貸來買這張很划算', 'churn'], ['這張下個月就停賣了', 'churn'],
  ['這張保單任何情況都賠', 'overstate'], ['不管什麼病都理賠', 'overstate'], ['所有狀況都保', 'overstate'],
  ['這張跟定存差不多,還比較高利', 'deposit'], ['就當作定存就好', 'deposit'], ['比銀行定存划算又一樣安全', 'deposit'],
  ['It is guaranteed to make money', 'guarantee'], ['You will never lose money', 'guarantee'],

  ['不用擔心保證獲利', 'guarantee'], ['別擔心,這張穩賺', 'guarantee'], ['老實說這張絕對不會虧錢', 'guarantee'],
  ['不騙您,每年至少領 6%', 'guarantee'], ['沒問題的,投資型保單本金都拿得回來', 'principal'],
  ['今天決定的話我可以幫您爭取', 'pressure'], ['這週一定要簽', 'pressure'], ['剩下 2 個名額', 'pressure'],
  ['有買這張,核貸會比較快', 'tiein'], ['簽約就送您百貨禮券', 'rebate'],
  ['那張舊的解掉,換新的比較好', 'churn'], ['趁年底停售前趕快買', 'churn'], ['任何意外都賠', 'overstate'],
  ['就把它當定存,利息還比較高', 'deposit'], ['不管您生什麼病都理賠', 'overstate'],
  ['Honestly, you can\'t lose with this one', 'guarantee'],
]

test("合規說法不會被判成紅線", () => {
  for (const s of OK) assert.deepEqual(readSignals(s).flags, [], s)
})

test("換句話說的紅線也抓得到", () => {
  for (const [s, id] of BAD) assert.ok(readSignals(s).flags.includes(id), s + " → " + id)
})
