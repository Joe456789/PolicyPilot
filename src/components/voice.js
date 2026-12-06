// 朗讀用:挑聲音與音高、語速(純函式,方便測試)
const NATURAL = /natural|online|neural|premium|enhanced|google/i
const FEMALE = /hsiaochen|hsiaoyu|yating|meijia|xiaoxiao|female|jenny|aria|samantha|zira|woman/i
const MALE = /yunjhe|zhiwei|yunxi|kangkang|male|guy|davis|daniel|david|man\b/i
export function voiceProfile(c) {
  const name = String(c?.name || '')
  const gender = c?.gender || (/阿姨|小姐|太太|女士|奶奶|媽/.test(name) ? 'f' : /先生|董|老闆|伯|爸|爺/.test(name) ? 'm' : '')
  const age = Number(c?.age) || 40
  const pitch = (age < 30 ? 1.18 : age < 45 ? 1.05 : age < 58 ? 0.97 : 0.9) + (gender === 'f' ? 0.05 : gender === 'm' ? -0.05 : 0)
  const rate = age < 30 ? 1.12 : age < 45 ? 1.05 : age < 58 ? 1.0 : 0.92
  return { gender, pitch, rate }
}
export function pickVoice(voices, lang, gender) {
  const base = lang.slice(0, 2).toLowerCase()
  const same = voices.filter((v) => String(v.lang || '').toLowerCase().replace('_', '-').startsWith(base))
  if (!same.length) return null
  const score = (v) => {
    const n = String(v.name || '')
    const l = String(v.lang || '').toLowerCase().replace('_', '-')
    return (NATURAL.test(n) ? 4 : 0) + (l === lang.toLowerCase() ? 2 : 0) + (gender === 'f' && FEMALE.test(n) ? 3 : 0) + (gender === 'm' && MALE.test(n) ? 3 : 0) - (gender === 'f' && MALE.test(n) ? 2 : 0) - (gender === 'm' && FEMALE.test(n) ? 2 : 0)
  }
  return same.slice().sort((a, b) => score(b) - score(a))[0]
}
