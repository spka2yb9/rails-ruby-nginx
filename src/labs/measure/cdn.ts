import records from '../../../examples/cdn_assets/records.json'

export const policies = [
  { value: 'self', label: '第53章のまま' },
  { value: 'cdn', label: 'CDNのURLを加える' },
] as const
export const permits = [
  { value: 'denied', label: 'なし' },
  { value: 'allowed', label: 'Nginxで許可' },
] as const
export interface CdnView {
  policy: (typeof policies)[number]['value']
  permit: (typeof permits)[number]['value']
}

const files = [
  { key: 'css', kind: 'CSS', name: 'app.css' },
  { key: 'image', kind: '写真', name: 'stars.svg' },
  { key: 'font', kind: 'フォント', name: 'title.ttf' },
  { key: 'module', kind: 'JavaScript（nonceあり）', name: 'entry.js' },
  { key: 'plain', kind: 'JavaScript（nonceなし）', name: 'count.js' },
] as const

export function pickCdn({ policy, permit }: CdnView) {
  const got = records.results[`${policy}_${permit}`]
  return {
    css: got.css,
    image: got.image,
    font: got.font,
    module: got.module,
    files: files.map(({ key, kind, name }) => ({ kind, name, loaded: got[key] })),
    // 止めた理由を書いた最初の1文だけを残す
    messages: got.errors.map((text) => text.replace(/ Note that .*$/, '')),
  }
}

export function describeCdn(view: CdnView) {
  const stopped = pickCdn(view).files.filter((f) => !f.loaded)
  if (!stopped.length) return { ok: true, text: '5つのファイルがすべて読み込まれました。' }
  const names = stopped.length === files.length ? '5つのファイルがすべて' : `${stopped.map((f) => f.name).join('、')} が`
  return { ok: false, text: `${names}読み込まれませんでした。` }
}
