import { useEffect, useMemo, useState } from 'react'
import { roomApi, useRoom, loadRoomId, saveRoomId, pushRoomData, ROOM_ERRORS, ROLE_LABEL } from '../room.js'
import { toCsv, PARTS } from '../game/team.js'
import { RED_FLAGS } from '../game/roleplay.js'
import { wan } from '../game/format.js'
import { t } from '../i18n.js'
import { sfx } from '../sfx.js'

// 工作坊版:講師開房、學員用邀請碼加入。
//   講師:看全場進度、每位玩家在第 N 年的對練分數、班級後台。
//   玩家:講師宣布開始後進入自己的人生;到對練年份時,同組的理專會幫他做保障健檢。
//   理專:看同組玩家的進度,玩家到了對練年份就開始和「用他真實狀況扮演的 AI 客戶」對練。
const TEAMS = ['A', 'B', 'C', 'D', 'E', 'F']
const PLANS = [[30, [10, 20]], [20, [10]], [12, [6]]]
const errText = (e) => t(ROOM_ERRORS[e] || '發生錯誤,請再試一次')
const joinUrl = (code) => `${location.origin}${location.pathname}?room=${code}`

export default function Workshop({ mode, onBack, onStartLife, onOpenManager }) {
  const [id, setId] = useState(() => loadRoomId())
  const set = (v) => { saveRoomId(v); setId(v) }
  const leave = () => { if (window.confirm(t('離開這場工作坊?'))) { set(null); onBack() } }
  if (id?.hostKey) return <HostDesk id={id} onLeave={leave} onBack={onBack} onOpenManager={onOpenManager} />
  if (id?.id) return <LearnerDesk id={id} onLeave={leave} onBack={onBack} onStartLife={onStartLife} />
  if (mode === 'host') return <HostSetup onCreated={set} onBack={onBack} />
  return <JoinForm onJoined={set} onBack={onBack} />
}

function Shell({ title, sub, onBack, children, wide }) {
  return (
    <div className="screen ws">
      <div className={`ws-card ${wide ? 'wide' : ''}`}>
        <header className="ws-h">
          <div><h1>{title}</h1>{sub && <p className="muted">{sub}</p>}</div>
          {onBack && <button className="btn" onClick={onBack}>← {t('主頁')}</button>}
        </header>
        {children}
      </div>
    </div>
  )
}

function HostSetup({ onCreated, onBack }) {
  const [title, setTitle] = useState('')
  const [plan, setPlan] = useState(0)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(null)
  async function create() {
    setBusy(true); setErr(null)
    const [years, checkpoints] = PLANS[plan]
    const r = await roomApi.create({ title: title.trim() || t('保險大富翁工作坊'), years, checkpoints })
    setBusy(false)
    if (!r.ok) return setErr(r.error)
    sfx.fanfare?.()
    onCreated({ code: r.data.code, hostKey: r.data.hostKey })
  }
  return (
    <Shell title={`🏫 ${t('開設工作坊')}`} sub={t('講師開房後會拿到 5 碼邀請碼,投影在螢幕上讓學員加入。')} onBack={onBack}>
      <label className="ws-field">{t('工作坊名稱')}
        <input value={title} maxLength={30} placeholder={t('例如:新進理專訓練 · 12 月梯次')} onChange={(e) => setTitle(e.target.value)} />
      </label>
      <fieldset className="ws-field">
        <legend>{t('人生長度與 AI 對練時間點')}</legend>
        {PLANS.map(([y, cps], i) => (
          <label key={y} className="ws-radio">
            <input type="radio" name="plan" checked={plan === i} onChange={() => setPlan(i)} />
            {t('{y} 年人生 · 第 {cps} 年開啟 AI 客戶對練', { y, cps: cps.join('、') })} {/* i18n-ignore */}
          </label>
        ))}
      </fieldset>
      <div className="ws-howto">
        <b>{t('工作坊怎麼進行')}</b>
        <ol>
          <li>{t('學員分組,每組有「玩家」與「理專」:玩家走完人生,理專負責幫玩家做保障規劃。')}</li>
          <li>{t('玩家走到對練年份時會暫停;同組理專和「用玩家真實狀況扮演的 AI 客戶」對練,系統依規則評分。')}</li>
          <li>{t('講師在這個畫面看全場進度、對練分數與常見錯誤,最後一起檢討。')}</li>
        </ol>
      </div>
      {err && <p className="ws-err">{errText(err)}</p>}
      <button className="btn primary huge" onClick={create} disabled={busy}>{busy ? t('建立中…') : t('建立工作坊')}</button>
    </Shell>
  )
}

