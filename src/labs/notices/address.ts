import records from '../../../examples/email_change/records.json'

export const addressData = records
export const timingOptions = [
  { value: 'now', label: '入力したとき' },
  { value: 'confirmed', label: '届いたことを確認した後' },
] as const
export type SaveTiming = (typeof timingOptions)[number]['value']
export const askOptions = [
  { value: 'silent', label: '聞かない' },
  { value: 'asked', label: '聞く' },
] as const
export type Ask = (typeof askOptions)[number]['value']
export const addressScenes = [
  { value: 'typo', label: '伊藤さんが入力を間違えた' },
  { value: 'shared', label: '共有のパソコンで他人が操作した' },
  { value: 'taken', label: '青木さんのアドレスを入力した' },
] as const
export type AddressScene = (typeof addressScenes)[number]['value']
export interface AddressView {
  timing: SaveTiming
  password: Ask
  scene: AddressScene
}

export const pickAddress = ({ timing, password, scene }: AddressView) =>
  records.scenes.find((s) => s.timing === timing && s.password === password && s.scene === scene)!

export function addressResult(view: AddressView) {
  const later = view.timing === 'confirmed'
  if (view.scene === 'typo')
    return later
      ? { good: true, text: '伊藤さんは今までのメールアドレスでログインし、入力し直せます。' }
      : { good: false, text: '伊藤さんはログインできません。再設定のリンクも、間違えた宛先に届きます。' }
  if (view.scene === 'taken')
    return later
      ? { good: true, text: '登録されていないアドレスを入力した場合と同じ表示です。青木さんが会員かどうかは分かりません。' }
      : { good: false, text: '入力した人は、青木さんが会員だと分かります。' }
  if (view.password === 'asked')
    return { good: true, text: '今のパスワードを知らないので、変更できませんでした。' }
  return {
    good: false,
    text: later
      ? '他人が自分に届いたリンクを開き、変更を終えました。伊藤さんはログインできません。'
      : '他人のメールアドレスに変わりました。伊藤さんはログインできません。',
  }
}

const links: Record<string, string> = {
  ok: '伊藤さんが1時間以内に開いた',
  scanned: 'メールサーバーがリンクを自動で検査した',
  late: '伊藤さんが61分後に開いた',
  twice: '変更が終わった後にもう一度開いた',
  replaced: '別のアドレスを入力し直した後に、前のリンクを開いた',
  reset: 'パスワードを再設定した後に開いた',
  guest: 'ログインしていない人が開いた',
  other: '青木さんがログインして開いた',
}
/** リンクを開いた条件、ボタンのリクエスト（自動の検査だけは GET）のステータスコード、変更されたか */
export const linkRows = Object.entries(links).map(([name, label]) => {
  const { status, email } = records.links.find((l) => l.name === name)!
  return [label, String(status), email === 'ito@new.example.test' && name !== 'twice' ? '変更された' : '変わらない']
})
