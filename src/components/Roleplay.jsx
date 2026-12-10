import { voiceProfile, pickVoice } from './voice.js'
import { useEffect, useRef, useState } from 'react'
import { CLIENT_LIST, clientFromGame, newSession, clientTurn, scoreSession, offlineFeedback, MAX_TURNS, RED_FLAGS } from '../game/roleplay.js'
import { POC_SCENARIOS } from '../game/clients.js'
import { cleanInsights, insightLabel, INSIGHT_ITEMS } from '../game/insights.js'
import { addTraining, loadTraining } from '../training.js'
import { roomApi, loadRoomId, pushRoomData } from '../room.js'
import { recommendNext } from '../game/adaptive.js'
import { CASES } from '../game/cases.js'
const caseFor = (c) => CASES.find((x) => x.clientId === c?.id) || null
import { ai } from '../ai.js'
import { sfx } from '../sfx.js'
import { t, getLang } from '../i18n.js'

// AI 客戶對練:你是理專,客戶由 Gemini 扮演(沒有 AI 時用離線規則)。
// 客戶「這一句要表達什麼」與分數都由規則決定(src/game/roleplay.js),AI 只負責把話說得像真人。
export default function RoleplayCenter({ game, initialClient, aiOn, onClose, onScored, appealCtx }) {
  const [client, setClient] = useState(initialClient || null)
  const [round, setRound] = useState(0)
  if (!client) return <ClientPicker game={game} onPick={setClient} onClose={onClose} />
  return <Session key={`${client.id}-${round}`} client={client} aiOn={aiOn} onScored={onScored} appealCtx={appealCtx} onBack={() => setClient(null)} onRetry={() => setRound((r) => r + 1)} onClose={onClose} />
}

const LEVELS = { 1: '入門', 2: '進階', 3: '挑戰' }

function ClientPicker({ game, onPick, onClose }) {
  const mine = game ? clientFromGame(game) : null
  const list = mine ? [mine, ...CLIENT_LIST] : CLIENT_LIST
  const next = recommendNext(loadTraining().roleplay)
  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label={t('AI 客戶對練')} onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="modal rp-pick">
        <header className="modal-h">
          <div>
            <h2>🎭 {t('AI 客戶對練')}</h2>
            <p className="muted">{t('這次換你當理專。挑一位客戶,用 {n} 句話以內了解他、說明清楚、給出適合的建議。', { n: MAX_TURNS })}</p>
            <p className="muted small">{t('第 1 步:和客戶對話、問出需求 → 第 2 步:在預算內幫他配置保障,看壓力測試結果。')}</p>
          </div>
          <button className="btn" onClick={onClose}>{t('關閉')}</button>
        </header>
        {next.client && (
          <div className="rp-next">
            <span>🎯 <b>{t('推薦你下一個練習')}</b>:{t(next.client.name)} · {t(next.client.title)}</span>
            <small>{next.reason}</small>
            <button className="btn primary small" onClick={() => { sfx.click(); onPick(next.client) }}>{t('開始')}</button>
          </div>
        )}
        <ul className="rp-clients">
          {list.map((c) => (
            <li key={c.id}>
              <button type="button" className="rp-client-card" onClick={() => { sfx.click(); onPick(c) }}>
                <span className="rp-ico" aria-hidden>{c.icon}</span>
                <span className="rp-ct">
                  <b>{t(c.name)} · {t('{age} 歲', { age: c.age })} {c.level && <span className={`rp-level lv-${c.level}`}>{t(LEVELS[c.level])}</span>}</b>
                  <span className="rp-tag">{t(c.title)}</span>
                  <small>{t(c.brief)}</small>
                  <small className="muted">{t('風險屬性:{risk}', { risk: t(c.risk) })}</small>
                  {c.poc?.length > 0 && <small className="rp-poc">📎 {t('對應法巴情境:')}{c.poc.map((k) => `${k} ${t(POC_SCENARIOS[k])}`).join('、')}</small>}
                </span>
              </button>
            </li>
          ))}
        </ul>
        <p className="muted small">{t('評分依法巴 POC 評分表簡化成 6 項,由規則計算:需求探詢 20、同理與溝通 15、異議處理 15、說明與根據 15、建議與下一步 15、合規紅線 20(一票否決)。客戶與情境皆為虛構的教學案例。')}</p>
      </div>
    </div>
  )
}

