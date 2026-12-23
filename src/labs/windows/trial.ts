/** examples/intake/trial.rb で記録した、diffとRSpecの結果。 */
export interface Example {
  name: string
  group: string
  passed: boolean
  message: string | null
}
export interface Stat {
  file: string
  added: number
  removed: number
}
export interface PatchFile {
  file: string
  fresh: boolean
  gone: boolean
  lines: string[]
}

/** diffを、変更したファイルごとの行に分ける。本文に載せる範囲を示すコメントは取り除く。 */
export const splitPatch = (patch: string): PatchFile[] =>
  patch
    .replace(/^[ +-]\s*#(end)?region.*\n/gm, '')
    .split(/^diff --git .*\n/m)
    .filter(Boolean)
    .map((part) => {
      const all = part.trimEnd().split('\n')
      const file = /^\+\+\+ b\/(.+)$/m.exec(part)?.[1] ?? /^--- a\/(.+)$/m.exec(part)![1]
      const body = all.slice(all.findIndex((l) => l.startsWith('@@')) + 1)
      const lines = body.map((l) => (l.startsWith('@@') ? '　⋮' : l))
      const indent = Math.min(...lines.filter((l) => l.slice(1).trim()).map((l) => /^ */.exec(l.slice(1))![0].length))
      return { file, fresh: part.includes('new file mode'), gone: part.includes('deleted file mode'), lines: lines.map((l) => l[0] + ' ' + l.slice(1 + indent)) }
    })

export const failures = (examples: Example[]) => examples.filter((e) => !e.passed)
export const lineCount = (files: Stat[]) => files.reduce((n, f) => n + f.added + f.removed, 0)
