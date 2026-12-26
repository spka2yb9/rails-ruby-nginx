import { globSync, readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

it('実行記録に、認証情報やマシンのパスを残さない', () => {
  const files = globSync('examples/*/*.json')
  expect(files.length).toBeGreaterThan(8)
  // vendor01 は第91章で引き継ぐサーバー、deploy は第76章のサーバーの架空のユーザー
  for (const file of files)
    expect(readFileSync(file, 'utf8'), file).not.toMatch(/\/home\/(?!(vendor01|deploy)\/)|(?<!\w)\/tmp\/(?!git-ssh-events)|password\\?["':= ]+[0-9a-f]{12}|i_wada|_booking=/)
})