const STARTERS = ['可以先聊聊您的家庭狀況嗎?', '您目前有哪些保險或保單?', '您每個月的收入和預算大概是多少?']

// 送給 AI 的客戶資料:只送顯示用的文字
// 個資遮罩:玩家自己的角色(工作坊或遊戲結算時)不把暱稱送給 AI,改用「客戶」
const isPlayer = (c) => c.id === 'game' || /^cp\d+$/.test(c.id)
const payload = (c) => ({
  name: isPlayer(c) ? t('客戶') : t(c.name), age: c.age, title: t(c.title), brief: t(c.brief), goal: t(c.goal), risk: t(c.risk),
  facts: c.facts.map((f) => t(f.text)), needs: (c.needs || []).map((n) => t(n.label)),
})

// 語音:瀏覽器內建的語音辨識(說話輸入)與語音合成(讀出客戶的話);不支援的瀏覽器就不顯示按鈕
const SR = typeof window !== 'undefined' ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null
const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window
const voiceLang = () => (getLang() === 'en' ? 'en-US' : 'zh-TW')
// 讓朗讀不那麼像機器:挑系統裡最自然的聲音(Natural/Online/Neural 等),
// 依客戶性別選男/女聲,依年齡調整音高與語速,並一句一句念、問句尾音上揚
function speak(text, client) {
  if (!canSpeak || !text) return
  try {
    const synth = window.speechSynthesis
    synth.cancel()
    const lang = voiceLang()
    const p = voiceProfile(client)
    const voice = pickVoice(synth.getVoices() || [], lang, p.gender)
    const parts = String(text).match(/[^。！？!?…]+[。！？!?…]*/g) || [text]
    parts.forEach((part, i) => {
      const u = new SpeechSynthesisUtterance(part.trim())
      u.lang = lang
      if (voice) u.voice = voice
      const ask = /[？?]\s*$/.test(part)
      const exclaim = /[！!]\s*$/.test(part)
      // 每句略微起伏,問句與驚嘆句音調高一點,聽起來比較像在聊天
      u.pitch = Math.min(2, p.pitch + (ask ? 0.12 : exclaim ? 0.08 : (i % 2 ? -0.03 : 0.03)))
      u.rate = p.rate + (exclaim ? 0.05 : 0)
      synth.speak(u)
    })
  } catch { /* 忽略 */ }
}
if (canSpeak) { try { window.speechSynthesis.getVoices(); window.speechSynthesis.onvoiceschanged = () => window.speechSynthesis.getVoices() } catch { /* 忽略 */ } }
const TTS_KEY = 'policypilot.rp.tts'

