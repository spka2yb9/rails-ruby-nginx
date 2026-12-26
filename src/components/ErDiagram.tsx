/** ER図の1つのテーブル。columns は「名前」か「名前 FK」のように、最後に PK か FK を付けて書く */
export interface ErTable {
  name: string
  columns: readonly string[]
  x: number
  y: number
  width: number
}
const HEAD = 32
const ROW = 21

/** テーブルの関係の図。relations の [x1, y1] は必ず1行の側、[x2, y2] は0行以上の側 */
export function ErDiagram({
  label,
  height,
  tables,
  relations,
}: {
  label: string
  height: number
  tables: readonly ErTable[]
  relations: readonly (readonly [number, number, number, number])[]
}) {
  return (
    <svg className="er" viewBox={`-1 -1 726 ${height + 2}`} role="img" aria-label={label}>
      {relations.map(([x1, y1, x2, y2]) => {
        const long = Math.hypot(x2 - x1, y2 - y1)
        return (
          <g
            key={`${x1},${y1},${x2},${y2}`}
            transform={`translate(${x2} ${y2}) rotate(${(Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI})`}
          >
            <path d={`M${-long} 0H0M-14 0L0 -7M-14 0L0 7M${8 - long} -6v12M${13 - long} -6v12`} />
            <circle cx={-19} r={5} />
          </g>
        )
      })}
      {tables.map(({ name, columns, x, y, width }) => (
        <g key={name} transform={`translate(${x} ${y})`}>
          <rect width={width} height={HEAD + ROW * columns.length + 8} rx={8} />
          <path d={`M0 ${HEAD}H${width}`} />
          <text x={12} y={21} className="er-name">
            {name}
          </text>
          {columns.map((column, i) => {
            const [title, mark] = column.split(' ')
            return (
              <text key={title} x={12} y={HEAD + ROW * i + 19}>
                {title}
                {mark && (
                  <tspan x={width - 12} textAnchor="end">
                    {mark}
                  </tspan>
                )}
              </text>
            )
          })}
        </g>
      ))}
    </svg>
  )
}
