const HEAD = 32
const STEP = 44

/** Mermaidの sequenceDiagram の文字列を図にする。読み取るのは participant と、矢印の ->> と -->> だけ */
export function SequenceDiagram({ label, code }: { label: string; code: string }) {
  const names = [...code.matchAll(/participant (.+)/g)].map((m) => m[1])
  const steps = [...code.matchAll(/^\s*(\S+?)(--?)>>(\S+?): (.+)$/gm)]
  const column = 724 / names.length
  const middle = (name: string) => (names.indexOf(name) + 0.5) * column
  const height = HEAD + STEP * steps.length + 18
  return (
    <svg className="er seq" viewBox={`-1 -1 726 ${height + 2}`} role="img" aria-label={label}>
      {names.map((name) => (
        <g key={name} transform={`translate(${middle(name)} 0)`}>
          <path d={`M0 ${HEAD}V${height}`} />
          <rect x={-66} width={132} height={HEAD} rx={8} />
          <text y={21} className="er-name">
            {name}
          </text>
        </g>
      ))}
      {steps.map(([, from, line, to, text], i) => {
        const [start, end, y] = [middle(from), middle(to), HEAD + STEP * (i + 1)]
        const back = Math.sign(end - start) * -9
        return (
          <g key={i}>
            <path className={line === '--' ? 'reply' : 'send'} d={`M${start} ${y}H${end}`} />
            <path className="send" d={`M${end + back} ${y - 5}L${end} ${y}L${end + back} ${y + 5}`} />
            <text x={(start + end) / 2} y={y - 8}>
              {text}
            </text>
          </g>
        )
      })}
    </svg>
  )
}