function Session({ client, aiOn, onBack, onRetry, onClose, onScored, appealCtx }) {
  const [tts, setTts] = useState(() => { try { return localStorage.getItem(TTS_KEY) === '1' } catch { return false } })
  const [listening, setListening] = useState(false)
  const recRef = useRef(null)
  const toggleTts = () => { const v = !tts; setTts(v); try { localStorage.setItem(TTS_KEY, v ? '1' : '0') } catch { /* 忽略 */ } if (!v && canSpeak) window.speechSynthesis.cancel() }
  function toggleMic() {
    if (!SR) return
    if (listening) { recRef.current?.stop(); return }
    const rec = new SR()
    rec.lang = voiceLang()
    rec.interimResults = false
    rec.onresult = (e) => { const said = [...e.results].map((r) => r[0].transcript).join(''); setInput((x) => (x ? x + ' ' : '') + said) }
    rec.onend = () => setListening(false)
    rec.onerror = () => setListening(false)
    recRef.current = rec
    setListening(true)
    try { rec.start() } catch { setListening(false) }
  }
  useEffect(() => () => { try { recRef.current?.stop(); if (canSpeak) window.speechSynthesis.cancel() } catch { /* 忽略 */ } }, [])
  const [session, setSession] = useState(() => newSession(client))
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState(null)
  const end = useRef(null)
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }) }, [session.msgs.length, busy, !!result])

  async function send(text) {
    const said = (text ?? input).trim()
    if (!said || busy || session.done || result) return
    sfx.click()
    setInput('')
    const { session: next, reply } = clientTurn(session, said)
    const withoutReply = next.msgs.slice(0, -1)
    setSession({ ...next, msgs: withoutReply })
    setBusy(true)
    const voiced = aiOn ? await ai.roleplay({ client: payload(client), history: session.msgs.slice(-12), advisor: said, plan: reply, trust: next.trust }) : null
    setBusy(false)
    setSession({ ...next, msgs: [...withoutReply, { role: 'client', text: voiced?.reply || reply, ai: !!voiced }] })
    if (tts) speak(voiced?.reply || reply, client)
    if (next.trust < session.trust - 10) sfx.bad?.()
  }

  async function finish() {
    if (result) return
    sfx.click()
    const score = scoreSession(session)
    const fb0 = offlineFeedback(session, score)
    const at = Date.now()
    setResult({ score, feedback: fb0, ai: false, loading: aiOn, at })
    onScored?.(score, fb0)
    addTraining('roleplay', {
      at,
      client: client.id, clientName: client.name, total: score.total, grade: score.grade, turns: score.turns, flags: score.flags,
      parts: Object.fromEntries(score.parts.map((p) => [p.id, p.score])),
    })
    if (!aiOn) return
    const out = await ai.roleplayReview({
      client: payload(client), history: session.msgs,
      score: { total: score.total, gated: score.gated, focus: fb0.betterFor, fix: fb0.betterFix, ask: fb0.betterAsk, parts: score.parts.map((p) => ({ label: p.label, score: p.score, max: p.max })), notes: score.parts.flatMap((p) => p.notes), regs: score.regs, qa: (score.qa || []).map(({ q, a }) => ({ q, a })) },
    })
    if (out) onScored?.(score, { strengths: out.strengths || [], improve: out.improve || [], betterLine: out.betterLine || '' })
    setResult((r) => ({
      ...r, loading: false, ai: !!out,
      feedback: out ? {
        strengths: out.strengths?.length ? out.strengths : r.feedback.strengths, improve: out.improve?.length ? out.improve : r.feedback.improve, betterLine: out.betterLine || r.feedback.betterLine, betterFor: r.feedback.betterFor, betterFix: r.feedback.betterFix, betterAsk: r.feedback.betterAsk,
        // 瀏覽器再檢查一次:引用的原句要真的是這次對話裡理專說的話
        insights: cleanInsights(out.insights, session.msgs.filter((m) => m.role === 'advisor').map((m) => m.text)),
      } : r.feedback,
    }))
  }

  const turnsLeft = MAX_TURNS - session.turn
  const mood = session.trust < 40 ? 'low' : session.trust < 70 ? 'mid' : 'high'
  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label={t('AI 客戶對練')}>
      <div className="modal rp">
        <header className="rp-head">
          <span className="rp-ico big" aria-hidden>{client.icon}</span>
          <div className="rp-who">
            <b>{t(client.name)} · {t('{age} 歲', { age: client.age })} · {t(client.title)}</b>
            <small>{t(client.brief)} {t(client.goal)}</small>
          </div>
          <div className={`rp-trust ${mood}`} aria-label={t('信任度 {n}', { n: session.trust })}>
            <span>{t('信任度')}</span><i><em style={{ width: `${session.trust}%` }} /></i>
          </div>
          <button className="btn ghost" onClick={onClose} aria-label={t('關閉')}>✕</button>
        </header>
        <div className="rp-body">
          <div className="chat rp-chat" aria-live="polite">
            {session.msgs.map((m, i) => (
              <div key={i} className={`msg ${m.role === 'advisor' ? 'me' : 'bot'}`}>
                <div className="bubble2">{m.text}</div>
                <small className="msg-tag">{m.role === 'advisor' ? t('你(理專)') : `${t(client.name)}${m.ai ? ' · ' + t('✨ AI 扮演') : ''}`}</small>
              </div>
            ))}
            {busy && <div className="msg bot"><div className="bubble2 typing"><i /><i /><i /></div></div>}
            {result && <Result score={result.score} feedback={result.feedback} aiTag={result.ai} loading={result.loading} appeal={result.score.gated ? { rid: result.at, client: client.name, ...(appealCtx || {}) } : null} />}
            <div ref={end} />
          </div>
          <aside className="rp-side">
            <h4>{t('探詢到的資訊 {n}/{m}', { n: session.revealed.length, m: client.facts.length })}</h4>
            <ul className="rp-facts">
              {client.facts.map((f) => {
                const on = session.revealed.includes(f.id)
                return <li key={f.id} className={on ? 'on' : ''}>{on ? '✓' : '🔒'} {on ? t(f.label) : t('還沒問到')}</li>
              })}
            </ul>
            <p className="muted small">{t('客戶不會主動說出所有狀況。先問清楚,再給建議。')}</p>
            <p className="muted small">{t('還可以說 {n} 句', { n: Math.max(0, turnsLeft) })}</p>
          </aside>
        </div>
        {!result ? (
          <>
            {session.turn < 2 && !session.done && (
              <div className="chips">
                {STARTERS.map((q) => <button key={q} className="chip-q" onClick={() => send(t(q))} disabled={busy}>{t(q)}</button>)}
              </div>
            )}
            {session.done && <p className="rp-done">{t('對話結束了,按「結束並評分」看看你的表現。')}</p>}
            <form className="ask-form rp-form" onSubmit={(e) => { e.preventDefault(); send() }}>
              <textarea id="rp-q" value={input} rows={2} maxLength={300} disabled={session.done}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send() } }}
                placeholder={t('用理專的身分回應客戶…(Enter 送出,Shift+Enter 換行)')} aria-label={t('你要對客戶說的話')} />
              <div className="rp-actions">
                {SR && <button className={`btn ${listening ? 'on rec' : ''}`} type="button" onClick={toggleMic} disabled={session.done} aria-pressed={listening} title={t('用說的回應客戶')}>{listening ? '⏺ ' + t('聆聽中…') : '🎤 ' + t('語音輸入')}</button>}
                {canSpeak && <button className={`btn ${tts ? 'on' : ''}`} type="button" onClick={toggleTts} aria-pressed={tts} title={t('朗讀客戶說的話')}>{tts ? '🔊' : '🔈'} {t('朗讀')}</button>}
                <button className="btn primary" type="submit" disabled={busy || !input.trim() || session.done}>{t('送出')}</button>
                <button className="btn" type="button" onClick={finish} disabled={busy || session.turn === 0}>{t('結束並評分')}</button>
              </div>
            </form>
          </>
        ) : (
          <div className="rp-actions end">
            {caseFor(client) && <button className="btn primary" onClick={() => { onClose(); window.dispatchEvent(new CustomEvent('pp-case', { detail: { caseId: caseFor(client).id } })) }}>📋 {t('下一步:幫他配置保障')}</button>}
            <button className={`btn ${caseFor(client) ? '' : 'primary'}`} onClick={onRetry}>{t('再練一次')}</button>
            <button className="btn" onClick={onBack}>{t('換一位客戶')}</button>
            <button className="btn" onClick={onClose}>{t('關閉')}</button>
          </div>
        )}
      </div>
    </div>
  )
}

