import { Mail } from 'lucide-react'

/** ターミナルに表示された内容。終了ステータスは、実際の画面には出ないので下に補う。 */
export function Screen({ command, output, status, tall = false }: { command: string; output: string; status?: number | null; tall?: boolean }) {
  return (
    <div className="sch-screen">
      <pre tabIndex={0} className={tall ? 'tall' : undefined}>
        <b>$</b> {command}
        {output && '\n' + output}
      </pre>
      {status !== undefined && (
        <p>
          終了ステータス<b className={status ? 'bad' : 'good'}>{status ?? 'なし'}</b>
        </p>
      )}
    </div>
  )
}

/** 届いたメールの数。fair を付けると、1通でない人を赤で示す。 */
export function Mails({ count, fair = false }: { count: number; fair?: boolean }) {
  return (
    <span className={fair ? (count === 1 ? 'sch-mails good' : 'sch-mails bad') : 'sch-mails'}>
      {Array.from({ length: count }, (_, i) => (
        <Mail key={i} size={16} aria-hidden />
      ))}
      {count}通
    </span>
  )
}
