import { globSync, readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

// 一般的な技術用語があるのに、和訳した語を使っていないか。検索用の語（terms）には、言い換えも残してよい。
it('和訳した用語を使わない', () => {
  const words = readFileSync('.yomiyasu-words/flag.txt', 'utf8')
    .split('\n')
    .filter((line) => line && !line.startsWith('#'))
    .map((line) => line.split('\t'))
  const files = globSync([
    'README.md',
    'src/*.ts',
    'src/App.tsx',
    'src/{chapters,components,labs}/**/*.{ts,tsx}',
    'examples/**/*.{rb,erb,sh,yml,conf,ru,json,diff,service,cap,txt}',
  ])
  const found = files.flatMap((file) => {
    const text = readFileSync(file, 'utf8')
      .replace(/\bterms: (\[[^\]]*\]|'[^']*')/g, '')
      .replaceAll('巻末にある索引', '') // 本の索引の話
      .replaceAll('「再試行」', '') // Sidekiqの管理画面の表示
    return words
      .filter(([word]) => text.includes(word))
      .map(([word, use]) => `${file}　${word}（${text.split(word).length - 1}）→ ${use}`)
  })
  expect(found.join('\n')).toBe('')
})
