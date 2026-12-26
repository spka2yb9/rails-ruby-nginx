import { expect, test } from 'vitest'
import override from '../examples/gem_override/override.rb?raw'
import records from '../examples/gem_override/records.json'
import reproduce from '../examples/gem_override/reproduce.rb?raw'

const run = (version: string, code: string) => records.runs.find((r) => r.version === version && r.code === code)!

test('gemの中のメソッドの名前が変わると、書き換えたコードは例外を出さずに使われなくなる', () => {
  expect(run('1.4.0', 'none').printed).toBe('19:00?21:00')
  expect(run('1.4.0', 'override').printed).toBe('19:00\uFF5E21:00')
  expect(run('1.5.0', 'override')).toMatchObject({ ok: true, printed: '19:00?21:00', error: null })
})

test('バージョンを確認する行を足すと、更新した時点で起動に失敗する', () => {
  expect(run('1.4.0', 'guarded')).toMatchObject({ ok: true, printed: '19:00\uFF5E21:00' })
  expect(run('1.5.0', 'guarded')).toMatchObject({ ok: false, printed: '' })
  expect(run('1.5.0', 'guarded').error).toContain('label_printer 1.5.0')
})

test('報告に付けるプログラムを実行すると、コメントに書いた実際の結果になる', () => {
  expect(reproduce).toContain(`# 実際の結果　　${records.reproduced}\n`)
})

test('本文の検索で、書き換えた行が見つかる', () => {
  const [, line, text] = records.found.match(/:(\d+):(.*)$/)!
  expect(override.split('\n')[Number(line) - 1]).toBe(text)
})
