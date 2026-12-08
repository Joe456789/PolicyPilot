import { useMemo, useState } from 'react'
import { LESSONS, lessonById, checkOrder, lessonScore, shuffled } from '../game/classroom.js'
import { addTraining, loadTraining } from '../training.js'
import { sfx } from '../sfx.js'
import { t } from '../i18n.js'

// 保險小教室:直接學保險業務(保單上的三個人、投保流程、告知義務、核保、理賠、繳不出保費)
export default function Classroom({ onClose, initialLesson = null }) {
  const [id, setId] = useState(initialLesson)
  const [round, setRound] = useState(0)
  const lesson = id ? lessonById(id) : null
  if (lesson) return <Lesson key={`${id}-${round}`} lesson={lesson} onBack={() => setId(null)} onRetry={() => setRound((r) => r + 1)} onNext={(nid) => setId(nid)} onClose={onClose} />
  const done = new Map(loadTraining().classroom.map((r) => [r.lesson, r]).reverse())
  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label={t('保險小教室')} onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="modal rp-pick">
        <header className="modal-h">
          <div>
            <h2>📘 {t('保險小教室')}</h2>
            <p className="muted">{t('每一課大約 2 分鐘:看一個情境,答 2~3 個小關卡,學會真實世界裡買保險、用保險會遇到的事。')}</p>
          </div>
          <button className="btn" onClick={onClose}>{t('關閉')}</button>
        </header>
        <ul className="rp-clients">
          {LESSONS.map((l, i) => {
            const d = done.get(l.id)
            return (
              <li key={l.id}>
                <button type="button" className="rp-client-card" onClick={() => { sfx.click(); setId(l.id) }}>
                  <span className="rp-ico" aria-hidden>{l.icon}</span>
                  <span className="rp-ct">
                    <b>{t('第 {n} 課', { n: i + 1 })} · {t(l.title)}</b>
                    <small>{t(l.intro)}</small>
                    {d && <small className="cls-done">✓ {t('已完成 · 第一次就答對 {a}/{b}', { a: d.correct, b: d.total })}</small>}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
        <p className="muted small">{t('內容是教學摘要,實際以保單條款與主管機關公告的法規為準。')}</p>
      </div>
    </div>
  )
}

function Lesson({ lesson, onBack, onRetry, onNext, onClose }) {
  const [i, setI] = useState(0)
  const [firstTry, setFirstTry] = useState({})
  const [state, setState] = useState(null) // { ok, pick }
  const [order, setOrder] = useState([])
  const [finished, setFinished] = useState(null)
  const step = lesson.steps[i]
  const pool = useMemo(() => (step?.type === 'order' ? shuffled(step.items, lesson.id.length * 31 + i) : []), [step, lesson.id, i])
  const idx = LESSONS.findIndex((l) => l.id === lesson.id)
  const next = LESSONS[idx + 1]

  function answer(ok, pick) {
    if (firstTry[i] === undefined) setFirstTry((f) => ({ ...f, [i]: ok }))
    setState({ ok, pick })
    if (ok) sfx.good()
    else sfx.bad()
  }
  function go() {
    if (i + 1 < lesson.steps.length) { setI(i + 1); setState(null); setOrder([]); return }
    const sc = lessonScore(lesson, firstTry)
    addTraining('classroom', { lesson: lesson.id, ...sc })
    setFinished(sc)
    if (sc.correct === sc.total) sfx.fanfare?.()
  }

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label={t(lesson.title)}>
      <div className="modal cls">
        <header className="rp-head">
          <span className="rp-ico big" aria-hidden>{lesson.icon}</span>
          <div className="rp-who"><b>{t(lesson.title)}</b><small>{finished ? t('完成!') : t('關卡 {a}/{b}', { a: i + 1, b: lesson.steps.length })}</small></div>
          <button className="btn ghost" onClick={onClose} aria-label={t('關閉')}>✕</button>
        </header>
        <p className="cls-intro">📖 {t(lesson.intro)}</p>

        {!finished && step.type === 'choice' && (
          <section className="cls-step">
            <p className="assess-q">{t(step.q)}</p>
            <div className="assess-opts" role="radiogroup" aria-label={t(step.q)}>
              {step.options.map((o, k) => (
                <button key={k} type="button" role="radio" aria-checked={state?.pick === k} disabled={state?.ok}
                  className={`assess-opt ${state?.pick === k ? (state.ok ? 'ans' : 'no') : ''} ${state?.ok && k === step.answer ? 'ans' : ''}`}
                  onClick={() => answer(k === step.answer, k)}>{t(o)}</button>
              ))}
            </div>
          </section>
        )}

        {!finished && step.type === 'order' && (
          <section className="cls-step">
            <p className="assess-q">{t(step.q)}</p>
            <ol className="cls-order">
              {order.map((x, k) => <li key={x}><button type="button" className="cls-chip on" disabled={state?.ok} onClick={() => { setOrder(order.filter((y) => y !== x)); setState(null) }}>{k + 1}. {t(x)}</button></li>)}
            </ol>
            <div className="cls-pool">
              {pool.filter((x) => !order.includes(x)).map((x) => (
                <button key={x} type="button" className="cls-chip" onClick={() => { setOrder([...order, x]); setState(null) }}>{t(x)}</button>
              ))}
            </div>
            {!state?.ok && order.length === step.items.length && <button className="btn primary" onClick={() => answer(checkOrder(step, order), order.filter((x, k) => x === step.items[k]).length)}>{t('檢查順序')}</button>}
            {order.length > 0 && !state?.ok && <button className="btn ghost small" onClick={() => { setOrder([]); setState(null) }}>{t('重排')}</button>}
          </section>
        )}

        {!finished && state && (
          <p className={`cls-why ${state.ok ? 'good' : 'bad'}`} aria-live="polite">
            {state.ok ? '✓ ' : '✗ '}{state.ok ? t(step.why) : step.type === 'order' ? t('有 {n} 個位置排對了。點上面排好的項目可以拿回來,再調整看看。', { n: state.pick }) : t('再想想看,換一個答案試試。')}
          </p>
        )}
        {!finished && state?.ok && <button className="btn primary wide" onClick={go}>{i + 1 < lesson.steps.length ? t('下一關') : t('完成這一課')}</button>}

        {finished && (
          <section className="cls-end" aria-live="polite">
            <p className="cls-score">{t('第一次就答對 {a}/{b}', { a: finished.correct, b: finished.total })}</p>
            <p>💡 {t(lesson.tip)}</p>
            <p className="muted small">📚 {t('依據:')}{t(lesson.source)} · {t('教學摘要,實際以保單條款與主管機關公告為準。')}</p>
            <div className="rp-actions end">
              {next && <button className="btn primary" onClick={() => onNext(next.id)}>{t('下一課:{title}', { title: t(next.title) })}</button>}
              <button className="btn" onClick={onRetry}>{t('再做一次')}</button>
              <button className="btn" onClick={onBack}>{t('回到課程列表')}</button>
            </div>
          </section>
        )}
      </div>
    </div>
  )
}
