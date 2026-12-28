import records from '../../../examples/system_spec/records.json'
import pages from '../../../examples/accessibility/records.json'

export const systemData = records

export const ways = [
  { value: 'now', label: 'すぐに確認する' },
  { value: 'sleep', label: '1秒待ってから確認する' },
  { value: 'text', label: '画面の文字を待って確認する' },
] as const
export type Way = (typeof ways)[number]['value']
export const speeds = [
  { value: 'fast', label: '遅らせない' },
  { value: 'busy', label: '0.5〜1.5秒' },
  { value: 'slow', label: '2.5秒' },
] as const
export type Speed = (typeof speeds)[number]['value']
export interface Timing {
  way: Way
  speed: Speed
}

export interface Run {
  saved: number
  shown: number
  checked: number
  passed: boolean
}
export const pickRepeat = ({ way, speed }: Timing) => {
  const r = records.repeats.find((x) => x.way === way && x.speed === speed)!
  return { runs: r.runs as Run[], message: r.message }
}
export const passes = (t: Timing) => pickRepeat(t).runs.filter((r) => r.passed).length
/** 帯の右端の時刻（ミリ秒）。数十ミリ秒の差も、数秒の差も見えるように、条件ごとに決める。 */
export function scaleOf(t: Timing) {
  const last = Math.max(...pickRepeat(t).runs.flatMap((r) => [r.saved, r.checked]))
  const step = last < 100 ? 20 : 500
  return Math.ceil(last / step) * step
}

const middle = (values: number[]) => values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)]
/** ボタンを押してからテストが確認するまでの時間の中央値 */
export const waited = (t: Timing) => middle(pickRepeat(t).runs.map((r) => r.checked))

export function describeTiming(t: Timing) {
  const n = passes(t)
  const all = pickRepeat(t).runs.length
  return {
    good: n === all,
    text: n === all ? `${all}回とも成功しました。` : n ? `${all}回のうち${n}回だけ成功しました。` : `${all}回とも失敗しました。`,
  }
}
export const timingRows = ways.map((w) => [w.label, ...speeds.map((s) => `${passes({ way: w.value, speed: s.value })}回`)])

/** 画面を調べるテストの出力のうち、見つかった問題の部分。長い行は途中で改行する。 */
export const contrast = pages.design.page
  .match(/Found 1 accessibility violation:[\s\S]*?Expected contrast ratio of [\d.]+:1/)![0]
  .replace(/^ {7}/gm, '')
  .replace(/ (?=data-disable|\(foreground|font size|Expected)/g, '\n' + ' '.repeat(10))

/** 申し込みフォームの見た目。text と back はボタンの文字と背景の色で、変更する前はChromeの標準の色、変更した後は examples/accessibility の色。 */
export const looks = [
  { value: 'before', label: '変更する前', labelled: true, text: '#000000', back: '#efefef' },
  { value: 'design', label: '見た目を変えた後', labelled: false, text: '#ffffff', back: '#ffa500' },
  { value: 'fixed', label: '直した後', labelled: true, text: '#000000', back: '#ffa500' },
] as const
export interface LookView {
  look: (typeof looks)[number]['value']
  /** 名前の入力欄に入力した文字 */
  name: string
}

/** WCAG 2.2の相対輝度 */
const luminance = (color: string) => {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(color.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
/** 2色のコントラスト比。検査の出力と同じように、小数第3位から切り捨てる。 */
export function contrastRatio(a: string, b: string) {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y)
  return Math.floor(((high + 0.05) / (low + 0.05)) * 100) / 100
}

export function describeLook({ look, name }: LookView): { rows: { cells: string[]; fit: boolean }[]; good: boolean; text: string } {
  const { labelled, text, back } = looks.find((l) => l.value === look)!
  const passed = (output: string) => output.includes(' 0 failures')
  const ratio = contrastRatio(text, back)
  const page = passed(pages[look].page)
  const rows = [
    { cells: ['申し込みのテスト', passed(pages[look].booking) ? '成功' : '失敗'], fit: passed(pages[look].booking) },
    { cells: ['見やすさの検査', page ? '成功' : '失敗'], fit: page },
    { cells: ['ボタンの文字と背景のコントラスト比（基準は4.5以上）', String(ratio)], fit: ratio >= 4.5 },
    {
      cells: ['画面を見て、名前の欄だと分かるか', labelled ? '分かる' : name ? '分からない' : '入力前だけ分かる'],
      fit: labelled,
    },
  ]
  return {
    rows,
    good: rows.every((r) => r.fit),
    text: labelled
      ? 'どちらのテストも成功し、入力した後も名前の欄だと分かります。'
      : name
        ? '入力すると、欄の説明が消えました。検査では報告されない問題です。'
        : '申し込みのテストは成功しますが、見やすさの検査は失敗します。',
  }
}
