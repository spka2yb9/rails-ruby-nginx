import { expect, it } from 'vitest'
import { accessData, accessRows, lists } from '../src/labs/delivery/access'
import { prose } from './ruby'

const { scenes, sudo, keys } = accessData
const text = prose('src/chapters/delivery/Infra.tsx')
const says = (...words: string[]) => words.forEach((w) => expect(text).toContain(w))
const codes = (list: keyof typeof scenes) => Object.values(scenes[list].people).map((p) => p.code)

it('第76章　公開鍵の一覧を置き換えると、離れた人の鍵だけが拒否される', () => {
  // 加藤、松本、石井、GitHub Actionsの順
  expect(codes('now_app03')).toEqual([0, 255, 0, 0])
  expect(codes('now_app01')).toEqual([0, 0, 0, 0])
  expect(codes('applied')).toEqual([0, 0, 255, 0])
  expect(lists.map(({ value }) => accessRows(value).filter((r) => r.fit).length)).toEqual([2, 3, 4, 1])
  // 配布する前からの接続は切れない
  expect(accessData.session).toEqual({ lines: ['deploy'], code: 0 })
  expect(accessData.first_boot).toMatchObject({ owner: 'deploy', mode: '600', keys, nginx: ['active', 'client_max_body_size 10m;'] })
  expect(accessData.first_boot.ubuntu).toEqual(['ubuntu ALL=(ALL) NOPASSWD:ALL'])
})

it('第76章　所有者がrootの一覧と、誰でも書き込める一覧は使われない', () => {
  expect(codes('root_owner')).toEqual([255, 255, 255, 255])
  expect(scenes.root_owner.log[0]).toMatch(/^Could not open user 'deploy' authorized keys/)
  expect(codes('all_writable')).toEqual([255, 255, 255, 255])
  expect(scenes.all_writable.log[0]).toMatch(/^Authentication refused: bad ownership or modes/)
  // Ubuntuのsshdは、本人しかいないグループの書き込みを許す。664 を例にしない
  expect(codes('group_writable')).toEqual([0, 0, 255, 0])
  says('権限を 666 にしたときのログ')
})

it('第76章　sudoで許可したコマンドだけを実行でき、書き間違えた行は無視される', () => {
  expect([sudo.one.restart.code, sudo.one.stop.code, sudo.one.nginx]).toEqual([0, 1, 'active'])
  expect([sudo.all.stop.code, sudo.all.nginx]).toEqual([0, 'inactive'])
  expect([accessData.check.right.code, accessData.check.typo.code, sudo.typo.restart.code]).toEqual([0, 1, 1])
  expect(accessData.forced.lines).toEqual(['集計を出力しました'])
})

it('第76章　ログのフィンガープリントから、接続した人が分かる', () => {
  expect(scenes.applied.log[0]).toContain(`from 10.0.0.25 `)
  expect(scenes.applied.log[0]).toContain(keys.kato)
  says('接続元の 10.0.0.25', '加藤さんの鍵だと分かります')
})
