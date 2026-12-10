import { FACTS } from '../game/facts.js'
import { REGS } from '../game/regs.js'
import { QA } from '../game/qa.js'
import { CONCEPTS, TEST_ABOUT } from '../game/assess.js'
import { FIRST_YEAR, LAST_YEAR } from '../game/history.js'
import { LESSONS } from '../game/classroom.js'
import { t } from '../i18n.js'

// 資料來源與計算方式:講師與評審最常問「這些數字從哪裡來?分數怎麼算?」,集中在一頁回答
export default function SourcesModal({ onClose }) {
  const facts = Object.values(FACTS)
  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label={t('資料來源與計算方式')} onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="modal sources">
        <header className="modal-h">
          <div>
            <h2>🔎 {t('資料來源與計算方式')}</h2>
            <p className="muted">{t('一句話:所有數字(金額、機率、理賠、分數)都由規則引擎計算;AI 只負責寫文字(情境、客戶對話、教練回饋),不決定數字。')}</p>
          </div>
          <button className="btn" onClick={onClose}>{t('關閉')}</button>
        </header>

        <details className="case-why" open>
          <summary>💰 {t('遊戲裡的保費、理賠、事件機率')}</summary>
          <ul>
            <li>{t('保費、保額與理賠規則是「教學用的簡化模型」,參考市面上常見的商品類型設計,不是任何一家公司的真實條款或費率。每張保單的「📖 看懂這張保單」會用同一套規則算出理賠範例。')}</li>
            <li>{t('事件機率(生病、意外、失業等)也是教學設定,生病類事件會依年齡與健康值調高機率;同一個隨機種子一定得到同一局,方便重現與檢查。')}</li>
            <li>{t('刻意不把遊戲數字和真實統計混在一起,避免誤以為遊戲裡的保費就是真實價格。')}</li>
          </ul>
        </details>

        <details className="case-why">
          <summary>📊 {t('真實數據卡(事件旁的「真實世界的台灣」)')}</summary>
          <p className="muted small">{t('數字都來自政府或公營機構公布的統計,查證日期 2026 年 10 月。')}</p>
          <ul>{facts.map((f, i) => <li key={i}>{f.icon} {t(f.text)} <small className="muted">— {t(f.source)}</small></li>)}</ul>
        </details>

        <details className="case-why">
          <summary>📈 {t('股市行情')}</summary>
          <ul>
            <li>{t('「模擬行情」:每年的股市報酬以平均約 6.5%、波動約 15% 隨機產生(單年限制在 −40%~+40%),債券、個股跟著連動,每局不同。')}</li>
            <li>{t('「台股真實歷史」:用臺灣證券交易所公布的加權指數年底收盤計算每年漲跌({a}~{b} 年)。加權指數是價格指數、不含股利,所以比真實的含息報酬略低。', { a: FIRST_YEAR, b: LAST_YEAR })}</li>
          </ul>
        </details>

        <details className="case-why">
          <summary>🎭 {t('AI 客戶對練怎麼評分(依法巴 POC 評分表簡化成 6 項)')}</summary>
          <p className="muted small">{t('法巴人壽提供的 POC 規格有 7 個情境、6 大面向 18 個評分項目;老師建議簡化。我們把 7 個情境併成 6 位客戶,評分合併成下面 6 項,每一項都用規則判斷說了什麼。')}</p>
          <ul>
            <li>{t('需求探詢 20 分:問出客戶幾項關鍵資料、提問次數、先問需求再介紹商品。')}</li>
            <li>{t('同理與溝通 15 分:接住客戶的擔心;客戶說「再想想」時給台階(「今天不用決定」);不用型錄式說法、一次不講太多。')}</li>
            <li>{t('異議處理 15 分:客戶提出的疑慮有沒有回應;有沒有釐清他真正在意的點;有沒有誠實說出限制。')}</li>
            <li>{t('說明與根據 15 分:提到的商品有沒有講清楚怎麼賠、有沒有用數字說明;還不知道條件就報保費不給分;介紹投資型保單沒說明風險扣分。')}</li>
            <li>{t('建議與下一步 15 分:有沒有談到客戶真正的需要、有沒有推銷不適合的商品、有沒有約好具體的下一步、客戶信任度。')}</li>
            <li>{t('合規紅線 20 分(一票否決):保證收益、說成保本、比成定存、施壓成交、搭售、承諾契約外利益(退佣、送禮券)、慫恿解約轉購或借錢投保、誇大保障。只要出現一次,總分就是 0 分,和法巴的評分表相同。')}</li>
          </ul>
          <p className="muted small">{t('分數由規則計算,AI 只把客戶的意思說成口語、依分數寫教練回饋;客戶與情境都是虛構的教學案例,不使用真實商品名稱與費率。')}</p>
        </details>

        <details className="case-why">
          <summary>📋 {t('幫客戶配置保障怎麼評分')}</summary>
          <ul>
            <li>{t('保障 70 分:假設住院、重病、失能、身故等情境真的發生,算「保險賠的錢 ÷ 損失」,依重要度加權。')}</li>
            <li>{t('預算 20 分:在客戶預算內滿分,每超出 5% 扣 2 分。適合度 10 分:選了不適合的商品每項扣 5 分。')}</li>
            <li>{t('「預算內最佳配置」:電腦把所有商品級距的組合都試一遍,挑預算內分數最高的。它通常不是 100 分,因為預算不夠補滿所有風險;和它差 3 分以內都算很好的配置。')}</li>
            <li>{t('損失金額是依案例資料估算的教學假設,畫面上每一列都寫了怎麼估。')}</li>
          </ul>
        </details>

        <details className="case-why">
          <summary>📝 {t('觀念前測、後測的出題依據')}</summary>
          <p>{t(TEST_ABOUT)}</p>
          <ul>{CONCEPTS.map((c) => <li key={c.id}><b>{t(c.name)}</b>:{t(c.basis)}</li>)}</ul>
        </details>

        <details className="case-why">
          <summary>📘 {t('保險小教室的依據')}</summary>
          <ul>{LESSONS.map((l) => <li key={l.id}><b>{t(l.title)}</b>:{t(l.source)}</li>)}</ul>
        </details>

        <details className="case-why">
          <summary>⚖️ {t('法規摘要')}</summary>
          <p className="muted small">{t('對練後顯示的法規,都從下面這幾則教學摘要裡挑(依違規話術、提到的商品、客戶年齡),AI 教練也只能引用這些內容。實際以主管機關公告條文為準。')}</p>
          <ul>{REGS.map((r) => <li key={r.id}><b>{t(r.src)}</b> · {t(r.title)}</li>)}</ul>
        </details>

        <details className="case-why">
          <summary>💬 {t('客戶常問的問題(產品 Q&A)')}</summary>
          <p className="muted small">{t('改寫自法巴人壽 POC 規格 7 個情境的 Q&A 與面談重點。去掉了真實商品名稱、費率、金額門檻與服務名稱,只留「客戶常問什麼、理專該怎麼誠實回答」。對練後依客戶問過的問題挑出最相關的幾則;客戶提出疑慮、理專沒回應時,示範說法也用這裡的答案,AI 教練也只能引用這些內容。')}</p>
          <ul>{QA.map((q) => <li key={q.id}><b>{t(q.q)}</b> · {q.poc.join('、')}</li>)}</ul>
        </details>

        <details className="case-why">
          <summary>🤖 {t('AI 與機器學習')}</summary>
          <ul>
            <li>{t('Gemini 負責寫事件情境、扮演客戶說話、寫教練回饋;提示詞要求不保證收益、不施壓、不推薦真實商品。沒有網路或金鑰時改用內建題庫。')}</li>
            <li>{t('會不會被拿去訓練 AI?送給 Gemini 的只有遊戲裡的虛構數字與對練文字,不含真實姓名、身分證或聯絡方式。依 Google 的 Gemini API 條款,免費方案的輸入可能被用來改善服務,付費方案則不會;正式導入時應改用付費方案或企業版雲端服務。')}</li>
            <li>{t('「未來 8 年財務危機機率」「理財性格分析」「演算法阿智」是團隊自己訓練的小模型,訓練資料是遊戲規則引擎模擬的幾千局,不含任何真人資料。')}</li>
          </ul>
        </details>
      </div>
    </div>
  )
}
