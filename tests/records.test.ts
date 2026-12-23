import { globSync, readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

it('実行記録に、認証情報やマシンのパスを残さない', () => {
  const files = globSync('examples/*/*.json')
  expect(files.length).toBeGreaterThan(8)
  for (const file of files)
    expect(readFileSync(file, 'utf8'), file).not.toMatch(/\/home\/|(?<!\w)\/tmp\/(?!git-ssh-events)|password\\?["':= ]+[0-9a-f]{12}|i_wada|_booking=/)
})
