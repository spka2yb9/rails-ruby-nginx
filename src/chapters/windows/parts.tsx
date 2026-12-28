import { Check, CircleAlert } from 'lucide-react'
import { splitPatch, type Example } from '../../labs/windows/trial'

/** 変更したファイルごとのdiffを、読者のアプリでのパスを付けて並べる。 */
export function PatchView({ patch, paths }: { patch: string; paths: Record<string, string> }) {
  const files = splitPatch(patch)
  if (!files.length) return null
  return (
    <div className="patches">
      {files.map(({ file, fresh, gone, lines }) => (
        <figure key={file}>
          <figcaption>
            <code>{paths[file] ?? file}</code>
            {fresh && <small>新規ファイル</small>}
            {gone && <small>削除したファイル</small>}
          </figcaption>
          <pre className="dark proposal" tabIndex={0}>
            <code>
              {lines.map((l, i) => (
                <span key={i} className={l[0] === '-' ? 'removed' : l[0] === '+' ? 'added' : ''}>
                  {l}
                </span>
              ))}
            </code>
          </pre>
        </figure>
      ))}
    </div>
  )
}

/** RSpecの結果を、グループごとの列に分けて並べる。 */
export function SpecBoard({ label, groups }: { label: string; groups: { title: string; examples: Partial<Example>[] }[] }) {
  return (
    <div className="spec-board" role="group" aria-label={label}>
      {groups.map(({ title, examples }) => (
        <section key={title}>
          <h3>{title}</h3>
          <ul>
            {examples.map((e) => (
              <li key={e.name} className={e.passed ? 'passed' : 'failed'}>
                {e.passed ? <Check size={16} /> : <CircleAlert size={16} />}
                <span>{e.name}</span>
                <b>{e.passed ? '成功' : '失敗'}</b>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
