export function Sky({
  title = '夜の天体観測会',
  date = '8月21日　19:00〜21:00',
}: {
  title?: string
  date?: string
}) {
  const trees = (count: number, y: number, color: string) =>
    Array.from({ length: count }, (_, i) => {
      const size = 0.22 + ((i * 31) % 17) / 22
      const x = (i * 600) / count
      return (
        <use
          key={i}
          href="#pine"
          fill={color}
          transform={'translate(' + x + ' ' + (y + 10 * Math.sin(x / 40)) + ') scale(' + size + ')'}
        />
      )
    })
  return (
    <div className="poster">
      <svg viewBox="0 0 600 192" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <linearGradient id="sky" x1="0" y1="0" x2=".38" y2="1">
            <stop stopColor="#0c1a45" />
            <stop offset=".42" stopColor="#233b79" />
            <stop offset=".74" stopColor="#6368ad" />
            <stop offset="1" stopColor="#f8ad8c" />
          </linearGradient>
          <linearGradient id="night">
            <stop stopColor="#101c42" stopOpacity=".85" />
            <stop offset=".66" stopColor="#162552" stopOpacity="0" />
          </linearGradient>
          <radialGradient id="halo">
            <stop stopColor="#ffedc3" stopOpacity=".32" />
            <stop offset="1" stopColor="#dcb6ca" stopOpacity="0" />
          </radialGradient>
          <path id="pine" d="M0 -48 -7 -27 -4 -29 -11 -13 -6 -16 -15 2 15 2 6 -16 11 -13 4 -29 7 -27Z" />
          <path id="star" d="m0 -6 1 5 5 1-5 1-1 5-1-5-5-1 5-1Z" />
        </defs>
        <path fill="url(#sky)" d="M0 0h600v192H0z" />
        <circle cx="438" cy="46" r="84" fill="url(#halo)" />
        {Array.from({ length: 145 }, (_, i) => (
          <circle
            key={i}
            cx={(i * 97) % 598}
            cy={(i * i * 19 + i * 4) % 139}
            r={i % 5 === 0 ? 1.3 : 0.85}
            fill="#fff"
            opacity={0.3 + (i % 8) / 12}
          />
        ))}
        <g fill="#ffefbf">
          <use href="#star" x="319" y="56" />
          <use href="#star" x="554" y="87" />
          <use href="#star" x="404" y="28" />
          <path d="M446 28a22 22 0 1 0 12 33 21 21 0 0 1-12-33" />
        </g>
        <path d="M339 56 392 24l-50 35z" fill="#ffe9c9" />
        <path
          fill="#444783"
          d="M0 133 103 109 167 124 229 112 307 149 378 124 413 137 464 113 475 117 532 91 572 115 600 100V192H0Z"
        />
        <path fill="#2e386b" d="m0 137 120-4 37-14 70 14 72-1 20 14 51-2 27 11 55-8 49-22 27 6 72-32v93H0Z" />
        <g>{trees(76, 178, '#1c2a54')}</g>
        <path fill="#1c2a54" d="M0 175H600V192H0Z" />
        <path fill="#101c38" d="M0 158q66-3 145 17t179-1q72-22 156-2t120-28V192H0Z" />
        <g fill="#101c38">
          <use href="#pine" transform="translate(565 170) scale(1.6)" />
          <use href="#pine" transform="translate(594 172) scale(2.3)" />
          <use href="#pine" transform="translate(536 172) scale(.95)" />
          <g transform="translate(407 116) rotate(-29)">
            <path d="M-25-6H31V6H-25zM-36-3h11v6h-11zM30-8h7V8h-7z" />
            <path stroke="#edbd99" d="M24-6V6" />
          </g>
          <circle cx="407" cy="123" r="6" />
          <path fill="none" stroke="#101c38" strokeWidth="4" d="M384 167 407 123 431 167M407 123v43" />
          <circle cx="363" cy="131" r="8" />
          <path d="m354 161 1-16q4-11 13-7l10-12 4 3-9 15-3 2 4 19z" />
        </g>
        <path fill="url(#night)" d="M0 0h600v192H0z" />
      </svg>
      <div>
        {title}
        {date && <small>{date}</small>}
      </div>
    </div>
  )
}
