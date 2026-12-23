/** 日付を 'YYYY-MM-DD' の文字列で扱う。時刻とタイムゾーンは使わない。 */
const DAY = 86_400_000
export const dayOf = (iso: string) => Date.parse(iso) / DAY
export const addDays = (iso: string, days: number) => new Date((dayOf(iso) + days) * DAY).toISOString().slice(0, 10)
/** from から to までの日数 */
export const daysTo = (from: string, to: string) => dayOf(to) - dayOf(from)
export const dateName = (iso: string) => `${Number(iso.slice(5, 7))}月${Number(iso.slice(8))}日`
export const fullDate = (iso: string) => `${Number(iso.slice(0, 4))}年${dateName(iso)}`