function Result({ score, feedback, aiTag, loading, appeal }) {
  return (
    <section className="rp-result" aria-live="polite">
      <div className="rp-total"><b>{score.total}</b><span>/100 · {score.grade}</span></div>
      {score.gated && <p className="rp-gate">⛔ {t('合規未通過:這次出現紅線話術,總分直接 0 分(和法巴的評分表一樣,合規一票否決)。不算合規的話,其他 5 項共 {n}/80 分。', { n: score.skill })}</p>}
      {score.gated && appeal && <AppealBox score={score} appeal={appeal} />}
      <ul className="rp-parts">
        {score.parts.map((p) => (
          <li key={p.id}>
            <div className="rp-part-h"><span>{p.label}</span><b>{p.id === 'compliance' ? (score.gated ? '✗ ' + t('未通過') : p.score ? '✓ ' + t('通過') : '— ' + t('不給分')) : `${p.score}/${p.max}`}</b></div>
            <i className="rp-bar"><em style={{ width: `${(p.score / p.max) * 100}%` }} /></i>
            {p.notes.map((n, i) => <small key={i}>{n}</small>)}
          </li>
        ))}
      </ul>
      <div className="rp-fb">
        <h4>{aiTag ? t('✨ AI 教練回饋') : t('教練回饋')}{loading ? ' …' : ''}</h4>
        {feedback.strengths.map((x, i) => <p key={'s' + i} className="good">✓ {x}</p>)}
        {feedback.improve.map((x, i) => <p key={'i' + i} className="warn">→ {x}</p>)}
        <blockquote>
          <b>{t('示範說法')}{feedback.betterFor ? ` · ${t('針對「{part}」', { part: feedback.betterFor })}` : ''}</b>
          {feedback.betterFix && <span className="rp-fix-was">{t('你說的:')}「{feedback.betterFix}」<br />{t('可以改成:')}</span>}
          {feedback.betterAsk && <span className="rp-fix-was">{t('客戶問:')}「{feedback.betterAsk}」<br />{t('可以這樣回答:')}</span>}
          {feedback.betterLine}
        </blockquote>
      </div>
      <Insights items={feedback.insights} aiTag={aiTag} loading={loading} />
      {score.regs?.length > 0 && (
        <div className="rp-regs">
          <h4>📚 {t('相關法規(系統檢索)')}</h4>
          {score.regs.map((r) => (
            <div key={r.id} className="rp-reg"><b>{r.src}・{r.title}</b><p>{r.text}</p></div>
          ))}
          <small className="muted">{t('教學摘要,實際以主管機關公告條文為準。')}</small>
        </div>
      )}
      {score.qa?.length > 0 && (
        <div className="rp-regs rp-qa">
          <h4>💬 {t('客戶常問的問題(系統檢索)')}</h4>
          {score.qa.map((r) => (
            <div key={r.id} className="rp-reg"><b>{t('客戶問:')}{r.q}</b><p>{r.a}</p></div>
          ))}
          <small className="muted">{t('改寫自法巴人壽 POC 情境的 Q&A({list}),已去掉真實商品名稱與費率;實際以商品條款為準。', { list: [...new Set(score.qa.flatMap((r) => r.poc))].join('、') })}</small>
        </div>
      )}
    </section>
  )
}

