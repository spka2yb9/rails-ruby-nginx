import { readFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { DefaultRubyVM } from '@ruby/wasm-wasi/dist/node'
import { lookInput, readLook, type Look, type ScriptSet } from '../src/labs/ruby/look'
import { readExamples, rubyProgram } from '../src/labs/tasks'

const libraries = {
  spec: readFileSync('src/labs/ruby/spec.rb', 'utf8'),
  set: readFileSync('src/labs/ruby/set.rb', 'utf8'),
}
const ruby = WebAssembly.compile(await readFile('node_modules/@ruby/3.4-wasm-wasi/dist/ruby.wasm'))
/** 第6部の実習のコードを、ブラウザと同じプログラムで実行する。 */
export async function play(set: ScriptSet, code: string): Promise<Look> {
  const { vm } = await DefaultRubyVM(await ruby)
  return readLook(readExamples(vm.eval(rubyProgram(libraries, lookInput(set, code))).toString()))
}
/** 実習で選べるコードをすべて実行する。 */
export async function playAll<K extends string>(set: ScriptSet<K>) {
  const keys = Object.keys(set.scripts) as K[]
  const looks = await Promise.all(keys.map((k) => play(set, set.scripts[k].code)))
  return Object.fromEntries(keys.map((k, i) => [k, looks[i]])) as Record<K, Look>
}
export const printed = (look: Look) => look.out.map((o) => o.text)
/** 章の本文。コードとタグを除き、文だけにする。 */
export const prose = (path: string) =>
  readFileSync(path, 'utf8')
    .replace(/\{' '\}/g, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
