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

const paths = (text: string | null) => new Set((text ?? '').split(' ').filter(Boolean))
let read = paths(recall('read'))
const watchers = new Set<() => void>()
function change(next: Set<string>) {
  read = next
  keep('read', [...next].join(' '))
  watchers.forEach((f) => f())
}
/** 節の終わりまで読んだら記録する。 */
export const markRead = (path: string) => {
  if (!read.has(path)) change(new Set(read).add(path))
}
export const clearRead = () => change(new Set())
/** 読み終えた節の一覧。'9/0' のような文字列で持つ。 */
export const useRead = () =>
  useSyncExternalStore(
    (f) => {
      watchers.add(f)
      return () => watchers.delete(f)
    },
    () => read,
    () => read,
  )