function JoinForm({ onJoined, onBack }) {
  const fromUrl = new URLSearchParams(location.search).get('room') || ''
  const [code, setCode] = useState(fromUrl.toUpperCase())
  const [name, setName] = useState('')
  const [team, setTeam] = useState('A')
  const [role, setRole] = useState('player')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(null)
  async function join(e) {
    e.preventDefault()
    if (!code.trim() || !name.trim()) return setErr('bad_request')
    setBusy(true); setErr(null)
    const r = await roomApi.join(code, { name: name.trim(), team, role })
    setBusy(false)
    if (!r.ok) return setErr(r.error)
    pushRoomData(r.data.room)
    onJoined({ code: r.data.room.code, id: r.data.id, token: r.data.token, role, team, name: name.trim(), joined: Date.now() })
  }
  return (
    <Shell title={`🔑 ${t('加入工作坊')}`} sub={t('輸入講師螢幕上的邀請碼。')} onBack={onBack}>
      <form onSubmit={join} className="ws-form">
        <label className="ws-field">{t('邀請碼')}
          <input className="ws-code-in" value={code} maxLength={5} autoCapitalize="characters" placeholder="ABCDE" onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} />
        </label>
        <label className="ws-field">{t('暱稱')}
          <input value={name} maxLength={12} placeholder={t('請用暱稱,不要填真實姓名')} onChange={(e) => setName(e.target.value)} />
          <small className="muted">{t('其他學員看到的名字會遮罩(例如「王○明」);系統不收集其他個人資料。')}</small>
        </label>
        <div className="ws-row">
          <label className="ws-field">{t('組別')}
            <select value={team} onChange={(e) => setTeam(e.target.value)}>{TEAMS.map((x) => <option key={x} value={x}>{t('第 {x} 組', { x })}</option>)}</select>
          </label>
          <fieldset className="ws-field">
            <legend>{t('角色')}</legend>
            <div className="seg">
              {['player', 'advisor'].map((r) => (
                <button key={r} type="button" className={`seg-b ${role === r ? 'on' : ''}`} aria-pressed={role === r} onClick={() => setRole(r)}>
                  {r === 'player' ? '🎲 ' : '💼 '}{t(ROLE_LABEL[r])}
                </button>
              ))}
            </div>
          </fieldset>
        </div>
        <p className="muted small">{role === 'player' ? t('玩家:走完自己的人生,到對練年份時讓理專幫你做保障健檢。') : t('理專:看同組玩家的狀況,在對練年份和 AI 扮演的客戶(就是你的組員)對練。')}</p>
        {err && <p className="ws-err">{errText(err)}</p>}
        <button className="btn primary huge" type="submit" disabled={busy}>{busy ? t('加入中…') : t('加入')}</button>
      </form>
    </Shell>
  )
}

