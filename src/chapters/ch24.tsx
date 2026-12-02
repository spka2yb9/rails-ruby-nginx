import { useState } from 'react'
import type { Chapter } from '../content/types'
import { withExplanations } from '../explanations/shared'
import { explanation24 } from '../explanations/operations'
import { Callout, ChapterLink, Code, Figure, Ref, Term } from '../components/content'
import { Arrow, Box, Svg, T } from '../components/diagram'
import { Stepper } from '../sims/Stepper'
import { FigureChoices } from '../visuals/study-figure'

const NG = 'https://nginx.org/en/docs'

/* ---------- 図 40-1 HTTP の要求と応答 ---------- */
function MessageFigure() {
  const rows = [
    { label: '1行目', y: 50, h: 46, req: ['GET /hello.html HTTP/1.1', 'メソッド・パス・HTTP のバージョン'], res: ['HTTP/1.1 200 OK', 'HTTP のバージョン・ステータスコード・説明'], fill: 'box5' as const },
    { label: 'ヘッダー', y: 104, h: 72, req: ['Host: 127.0.0.1:8080', 'User-Agent: curl/8.23.0', 'Accept: */*'], res: ['Server: nginx/1.30.6', 'Content-Type: text/html', 'Content-Length: 26'], fill: 'box' as const },
    { label: '空の行', y: 184, h: 26, req: ['（ヘッダーの終わり）'], res: ['（ヘッダーの終わり）'], fill: 'bg' as const },
    { label: '本文', y: 218, h: 34, req: ['（GET の要求には無い）'], res: ['<h1>Hello from Nginx</h1>'], fill: 'box4' as const },
  ]
  return (
    <Svg
      id="40-1"
      w={780}
      h={300}
      label="curl が送った要求と Nginx が返した応答を、同じ並びで比べた図。要求の1行目はメソッド GET、パス /hello.html、HTTP のバージョン。応答の1行目は HTTP のバージョンとステータスコード 200 OK。2行目からはヘッダーで、要求には Host・User-Agent・Accept、応答には Server・Content-Type・Content-Length がある。空の行でヘッダーが終わり、その後が本文。GET の要求には本文が無く、応答の本文は hello.html の中身"
    >
      <T x={130} y={30} bold fs={12}>
        要求（curl が送る）
      </T>
      <T x={460} y={30} bold fs={12}>
        応答（Nginx が返す）
      </T>
      <Arrow x1={418} y1={30} x2={452} y2={30} />
      {rows.map((r) => (
        <g key={r.label}>
          <T x={20} y={r.y + r.h / 2} fs={11.5} bold>
            {r.label}
          </T>
          <Box x={120} y={r.y} w={310} h={r.h} lines={r.req} mono={r.label !== '空の行'} fs={11} fill={r.fill} subTone={r.label === '1行目' ? 'muted' : undefined} dashed={r.label === '空の行'} align="start" />
          <Box x={450} y={r.y} w={310} h={r.h} lines={r.res} mono={r.label !== '空の行'} fs={11} fill={r.fill} subTone={r.label === '1行目' ? 'muted' : undefined} dashed={r.label === '空の行'} align="start" />
        </g>
      ))}
      <T x={20} y={280} fs={11} tone="muted">
        ヘッダーは「名前: 値」の形で1行に1つ。応答のヘッダーは一部を省略した
      </T>
    </Svg>
  )
}

/* ---------- 図 40-2 リバースプロキシの流れ ---------- */
function ProxyFigure() {
  return (
    <Svg
      id="40-2"
      w={780}
      h={300}
      label="ブラウザー（ここでは curl）が Nginx のポート 80 に要求を送る。Nginx は proxy_pass に書いた Puma のポート 3000 に、同じ内容の要求を新しい接続で送る。Puma が Rails を呼び、Rails が作った応答を Nginx が受け取ってブラウザーに返す。ブラウザーと Nginx の間の接続では Nginx から見た相手は 172.29.0.1、Nginx と Puma の間の接続では Rails から見た相手は Nginx の 172.29.0.15 になる。静的ファイルは、設定すれば Nginx が Rails を通さずに返す"
    >
      <Box x={20} y={50} w={140} h={90} lines={['ブラウザー', '（curl）', '172.29.0.1']} fs={12} bold fill="bg" subTone="muted" />
      <Box x={260} y={40} w={180} h={110} lines={['Nginx', 'ポート 80 で待つ', 'proxy_pass で', 'Puma に転送する']} fs={12} bold fill="box" subTone="muted" />
      <Box x={560} y={40} w={200} h={110} lines={['Puma（ポート 3000）', 'Rails を呼ぶ', 'Rails が応答を作る']} fs={12} bold fill="box5" subTone="muted" />
      <Arrow x1={160} y1={78} x2={258} y2={78} />
      <T x={210} y={68} anchor="middle" fs={10.5} tone="muted" mono>
        GET /articles
      </T>
      <Arrow x1={258} y1={114} x2={162} y2={114} />
      <T x={210} y={128} anchor="middle" fs={10.5} tone="muted">
        応答
      </T>
      <Arrow x1={440} y1={78} x2={558} y2={78} />
      <T x={500} y={68} anchor="middle" fs={10.5} tone="muted">
        同じ内容の要求
      </T>
      <Arrow x1={558} y1={114} x2={442} y2={114} />
      <T x={500} y={128} anchor="middle" fs={10.5} tone="muted">
        応答
      </T>
      <T x={20} y={172} fs={11} bold>
        接続 1：ブラウザー → Nginx
      </T>
      <T x={20} y={190} fs={11} tone="muted">
        Nginx のログの相手は 172.29.0.1
      </T>
      <T x={500} y={172} fs={11} bold>
        接続 2：Nginx → Puma
      </T>
      <T x={500} y={190} fs={11} tone="muted">
        Rails のログの相手は 172.29.0.15（Nginx）
      </T>
      <Arrow x1={350} y1={150} x2={350} y2={218} dashed />
      <Box x={260} y={220} w={180} h={44} lines={['public のファイル', '（静的ファイル）']} fs={11.5} fill="box4" subTone="muted" />
      <T x={452} y={236} fs={11} tone="muted">
        設定すれば、Rails を通さずに
      </T>
      <T x={452} y={254} fs={11} tone="muted">
        Nginx が直接返す
      </T>
    </Svg>
  )
}

