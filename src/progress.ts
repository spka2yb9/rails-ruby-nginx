import { useSyncExternalStore } from 'react'

/** ブラウザに残す記録のキー。章番号を振り直す前の記録と区別するため、v2 を付ける。 */
const prefix = 'rails-lab:v2:'
export function recall(key: string) {
  if (typeof window === 'undefined') return null
  try {
    return localStorage.getItem(prefix + key)
  } catch {
    return null
  }
}
/** 保存を許可しないブラウザでは、何もしない。 */
export function keep(key: string, value: string) {
  try {
    localStorage.setItem(prefix + key, value)
  } catch {
    /* 保存は任意 */
  }
}

/**
 * ほかの端末と同期する記録。'read:9/0'（読了）、'skill:仕事の名前'（スキル一覧のチェック）、'last'（前回の節）の3種類がある。
 * 消した記録も null で残す。残さないと、オフラインだった端末の古い記録と合わせたときに元に戻る。
 */
export interface Entry {
  updatedAt: number
  value: true | string | null
}
export type Records = ReadonlyMap<string, Entry>

/** 保存された文字列から記録を読む。形式が違えば undefined を返す。 */
export function parseRecords(text: string | null): Records | undefined {
  try {
    const data = JSON.parse(text ?? '')
    if (data.version !== 1) return
    const entries = Object.entries<Entry>(data.records)
    const valid = entries.every(
      ([, e]) =>
        Number.isSafeInteger(e.updatedAt) && e.updatedAt >= 0 && (e.value === null || e.value === true || typeof e.value === 'string'),
    )
    return valid ? new Map(entries.map(([id, { updatedAt, value }]) => [id, { updatedAt, value }])) : undefined
  } catch {
    return
  }
}
export const formatRecords = (all: Records) => JSON.stringify({ version: 1, records: Object.fromEntries(all) })

/** 新しいほうを選ぶ。時刻が同じでも、どの端末でも同じ結果になるように決める。 */
const newer = (a: Entry, b: Entry) => {
  if (a.updatedAt !== b.updatedAt) return a.updatedAt > b.updatedAt
  if (a.value === null || b.value === null) return b.value !== null
  return String(a.value) > String(b.value)
}
export function merge(...sources: Records[]): Records {
  const result = new Map<string, Entry>()
  for (const source of sources)
    for (const [id, entry] of source) {
      const found = result.get(id)
      if (!found || newer(entry, found)) result.set(id, entry)
    }
  return result
}
/** all にある記録が、すべて saved にも同じ内容であるか。 */
export const covers = (saved: Records, all: Records) =>
  [...all].every(([id, e]) => saved.get(id)?.updatedAt === e.updatedAt && saved.get(id)?.value === e.value)

/** 同期を付ける前の記録は時刻がないので、いちばん古いものとして引き継ぐ。 */
function inherited(): Records {
  const old = (value: true | string): Entry => ({ updatedAt: 0, value })
  const last = recall('last')
  return new Map([
    ...(recall('read') ?? '').split(' ').filter(Boolean).map((path) => ['read:' + path, old(true)] as const),
    ...(recall('skills') ?? '').split('\n').filter(Boolean).map((name) => ['skill:' + name, old(true)] as const),
    ...(last ? [['last', old(last)] as const] : []),
  ])
}

const names = (kind: string) =>
  new Set([...records].filter(([id, e]) => id.startsWith(kind) && e.value === true).map(([id]) => id.slice(kind.length)))
let records = parseRecords(recall('progress')) ?? inherited()
let read = names('read:')
let skills = names('skill:')
const watchers = new Set<() => void>()
/** 記録が変わるたびに呼ぶ。戻り値の関数でやめる。 */
export const watch = (f: () => void) => {
  watchers.add(f)
  return () => {
    watchers.delete(f)
  }
}
export const currentRecords = () => records

/** ほかの端末や、別のタブの記録を取り込む。 */
export function adopt(other: Records) {
  // 別のタブが保存した記録を、このタブの記録で上書きしない。
  const next = merge(records, parseRecords(recall('progress')) ?? new Map(), other)
  if (covers(records, next)) return
  records = next
  read = names('read:')
  skills = names('skill:')
  keep('progress', formatRecords(records))
  watchers.forEach((f) => f())
}
/** この端末での変更を記録する。端末の時計が遅れていても、画面に見えている記録より新しいものとして扱う。 */
function write(changes: [id: string, value: Entry['value']][]) {
  adopt(new Map(changes.map(([id, value]) => [id, { updatedAt: Math.max(Date.now(), (records.get(id)?.updatedAt ?? 0) + 1), value }])))
}

/** 節の終わりまで読んだら記録する。 */
export const markRead = (path: string) => {
  if (!read.has(path)) write([['read:' + path, true]])
}
/** paths の節を、まだ読んでいない状態に戻す。 */
export const clearRead = (paths: Iterable<string>) =>
  write([...paths].filter((path) => read.has(path)).map((path) => ['read:' + path, null]))
export const markSkill = (name: string, done: boolean) => write([['skill:' + name, done || null]])
/** 開いただけで前回の続きを上書きしないように、最初のページは記録しない。 */
export const markLast = (path: string) => {
  if (path !== '1/0' && records.get('last')?.value !== path) write([['last', path]])
}

/** 読み終えた節の一覧。'9/0' のような文字列で持つ。 */
export const useRead = () => useSyncExternalStore(watch, () => read, () => read)
/** スキル一覧でチェックを付けた仕事の名前 */
export const useSkills = () => useSyncExternalStore(watch, () => skills, () => skills)
const last = () => records.get('last')?.value
/** 最後に読んだ節 */
export const useLast = () => {
  const path = useSyncExternalStore(watch, last, last)
  return typeof path === 'string' ? path : undefined
}

if (typeof window !== 'undefined')
  window.addEventListener('storage', (e) => {
    if (e.key === prefix + 'progress') adopt(parseRecords(e.newValue) ?? new Map())
  })