// 一位玩家的進度列
function Progress({ m, checkpoints, reveal }) {
  const s = m.snap
  return (
    <div className="ws-prog">
      <span className={`dot ${m.online ? 'on' : ''}`} aria-label={m.online ? t('在線') : t('離線')} />
      <b>{reveal ? m.name : m.masked}</b>
      <span className="ws-role">{m.role === 'advisor' ? '💼' : '🎲'} {t(ROLE_LABEL[m.role])}</span>
      {m.role === 'player' && (
        s ? (
          <span className="ws-stat">
            {s.ended ? t('已走完人生') : t('{age} 歲 · 第 {n}/{y} 年', { age: s.age, n: Math.min(s.turn + 1, s.years), y: s.years })}
            {' · '}{t('淨資產 {v}', { v: wan(s.net) })}
          </span>
        ) : <span className="ws-stat muted">{t('還沒開始')}</span>
      )}
      {m.role === 'player' && (
        <span className="ws-cps">
          {checkpoints.map((y) => {
            const c = m.checkpoints?.[y]
            const cls = c?.state === 'done' ? 'done' : c?.state === 'waiting' ? 'wait' : ''
            return <span key={y} className={`ws-cp ${cls}`}>{t('第 {y} 年', { y })}{c?.state === 'done' ? ` · ${c.total}` : c?.state === 'waiting' ? ` · ${t('等待中')}` : ''}</span>
          })}
        </span>
      )}
    </div>
  )
}

function groupByTeam(members) {
  const g = {}
  for (const m of members) (g[m.team] ||= []).push(m)
  return Object.entries(g).sort(([a], [b]) => a.localeCompare(b))
}