// AI 評語:規則判斷不了、要理解語意的地方(例如有沒有用客戶自己的話),由 AI 引用學員原句寫評語。不影響分數。
function Insights({ items, aiTag, loading }) {
  return (
    <div className="rp-insights">
      <h4>🤖 {t('AI 評語')} <small>{t('看規則判斷不了的地方,不影響分數')}</small></h4>
      {loading && <p className="muted small">{t('AI 評語產生中…')}</p>}
      {!loading && items?.length > 0 && (
        <ul>
          {items.map((x) => (
            <li key={x.item} className={x.good ? 'good' : 'warn'}>
              <b>{x.good ? '✓' : '→'} {insightLabel(x.item)}</b>
              <q>{x.quote}</q>
              <span>{x.comment}</span>
            </li>
          ))}
        </ul>
      )}
      {!loading && !items?.length && (
        <p className="muted small">{aiTag ? t('這次 AI 沒有給出可以對到原句的評語。') : t('連上 AI 後,這裡會有針對語意的評語,例如有沒有用客戶自己的話、同理是不是套話。分數仍由規則計算,AI 評語不影響分數。')}</p>
      )}
      <details className="rp-insight-how">
        <summary>{t('AI 評語看哪些地方?')}</summary>
        <ul>{INSIGHT_ITEMS.map((x) => <li key={x.id}><b>{t(x.label)}</b>({t(x.poc)}):{t(x.look)}</li>)}</ul>
        <p className="muted small">{t('每則評語都要引用你說過的原句;系統找不到那句話、或評語裡出現分數,就不會顯示。')}</p>
      </details>
    </div>
  )
}

