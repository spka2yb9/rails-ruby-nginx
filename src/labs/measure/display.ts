import data from '../../../examples/page_speed/records.json'

export const displayData = data

export const photos = [
  { value: 'original', label: '元の写真' },
  { value: 'small', label: '縮小した写真' },
  { value: 'size', label: '幅と高さも書く' },
  { value: 'gzip', label: 'gzipも有効にする' },
  { value: 'lazy', label: 'loading="lazy" も付ける' },
] as const
export type Photo = (typeof photos)[number]['value']
export const openings = [
  { value: 'first', label: 'このページから初めて開く' },
  { value: 'next', label: '別のイベントのページから移動する' },
] as const
export type Opening = (typeof openings)[number]['value']

interface Part {
  from: number
  to: number
  sent: number
  size: number
}
interface Scene {
  html: Part
  css: Part
  photo: Part
  paint: number
  largest: [number, string][]
  shift: number
  /** 「申し込む」の位置が変わった時刻と、画面の上からの位置 */
  button: [number, number][]
}
export const sceneOf = (photo: Photo, opening: Opening) => data.scenes[photo][opening] as unknown as Scene
/** 画面の中で一番大きい要素が表示された時刻 */
export const largestOf = (photo: Photo, opening: Opening) => sceneOf(photo, opening).largest.at(-1)![0]

export interface Moment {
  at: number
  label: string
  /** 文字が表示されているか */
  shown: boolean
  /** 写真を上からどこまで受信したか（0〜1） */
  received: number
  /** 写真の場所が空いているか */
  spaced: boolean
}
/** 記録した時刻を、画面が変わる順番に並べる。写真の見え方は、受信した時間の割合から計算する。 */
export function momentsOf(photo: Photo, opening: Opening): Moment[] {
  const scene = sceneOf(photo, opening)
  const [[shown], moved] = scene.button
  const end = Math.max(largestOf(photo, opening), scene.photo.to)
  const received = (at: number) => Math.min(1, Math.max(0, (at - scene.photo.from) / (scene.photo.to - scene.photo.from)))
  const waiting = end - shown > 3000 ? [5000, 10000, 15000].filter((at) => at < end) : []
  return [
    { at: 0, label: '開いた直後', shown: false, received: 0, spaced: false },
    {
      at: shown,
      label: received(shown) === 1 ? '文字と写真が表示された' : '文字が表示された',
      shown: true,
      received: moved ? 0 : received(shown),
      spaced: !moved,
    },
    ...(moved ? [{ at: moved[0], label: '「申し込む」が下に動いた', shown: true, received: received(moved[0]), spaced: true }] : []),
    ...waiting.map((at) => ({ at, label: '写真の受信が続いている', shown: true, received: received(at), spaced: true })),
    ...(received(shown) < 1 ? [{ at: end, label: '写真の表示が終わった', shown: true, received: 1, spaced: true }] : []),
  ]
}

export const seconds = (ms: number) => `${(ms / 1000).toFixed(2)}秒`
export const kb = (bytes: number) => `${(bytes / 1000).toLocaleString('ja-JP', { maximumFractionDigits: 1 })}KB`
/** 目安は、2.5秒以内とずれ0.1以下 */
export function judgeDisplay(photo: Photo, opening: Opening) {
  const { shift } = sceneOf(photo, opening)
  const largest = largestOf(photo, opening)
  const [slow, moved] = [largest > 2500, shift > 0.1]
  return {
    ok: !slow && !moved,
    result:
      `一番大きい要素の表示まで${seconds(largest)}かかりました。` +
      (slow ? '目安の2.5秒より長い時間です。' : '') +
      (moved ? (slow ? '表示した後に、「申し込む」の位置もずれました。' : '2.5秒以内ですが、表示した後に「申し込む」の位置がずれました。') : ''),
  }
}
