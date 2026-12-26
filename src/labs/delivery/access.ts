import records from '../../../examples/server_access/records.json'

export const accessData = records

/** app03とapp01にあった一覧と、リポジトリの一覧を配布した後に、4つの鍵で接続した記録 */
export const lists = [
  { value: 'now_app03', label: '今のapp03' },
  { value: 'now_app01', label: '今のapp01' },
  { value: 'applied', label: 'リポジトリの一覧' },
  { value: 'root_owner', label: '所有者がroot' },
] as const
export type List = (typeof lists)[number]['value']

const owners = [
  ['kato', '加藤さん', '担当者'],
  ['matsumoto', '松本さん', '先月からの担当者'],
  ['ishii', '石井さん', 'チームを離れた'],
  ['github-actions', 'GitHub Actions', 'デプロイに使う'],
] as const
export const accessRows = (list: List) =>
  owners.map(([id, name, role]) => {
    const connected = records.scenes[list].people[id].code === 0
    return {
      cells: [name, role, connected ? '接続できた' : 'Permission denied'],
      fit: connected === (id !== 'ishii'),
    }
  })
export const describeList: Record<List, string> = {
  now_app03: '松本さんは接続できず、チームを離れた石井さんの鍵では接続できます。',
  now_app01: '松本さんは接続できますが、石井さんの鍵でも接続できます。',
  applied: '今の担当者とGitHub Actionsの鍵だけで接続できます。',
  root_owner: '一覧の内容は同じなのに、どの鍵でも接続できません。',
}