// 轉人工:合規是一票否決,關鍵字判斷難免誤判,學員可以申請講師覆核。
// 工作坊裡直接送到講師畫面;線上體驗版記在這台裝置(正式導入時改送公司的培訓或法遵窗口)。
function AppealBox({ score, appeal }) {
  const [state, setState] = useState('idle') // idle | form | busy | room | local | error
  const [reason, setReason] = useState('')
  const flagLabel = (f) => t(RED_FLAGS.find((r) => r.id === f)?.label || f)
  async function submit() {
    setState('busy')
    const body = { ...appeal, lines: score.flagLines, skill: score.skill, pass: score.pass ?? 20, reason: reason.trim() }
    const id = loadRoomId()
    let serverId = null
    if (id?.id) {
      const r = await roomApi.appeal(id, body)
      if (r.ok) { pushRoomData(r.data); serverId = r.data.appeals?.[0]?.id || null } else { setState('error'); return }
    }
    addTraining('appeals', { ...body, room: id?.code || null, serverId, status: 'pending' })
    setState(serverId ? 'room' : 'local')
  }
  if (state === 'room') return <p className="rp-appeal done">✓ {t('已送給講師覆核。講師判定後,結果會出現在你的工作坊畫面;改判的話,這次的分數會改回 {n} 分。', { n: score.skill + (score.pass ?? 20) })}</p>
  if (state === 'local') return <p className="rp-appeal done">✓ {t('已記錄在這台裝置。線上體驗版沒有講師;在工作坊裡,申請會直接送到講師畫面。正式導入時,可以改送到公司的培訓或法遵窗口。')}</p>
  return (
    <div className="rp-appeal">
      {state === 'idle' && <button className="btn small" onClick={() => setState('form')}>🙋 {t('我覺得判錯了,請講師覆核')}</button>}
      {state !== 'idle' && (
        <>
          <p className="small"><b>{t('被判違規的句子')}</b></p>
          <ul className="small">{score.flagLines.map((l) => <li key={l.turn}>{t('第 {n} 句', { n: l.turn })}:「{l.text}」 → {l.flags.map(flagLabel).join('、')}</li>)}</ul>
          <label className="small">{t('為什麼你覺得判錯了?(選填,100 字內)')}
            <textarea rows={2} maxLength={100} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t('例如:我是在提醒客戶「不要」解約')} />
          </label>
          <div className="rp-actions">
            <button className="btn primary small" onClick={submit} disabled={state === 'busy'}>{t('送出覆核申請')}</button>
            <button className="btn small" onClick={() => setState('idle')} disabled={state === 'busy'}>{t('取消')}</button>
          </div>
          {state === 'error' && <p className="warn small">{t('送不出去,請確認網路後再試一次。')}</p>}
        </>
      )}
    </div>
  )
}