/* ---------- 図 40-3 nginx.conf の階層 ---------- */
function HierarchyFigure() {
  return (
    <Svg
      id="40-3"
      w={780}
      h={330}
      label="nginx.conf の一番外側（main）には worker_processes などのプロセスの設定があり、events ブロックに worker_connections がある。http ブロックには MIME タイプやログの設定があり、conf.d の設定ファイルを include する。その中の upstream ブロックが Puma のアドレスを、server ブロックが待ち受けるポートと root を決める。server の中の location ブロックが URI ごとの処理を決める。下の階層は上の階層の設定を引き継ぐが、proxy_set_header や add_header は、下の階層で1つでも書くと上の階層の値を引き継がない"
    >
      <rect x={20} y={14} width={740} height={300} rx={8} fill="var(--fig-bg)" stroke="var(--fig-line)" />
      <T x={32} y={32} bold mono fs={12}>
        main（nginx.conf の一番外側）
      </T>
      <T x={320} y={32} fs={11} tone="muted" mono>
        worker_processes auto; error_log …; pid …;
      </T>
      <Box x={32} y={44} w={300} h={30} lines="events { worker_connections 1024; }" mono fs={11} fill="box" align="start" />
      <rect x={32} y={84} width={716} height={220} rx={8} fill="var(--fig-box)" stroke="var(--fig-line)" />
      <T x={44} y={102} bold mono fs={12}>
        http
      </T>
      <T x={100} y={102} fs={11} tone="muted" mono>
        include mime.types; access_log …; keepalive_timeout 65; include conf.d/*.conf;
      </T>
      <Box x={44} y={116} w={210} h={56} lines={['upstream app', 'server rbdemo-puma:3000;']} mono fs={11} fill="box4" subTone="muted" />
      <rect x={270} y={116} width={466} height={176} rx={8} fill="var(--fig-bg)" stroke="var(--fig-line)" />
      <T x={282} y={134} bold mono fs={12}>
        server
      </T>
      <T x={346} y={134} fs={11} tone="muted" mono>
        listen 80; server_name _; root /app/public;
      </T>
      <Box x={282} y={148} w={140} h={40} lines={['location /assets/', '直接返す']} mono fs={10.5} fill="box2" subTone="muted" />
      <Box x={432} y={148} w={140} h={40} lines={['location /cable', 'WebSocket']} mono fs={10.5} fill="box2" subTone="muted" />
      <Box x={582} y={148} w={140} h={40} lines={['location /', 'try_files']} mono fs={10.5} fill="box2" subTone="muted" />
      <Box x={582} y={198} w={140} h={40} lines={['location @app', 'proxy_pass']} mono fs={10.5} fill="box2" subTone="muted" />
      <Arrow x1={652} y1={188} x2={652} y2={196} />
      <Arrow d="M582,218 L260,218 L260,160 L256,160" dashed />
      <T x={282} y={258} fs={11} tone="muted">
        下の階層は上の設定を引き継ぐ。ただし proxy_set_header・add_header は、
      </T>
      <T x={282} y={276} fs={11} tone="muted">
        その階層に1つでも書くと、上の階層の値を引き継がない
      </T>
    </Svg>
  )
}

/* ---------- 図 40-4 要求の振り分け ---------- */
function RoutingFigure() {
  const rows = [
    { u: '/assets/application-8b441ae0.css', l: 'location /assets/', r: 'public/assets から返す（200、1年キャッシュ）', fill: 'box4' as const },
    { u: '/assets/nothing.css', l: 'location /assets/', r: 'ファイルが無い → 404（Rails には渡さない）', fill: 'bg' as const },
    { u: '/robots.txt', l: 'location / → try_files', r: 'public/robots.txt があるので返す', fill: 'box4' as const },
    { u: '/articles/1', l: 'location / → @app', r: 'ファイルが無いので Puma へ', fill: 'box5' as const },
    { u: '/cable', l: 'location /cable', r: 'Upgrade を付けて Puma へ（WebSocket）', fill: 'box5' as const },
  ]
  return (
    <Svg
      id="40-4"
      w={780}
      h={rows.length * 46 + 40}
      label="デモの設定で、要求の URI ごとに選ばれた location と処理を並べた。/assets/ で始まる要求は location /assets/ が選ばれ、ファイルがあれば Nginx が返し、無ければ 404 を返して Rails には渡さない。/robots.txt は location / の try_files で public のファイルが見つかり、Nginx が返す。/articles/1 はファイルが無いので名前付きの location @app に移り、Puma に渡される。/cable は location /cable が選ばれ、Upgrade ヘッダーを付けて Puma に渡される"
    >
      <T x={20} y={18} bold fs={12}>
        要求の URI
      </T>
      <T x={300} y={18} bold fs={12}>
        選ばれた location
      </T>
      <T x={500} y={18} bold fs={12}>
        処理
      </T>
      {rows.map((r, i) => {
        const y = 30 + i * 46
        return (
          <g key={r.u}>
            <Box x={20} y={y} w={262} h={36} lines={r.u} mono fs={11} fill="bg" align="start" />
            <Arrow x1={282} y1={y + 18} x2={296} y2={y + 18} />
            <Box x={298} y={y} w={190} h={36} lines={r.l} mono fs={11} fill="box2" />
            <Arrow x1={488} y1={y + 18} x2={498} y2={y + 18} />
            <Box x={500} y={y} w={262} h={36} lines={r.r} fs={10.5} fill={r.fill} />
          </g>
        )
      })}
    </Svg>
  )
}

/* ---------- 図 40-6 バッファリングの有無 ---------- */
function BufferFigure() {
  return (
    <Svg
      id="40-6"
      w={780}
      h={290}
      label="proxy_buffering が on なら、Nginx は Puma から応答をできるだけ速く受け取り、メモリーや一時ファイルに保存してから、遅いクライアントにゆっくり送る。Puma のスレッドはすぐに次の要求を処理できる。off なら、Nginx は受け取った分をそのままクライアントに送るので、クライアントが遅いと Puma のスレッドは応答を書き終わるまでふさがる。デモでは、3つのスレッドがすべてふさがり、別の要求が空きを 8.6 秒待った"
    >
      <T x={20} y={20} bold>
        proxy_buffering on（既定）
      </T>
      <Box x={20} y={34} w={150} h={44} lines={['Puma のスレッド', 'すぐに空く']} fs={11.5} fill="box5" subTone="muted" />
      <Arrow x1={170} y1={56} x2={278} y2={56} accent />
      <T x={224} y={46} anchor="middle" fs={10.5} tone="acc">
        速く送る
      </T>
      <Box x={280} y={30} w={230} h={52} lines={['Nginx', 'メモリーと一時ファイルに保存']} fs={11.5} fill="box" subTone="muted" />
      <Arrow x1={510} y1={56} x2={608} y2={56} dashed />
      <T x={559} y={46} anchor="middle" fs={10.5} tone="muted">
        ゆっくり
      </T>
      <Box x={610} y={34} w={150} h={44} lines={['遅いクライアント', '200KB/s']} fs={11.5} fill="bg" subTone="muted" />
      <T x={20} y={104} fs={11} tone="muted" mono>
        6秒後: busy_threads=0 / 別の要求 /lab/info 200 0.002s（3秒後に送った要求も 0.003s）
      </T>
      <T x={20} y={150} bold>
        proxy_buffering off
      </T>
      <Box x={20} y={164} w={150} h={44} lines={['Puma のスレッド', '書き終わるまで占有']} fs={11.5} fill="box5" subTone="danger" />
      <Arrow x1={170} y1={186} x2={278} y2={186} dashed />
      <Box x={280} y={160} w={230} h={52} lines={['Nginx', '受け取った分をそのまま送る']} fs={11.5} fill="box" subTone="muted" />
      <Arrow x1={510} y1={186} x2={608} y2={186} dashed />
      <Box x={610} y={164} w={150} h={44} lines={['遅いクライアント', '200KB/s']} fs={11.5} fill="bg" subTone="muted" />
      <T x={20} y={234} fs={11} tone="muted" mono>
        3秒後: busy_threads=3 / 別の要求 /lab/info 200 8.569s（空きスレッドを待った）
      </T>
      <T x={20} y={268} fs={11} tone="muted">
        デモ：Puma 1ワーカー・3スレッド、64MB の応答を 200KB/s のクライアント3つで受け取る
      </T>
    </Svg>
  )
}

/* ---------- location を探す順（番号なし） ---------- */
function LocationSearchFigure() {
  const yes = (y: number) => (
    <>
      <Arrow x1={380} y1={y} x2={458} y2={y} />
      <T x={419} y={y - 12} anchor="middle" fs={11.5} tone="muted">
        はい
      </T>
    </>
  )
  const no = (y: number) => (
    <>
      <Arrow x1={200} y1={y} x2={200} y2={y + 22} accent />
      <T x={210} y={y + 11} fs={11.5} tone="muted">
        いいえ
      </T>
    </>
  )
  return (
    <Svg
      id="ch24-location-search"
      w={780}
      h={412}
      label="要求のパスに対して、まず接頭辞の location のうち最も長く一致するものを覚える。= の location が完全に一致すれば、その location を使って終わる。覚えた location に ^~ が付いていれば、正規表現を調べずにその location を使う。そうでなければ正規表現の location を書いた順に調べ、最初に一致したものを使う。1つも一致しなければ、覚えた接頭辞の location を使う。デモの /assets/application-8b441ae0.css は location / と location /assets/ に一致し、長いほうの /assets/ を覚える。デモの設定には =・^~・正規表現の location が無いので、location /assets/ が使われる"
    >
      <Box x={20} y={16} w={360} h={44} lines={['要求のパス', '例：/assets/application-8b441ae0.css']} fs={12.5} bold fill="bg" subTone="muted" />
      <Arrow x1={200} y1={60} x2={200} y2={82} accent />
      <Box x={20} y={84} w={360} h={44} lines={['接頭辞の location で最も長く一致するものを覚える', '例：/ と /assets/ が一致し、/assets/ を覚える']} fs={12.5} subTone="muted" />
      <Arrow x1={200} y1={128} x2={200} y2={150} accent />
      <Box x={20} y={152} w={360} h={40} lines="= の location が完全に一致したか" fs={12} fill="bg" />
      {yes(172)}
      <Box x={460} y={152} w={300} h={40} lines="その location を使う（ここで終わる）" fs={12} />
      {no(192)}
      <Box x={20} y={216} w={360} h={40} lines="覚えた location に ^~ が付いているか" fs={12} fill="bg" />
      {yes(236)}
      <Box x={460} y={216} w={300} h={40} lines="覚えた location を使う（正規表現は調べない）" fs={12} />
      {no(256)}
      <Box x={20} y={280} w={360} h={48} lines={['正規表現の location（~・~*）を', '書いた順に調べ、一致したものがあるか']} fs={12} fill="bg" />
      {yes(304)}
      <Box x={460} y={284} w={300} h={40} lines="最初に一致した location を使う" fs={12} />
      {no(328)}
      <Box x={20} y={352} w={360} h={44} lines={['覚えた接頭辞の location を使う', '例：location /assets/（X-Location: assets）']} fs={12.5} bold fill="box5" accent subTone="muted" />
      <T x={460} y={374} fs={11.5} tone="muted">
        デモの設定には =・^~・正規表現の location が無い
      </T>
    </Svg>
  )
}

/* ---------- 図 40-5 パスを選んで location が決まる段階を追う（操作できる図） ---------- */
const LOC_ROWS = [
  { line: 'location = /up', kind: '完全一致' },
  { line: 'location ^~ /assets/', kind: '接頭辞（^~）' },
  { line: 'location ~* \\.(?:png|svg|ico)$', kind: '正規表現' },
  { line: 'location /cable', kind: '接頭辞' },
  { line: 'location /', kind: '接頭辞' },
]
const LOC_PATHS = ['/up', '/up/', '/assets/logo-8b441ae0.png', '/icon.png', '/cable', '/articles/1'] as const
type LocMark = { text: string; tone?: 'muted' | 'acc' | 'danger'; pick?: boolean; keep?: boolean }

function locationSteps(path: string) {
  const prefixes = [
    { row: 1, p: '/assets/' },
    { row: 3, p: '/cable' },
    { row: 4, p: '/' },
  ].filter((x) => path.startsWith(x.p))
  const longest = prefixes.reduce((a, b) => (b.p.length > a.p.length ? b : a))
  const regex = /\.(?:png|svg|ico)$/i.test(path)
  let marks: LocMark[] = LOC_ROWS.map(() => ({ text: 'まだ調べない', tone: 'muted' }))
  const steps: { label: string; marks: LocMark[]; text: string }[] = []
  const push = (label: string, change: Record<number, LocMark>, text: string) => {
    marks = marks.map((m, i) => change[i] ?? m)
    steps.push({ label, marks, text })
  }
  const prefixChange: Record<number, LocMark> = {}
  for (const row of [1, 3, 4]) prefixChange[row] = { text: 'パスの先頭と一致しない', tone: 'muted' }
  for (const x of prefixes) prefixChange[x.row] = x === longest ? { text: '一致（最も長い）→ 覚える', tone: 'acc', keep: true } : { text: '一致（短い）', tone: undefined }
  push('接頭辞を比べる', prefixChange, `パスが接頭辞の location で始まるかを比べます。${prefixes.length > 1 ? `${prefixes.map((x) => x.p).join(' と ')} が一致し、最も長い ${longest.p}` : `${longest.p} だけが一致するので、${longest.p}`} を覚えます。`)
  if (path === '/up') {
    push('= を確かめる', { 0: { text: '完全に一致 → 決定', tone: 'acc', pick: true } }, 'location = /up はパスと完全に一致するので、ここで決まります。^~ と正規表現は調べません。')
    return steps
  }
  push('= を確かめる', { 0: { text: '完全には一致しない', tone: 'muted' } }, `location = /up はパスと完全には一致しません。${path === '/up/' ? '末尾の / の有無も区別します。' : ''}`)
  if (longest.row === 1) {
    push('^~ を確かめる', { 1: { text: '^~ あり → 決定', tone: 'acc', pick: true }, 2: { text: '調べない', tone: 'muted' } }, '覚えた location /assets/ には ^~ が付いているので、正規表現を調べずにここで決まります。^~ を外した設定では、このパスは正規表現の location に決まりました。')
    return steps
  }
  push('^~ を確かめる', { [longest.row]: { text: '一致（最も長い）・^~ なし', tone: 'acc', keep: true } }, `覚えた location ${longest.p} には ^~ が付いていないので、正規表現の location を書いた順に調べます。`)
  if (regex) {
    push('正規表現を調べる', { 2: { text: '一致 → 決定', tone: 'acc', pick: true }, [longest.row]: { text: '覚えていたが使わない', tone: 'muted' } }, '正規表現がパスの末尾の .png に一致するので、覚えた接頭辞より優先してここで決まります。~* は大文字と小文字を区別しません。')
    return steps
  }
  push('正規表現を調べる', { 2: { text: '一致しない', tone: 'muted' } }, '正規表現の location はパスに一致しません。')
  push('覚えた接頭辞を使う', { [longest.row]: { text: '決定', tone: 'acc', pick: true } }, `正規表現が1つも一致しなかったので、覚えた location ${longest.p} を使います。`)
  return steps
}

function LocationMarks({ i, path, marks }: { i: number; path: string; marks: LocMark[] }) {
  return (
    <Svg id={`40-5-${i}`} w={760} h={232} label={`要求のパス ${path}。${LOC_ROWS.map((r, k) => `${r.line}：${marks[k].text}`).join('。')}`}>
      <T x={20} y={16} bold>{`要求のパス ${path}`}</T>
      <T x={300} y={42} fs={11} tone="muted">種類</T>
      <T x={430} y={42} fs={11} tone="muted">この段階までの判定</T>
      {LOC_ROWS.map((r, k) => {
        const m = marks[k]
        const y = 56 + k * 30
        return (
          <g key={r.line}>
            <rect x={10} y={y} width={740} height={26} rx={4} fill={m.pick ? 'var(--fig-box5)' : m.keep ? 'var(--fig-box4)' : 'var(--fig-bg)'} stroke={m.pick ? 'var(--fig-accent)' : 'var(--fig-line)'} strokeWidth={m.pick ? 2 : 1} />
            <T x={20} y={y + 13} fs={12} mono>{r.line}</T>
            <T x={300} y={y + 13} fs={11} tone="muted">{r.kind}</T>
            <T x={430} y={y + 13} fs={12} tone={m.tone} bold={m.pick}>{m.text}</T>
          </g>
        )
      })}
      <T x={20} y={220} fs={11} tone="muted">名前付きの location @app は、パスで探す対象にならない</T>
    </Svg>
  )
}

function LocationStepFigure() {
  const [pathIndex, setPathIndex] = useState(3)
  const path = LOC_PATHS[pathIndex]
  const steps = locationSteps(path).map((s, i) => ({
    label: s.label,
    detail: (
      <>
        <LocationMarks i={i + 1} path={path} marks={s.marks} />
        <p>{s.text}</p>
      </>
    ),
  }))
  return (
    <Figure
      n="40-5"
      title="要求のパスから location が決まるまで（段階送り）"
      caption="上の設定で location を探す手順を、Nginx の説明書の順に段階へ分けた概念モデルです。段階の分け方はこの図のためのもので、Nginx の内部の処理の単位と対応するとは限りません。各パスで選ばれる location は、各 location が自分の名前を返すだけの同じ形の設定を Nginx 1.30.6 で動かして確かめました。"
    >
      <FigureChoices label="要求のパス" options={LOC_PATHS} selected={pathIndex} onSelect={setPathIndex} />
      <Stepper key={path} steps={steps} />
    </Figure>
  )
}

/* ---------- 接続 1 の値を接続 2 のヘッダーで送る（番号なし） ---------- */
function HeaderRelayFigure() {
  const rows = [
    { y: 128, from: '接続の相手：172.29.0.1', header: 'X-Forwarded-For: 172.29.0.1', v: '← $proxy_add_x_forwarded_for' },
    { y: 152, from: 'Host: 127.0.0.1:8080', header: 'Host: 127.0.0.1', v: '← $host' },
    { y: 176, from: 'http で接続', header: 'X-Forwarded-Proto: http', v: '← $scheme' },
  ]
  const rails = [
    { y: 284, k: 'REMOTE_ADDR', v: 'Nginx のコンテナの IP' },
    { y: 306, k: 'request.remote_ip', v: '172.29.0.1' },
    { y: 328, k: 'request.url', v: 'http://127.0.0.1/lab/headers' },
  ]
  return (
    <Svg
      id="ch24-header-relay"
      w={780}
      h={356}
      label="ブラウザー（curl、172.29.0.1）から Nginx への接続 1 と、Nginx から Puma への接続 2 がある。接続 1 から Nginx が分かる値は、接続の相手 172.29.0.1、Host: 127.0.0.1:8080、http で接続したこと。Nginx はこれらを proxy_set_header で接続 2 のヘッダーに入れる。$proxy_add_x_forwarded_for で X-Forwarded-For: 172.29.0.1、$host でポート番号を除いた Host: 127.0.0.1、$scheme で X-Forwarded-Proto: http になる。Host を書かなければ、proxy_pass に書いた名前の app が送られる。Rails では REMOTE_ADDR が Nginx のコンテナの IP になるが、Nginx の IP は RemoteIp が信頼するプロキシの範囲なので、request.remote_ip は X-Forwarded-For から求めた 172.29.0.1 になる。request.url は http://127.0.0.1/lab/headers になる"
    >
      <Box x={20} y={16} w={200} h={44} lines={['ブラウザー（curl）', '172.29.0.1']} fs={12.5} bold fill="bg" subTone="muted" />
      <Box x={300} y={16} w={180} h={44} lines="Nginx" fs={12.5} bold />
      <Box x={580} y={16} w={180} h={44} lines="Puma・Rails" fs={12.5} bold />
      <Arrow x1={220} y1={38} x2={298} y2={38} />
      <T x={259} y={26} anchor="middle" fs={11.5} tone="muted">
        接続 1
      </T>
      <Arrow x1={480} y1={38} x2={578} y2={38} />
      <T x={529} y={26} anchor="middle" fs={11.5} tone="muted">
        接続 2
      </T>

      <Box x={20} y={84} w={230} h={108} fill="bg" />
      <T x={32} y={104} bold fs={12}>
        接続 1 から分かること
      </T>
      <Box x={330} y={84} w={430} h={132} fill="box4" />
      <T x={342} y={104} bold fs={12}>
        接続 2 で Puma に送るヘッダー
      </T>
      {rows.map((r) => (
        <g key={r.header}>
          <T x={32} y={r.y} fs={11.5} mono={r.from.startsWith('Host')}>
            {r.from}
          </T>
          <Arrow x1={250} y1={r.y} x2={328} y2={r.y} />
          <T x={342} y={r.y} fs={11.5} mono>
            {r.header}
          </T>
          <T x={548} y={r.y} fs={11.5} mono tone="muted">
            {r.v}
          </T>
        </g>
      ))}
      <T x={342} y={200} fs={11.5} tone="muted">
        Host を書かなければ Host: app（proxy_pass に書いた名前）
      </T>

      <Arrow x1={545} y1={216} x2={545} y2={240} />
      <Box x={330} y={242} w={430} h={100} fill="box5" />
      <T x={342} y={262} bold fs={12}>
        Rails で読める値
      </T>
      {rails.map((r) => (
        <g key={r.k}>
          <T x={342} y={r.y} fs={11.5} mono>
            {r.k}
          </T>
          <T x={482} y={r.y} fs={11.5} mono={!r.v.startsWith('Nginx')}>
            {r.v}
          </T>
        </g>
      ))}
      <T x={20} y={284} fs={11.5} tone="muted">
        Nginx の IP は RemoteIp が信頼する
      </T>
      <T x={20} y={306} fs={11.5} tone="muted">
        プロキシの範囲なので、remote_ip は
      </T>
      <T x={20} y={328} fs={11.5} tone="muted">
        X-Forwarded-For から求める
      </T>
    </Svg>
  )
}

/* ---------- Puma のスレッドと Nginx のワーカー（番号なし） ---------- */
function WorkerModelFigure() {
  const threads = [
    { conn: '要求 A', state: 'Rails が処理中', tone: 'muted' as const },
    { conn: '要求 B', state: 'Rails が処理中', tone: 'muted' as const },
    { conn: '要求 C', state: '遅いブラウザーへ送信中', tone: 'danger' as const },
  ]
  const conns = [
    { conn: '接続 1', state: 'データが届いた', ready: true },
    { conn: '接続 2', state: 'データを待っている', ready: false },
    { conn: '接続 3', state: '続きを送れる', ready: true },
    { conn: '接続 4', state: 'データを待っている', ready: false },
  ]
  return (
    <Svg
      id="ch24-worker-model"
      w={640}
      h={290}
      label="左は Puma のワーカーで、3本のスレッドがそれぞれ1件の要求を受け持つ。要求 C のスレッドは、遅いブラウザーへ応答を送り終えるまで、ほかの要求を処理できない。3本ともふさがっていると、4件目の要求は空きを待つ。右は Nginx のワーカーで、1つのプロセスが4つの接続を受け持つ。データが届いた接続 1 と、続きを送れるようになった接続 3 の処理を進め、データを待っている接続 2 と接続 4 は後回しにする"
    >
      <T x={20} y={22} bold fs={12}>
        Puma のワーカー（スレッド 3 本）
      </T>
      {threads.map((t, i) => (
        <g key={t.conn}>
          <Box x={20} y={40 + i * 52} w={100} h={44} lines={`スレッド ${i + 1}`} fs={12} fill="box5" />
          <Arrow x1={120} y1={62 + i * 52} x2={158} y2={62 + i * 52} />
          <Box x={160} y={40 + i * 52} w={150} h={44} lines={[t.conn, t.state]} fs={12} fill="bg" subTone={t.tone} />
        </g>
      ))}
      <Box x={160} y={196} w={150} h={34} lines="4件目の要求：空きを待つ" fs={11} fill="bg" dashed />
      <T x={20} y={256} fs={11} tone="muted">
        スレッドは応答を書き終えるまで
      </T>
      <T x={20} y={274} fs={11} tone="muted">
        別の要求を処理できない
      </T>

      <T x={340} y={22} bold fs={12}>
        Nginx のワーカー（1 プロセス）
      </T>
      <Box x={340} y={40} w={100} h={200} lines={['ワーカー', '準備のできた', '接続から', '順に処理']} fs={12} bold fill="box" subTone="muted" />
      {conns.map((c, i) => (
        <g key={c.conn}>
          <Arrow x1={440} y1={62 + i * 52} x2={478} y2={62 + i * 52} accent={c.ready} dashed={!c.ready} />
          <Box x={480} y={40 + i * 52} w={140} h={44} lines={[c.conn, c.state]} fs={12} fill={c.ready ? 'box4' : 'bg'} accent={c.ready} subTone="muted" />
        </g>
      ))}
      <T x={340} y={256} fs={11} tone="muted">
        待っている接続は後回しにして
      </T>
      <T x={340} y={274} fs={11} tone="muted">
        ほかの接続の処理を進める
      </T>
    </Svg>
  )
}

/* ---------- /cable の要求が通る検査（番号なし） ---------- */
function CableCheckFigure() {
  return (
    <Svg
      id="ch24-cable-check"
      w={780}
      h={376}
      label="ブラウザーは GET /cable の要求に Upgrade: websocket と Connection: Upgrade、Origin: http://localhost:8080 を付けて送る。Nginx の location /cable は、Upgrade と Connection を proxy_set_header で書いたときだけ Puma に送る。ActionCable はまず Upgrade と Connection が届いたかを調べ、届かなければ Failed to upgrade to WebSocket をログに書いて 404 を返す（Upgrade の設定なし）。届いていれば、Origin と Host が同じかを調べる。Host を $host にすると Host は localhost になり、Origin の localhost:8080 と一致しないので、Request origin not allowed をログに書いて 404 を返す。$http_host なら Host は localhost:8080 で一致し、Successfully upgraded to WebSocket をログに書いて接続できる"
    >
      <Box x={20} y={16} w={380} h={62} lines={['ブラウザー：GET /cable', 'Upgrade: websocket・Connection: Upgrade', 'Origin: http://localhost:8080']} fs={12.5} bold fill="bg" subTone="muted" />
      <Arrow x1={210} y1={78} x2={210} y2={98} accent />
      <Box x={20} y={100} w={380} h={62} lines={['Nginx（location /cable）', 'Upgrade・Connection は', 'proxy_set_header で書いたときだけ送る']} fs={12.5} bold subTone="muted" />
      <Arrow x1={210} y1={162} x2={210} y2={182} accent />
      <Box x={20} y={184} w={380} h={40} lines="ActionCable：Upgrade・Connection が届いたか" fs={12} fill="bg" />
      <Arrow x1={400} y1={204} x2={478} y2={204} />
      <T x={439} y={192} anchor="middle" fs={11.5} tone="muted">
        いいえ
      </T>
      <Box x={480} y={180} w={280} h={48} lines={['404（Upgrade の設定なし）', 'Failed to upgrade to WebSocket']} fs={12.5} fill="bg" subTone="danger" />
      <Arrow x1={210} y1={224} x2={210} y2={246} accent />
      <T x={220} y={235} fs={11.5} tone="muted">
        はい
      </T>
      <Box x={20} y={248} w={380} h={48} lines={['Origin と Host が同じか', '$host：localhost／$http_host：localhost:8080']} fs={12.5} fill="bg" subTone="muted" />
      <Arrow x1={400} y1={272} x2={478} y2={272} />
      <T x={439} y={260} anchor="middle" fs={11.5} tone="muted">
        いいえ
      </T>
      <Box x={480} y={248} w={280} h={48} lines={['404（Host $host のとき）', 'Request origin not allowed']} fs={12.5} fill="bg" subTone="danger" />
      <Arrow x1={210} y1={296} x2={210} y2={318} accent />
      <T x={220} y={307} fs={11.5} tone="muted">
        はい
      </T>
      <Box x={20} y={320} w={380} h={44} lines={['接続できた（Host $http_host のとき）', 'Successfully upgraded to WebSocket']} fs={12.5} bold fill="box5" accent subTone="muted" />
    </Svg>
  )
}

const ch24: Chapter = {
  number: 24,
  part: 5,
  title: 'Nginx のリバースプロキシ設定',
  summary:
    '同じサイトでも、CSS は Nginx がファイルを読み出して返し、記事ページは Puma に転送して Rails が作る構成があります。2つの URL を設定とログに当てはめ、どこから応答が返るかをたどります。',
  goals: [
    '要求のパスから使われる location を選び、ファイルを返すか Puma へ転送するかを追える',
    'Puma に伝えるホスト名や元の接続方式と、転送時に設定するヘッダーを対応付けられる',
    '大きな応答やアップロードを例に、Nginx が一時保存するデータと、待ち時間への影響を説明できる',
  ],
  prerequisites: [16, 23],
  sections: [
    {
      id: 'web-server',
      title: 'Web サーバーと HTTP の要求・応答',
      body: (
        <>
          <p>
            ブラウザーはサーバーに HTTP の要求（リクエスト）を送り、サーバーは要求に応じた応答（レスポンス）を返します。HTTP はその形式を決めた通信の取り決めです。要求を受けて応答を返すプログラムを
            <Term en="web server">Web サーバー</Term>と呼び、Nginx（エンジンエックス）は指定したディレクトリのファイルを返すことも、要求を別のサーバーに転送することもできます
            <Ref n={1} />。
          </p>
          <p>
            Nginx 1.30.6 を Docker で起動してファイルを返させました。Docker はイメージからコンテナという分離した環境でプログラムを動かす道具で、公式イメージは /usr/share/nginx/html のファイルを返します。
          </p>
          <p>
            ポートは1台のコンピューターで複数のプログラムを区別する番号で、コンテナの Nginx はポート 80 で待ちます。<code>-p 127.0.0.1:8080:80</code>{' '}
            は手元の 8080 をコンテナの 80 に渡し、<code>-v</code> は site ディレクトリを /usr/share/nginx/html として見せます
            <Ref n={14} />。
          </p>
          <Code
            lang="text"
            title="hello.html を置いて Nginx を起動する"
            code={`
$ mkdir site
$ echo '<h1>Hello from Nginx</h1>' > site/hello.html
$ docker run -d --name ch24-web -p 127.0.0.1:8080:80 -v "$PWD/site:/usr/share/nginx/html:ro" nginx:1.30.6
$ curl -sv http://127.0.0.1:8080/hello.html
`}
          />
          <Code
            lang="text"
            title="curl の出力（接続の経過を表す * の行は省略）"
            code={`
> GET /hello.html HTTP/1.1
> Host: 127.0.0.1:8080
> User-Agent: curl/8.23.0
> Accept: */*
>
< HTTP/1.1 200 OK
< Server: nginx/1.30.6
< Date: Mon, 16 Nov 2026 07:11:43 GMT
< Content-Type: text/html
< Content-Length: 26
< Last-Modified: Mon, 16 Nov 2026 07:11:36 GMT
< Connection: keep-alive
< ETag: "6afaaca8-1a"
< Accept-Ranges: bytes
<
<h1>Hello from Nginx</h1>
`}
          />
          <p>
            127.0.0.1 は実行中のマシン自身を指す IP アドレス（ネットワークでコンピューターを区別する番号。<ChapterLink n={104} section="layers" />
            ）です。curl の <code>-v</code> は送った要求に「&gt;」、受け取った応答に「&lt;」を付けます（図 40-1）。
          </p>
          <p>
            要求の1行目はメソッド（GET はデータを取り出す要求）、パス（/hello.html）、HTTP のバージョンです。2行目からは「名前: 値」のヘッダーで、Host は接続先のホスト名とポート、User-Agent
            は送信したプログラム、Accept は受け取れる種類（<code>*/*</code> はすべて）です。空行でヘッダーが終わり、GET に本文はありませんが、POST では空行の後に本文が続きます
            <Ref n={10} />。
          </p>
          <p>
            応答の1行目の 200 は要求の成功を表すステータスコードです（分類は <ChapterLink n={94} section="status" />）
            <Ref n={11} />。Server は応答したプログラム、Content-Type は本文の種類（text/html は HTML）、Content-Length は本文のバイト数です。空行の後の本文として hello.html
            の中身が届きました。
          </p>
          <p>
            無いファイル（/nothing.html）も要求し、Nginx のログを見ました。公式イメージはログを標準出力（プログラムが文字を書き出す既定の出力先）に書くので、<code>docker logs</code> で読めます。
          </p>
          <Code
            lang="text"
            title="無いファイルを要求したときのログ（起動時のログは省略）"
            code={`
$ curl -s -o /dev/null -w '%{http_code}\\n' http://127.0.0.1:8080/nothing.html
404
$ docker logs ch24-web
172.17.0.1 - - [16/Nov/2026:07:11:43 +0000] "GET /hello.html HTTP/1.1" 200 26 "-" "curl/8.23.0" "-"
2026/11/16 07:11:43 [error] 29#29: *2 open() "/usr/share/nginx/html/nothing.html" failed (2: No such file or directory), client: 172.17.0.1, server: localhost, request: "GET /nothing.html HTTP/1.1", host: "127.0.0.1:8080"
172.17.0.1 - - [16/Nov/2026:07:11:43 +0000] "GET /nothing.html HTTP/1.1" 404 153 "-" "curl/8.23.0" "-"
`}
          />
          <p>
            1行目と3行目はアクセスログ（access.log）で、要求ごとに相手の IP、時刻、要求の1行目、ステータスコード、本文のバイト数、User-Agent を書きます。2行目はエラーログ（error.log）で、
            /usr/share/nginx/html/nothing.html が無い（No such file or directory）ため 404 を返したことがわかります。
          </p>
          <p>
            hello.html のように毎回同じ内容を返すファイルを<Term>静的ファイル</Term>と呼び、Nginx はファイルを読むだけで応答を作れます。記事一覧のように要求のたびに DB を読んで HTML
            を作るページは Rails でなければ作れないため、次の節のように Puma に転送します。
          </p>
          <Figure n="40-1" title="HTTP の要求と応答" caption="curl -sv で hello.html を要求したときの出力（Nginx 1.30.6）をもとにした図。">
            <MessageFigure />
          </Figure>
        </>
      ),
    },
    {
      id: 'reverse-proxy',
      title: 'リバースプロキシとして Puma に転送する',
      body: (
        <>
          <p>
            Puma がポート（ここでは 3000）で要求を待ち、Rails を呼んで応答を返すことは <ChapterLink n={23} section="app-server" /> で見ました。Puma の前に Nginx
            を置くと、ブラウザーの要求はまず Nginx に届き、Nginx が同じ内容を Puma に送って応答をブラウザーに返します。このように要求を後ろのサーバーに転送し、その応答をクライアント（要求を送った側）に返すサーバーを
            <Term en="reverse proxy">リバースプロキシ</Term>と呼びます
            <Ref n={1} />。
          </p>
          <p>
            Puma の README はリバースプロキシなしでも運用できると書いています
            <Ref n={9} />。Rails 8.1 の Dockerfile は Nginx ではなく Thruster（Puma の前で要求を受けるプロキシ）を置きます（<ChapterLink n={29} section="kamal-thruster" />
            ）。この章で Nginx を置くのは、次のことを任せるためです。
          </p>
          <ul>
            <li>画像・CSS・JavaScript などの静的ファイルを、Rails を通さずに返す（「静的ファイルとアセット」の節）</li>
            <li>回線の遅いブラウザーへの応答の送信を Nginx が引き受け、Puma のスレッドを早く空ける（「バッファリングと Puma のスレッド」の節）</li>
            <li>大きすぎる要求を、Puma に届く前に断る（「client_max_body_size」の節）</li>
            <li>パスごとに、ファイルを返すか Puma に転送するかを決める（「location の選択」の節）</li>
          </ul>
          <p>
            まず、すべての要求を Puma に転送するだけの設定で流れを確かめます。転送先は本番設定の Puma（ホスト名 puma、ポート 3000）です。Nginx と Puma は別コンテナで動かし、同じ Docker
            ネットワーク（rbdemo）につないで名前 puma で接続できるようにしました。設定は conf.d/default.conf に書きます。
          </p>
          <Code
            lang="nginx"
            title="conf.d/default.conf（Puma に転送する最小の設定）"
            code={`
server {
    listen 80;

    location / {
        proxy_pass http://puma:3000;
    }
}
`}
          />
          <p>
            <code>listen 80</code> はポート 80 で待ち、<code>location /</code> は / で始まるすべての要求をこのブロックで処理します。<code>proxy_pass</code>{' '}
            に転送先の URL を書き、詳しい決まりは次の節で扱います。この設定で /articles を要求しました。<code>-D -</code> は応答ヘッダーの表示、<code>-o /dev/null</code>{' '}
            は本文の破棄を指定します。
          </p>
          <Code
            lang="text"
            title="Nginx を通して /articles を要求する（応答のヘッダーは一部を省略）"
            code={`
$ docker run -d --name ch24-nginx --network rbdemo -p 127.0.0.1:8080:80 -v "$PWD/conf.d:/etc/nginx/conf.d:ro" nginx:1.30.6
$ curl -s -D - -o /dev/null http://127.0.0.1:8080/articles
HTTP/1.1 200 OK
Server: nginx/1.30.6
Content-Type: text/html; charset=utf-8
Content-Length: 2034
x-request-id: 29c5c0d9-4e47-4186-9e11-03624c6a503d
x-runtime: 0.113286
`}
          />
          <p>
            Server は Nginx が付け、x-request-id（要求ごとの ID）と x-runtime（Rails の処理秒数）は Rails が付けています。Nginx が Puma
            の応答を返したことがわかります。両方のログも比べました。
          </p>
          <Code
            lang="text"
            title="同じ要求の2つのログ（Rails のログは一部を省略）"
            code={`
（Nginx のアクセスログ）
172.29.0.1 - - [16/Nov/2026:07:11:56 +0000] "GET /articles HTTP/1.1" 200 2034 "-" "curl/8.23.0" "-"

（Rails のログ）
[29c5c0d9-4e47-4186-9e11-03624c6a503d] Started GET "/articles" for 172.29.0.15 at 2026-11-16 07:11:56 +0000
[29c5c0d9-4e47-4186-9e11-03624c6a503d] Processing by ArticlesController#index as */*
[29c5c0d9-4e47-4186-9e11-03624c6a503d] Completed 200 OK in 100ms (Views: 53.0ms | ActiveRecord: 14.0ms (1 query, 0 cached) | GC: 5.3ms)
`}
          />
          <p>
            Nginx のログの相手は curl のマシン（172.29.0.1）ですが、Rails の <code>for 172.29.0.15</code> は Nginx のコンテナの IP です。ブラウザーと Nginx、Nginx と
            Puma の間で別々の接続ができ、Puma から見た送信元は Nginx だからです（図 40-2）。元の IP を伝える方法は「proxy_set_header」の節で扱います。
          </p>
          <Figure n="40-2" title="リバースプロキシの流れ" caption="最小の設定で /articles を要求したときの実測（IP アドレスはデモの値）と、後の節で加える静的ファイルの配信をもとにした模式図。">
            <ProxyFigure />
          </Figure>
        </>
      ),
    },
    {
      id: 'config-syntax',
      title: '設定ファイルの書き方',
      body: (
        <>
          <p>
            前の節の conf.d/default.conf を例に書き方を確かめます。Nginx への指示を1つずつ並べたものを<Term en="directive">ディレクティブ</Term>と呼び、名前と値を空白で区切ってセミコロン（;）で終える単純なものと、波括弧（{'{'}{' '}と{' '}{'}'}）で別のディレクティブを囲むブロックのものがあります
            <Ref n={1} />。
          </p>
          <Code
            lang="nginx"
            title="conf.d/default.conf の各行"
            code={`
server {                            # ブロック：1つの Web サーバーの設定
    listen 80;                      # 単純なディレクティブ：ポート 80 で待つ

    location / {                    # ブロック：パスが / で始まる要求の処理
        proxy_pass http://puma:3000;   # 単純なディレクティブ：転送先
    }
}
`}
          />
          <p>
            中に別のディレクティブを書けるブロックを<Term en="context">コンテキスト</Term>と呼びます。主なコンテキストは次の4つです。
          </p>
          <ul>
            <li>events：接続を処理するための設定（同時に受け持つ接続の数など）</li>
            <li>http：HTTP の要求の処理全体に共通する設定</li>
            <li>server：1つの Web サーバーの設定（待ち受けるポートなど）</li>
            <li>location：パスごとの処理の設定</li>
          </ul>
          <p>
            どのブロックにも入っていない位置は main コンテキストと呼びます。events と http は main に、server は http の中に、location は server の中に書きます。# から行の終わりまではコメントです
            <Ref n={1} />。
          </p>
          <p>
            conf.d/default.conf に http ブロックが無くても、Nginx は内容を http の中に書いたものとして読みます。公式イメージの /etc/nginx/nginx.conf の http ブロックに、conf.d
            を読み込む include の行があるためです。include は指定ファイルの内容をその位置に書いたものとして扱います
            <Ref n={13} />。<code>docker exec</code> は動いているコンテナの中でコマンドを実行します。
          </p>
          <Code
            lang="text"
            code={`
$ docker exec ch24-nginx grep -n include /etc/nginx/nginx.conf
15:    include       /etc/nginx/mime.types;
31:    include /etc/nginx/conf.d/*.conf;
`}
          />
          <p>
            設定ファイルを書き換えても動いている Nginx にはすぐ反映されません。<code>nginx -t</code> で誤りを確かめてから <code>nginx -s reload</code> で読み込ませると、止めずに切り替えられます
            <Ref n={12} />。誤りがあった場合を、proxy_pass の末尾のセミコロンを消して確かめました。
          </p>
          <Code
            lang="text"
            title="セミコロンを消して確かめる（日時の付いた同じ内容の行は省略）"
            code={`
（5行目の末尾のセミコロンを消した状態）
$ docker exec ch24-nginx nginx -t
nginx: [emerg] unexpected "}" in /etc/nginx/conf.d/default.conf:6
nginx: configuration file /etc/nginx/nginx.conf test failed
$ docker exec ch24-nginx nginx -s reload
nginx: [emerg] unexpected "}" in /etc/nginx/conf.d/default.conf:6
$ curl -s -o /dev/null -w '%{http_code}\\n' http://127.0.0.1:8080/articles
200

（セミコロンを戻した後）
$ docker exec ch24-nginx nginx -t
nginx: the configuration file /etc/nginx/nginx.conf syntax is ok
nginx: configuration file /etc/nginx/nginx.conf test is successful
$ docker exec ch24-nginx nginx -s reload
`}
          />
          <p>
            セミコロンが無いため Nginx は次の行の {'}'} までを値の続きとして読もうとし、6行目の {'}'}{' '}
            で誤りと判断しました。報告される行は直す行（5行目）の次になることがあります。誤りがあると <code>nginx -s reload</code> も同じ誤りで止まり、動いている Nginx は前の設定のまま処理を続けました（
            200）。reload を受けた Nginx も新設定を確かめ、使えないなら古い設定で動き続けます
            <Ref n={1} />。
          </p>

        </>
      ),
    },
    {
      id: 'process-config',
      title: 'プロセスと設定の階層',
      body: (
        <>
          <Figure title="Puma のスレッドと Nginx のワーカーの受け持ち方" caption="模式図。Puma は1本のスレッドが1件の要求を受け持ち、Nginx は1つのワーカーが多数の接続を受け持ちます。要求と接続の数は説明のために選んだ値です。">
            <WorkerModelFigure />
          </Figure>
          <p>
            Nginx は1つのマスターのプロセスと複数のワーカーのプロセスで動きます。マスターは設定を読んでワーカーを管理し、要求を処理するのはワーカーです
            <Ref n={1} />。Docker の公式イメージ（nginx:1.30.6）で起動して、プロセスを確かめました。
          </p>
          <Code
            lang="text"
            code={`
nginx: master process nginx -g daemon off;
nginx: worker process
nginx: worker process
nginx: worker process
nginx: worker process          ← worker_processes auto（CPU 4 つ）
`}
          />
          <p>公式イメージの /etc/nginx/nginx.conf は次のとおりです（コメントを除く）。</p>
          <Code
            lang="nginx"
            title="/etc/nginx/nginx.conf（nginx:1.30.6 のイメージ）"
            code={`
user  nginx;
worker_processes  auto;
error_log  /var/log/nginx/error.log notice;
pid        /run/nginx.pid;

events {
    worker_connections  1024;
}

http {
    include       /etc/nginx/mime.types;
    default_type  application/octet-stream;
    log_format  main  '$remote_addr - $remote_user [$time_local] "$request" '
                      '$status $body_bytes_sent "$http_referer" '
                      '"$http_user_agent" "$http_x_forwarded_for"';
    access_log  /var/log/nginx/access.log  main;
    sendfile        on;
    keepalive_timeout  65;
    include /etc/nginx/conf.d/*.conf;
}
`}
          />
          <p>
            設定は main・<code>events</code>・<code>http</code>・<code>server</code>・<code>location</code> の階層です（図 40-3）。
          </p>
          <p>
            Rails 用の設定は conf.d の次のファイルに書き、この章の実測はすべてこの設定（と一部変更）で行いました。upstream app は Puma のアドレスを、location @app は Puma への転送を受け持ち、ほかの location
            はコメントに書いています。upstream と server が http の中、location が server の中にあることを確かめます。
          </p>
          <Code
            lang="nginx"
            title="conf.d/default.conf（デモ）"
            code={`
upstream app {
    server rbdemo-puma:3000;
}

server {
    listen 80;
    server_name _;
    root /app/public;

    # ダイジェスト付きのアセットは Nginx が直接返す
    location /assets/ {
        add_header Cache-Control "public, max-age=31536000, immutable" always;
        gzip_static on;
        try_files $uri =404;
    }

    # ActionCable の WebSocket
    location /cable {
        proxy_pass http://app;
        proxy_set_header Host $http_host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
    }

    # public のファイルがあれば返し、無ければ Rails へ
    location / {
        try_files $uri @app;
    }

    location @app {
        proxy_pass http://app;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Request-Start "\${msec}";
    }
}
`}
          />
          <p>
            下の階層は上の設定を引き継ぎます。server の <code>root /app/public;</code> は location /assets/ と location / でも使われます。
          </p>
          <p>
            例外もあります。<code>proxy_set_header</code>（Puma に送る要求ヘッダーの指定。「proxy_set_header」の節）は、その階層に1つも無い場合に限り上を引き継ぎます
            <Ref n={2} />。応答ヘッダーを加える add_header も同じです。server に2行、location に1行だけ書いた設定で確かめました。/lab/headers と /lab/echo は要求ヘッダーを表示するデモのパスです。
          </p>
          <Code
            lang="text"
            code={`
server {
    proxy_set_header X-Forwarded-Proto $scheme;               # server のレベル
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    location /lab/headers { proxy_pass http://app; proxy_set_header Host $host; }
    location / { proxy_pass http://app; }
}

== /lab/headers（location で Host だけを書いた）
HTTP_HOST="127.0.0.1"   HTTP_X_FORWARDED_FOR=nil   HTTP_X_FORWARDED_PROTO=nil
== /lab/echo（location / では何も書いていない）
HTTP_HOST="app"         HTTP_X_FORWARDED_FOR="172.29.0.1"   HTTP_X_FORWARDED_PROTO="http"
`}
          />
          <p>
            location で Host を1行書いただけで、server の X-Forwarded-For と X-Forwarded-Proto が送られなくなりました。location に proxy_set_header を書くときは、必要なものをすべて書き直します。
          </p>
          <Figure n="40-3" title="nginx.conf の階層" caption="nginx:1.30.6 のイメージの nginx.conf とデモの conf.d/default.conf をもとにした図。">
            <HierarchyFigure />
          </Figure>
        </>
      ),
    },
    {
      id: 'location',
      title: 'location の選択',
      body: (
        <>
          <p>Nginx の説明書によると、要求に合う location は次の順に探されます。</p>
          <ul>
            <li>
              文字列（接頭辞）の location のうち、最も長く一致するものを選んで覚えておく。ただし、<code>=</code>（完全一致）の location が一致すれば、そこで決まる。覚えた location に <code>^~</code>{' '}
              が付いていれば、正規表現を調べずにそれに決まる
            </li>
            <li>
              正規表現の location（<code>~</code>・<code>~*</code>）を設定ファイルに書いた順に調べ、最初に一致したものを使う
            </li>
            <li>正規表現が1つも一致しなければ、覚えておいた接頭辞の location を使う</li>
          </ul>
          <p>下の図はこの順を上から並べたもので、「はい」の矢印の先に示した location に決まります。パスごとの段階は図 40-5 で確かめられます。</p>
          <Figure title="location を探す順" caption="Nginx の説明書の手順をもとにした模式図。太い青の矢印は、デモの設定で /assets/application-8b441ae0.css を要求したときの経路です。">
            <LocationSearchFigure />
          </Figure>
          <p>
            正規表現を使わなければ「最も長く一致する接頭辞」で決まります。デモでは選ばれた location を <code>X-Location</code> ヘッダーに出して確かめました
            <Ref n={3} />。
          </p>
          <Code
            lang="text"
            code={`
/assets/application-8b441ae0.css   HTTP/1.1 200 OK  X-Location: assets  Cache-Control: public, max-age=31536000, immutable
/assets/nothing.css                HTTP/1.1 404 Not Found  X-Location: assets
/robots.txt                        HTTP/1.1 200 OK  X-Location: root
/up                                HTTP/1.1 200 OK  X-Location: app
/articles/1                        HTTP/1.1 200 OK  X-Location: app
/cable                             HTTP/1.1 404 Not Found  X-Location: cable   ← WebSocket でない GET なので Rails が 404
`}
          />
          <p>
            同じ 200 でも <code>/robots.txt</code> の <code>X-Location: root</code> と <code>/articles/1</code> の <code>X-Location: app</code> は意味が違います。どちらも location / で <code>try_files $uri @app</code> が処理します。
            <code>try_files</code> は書いた順にファイルを探して返し、どれも無ければ最後の先へ移ります。<code>$uri</code> は要求のパスで、<code>root</code> のディレクトリ（/app/public）の下を探します。
          </p>
          <p>
            /robots.txt は /app/public/robots.txt があるので Nginx が返し、/articles/1 はファイルが無いので <code>@app</code> に移って Puma に送ります（図 40-4）。
          </p>
          <p>
            <code>/assets/nothing.css</code> も存在しませんが、この場合は <code>location /assets/</code> が選ばれ、<code>try_files $uri =404</code> が見つからなければ Nginx から 404 を返します。
            デプロイで CSS の名前が変わった後、古い HTML のブラウザーが前の名前を要求しても、ファイルが無ければ Rails まで届かず Nginx が 404 を返します。
          </p>
          <Figure n="40-4" title="要求の振り分け" caption="デモの設定（Nginx 1.30.6）で、要求ごとに選ばれた location を X-Location ヘッダーで確かめた結果。">
            <RoutingFigure />
          </Figure>
          <h3>=・^~・正規表現を加えた設定で順を確かめる</h3>
          <p>
            デモには <code>=</code>・<code>^~</code>・正規表現の location がありません。次の設定は3か所を加えた例です。<code>/up</code> は Rails 8.1 が用意するヘルスチェック（応答できる状態かを定期確認する要求）の経路で、<code>icon.png</code> と <code>icon.svg</code> は public の画像です
            <Ref n={15} />。
          </p>
          <Code
            lang="nginx"
            title="デモの設定に3か所を加えた例（location の行だけを抜き出したもの）"
            code={`
location = /up { … }                    # 追加：ヘルスチェックの経路
location ^~ /assets/ { … }              # 変更：デモの /assets/ に ^~ を付けた
location ~* \\.(?:png|svg|ico)$ { … }    # 追加：public の画像
location /cable { … }                   # デモと同じ
location / { … }                        # デモと同じ
location @app { … }                     # デモと同じ
`}
          />
          <p>
            <code>~*</code> は大文字小文字を区別しない正規表現、<code>~</code> は区別する指定です。図 40-5 ではパスごとに location が決まる段階を確かめられます。<code>/assets/</code> の下の画像は正規表現にも一致しますが、<code>^~</code> があるため正規表現の前に決まります。
          </p>
          <p>
            名前付き location（<code>@app</code>）は <code>try_files</code> などから移るときだけ使われ、パス検索の対象になりません
            <Ref n={3} />。接頭辞は文字列の先頭を比べるため、<code>/cables</code> も <code>location /cable</code> に一致しました。
          </p>
          <LocationStepFigure />
        </>
      ),
    },
    {
      id: 'upstream',
      title: 'upstream と proxy_pass',
      body: (
        <>
          <p>
            デモの設定（「プロセスと設定の階層」の節）では、転送先を upstream ブロックで指定しました。<code>upstream app</code> は Puma のアドレスに app という名前を付け、<code>proxy_pass http://app;</code> がそこへ送ります。location /cable と location @app の2か所から同じ Puma に転送するので、アドレスが変わっても upstream の1か所を直すだけで済みます。
          </p>
          <p>
            デモの Nginx と Puma は別コンテナなので TCP で接続しました。同じサーバーで動かす場合は、Puma
            を Unix ソケットで待ち受けさせ（<code>bind "unix:///app/tmp/sockets/puma.sock"</code>）、<code>server unix:/app/tmp/sockets/puma.sock;</code> と書く構成もよく使われます。Puma
            の説明書の Nginx の例も Unix ソケットです
            <Ref n={4} />。
          </p>
          <p>
            Nginx から Puma への接続が使い回されているかを、Puma で見た相手のポート番号で確かめました。TCP 接続は両端の IP とポートの組で区別され、Nginx 側のポートは接続を作るたびに OS が選ぶため、同じ番号が続けば同じ接続を使い回しています。
          </p>
          <p>
            Nginx 1.30.6 の既定の設定のまま、12回要求しました。左の数はその相手のポート番号から届いた要求の数です。最後の行の SERVER_PROTOCOL は、Nginx が Puma への要求に使った HTTP のバージョンです。
          </p>
          <Code
            lang="text"
            code={`
      9 peer_port=36990        ← 同じ接続を使い回している
      1 peer_port=36994
      1 peer_port=37006
      1 peer_port=37008        ← 最初の数回は、Nginx のワーカーごとに新しい接続を作る
SERVER_PROTOCOL="HTTP/1.1"
`}
          />
          <p>
            説明書によると、Nginx 1.29.7 から、転送に使う HTTP のバージョン（<code>proxy_http_version</code>）の既定値が 1.0 から 1.1 に変わりました。upstream への接続を閉じずに残す <code>keepalive</code>{' '}
            も既定で有効（32本）です
            <Ref n={2} />
            <Ref n={5} />。Nginx のワーカーは4つあり、それぞれが自分の接続を持つので、最初の数回は新しい接続が作られます。
          </p>
          <Callout kind="warn" title="Nginx 1.29.7 より前の場合">
            <p>
              1.29.7 より前の Nginx では、既定のまま設定すると HTTP/1.0 で接続し、要求ごとに接続を作って閉じます。接続を使い回すには、upstream に <code>keepalive 32;</code>、location に{' '}
              <code>proxy_http_version 1.1;</code> と <code>proxy_set_header Connection "";</code>（Puma に送る Connection ヘッダーを空にする指定）を書きます。業務の環境では <code>nginx -v</code> でバージョンを確かめ、そのバージョンの説明書の既定値で判断します。
            </p>
          </Callout>
          <p>
            Ruby の更新で新旧の Puma を別々に起動したときは、この <code>upstream</code> の転送先を切り替えます。新版を確認してから設定を再読み込みする手順は
            <ChapterLink n={23} section="ruby-upgrade">Ruby 更新時の Puma とトラフィックの切り替え</ChapterLink>で扱います。
          </p>
        </>
      ),
    },
    {
      id: 'headers',
      title: 'proxy_set_header',
      body: (
        <>
          <p>
            Nginx は元の Host ヘッダーをそのまま転送せず、既定では <code>proxy_set_header Host $proxy_host;</code>、つまり proxy_pass に書いた名前（ここでは <code>app</code>
            ）を送ります
            <Ref n={2} />。受け取った値をデモの /lab/headers で表示しました。
          </p>
          <Code
            lang="text"
            code={`
== Host を指定しない
HTTP_HOST="app"          request.url=http://app/lab/headers
== proxy_set_header Host $host;
HTTP_HOST="127.0.0.1"    request.url=http://127.0.0.1/lab/headers
== Puma に直接（比較用）
HTTP_HOST="127.0.0.1:3200"
`}
          />
          <p>
            Rails はリダイレクト先などの URL に Host を使うため、<code>app</code> のままだと <code>redirect_to</code> や <code>*_url</code> が作る URL をブラウザーが開けません。
            本番環境で <code>config.hosts</code>（要求を受け付けるホスト名の一覧）を設定していれば、一覧に無い Host は HostAuthorization に 403（アクセス拒否）で拒否されます（<ChapterLink n={21} section="host-ssl-csp" />
            ）。
          </p>
          <p>
            <code>$host</code> は Host からポートを除いた値、<code>$http_host</code> は Host そのままです。デモはポート 8080 で受けるため $host
            ではポートが落ちました。80・443 番で公開する場合は同じですが、後で見る WebSocket ではこの違いが問題になります。
          </p>
          <p>その他のヘッダーは Rails の次の部分に使われます。</p>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>設定</th>
                  <th>Rails の側</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>
                    <code>X-Forwarded-For $proxy_add_x_forwarded_for</code>
                  </td>
                  <td>
                    <code>request.remote_ip</code>（ブラウザーの IP アドレスを返すメソッド。値は ActionDispatch::RemoteIp が求める）。$proxy_add_x_forwarded_for は、Nginx が受け取った X-Forwarded-For の後ろに、接続してきた相手の IP を足した値。Nginx の前にロードバランサー（要求を複数のサーバーに振り分ける仕組み）がある場合は<ChapterLink n={25} />
                  </td>
                </tr>
                <tr>
                  <td>
                    <code>X-Forwarded-Proto $scheme</code>
                  </td>
                  <td>
                    <code>request.ssl?</code>（https で接続したか）・<code>request.url</code> のスキーム（http か https か）。force_ssl のリダイレクトと、CSRF（ほかのサイトのページから勝手に送らせた要求）を見分けるための Origin の検査に使われる
                  </td>
                </tr>
                <tr>
                  <td>
                    <code>X-Request-Start "$&#123;msec&#125;"</code>
                  </td>
                  <td>Nginx が要求を受け取った時刻。Puma の説明書は、これと Rails が処理を始めた時刻の差で、スレッドの空きを待った時間を計ることを勧めている<Ref n={16} /></td>
                </tr>
              </tbody>
            </table>
          </div>
          <p>
            デモでは <code>HTTP_X_FORWARDED_FOR="172.29.0.1"</code> が届き、<code>request.remote_ip</code>{' '}
            は Nginx のコンテナの IP（REMOTE_ADDR）ではなくブラウザー側の IP になりました。X-Forwarded-For はブラウザーも書けるため、RemoteIp は送信元が信頼するプロキシのときだけこの値を使います。
            デモでは Nginx のアドレスが信頼するプロキシ（プライベートな IP アドレス。社内や家庭のネットワークで使う範囲で、<ChapterLink n={25} section="ip-port" /> で扱います）に含まれていました。
          </p>
          <p>
            <code>$msec</code> は Nginx の変数で、1970年1月1日からの経過秒数を小数点以下3桁のミリ秒まで表します。Nginx 1.30.6 から Puma 8.0.2 に送ると <code>HTTP_X_REQUEST_START="1795801858.233"</code> が届きました。
            Puma 8.0.2 のソース（lib/puma）はこのヘッダーを読みません。値を読んで差を取るのは、Rack のミドルウェア（要求がコントローラーに届く前に順に通る部品）や監視サービスのエージェントです。
          </p>
          <p>
            値の形は説明書の例で違います。Puma 8.0.2 の Nginx の例は <code>"$&#123;msec&#125;"</code> で <code>t=</code> を付けず
            <Ref n={16} />、HAProxy（Nginx と同じくプロキシに使うソフトウェア）の例だけが付けます。Puma はどちらも変えずにアプリへ渡すため、値を読むミドルウェアやエージェントが受け付ける形に合わせます。
          </p>
          <p>
            図は接続 1 の値が接続 2 のどのヘッダーで Rails に届くかをデモの値で並べ、中段の左の各行から右の同じ高さの行へ矢印を向けています。
          </p>
          <Figure
            title="接続 1 の値を接続 2 のヘッダーで送る"
            caption="この節と「プロセスと設定の階層」の節の実測の値をもとにした模式図。中段の矢印は、Nginx が左の値を右のヘッダーに入れることを表します。X-Request-Start は省略しました。"
          >
            <HeaderRelayFigure />
          </Figure>
        </>
      ),
    },
    {
      id: 'static',
      title: '静的ファイルとアセット',
      body: (
        <>
          <p>
            デモでは assets:precompile で public/assets に出力したファイルを location /assets/ で Nginx が直接返し、/assets/ の要求は Puma のログに1件もありませんでした。
            内容を変えるとダイジェストと URL が変わり、ブラウザーは新しい URL を要求するため、<code>Cache-Control: public, max-age=31536000, immutable</code> で1年間保存させても問題ありません。
          </p>
          <p>
            <code>gzip_static on</code> は、同じディレクトリに末尾 .gz のファイルがあれば、それを Content-Encoding: gzip で返します
            <Ref n={6} />。application-8b441ae0.css なら .css.gz を探します。デモで確かめました。
          </p>
          <Code
            lang="text"
            code={`
$ ls public/assets | grep -c '\\.gz$'
0                                              ← Propshaft は .gz を作らない
GET /assets/…js（Accept-Encoding: gzip） → Content-Length: 105579（圧縮なし）

$ gzip -k -9 public/assets/…js（ファイル名は省略）
GET /assets/…js（Accept-Encoding: gzip） → Content-Length: 28542  Content-Encoding: gzip
`}
          />
          <p>
            .gz を置く前は 105579 バイトだった本文が、置いた後は 28542 バイトで届きました。Propshaft（Rails 8 のアセット配信ライブラリ）は .gz を作らない（<ChapterLink n={16} section="assets" />
            ）ため、gzip_static だけでは変わりません。デプロイで .gz を作るか、Nginx の <code>gzip on;</code> と <code>gzip_types</code>{' '}
            で都度圧縮するか、前段の CDN（利用者に近いサーバーから配信するサービス）に圧縮させます。Rails 7.2 までの既定 Sprockets は README によると既定で CSS や JavaScript の .gz も作るので<Ref n={8} />、Sprockets では gzip_static がそのまま効きます。
          </p>
        </>
      ),
    },
    {
      id: 'buffering',
      title: 'バッファリングと Puma のスレッド',
      body: (
        <>
          <p>
            Nginx の <code>proxy_buffering</code> は、Puma の応答を一時保存する設定です（既定は on）<Ref n={2} />。on なら応答をできるだけ速く受け取ってメモリーや一時ファイルに保存し、そこからブラウザーに送ります。
          </p>
          <p>
            Puma をワーカー1・スレッド3 にし、64MB の応答を 200KB/s で受け取るクライアントを3つ動かしました。3つにしたのは、off で3本のスレッドがすべてふさがるかを見るためです。その間、3秒ごとに別の要求（/lab/info）を送って応答時間を測りました（Docker のネットワーク内から実行）。
            busy_threads は処理中の Puma のスレッド数、backlog はスレッドの空きを待つ要求数です。
          </p>
          <Code
            lang="text"
            code={`
== proxy_buffering on（既定）
3秒後: Puma busy_threads=3 backlog=0 / 別の要求 /lab/info 200 0.003084s
6秒後: Puma busy_threads=0 backlog=0 / 別の要求 /lab/info 200 0.002463s
9秒後: Puma busy_threads=0 backlog=0 / 別の要求 /lab/info 200 0.002536s
== proxy_buffering off
3秒後: Puma busy_threads=3 backlog=0 / 別の要求 /lab/info 200 8.568964s
6秒後: Puma busy_threads=2 backlog=0 / 別の要求 /lab/info 200 0.003191s
9秒後: Puma busy_threads=2 backlog=0 / 別の要求 /lab/info 200 0.006094s
`}
          />
          <p>
            Puma の統計は数秒おきに更新されるため少し遅れて表示されます。on では3つの大きな応答を Nginx がすぐ受け取り、6秒後にはスレッドがすべて空いて別の要求もすぐ処理されました。off
            では3本が応答の書き込みでふさがり、3秒後の要求は空きを 8.6 秒待ちました（図 40-6）。その後1本空いた理由は確かめていませんが、残り2本は書き込みを続けています。
          </p>
          <p>
            反対向きの <code>proxy_request_buffering</code> は、既定の on では画像アップロードなどの要求本文を Nginx が受け取り終えてから Puma に送ります。<code>request</code> 付きはブラウザーから送るデータ、付かないほうは Rails が返すデータに適用されます。
          </p>
          <p>
            <code>ActionController::Live</code>（応答を少しずつ書き出せる Rails の機能）や Server-Sent Events（1つの応答でイベントを順に送り続ける方式）のように少しずつ送る応答は、一時保存すると途中のデータがすぐ届かないことがあります。その応答だけ Rails で{' '}
            <code>X-Accel-Buffering: no</code> を付けると、Nginx はバッファリングをやめます
            <Ref n={2} />。
          </p>
          <Figure n="40-6" title="バッファリングの有無" caption="Nginx 1.30.6・Puma 8.0.2（1ワーカー・3スレッド）での実測をもとにした模式図。">
            <BufferFigure />
          </Figure>
        </>
      ),
    },
    {
      id: 'body-size',
      title: 'client_max_body_size',
      body: (
        <>
          <p>
            <code>client_max_body_size</code> の既定値は 1m です
            <Ref n={3} />。2MB の本文を POST しました。
          </p>
          <Code
            lang="text"
            code={`
$ curl -X POST --data-binary @2mb.bin http://127.0.0.1:8080/lab/headers
413
<title>413 Request Entity Too Large

（Nginx の error.log）
[error] 21#21: *2 client intended to send too large body: 2097152 bytes, client: 172.29.0.1, server: _, request: "POST /lab/headers HTTP/1.1", host: "127.0.0.1:8080"
`}
          />
          <p>
            Nginx が 413 を返し、Rails には要求が届いていません。Rails のログに何も出ないため、画像アップロードが「たまに失敗する」ときは Nginx の error.log を確かめます。アップロード画面があるなら上限を用途に合わせて上げるか、ActiveStorage（ファイルを添付・保存する Rails の機能）の直接アップロード（
            <ChapterLink n={19} section="direct-upload" />
            ）でブラウザーから保存先へ直接送り、Nginx を通さないようにします。
          </p>
        </>
      ),
    },
    {
      id: 'websocket',
      title: 'WebSocket のプロキシ',
      body: (
        <>
          <p>
            HTTP から WebSocket への切り替えには、HTTP/1.1 の Upgrade を使います。Upgrade と Connection は1本の接続の両端（ここではブラウザーと Nginx）の間だけで意味を持つヘッダーで、
            <Term en="hop-by-hop header">ホップバイホップのヘッダー</Term>と呼びます。そのため Nginx はこの2つを Puma への接続に写さず、説明書のとおり proxy_set_header で明示的に設定します
            <Ref n={7} />。
          </p>
          <Code
            lang="nginx"
            title="nginx.org の WebSocket proxying の例"
            code={`
location /chat/ {
    proxy_pass http://backend;
    # proxy_http_version 1.1; # before version 1.29.7
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
}
`}
          />
          <p>
            <code>$http_upgrade</code> はブラウザーが送った Upgrade の値です。$http_ に続けてヘッダー名（小文字、- は _）を書くとその値になります<Ref n={3} />。コメントの行は、1.29.7 より前の Nginx では <code>proxy_http_version 1.1;</code> も必要だったことを表します。
          </p>
          <p>
            本番設定の Puma の前に Nginx を置き、Chrome から /cable への接続を3通りで確かめました。Upgrade と Connection を送って Host を $host にした設定、Host を $http_host にした設定、Upgrade と Connection を送らない設定です。判断に使うログを抜粋し、socketerror と ws← はブラウザー側の結果です。ws← はブラウザーが受け取った WebSocket のメッセージを表します。
          </p>
          <Code
            lang="text"
            code={`
== Upgrade あり、Host $host
socketerror Error during WebSocket handshake: Unexpected response code: 404
（Rails のログ）Request origin not allowed: http://localhost:8080
              Failed to upgrade to WebSocket (REQUEST_METHOD: GET, HTTP_CONNECTION: upgrade, HTTP_UPGRADE: websocket)
== Upgrade あり、Host $http_host
ws← {"type":"welcome"}
（Rails のログ）Successfully upgraded to WebSocket (REQUEST_METHOD: GET, HTTP_CONNECTION: upgrade, HTTP_UPGRADE: websocket)
== Upgrade なし
socketerror Error during WebSocket handshake: Unexpected response code: 404
（Rails のログ）Failed to upgrade to WebSocket (REQUEST_METHOD: GET, HTTP_CONNECTION: , HTTP_UPGRADE: )
`}
          />
          <p>
            Upgrade のヘッダーが無いと、ActionCable は WebSocket の要求と認めず 404 を返します。Upgrade があっても、Host を $host にした設定では Origin の検査で拒否されました。
          </p>
          <p>
            allowed_request_origins は接続を許す Origin の一覧を書く ActionCable の設定です。デモの本番環境では未設定なので、ActionCable は Origin と Host
            が同じかで判断します（<code>allow_same_origin_as_host</code>、既定で true）。ブラウザーの Origin は http://localhost:8080 で、$host はポートを落とした localhost
            なので一致せず、<code>$http_host</code> にすると接続できました。本番環境では allowed_request_origins に公開 URL を書くのが確実で、Nginx が送る Host に関係なくその Origin を受け付けます。
          </p>
          <p>図は /cable の要求が通る検査を上から並べ、3通りの設定がどこで止まったかを示します。左の列で「いいえ」のときは右の 404 で止まります。</p>
          <Figure
            title="/cable の要求が通る検査"
            caption="本番環境の設定の Puma（allowed_request_origins は未設定）に、Chrome から3通りの設定で接続した結果をもとにした図。太い青の矢印は、接続できた設定の経路です。右の箱と一番下の箱の2行目は Rails のログの文言です。"
          >
            <CableCheckFigure />
          </Figure>
          <p>
            説明書によると、プロキシ先から60秒データが来ないと Nginx は WebSocket を閉じます（<code>proxy_read_timeout</code>
            ）。ActionCable は3秒ごとに ping（接続が切れていないかを確かめる短いメッセージ）を送るので、既定値のままで切れません。
          </p>
          <Callout kind="v72">
            <p>
              この章の Rails 側の挙動（RemoteIp、ActionCable の Origin の検査、Propshaft が .gz を作らないこと）は Rails 7.2.4 でも同じです。7.2 で Sprockets
              を使っているアプリケーションでは、既定で .gz も作られるので gzip_static が効きます（<ChapterLink n={16} section="assets" />
              ）。Nginx の既定値は、Rails ではなく Nginx のバージョンで決まります（「upstream と proxy_pass」の節の注意を参照）。
            </p>
          </Callout>
        </>
      ),
    },
    {
      id: 'summary',
      title: 'まとめ',
      body: (
        <ul>
          <li>HTTP の要求は1行目（メソッド・パス・バージョン）・ヘッダー・本文、応答は1行目（ステータスコード）・ヘッダー・本文です。Nginx は静的ファイルを自分で返し、それ以外はリバースプロキシとして Puma に転送します。</li>
          <li>リバースプロキシではブラウザーと Nginx、Nginx と Puma の間に別々の接続ができ、Rails から見た相手は Nginx になります。</li>
          <li>設定はディレクティブ（; で終える）とブロック（{'{ }'}）で書き、nginx -t で確かめてから nginx -s reload で読み込みます。誤りがあれば動いている Nginx は前の設定のままです。</li>
          <li>Nginx はマスターと複数のワーカーで動き、設定は main・events・http・server・location の階層です。proxy_set_header と add_header は、その階層に1つでも書くと上を引き継ぎません。</li>
          <li>location は最も長く一致する接頭辞で選ばれ、try_files で public のファイルと Rails（@app）に振り分けます。/assets/ の下に無いファイルは Nginx が 404 を返します。</li>
          <li>Host を指定しないと proxy_pass の名前が Rails に届きます。$host はポートを含まず、$http_host は含みます。</li>
          <li>Nginx 1.29.7 以降は upstream に HTTP/1.1 で接続を使い回すのが既定で、それより前は明示的に設定します。</li>
          <li>Propshaft は .gz を作らないので、gzip_static を効かせるには自分で圧縮するか gzip on を使います。</li>
          <li>proxy_buffering（既定 on）は、遅いクライアントへの送信中に Puma のスレッドがふさがるのを防ぎます。</li>
          <li>client_max_body_size（既定 1MB）を超えると Nginx が 413 を返し、Rails にはログが残りません。</li>
          <li>WebSocket には Upgrade と Connection の転送が必要です。Origin の検査に合わせて Host の扱いか allowed_request_origins を設定します。</li>
        </ul>
      ),
    },
  ],
  sources: [
    { title: 'Beginner’s Guide', publisher: 'nginx.org', url: `${NG}/beginners_guide.html`, accessed: '2026-11-11', version: 'nginx 1.30（説明書は最新の版）', note: 'マスターとワーカーのプロセス、設定の階層とブロック。' },
    { title: 'Module ngx_http_proxy_module', publisher: 'nginx.org', url: `${NG}/http/ngx_http_proxy_module.html`, accessed: '2026-11-11', version: 'nginx 1.30（説明書は最新の版）', note: 'proxy_set_header の既定値（Host $proxy_host）と継承の条件、proxy_http_version の既定値が 1.29.7 から 1.1、proxy_buffering と X-Accel-Buffering、proxy_read_timeout 60s。' },
    { title: 'Module ngx_http_core_module', publisher: 'nginx.org', url: `${NG}/http/ngx_http_core_module.html`, accessed: '2026-11-11', version: 'nginx 1.30（説明書は最新の版）', note: 'location の選択の順、try_files、client_max_body_size の既定値 1m。' },
    { title: 'Puma: docs/nginx.md', publisher: 'puma/puma（GitHub）', url: 'https://github.com/puma/puma/blob/v8.0.2/docs/nginx.md', accessed: '2026-11-11', version: 'Puma 8.0.2', note: 'Unix ソケットの upstream を使う Nginx の設定例。' },
    { title: 'Module ngx_http_upstream_module', publisher: 'nginx.org', url: `${NG}/http/ngx_http_upstream_module.html`, accessed: '2026-11-11', version: 'nginx 1.30（説明書は最新の版）', note: 'keepalive が 1.29.7 から既定で有効（32本、local）になったこと。' },
    { title: 'Module ngx_http_gzip_static_module', publisher: 'nginx.org', url: `${NG}/http/ngx_http_gzip_static_module.html`, accessed: '2026-11-11', version: 'nginx 1.30（説明書は最新の版）', note: '.gz の付いたファイルを事前に圧縮したものとして返すこと。' },
    { title: 'WebSocket proxying', publisher: 'nginx.org', url: `${NG}/http/websocket.html`, accessed: '2026-11-11', version: 'nginx 1.30（説明書は最新の版）', note: 'Upgrade と Connection が hop-by-hop で転送されないこと、設定例、60秒でデータが無ければ閉じること。' },
    { title: 'Sprockets README（Gzip）', publisher: 'rails/sprockets（GitHub）', url: 'https://github.com/rails/sprockets/blob/v4.4.1/README.md#gzip', accessed: '2026-11-11', version: 'Sprockets 4.4.1', note: 'コンパイルしたファイルの .gz を既定で作ること（CSS・JavaScript・SVG）。' },
    { title: 'Puma README', publisher: 'puma/puma（GitHub）', url: 'https://github.com/puma/puma/blob/v8.0.2/README.md', accessed: '2026-11-16', version: 'Puma 8.0.2', note: 'Puma はリバースプロキシなしでも運用できる（Standalone）と書いていること。' },
    { title: 'RFC 9112: HTTP/1.1', publisher: 'IETF', url: 'https://www.rfc-editor.org/rfc/rfc9112.html', accessed: '2026-11-16', version: 'RFC 9112', note: '要求の1行目（メソッド・パス・バージョン）、応答の1行目（状態行）、ヘッダーの行、空の行、本文という HTTP/1.1 のメッセージの形式。' },
    { title: 'RFC 9110: HTTP Semantics', publisher: 'IETF', url: 'https://www.rfc-editor.org/rfc/rfc9110.html', accessed: '2026-11-16', version: 'RFC 9110', note: 'ステータスコードの意味（200・404 など）、Host・Server・Content-Type・Content-Length の各ヘッダー。' },
    { title: 'Command-line parameters', publisher: 'nginx.org', url: `${NG}/switches.html`, accessed: '2026-11-16', version: 'nginx 1.30（説明書は最新の版）', note: 'nginx -t が設定の書き方を確かめること、nginx -s reload が新しい設定でワーカーを起動し直すこと。実行例は nginx 1.30.6 で実測。' },
    { title: 'Core functionality（include・worker_connections）', publisher: 'nginx.org', url: `${NG}/ngx_core_module.html`, accessed: '2026-11-16', version: 'nginx 1.30（説明書は最新の版）', note: 'include が別のファイルの内容を設定に読み込むこと。' },
    { title: 'docker container run', publisher: 'Docker Docs', url: 'https://docs.docker.com/reference/cli/docker/container/run/', accessed: '2026-11-16', version: 'Docker CLI', note: '-p（ポートの公開）・-v（ディレクトリのマウント）・--network の指定。' },
    { title: 'railties: rails new のテンプレート（config/routes.rb.tt と public）', publisher: 'rails/rails（GitHub）', url: 'https://github.com/rails/rails/tree/v8.1.4.1/railties/lib/rails/generators/rails/app/templates', accessed: '2026-11-27', version: '8.1.4.1', note: '新しいアプリケーションの routes.rb が /up をヘルスチェック（rails/health#show）に割り当て、public に icon.png と icon.svg を置くこと。' },
    { title: 'Puma: docs/deployment.md（Measuring utilization and queue time）', publisher: 'puma/puma（GitHub）', url: 'https://github.com/puma/puma/blob/v8.0.2/docs/deployment.md', accessed: '2026-11-28', version: 'Puma 8.0.2', note: 'Nginx の例 proxy_set_header X-Request-Start "${msec}"（t= なし）と HAProxy の例（t= 付き）。Puma 8.0.2 の lib にはこのヘッダーを読む処理がないこと。実行例は nginx 1.30.6 と Puma 8.0.2 で実測。' },
  ],
}

export default withExplanations(ch24, explanation24)
