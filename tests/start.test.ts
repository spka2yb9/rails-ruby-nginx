import { expect, it } from 'vitest'
import { changed, consoleResults, examples, irreversible, repaired, schema, specRun, status } from '../src/labs/start'
import { consoleCommands } from '../src/chapters/start/CommandLabs'

it('RSpecの出力と、画面に出すテストごとの結果が合う', () => {
  expect(examples.map((e) => e.line)).toEqual([7, 12, 19])
  expect(specRun('missing', 'all').results).toEqual(['pass', 'fail', 'pass'])
  expect(specRun('complete', 'line').results).toEqual(['skip', 'pass', 'skip'])
  for (const code of ['complete', 'missing'] as const)
    for (const command of ['all', 'documentation', 'line'] as const) {
      const run = specRun(code, command)
      const ran = run.results.filter((r) => r !== 'skip').length
      const failed = run.results.filter((r) => r === 'fail').length
      expect(run.output).toMatch(new RegExp(`${ran} examples?, ${failed} failures?`))
      expect(run.ok).toBe(!failed)
    }
})

it('新しいマイグレーションを追加した場合だけ、3台のカラム名がそろう', () => {
  const columns = (way: Parameters<typeof repaired>[0]) => repaired(way).map((p) => p.column)
  expect(columns('edit')).toEqual(['capasity', 'capasity', 'capacity'])
  expect(columns('rollback')).toEqual(['capacity', 'capasity', 'capacity'])
  expect(columns('add')).toEqual(['capacity', 'capacity', 'capacity'])
  expect(repaired('rollback')[0].logs.flatMap((l) => l.changes)).toEqual(['-- drop_table(:events)', '-- create_table(:events)'])
  expect(status).toMatch(/up +20270401090000[\s\S]+down +20270402090000/)
  expect(schema).toContain('version: 2027_04_02_090000')
  expect(irreversible).toContain('remove_column is only reversible if given a type.')
})

it('コンソールの式には、出力と読み方がある', () => {
  expect(consoleCommands.length).toBe(11)
  for (const { cmd, output, note } of consoleCommands) expect(output && note, cmd).toBeTruthy()
  expect(consoleResults['Event.find(99)']).toContain('ActiveRecord::RecordNotFound')
  expect(consoleResults['Event.find_by(title: "音楽会")']).toMatch(/=> nil$/)
  expect(consoleResults['Event.find_by(title: "音楽会").title']).toContain("undefined method 'title' for nil")
  expect(consoleResults['Event.where(title: "音楽会")']).toMatch(/=> \[\]$/)
  expect([changed.console.after, changed.sandbox.after]).toEqual([8, 6])
})
