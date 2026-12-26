import records from '../../../examples/mail_stops/records.json'

export const stopData = records
export const sceneOptions = [
  { value: 'gone', label: '宛先が存在しない' },
  { value: 'full', label: '受信トレイがいっぱい' },
  { value: 'complaint', label: '迷惑メールとして報告された' },
  { value: 'asked', label: '本人がお知らせを停止した' },
  { value: 'scanned', label: 'リンクが自動で検査された' },
] as const
export type Scene = (typeof sceneOptions)[number]['value']
export const codeOptions = [
  { value: 'before', label: '修正前' },
  { value: 'after', label: '修正後' },
] as const
export type Code = (typeof codeOptions)[number]['value']

export const pickStop = (scene: Scene, code: Code) => records.scenes.find((s) => s.scene === scene && s.code === code)!
const sent = (ok: boolean) => (ok ? '送信する' : '送信しない')
export function stopRows(scene: Scene, code: Code) {
  const { confirm, news } = pickStop(scene, code)
  return [
    ['予約確認メール', sent(confirm)],
    ['次のイベントのお知らせ', sent(news)],
  ]
}
const notes: Record<Scene, Record<Code, string>> = {
  gone: {
    before: '届かない宛先に送信を続けるので、バウンスした割合が高くなります。',
    after: '同じ宛先には、どちらのメールも送信しません。',
  },
  full: {
    before: '時間を置けば届くことがあるので、送信を続けます。',
    after: '一時的なエラーでは送信を止めないので、次のメールも送信します。',
  },
  complaint: {
    before: '迷惑メールとして報告した人に、同じ差出人からのメールを送信し続けます。',
    after: '報告した人には、どちらのメールも送信しません。',
  },
  asked: {
    before: 'お知らせだけが停止し、予約確認メールは届きます。',
    after: 'お知らせだけが停止し、予約確認メールは届きます。',
  },
  scanned: {
    before: '本人は停止していないのに、お知らせが届かなくなりました。',
    after: 'リンクを開いただけでは停止しないので、お知らせも届きます。',
  },
}
export const stopResult = (scene: Scene, code: Code) => ({
  good: code === 'after' || scene === 'full' || scene === 'asked',
  text: notes[scene][code],
})
export const stopTable = sceneOptions.map(({ value, label }) => {
  const { confirm, news } = pickStop(value, 'after')
  return [label, sent(confirm), sent(news)]
})
