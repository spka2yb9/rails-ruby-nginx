import records from '../../../examples/mail_auth/records.json'

export const zone = records.zone
export const settingOptions = [
  { value: 'none', label: 'なし' },
  { value: 'spf', label: 'SPF' },
  { value: 'unsigned', label: 'SPFとDMARC' },
  { value: 'all', label: 'SPF、DKIM、DMARC' },
] as const
export type Setting = (typeof settingOptions)[number]['value']
export const routeOptions = [
  { value: 'app', label: '予約サービス' },
  { value: 'haishin', label: '配信サービス' },
  { value: 'forwarded', label: '転送されたメール' },
  { value: 'forged', label: 'なりすまし' },
] as const
export type Route = (typeof routeOptions)[number]['value']

export const pickDomain = (setting: Setting, route: Route) => records.results.find((r) => r.setting === setting && r.sender === route)!
export function domainRows(setting: Setting, route: Route) {
  const { spf, dkim, dmarc } = pickDomain(setting, route)
  return [
    ['SPF', `MAIL FROM の ${spf.domain}`, { pass: 'pass（登録したサーバー）', fail: 'fail（登録していないサーバー）' }[spf.result] ?? 'none（登録がない）'],
    ['DKIM', dkim.domain ? `署名の ${dkim.domain}` : '－', { pass: 'pass（署名の検証に成功）' }[dkim.result] ?? 'none（署名がない）'],
    ['DMARC', '差出人の events.example.com', { pass: 'pass（差出人と一致した）', fail: 'fail（差出人と一致しない）' }[dmarc.result] ?? 'none（登録がない）'],
  ]
}

const notes: Record<Setting, Record<Route, string>> = {
  none: {
    app: '差出人のドメインを確認する情報がありません。どのように扱うかは、受信したサーバーの基準で決まります。',
    haishin: '確認できたのは、配信サービスのドメインだけです。差出人のドメインを確認する情報はありません。',
    forwarded: '差出人のドメインを確認する情報がありません。どのように扱うかは、受信したサーバーの基準で決まります。',
    forged: '本物の確認メールと同じ結果です。受信したサーバーは、2つを見分けられません。',
  },
  spf: {
    app: '登録したサーバーから送信されたメールだと確認できました。',
    haishin: '確認できたのは、配信サービスのドメインだけです。差出人のドメインとは一致しません。',
    forwarded: '本物の確認メールなのに、SPFが失敗しました。最後に送信したのは、転送したサーバーだからです。',
    forged: '登録していないサーバーから送信されたと分かりました。どのように扱うかは、受信したサーバーの基準で決まります。',
  },
  unsigned: {
    app: 'SPFで確認したドメインが、差出人のドメインと一致しました。',
    haishin: '本物の確認メールが拒否されます。SPFで確認したドメインは、差出人のドメインと一致しません。',
    forwarded: '本物の確認メールが拒否されます。署名がないので、転送された後は差出人を確認できません。',
    forged: 'なりすましのメールは拒否されます。',
  },
  all: {
    app: 'SPFとDKIMのどちらでも、差出人のドメインを確認できました。',
    haishin: 'DKIMの署名が、差出人のドメインと一致しました。',
    forwarded: 'SPFは失敗しましたが、転送しても残るDKIMの署名で、差出人のドメインを確認できました。',
    forged: 'なりすましのメールは拒否されます。',
  },
}
export function domainResult(setting: Setting, route: Route): { good: boolean; text: string } {
  const { spf, dmarc } = pickDomain(setting, route)
  const detected = spf.result === 'fail' || dmarc.result === 'fail'
  const confirmed = dmarc.result === 'pass' || (dmarc.result === 'none' && spf.result === 'pass' && spf.domain === 'events.example.com')
  return { good: route === 'forged' ? detected : confirmed, text: notes[setting][route] }
}
const outcomes: Record<string, string> = { pass: '確認できる', fail: '拒否される', none: '受信側の基準で判断' }
export const outcomeRows = settingOptions.map((s) => [
  s.label,
  ...routeOptions.map((r) => outcomes[pickDomain(s.value, r.value).dmarc.result]),
])