function HostDesk({ id, onLeave, onBack, onOpenManager }) {
  const [room, err] = useRoom(id, 3000)
  const [reveal, setReveal] = useState(false)
  async function act(a) { const r = await roomApi.host(id, a); if (r.ok) pushRoomData(r.data) }
  const learners = useMemo(() => (room?.members || []).map((m) => ({
    id: m.id, name: reveal ? m.name : m.masked, branch: t('第 {x} 組', { x: m.team }),
    games: 0, pre: null, post: null, preBy: null, postBy: null, rpCount: 0, rpBest: null, rpParts: {}, flags: 0, caseBest: null, mistakes: {},
    ...(m.learner || {}),
    // 工作坊裡理專幫玩家做的階段對練,也算進對練成績
    ...cpStats(room, m),
  })), [room, reveal])
  function exportCsv() {
    if (!room) return
    const header = [t('組別'), t('學員(已遮罩)'), t('角色'), t('年齡'), t('淨資產'), ...room.checkpoints.map((y) => t('第 {y} 年對練', { y }))]
    const rows = room.members.map((m) => [m.team, m.masked, t(ROLE_LABEL[m.role]), m.snap?.age ?? '', m.snap ? Math.round(m.snap.net) : '', ...room.checkpoints.map((y) => m.checkpoints?.[y]?.total ?? '')])
    const blob = new Blob([toCsv(header, rows)], { type: 'text/csv;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `${t('工作坊紀錄')}-${room.code}.csv`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  if (!room) return <Shell title={t('工作坊')} onBack={onBack}><p className="muted">{err ? errText(err) : t('讀取中…')}</p>{err && <button className="btn" onClick={onLeave}>{t('離開')}</button>}</Shell>
  const players = room.members.filter((m) => m.role === 'player')
  const waiting = players.filter((m) => m.snap?.waiting && m.checkpoints?.[m.snap.waiting]?.state !== 'done').length
  const scores = room.members.flatMap((m) => Object.values(m.checkpoints || {}).filter((c) => c.state === 'done').map((c) => c.total))
  return (
    <Shell wide title={`🏫 ${room.title}`} sub={t('講師畫面 · 學員看到的名字一律遮罩')} onBack={onBack}>
      <div className="ws-top">
        <div className="ws-code">
          <small>{t('邀請碼')}</small>
          <b>{room.code}</b>
          <small className="muted">{joinUrl(room.code)}</small>
        </div>
        {room.status !== 'ended' && <JoinQr code={room.code} expires={room.expires} />}
        <div className="ws-kpis">
          <div><small>{t('學員')}</small><b>{room.members.length}</b></div>
          <div><small>{t('等待對練')}</small><b>{waiting}</b></div>
          <div><small>{t('對練平均')}</small><b>{scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : '—'}</b></div>
          <div><small>{t('狀態')}</small><b>{t({ lobby: '等待中', playing: '進行中', ended: '已結束' }[room.status])}</b></div>
        </div>
        <div className="ws-acts">
          {room.status !== 'playing' && <button className="btn primary" onClick={() => act('start')}>▶ {t('宣布開始')}</button>}
          {room.status === 'playing' && <button className="btn" onClick={() => act('end')}>⏹ {t('宣布結束')}</button>}
          <label className="switch"><input type="checkbox" checked={reveal} onChange={(e) => setReveal(e.target.checked)} /><span>{t('顯示暱稱(投影時請關閉)')}</span></label>
          <button className="btn" onClick={() => onOpenManager(learners)}>📊 {t('班級後台')}</button>
          <button className="btn" onClick={exportCsv}>⬇ {t('匯出 CSV')}</button>
          <button className="btn ghost" onClick={onLeave}>{t('關閉工作坊')}</button>
        </div>
      </div>
      <HostAppeals id={id} appeals={room.appeals || []} reveal={reveal} />
      {room.members.length === 0 && <p className="ws-empty">{t('還沒有學員加入。請學員打開遊戲,按「工作坊版 → 輸入邀請碼加入」。')}</p>}
      <div className="ws-teams">
        {groupByTeam(room.members).map(([team, ms]) => (
          <section key={team} className="ws-team">
            <h3>{t('第 {x} 組', { x: team })}</h3>
            {ms.map((m) => <Progress key={m.id} m={m} checkpoints={room.checkpoints} reveal={reveal} />)}
          </section>
        ))}
      </div>
      {room.log.length > 0 && (
        <section className="ws-log">
          <h3>{t('動態')}</h3>
          <ul>{room.log.map((l, i) => <li key={i}><small>{new Date(l.at).toLocaleTimeString()}</small> {t(l.text)}</li>)}</ul>
        </section>
      )}
    </Shell>
  )
}

// 把某位學員「當理專」完成的階段對練,整理成後台用的對練成績
function cpStats(room, m) {
  const mine = room.members.flatMap((p) => Object.values(p.checkpoints || {}).filter((c) => c.state === 'done' && c.by === m.id))
  if (!mine.length) return {}
  const own = m.learner || {}
  const parts = {}
  for (const k of PARTS.map((p) => p.id)) {
    const xs = mine.map((c) => c.parts?.[k]).filter((x) => Number.isFinite(x))
    parts[k] = xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : own.rpParts?.[k] ?? null
  }
  const flags = mine.reduce((a, c) => a + (c.flags || []).length, 0)
  const mistakes = { ...(own.mistakes || {}) }
  for (const c of mine) for (const f of c.flags || []) mistakes['flag:' + f] = (mistakes['flag:' + f] || 0) + 1
  return {
    rpCount: Math.max(own.rpCount || 0, mine.length), rpBest: Math.max(own.rpBest ?? 0, ...mine.map((c) => c.total)),
    rpParts: parts, flags: Math.max(own.flags || 0, flags), mistakes,
  }
}

function LearnerDesk({ id, onLeave, onBack, onStartLife }) {
  const [room, err] = useRoom(id, 3000)
  if (!room) return <Shell title={t('工作坊')} onBack={onBack}><p className="muted">{err ? errText(err) : t('讀取中…')}</p>{err && <button className="btn" onClick={onLeave}>{t('離開')}</button>}</Shell>
  const me = room.members.find((m) => m.id === id.id)
  const mates = room.members.filter((m) => m.team === id.team)
  const isPlayer = id.role === 'player'
  return (
    <Shell wide title={`🏫 ${room.title}`} sub={t('{name} · 第 {x} 組 · {role}', { name: me?.name || id.name, x: id.team, role: t(ROLE_LABEL[id.role]) })} onBack={onBack}>
      <div className="ws-status">
        {room.status === 'lobby' && <p>⏳ {t('等講師宣布開始。可以先做「觀念前測」,講師後台會看到你的進步。')}</p>}
        {room.status === 'playing' && <p>▶ {isPlayer ? t('講師已宣布開始!建立你的角色,走完這段人生。') : t('講師已宣布開始!看著同組玩家的進度,玩家到對練年份時就開始對練。')}</p>}
        {room.status === 'ended' && <p>🏁 {t('講師已宣布結束,記得做「觀念後測」。')}</p>}
        <div className="ws-acts">
          {isPlayer && room.status === 'playing' && <button className="btn primary huge" onClick={onStartLife}>{me?.snap && !me.snap.ended ? t('回到我的人生') : t('開始我的人生')}</button>}
          <button className="btn" onClick={() => window.dispatchEvent(new CustomEvent('pp-test', { detail: { phase: room.status === 'ended' ? 'post' : 'pre' } }))}>📝 {room.status === 'ended' ? t('觀念後測') : t('觀念前測')}</button>
          {!isPlayer && <button className="btn" onClick={() => window.dispatchEvent(new CustomEvent('pp-roleplay'))}>🎭 {t('自由練習對練')}</button>}
          <button className="btn ghost" onClick={onLeave}>{t('離開工作坊')}</button>
        </div>
      </div>
      {!isPlayer && <AdvisorBoard id={id} room={room} />}
      <MyAppeals appeals={room.appeals || []} />
      <section className="ws-team">
        <h3>{t('第 {x} 組', { x: id.team })}</h3>
        {mates.map((m) => <Progress key={m.id} m={m} checkpoints={room.checkpoints} reveal={m.id === id.id} />)}
      </section>
      <p className="muted small">{t('邀請碼 {code} · 你看到的其他學員名字都已遮罩。', { code: room.code })}</p>
    </Shell>
  )
}

// 理專:同組玩家到了對練年份,就用他的真實狀況開始對練
function AdvisorBoard({ id, room }) {
  const waiting = room.members.filter((m) => m.team === id.team && m.role === 'player' && m.snap?.waiting && m.client && m.checkpoints?.[m.snap.waiting]?.state !== 'done')
  const [sent, setSent] = useState({})
  useEffect(() => { if (waiting.length) sfx.card?.() }, [waiting.length])
  function start(m) {
    const year = m.snap.waiting
    window.dispatchEvent(new CustomEvent('pp-roleplay', {
      detail: {
        client: m.client,
        appealCtx: { player: m.id, year }, // 這次對練如果申請覆核,改判後同步更新玩家那一年的分數
        onScored: async (score, fb) => {
          const r = await roomApi.checkpoint(id, {
            player: m.id, year, total: score.total, grade: score.grade, flags: score.flags,
            parts: Object.fromEntries(score.parts.map((p) => [p.id, p.score])),
            tip: fb.improve?.[0] || fb.betterLine || '',
          })
          if (r.ok) { pushRoomData(r.data); setSent((x) => ({ ...x, [m.id + year]: true })) }
        },
      },
    }))
  }
  return (
    <section className="ws-adv">
      <h3>💼 {t('等你對練的玩家')}</h3>
      {waiting.length === 0
        ? <p className="muted">{t('目前沒有。同組玩家走到第 {cps} 年時,這裡會出現「開始對練」。', { cps: room.checkpoints.join('、') })}</p>
        : waiting.map((m) => (
          <div key={m.id} className="ws-wait">
            <div><b>{m.masked}</b> · {t('第 {y} 年', { y: m.snap.waiting })} · {t(m.client.brief)}</div>
            <button className="btn primary" onClick={() => start(m)} disabled={sent[m.id + m.snap.waiting]}>🎭 {t('開始對練')}</button>
          </div>
        ))}
    </section>
  )
}

// 遊戲畫面右側:同房玩家的淨資產排名
export function RoomPanel({ room, meId }) {
  const ps = room.members.filter((m) => m.role === 'player' && m.snap).sort((a, b) => b.snap.net - a.snap.net)
  if (!ps.length) return null
  return (
    <section className="panel ws-rank" aria-label={t('工作坊排名')}>
      <h3>🏫 {t('工作坊 {code} · 淨資產排名', { code: room.code })}</h3>
      <ol>
        {ps.map((m) => (
          <li key={m.id} className={m.id === meId ? 'me' : ''}>
            <span>{m.id === meId ? t('你') : m.masked}</span>
            <small>{t('第 {x} 組', { x: m.team })} · {m.snap.ended ? t('已走完') : t('{age} 歲', { age: m.snap.age })}</small>
            <b>{wan(m.snap.net)}</b>
          </li>
        ))}
      </ol>
    </section>
  )
}

// 玩家走到對練年份:暫停,等同組理專完成對練(或自己練)
export function CheckpointModal({ year, room, me, state, onSelf, onSkip, onContinue }) {
  const advisors = room.members.filter((m) => m.team === me?.team && m.role === 'advisor')
  const done = state?.state === 'done'
  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label={t('理專對練時間')}>
      <div className="modal ws-cpm">
        <h2>💼 {t('第 {y} 年:理專對練時間', { y: year })}</h2>
        {!done ? (
          <>
            <p>{t('你的人生先暫停一下。同組的理專會和「用你這局真實狀況扮演的 AI 客戶」對練,幫你檢查保障。')}</p>
            {advisors.length ? (
              <p className="ws-wait-line"><i className="pulse" aria-hidden /> {t('等待理專:{names}', { names: advisors.map((a) => a.masked).join('、') })}</p> /* i18n-ignore */
            ) : <p className="muted">{t('你這組目前沒有理專,可以自己當理專練習。')}</p>}
            <div className="ws-acts">
              <button className="btn primary" onClick={onSelf}>🎭 {t('自己當理專練習')}</button>
              <button className="btn ghost" onClick={onSkip}>{t('先略過,繼續人生')}</button>
            </div>
          </>
        ) : (
          <>
            <div className="ws-cp-score"><b>{state.total}</b><span>/100 · {state.grade}</span></div>
            <p>{t('{who} 完成了你第 {y} 年的保障健檢。', { who: state.by === me?.id ? t('你') : (room.members.find((m) => m.id === state.by)?.masked || t('理專')), y: year })}</p>
            {state.tip && <blockquote className="ws-tip">💡 {state.tip}</blockquote>}
            <p className="muted small">{t('回到「規劃與理財」調整保障,再繼續擲骰。')}</p>
            <button className="btn primary" onClick={onContinue}>{t('繼續人生')}</button>
          </>
        )}
      </div>
    </div>
  )
}

// 臨時的加入 QR code:只在這場工作坊有效(講師宣布結束、或 24 小時沒有活動就失效),在瀏覽器裡產生,不經過外部服務
function JoinQr({ code, expires }) {
  const [src, setSrc] = useState('')
  const [big, setBig] = useState(false)
  const [url, setUrl] = useState(() => joinUrl(code))
  const local = /^(localhost|127\.|\[::1\])/.test(location.hostname)
  // 用 localhost 開啟時,手機掃 localhost 會連不到,改用這台電腦的區網位址(伺服器提供)
  useEffect(() => {
    if (!local) { setUrl(joinUrl(code)); return undefined }
    let alive = true
    fetch('/api/lan').then((r) => r.json()).then((d) => {
      const ip = d?.ips?.[0]
      if (alive && ip) setUrl(`${location.protocol}//${ip}${location.port ? `:${location.port}` : ''}${location.pathname}?room=${code}`)
    }).catch(() => {})
    return () => { alive = false }
  }, [code, local])
  useEffect(() => {
    let alive = true
    import('qrcode').then((m) => m.toDataURL(url, { margin: 1, width: 480, errorCorrectionLevel: 'M' })).then((u) => { if (alive) setSrc(u) }).catch(() => {})
    return () => { alive = false }
  }, [url])
  const lanMissing = local && /localhost|127\.|\[::1\]/.test(url)
  if (!src) return null
  const until = expires ? new Date(expires).toLocaleString(undefined, { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : ''
  return (
    <>
      <button type="button" className="ws-qr" onClick={() => setBig(true)} aria-label={t('放大 QR code')}>
        <img src={src} alt={t('掃描加入工作坊')} />
        <small>{t('掃描加入 · 點一下放大投影')}</small>
        {lanMissing && <small className="ws-qr-warn">{t('⚠ 用 localhost 開啟,手機掃不到;請改用這台電腦的區網 IP 或正式網址開啟')}</small>}
      </button>
      {big && (
        <div className="overlay" role="dialog" aria-modal="true" aria-label={t('掃描加入工作坊')} onClick={() => setBig(false)}>
          <div className="modal ws-qr-big">
            <h2>{t('掃描加入工作坊')}</h2>
            <img src={src} alt={t('掃描加入工作坊')} />
            <p className="ws-qr-code">{t('邀請碼')} <b>{code}</b></p>
            <p className="muted small">{url}</p>
            <p className="muted small">{t('這是臨時 QR code:講師宣布結束後就失效;24 小時沒有活動,房間與資料會自動刪除{until}。', { until: until ? t('(目前到 {time})', { time: until }) : '' })}</p>
            <button className="btn primary" onClick={() => setBig(false)}>{t('關閉')}</button>
          </div>
        </div>
      )}
    </>
  )
}

const FLAG_LABEL = Object.fromEntries(RED_FLAGS.map((f) => [f.id, f.label]))

// 講師覆核(轉人工):學員覺得「合規紅線」判錯了,講師看句子後決定維持或改判
function HostAppeals({ id, appeals, reveal }) {
  const [busy, setBusy] = useState(null)
  if (!appeals.length) return null
  const pending = appeals.filter((a) => a.status === 'pending')
  async function review(a, decision) {
    setBusy(a.id)
    const r = await roomApi.host(id, 'review', { appeal: a.id, decision })
    setBusy(null)
    if (r.ok) pushRoomData(r.data)
  }
  return (
    <section className="ws-appeals">
      <h3>🙋 {t('覆核申請')} {pending.length > 0 && <span className="ws-badge">{t('{n} 件待處理', { n: pending.length })}</span>}</h3>
      <p className="muted small">{t('合規紅線是一票否決,系統用關鍵字判斷,難免誤判。請看學員的原句決定;改判的句子可以回報給團隊,用來修正判斷規則。')}</p>
      <ul>
        {appeals.slice(0, 12).map((a) => (
          <li key={a.id} className={`ws-appeal ${a.status}`}>
            <div className="ws-appeal-h"><b>{reveal ? a.name : a.masked}</b> · {t(a.client)}{a.year ? ` · ${t('第 {y} 年對練', { y: a.year })}` : ''}</div>
            {a.lines.map((l) => <p key={l.turn} className="ws-appeal-line">「{l.text}」<small> → {l.flags.map((f) => t(FLAG_LABEL[f] || f)).join('、')}</small></p>)}
            {a.reason && <p className="small">💬 {a.reason}</p>}
            {a.status === 'pending' ? (
              <div className="ws-acts">
                <button className="btn small" disabled={busy === a.id} onClick={() => review(a, 'upheld')}>{t('確實違規,維持 0 分')}</button>
                <button className="btn primary small" disabled={busy === a.id} onClick={() => review(a, 'overturned')}>{t('判錯了,改回 {n} 分', { n: a.skill + (a.pass ?? 20) })}</button>
              </div>
            ) : <p className="small"><b>{a.status === 'overturned' ? '✓ ' + t('已改判為 {n} 分', { n: a.total }) : '✗ ' + t('已維持 0 分')}</b></p>}
          </li>
        ))}
      </ul>
    </section>
  )
}

// 學員端:自己申請的覆核結果
function MyAppeals({ appeals }) {
  if (!appeals.length) return null
  return (
    <section className="ws-appeals">
      <h3>🙋 {t('我的覆核申請')}</h3>
      <ul>
        {appeals.map((a) => (
          <li key={a.id} className={`ws-appeal ${a.status}`}>
            <span>{t(a.client)}:「{a.lines[0]?.text}」</span>{' '}
            <b>{a.status === 'pending' ? '⏳ ' + t('等講師覆核') : a.status === 'overturned' ? '✓ ' + t('講師改判,分數改回 {n} 分', { n: a.total }) : '✗ ' + t('講師維持違規判定')}</b>
          </li>
        ))}
      </ul>
    </section>
  )
}
