import { globSync, readFileSync } from 'node:fs'
import { parseSync } from 'vite'
import { expect, it } from 'vitest'

interface Question {
  at: string
  options: [answer: string, feedback: string, right: boolean][]
  depends: boolean
}
/** 章のコードから、選択肢を選ぶ問い（Decision）を取り出す。 */
const questions = globSync('src/chapters/**/*.tsx').flatMap((file) => {
  const code = readFileSync(file, 'utf8')
  const found: Question[] = []
  const lists: Record<string, any> = {}
  const walk = (n: any): void => {
    if (!n || typeof n !== 'object') return
    if (Array.isArray(n)) return n.forEach(walk)
    if (n.type === 'VariableDeclarator') lists[n.id.name] = n.init?.expression ?? n.init
    if (n.type === 'JSXOpeningElement' && n.name.name === 'Decision') {
      const value = Object.fromEntries(n.attributes.map((a: any) => [a.name.name, a.value]))
      const given = value.options.expression
      const list = given.type === 'Identifier' ? lists[given.name] : given
      found.push({
        at: `${file}:${code.slice(0, n.start).split('\n').length}`,
        options: list.elements.map((e: any) => e.elements.map((v: any) => v.value ?? v.quasis?.[0].value.cooked)),
        depends: 'depends' in value,
      })
    }
    Object.values(n).forEach(walk)
  }
  walk(parseSync(file, code).program)
  return found
})
const answers = questions.map((q) => ({ ...q, right: q.options.flatMap(([, , right], i) => (right ? [i] : [])) }))

it('どの問いにも正解があり、すべて選べる問いにだけ、何で決めるかを書いている', () => {
  expect(questions.length).toBeGreaterThan(400)
  const wrong = answers.filter((q) => !q.right.length || (q.right.length === q.options.length) !== q.depends)
  expect(wrong.map((q) => q.at)).toEqual([])
  expect(questions.filter((q) => new Set(q.options.map((o) => o[0])).size < q.options.length).map((q) => q.at)).toEqual([])
})

it('正解の位置が偏らず、位置だけでは当てられない', () => {
  for (const size of [2, 3]) {
    const some = answers.filter((q) => q.options.length === size && !q.depends)
    for (let i = 0; i < size; i++) {
      const share = some.filter((q) => q.right[0] === i).length / some.length
      expect(Math.abs(share - 1 / size), `${size}択の${i + 1}番目`).toBeLessThan(0.1)
    }
  }
})

it('選択肢の順番が変わっても通じるように、位置で呼ばない', () => {
  const pattern = /[上下]の(案|選択肢|方法)|[1-3]つ目の(案|選択肢)|もう一方の(案|方法)|前者|後者/
  expect(questions.filter((q) => pattern.test(q.options.flat().join())).map((q) => q.at)).toEqual([])
})
