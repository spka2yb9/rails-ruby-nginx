import type { Chapter } from '../content/types'
import { chapterNumber } from '../content/label'
import { ChapterLink, Code, Figure, Ref, Term } from '../components/content'
import { Arrow, Box, Svg, T } from '../components/diagram'

const figure = (n: number) => `${chapterNumber(113)}-${n}`

/* ---------- 番号なしの図 1件の要求が待つ場所 ---------- */
function WaitPlacesFigure() {
  const rows: { box: string[]; wait: boolean; note: [string, string] }[] = [
    { box: ['Puma の待ち行列'], wait: true, note: ['接続を受け取った後、処理するスレッドが空くまで待つ', '待っている接続の数が Puma の backlog'] },
    { box: ['スレッド', '（ワーカー数 × スレッド数）'], wait: false, note: ['要求を受け取り、Rails のコードを実行する', 'Ruby を実行できるのは1プロセスで同時に1本（GVL）'] },
    { box: ['接続プール', '（ワーカーごとに1つ）'], wait: true, note: ['SQL を送る前に接続を借りる。空きがなければ待つ', '上限は database.yml の max_connections'] },
    { box: ['MySQL'], wait: false, note: ['SQL を実行する。接続の数はサーバー全体で', 'MySQL の max_connections（既定 151）まで'] },
  ]
  return (
    <Svg id="ch113-wait-places" w={600} h={318} label="届いた要求が上から順に通る場所を4段で描いた図。1段目は Puma の待ち行列で、スレッドがすべて使用中のとき要求が順番を待つ。2段目はスレッドで、数はワーカー数とスレッド数の積。Rails のコードを実行するが、Ruby を実行できるのは1プロセスで同時に1本。3段目はワーカーごとの接続プールで、SQL を送る前に接続を借り、空きがなければ待つ。上限は database.yml の max_connections。4段目は MySQL で、SQL を実行する。接続の数はサーバー全体で MySQL の max_connections まで。">
      <T x={115} y={14} fs={12} anchor="middle">届いた要求</T>
      <Arrow x1={115} y1={24} x2={115} y2={38} />
      {rows.map((r, i) => {
        const y = 40 + i * 72
        return (
          <g key={r.box[0]}>
            <Box x={20} y={y} w={190} h={48} lines={r.box} fs={12} fill="box" accent={r.wait} subTone="muted" />
            {i < rows.length - 1 && <Arrow x1={115} y1={y + 48} x2={115} y2={y + 70} />}
            <T x={230} y={y + 16} fs={12}>{r.note[0]}</T>
            <T x={230} y={y + 34} fs={11} tone="muted">{r.note[1]}</T>
          </g>
        )
      })}
    </Svg>
  )
}

/* ---------- 図1 測る値と決める設定 ---------- */
function SettingsFigure() {
  const rows: [string[], string[], string[]][] = [
    [['CPU コア数'], ['ワーカー数', '（コア数を目安に）'], ['2 vCPU → 2ワーカー']],
    [['I/O 待ちの割合'], ['ワーカーあたりの', 'スレッド数'], ['82% → 5〜6スレッド']],
    [['1ワーカーのメモリー'], ['1台に置ける', 'ワーカー数の上限'], ['RSS 約 140 MB']],
    [['DB の接続の上限'], ['プールの上限 ×', 'ワーカー数 × 台数'], ['max_connections 151']],
  ]
  return (
    <Svg id={figure(1)} w={780} h={300} label="左の列は測る値で、CPU コア数、I/O 待ちの割合、1ワーカーのメモリー、DB の接続の上限。中央の列はそれぞれから決める設定で、ワーカー数、スレッド数、1台に置けるワーカー数の上限、プールの上限とワーカー数と台数の積。右の列はこの章の実測での値。">
      <T x={20} y={20} bold fs={12}>測る値</T>
      <T x={290} y={20} bold fs={12}>決める設定</T>
      <T x={560} y={20} bold fs={12}>この章の例</T>
      {rows.map(([m, s, e], i) => {
        const y = 34 + i * 66
        return (
          <g key={m[0]}>
            <Box x={20} y={y} w={210} h={50} lines={m} fs={12} fill="box4" />
            <Arrow x1={230} y1={y + 25} x2={288} y2={y + 25} />
            <Box x={290} y={y} w={210} h={50} lines={s} fs={12} fill="box" />
            <Arrow x1={500} y1={y + 25} x2={558} y2={y + 25} dashed />
            <Box x={560} y={y} w={200} h={50} lines={e} fs={12} fill="bg" mono={i === 3} />
          </g>
        )
      })}
    </Svg>
  )
}

/* ---------- 図2 I/O 待ちの割合とスレッド数 ---------- */
function IoRatioFigure() {
  const px = (f: number) => 420 + f * 340
  const py = (n: number) => 230 - (Math.min(n, 10) / 10) * 190
  const curve = Array.from({ length: 91 }, (_, i) => i / 100).map((f, i) => `${i ? 'L' : 'M'}${px(f)},${py(1 / (1 - f))}`).join(' ')
  const k = 340 / 40.1
  return (
    <Svg id={figure(2)} w={780} h={270} label="左は /articles の1件あたりの時間の内訳で、経過 40.1 ms のうち CPU が 7.3 ms、それ以外が 32.8 ms（82%）。右は I/O 待ちの割合 f に対して、1つのプロセスの CPU を使い切るのに必要なスレッド数の目安 1 ÷ (1 − f) の曲線。f が 0.82 のとき約 5.6。">
      <T x={20} y={24} bold fs={12}>/articles の1件（実測）</T>
      <rect x={20} y={50} width={7.3 * k} height={34} fill="var(--fig-box5)" stroke="var(--fig-line)" />
      <rect x={20 + 7.3 * k} y={50} width={32.8 * k} height={34} fill="var(--fig-box4)" stroke="var(--fig-line)" strokeDasharray="4 3" />
      <T x={20} y={100} fs={11}>CPU 7.3 ms</T>
      <T x={20 + 7.3 * k + 8} y={67} fs={11}>DB の応答などを待つ 32.8 ms（82%）</T>
      <T x={20} y={132} fs={11} tone="muted">1つのプロセスで CPU を使い続けるには、</T>
      <T x={20} y={150} fs={11} tone="muted">1本が待っている間にほかのスレッドが</T>
      <T x={20} y={168} fs={11} tone="muted">Ruby を実行できればよい。</T>
      <T x={20} y={196} fs={11} tone="acc">40.1 ÷ 7.3 ≒ 5.5 本</T>
      <line x1={420} y1={230} x2={760} y2={230} stroke="var(--fig-line)" />
      <line x1={420} y1={230} x2={420} y2={36} stroke="var(--fig-line)" />
      {[0, 0.5, 0.9].map((f) => <T key={f} x={px(f)} y={244} fs={10} anchor="middle" tone="muted">{f.toFixed(1)}</T>)}
      {[1, 5, 10].map((n) => <T key={n} x={414} y={py(n)} fs={10} anchor="end" tone="muted">{`${n}`}</T>)}
      <path d={curve} fill="none" stroke="var(--fig-line)" strokeWidth={1.5} />
      <circle cx={px(0.82)} cy={py(1 / 0.18)} r={5} fill="var(--fig-accent)" />
      <T x={px(0.82) - 10} y={py(1 / 0.18) - 4} fs={11} anchor="end" tone="acc">f ≒ 0.82 → 約 5.5 本</T>
      <T x={430} y={30} fs={11} tone="muted">スレッド数の目安 1 ÷ (1 − f)</T>
      <T x={760} y={262} fs={11} anchor="end" tone="muted">I/O 待ちの割合 f</T>
    </Svg>
  )
}

/* ---------- 図3 MySQL に向かう接続の見積もり ---------- */
function ConnectionBudgetFigure() {
  const k = 560 / 151
  const x0 = 180
  const segs: [string, number, 'box' | 'box2' | 'box4' | 'box5' | 'bg', boolean][] = [
    ['Web 18', 18, 'box', false],
    ['ジョブ 8', 8, 'box4', false],
    ['入れ替え 6', 6, 'box5', true],
    ['運用 5', 5, 'bg', true],
  ]
  let x = x0
  return (
    <Svg id={figure(3)} w={780} h={220} label="計算例の横棒。Web 3台 × 2ワーカー × 3 で 18、ジョブ 2プロセス × 4 で 8、デプロイで Web が1台増える間の 6、コンソールや監視などの運用に 5 を見込むと合計 37。MySQL の max_connections 151 に対する割合を示す。下の横棒は実測で、Web の2ワーカー × 3 で 6、ジョブのプロセスで 5、合わせて 11。">
      <T x={20} y={48} fs={12}>計算例</T>
      {segs.map(([label, n, fill, dashed]) => {
        const w = n * k
        const el = <rect key={label} x={x} y={30} width={w} height={36} fill={`var(--fig-${fill})`} stroke="var(--fig-line)" strokeDasharray={dashed ? '4 3' : undefined} />
        x += w
        return el
      })}
      <T x={x + 8} y={48} fs={11}>{`${segs.map(([label]) => label).join(' ＋ ')} ＝ 37`}</T>
      <T x={x0} y={84} fs={11} tone="muted">破線は平時には使わないが、上限として見込む分です。</T>
      <T x={20} y={138} fs={12}>実測</T>
      <rect x={x0} y={120} width={6 * k} height={36} fill="var(--fig-box)" stroke="var(--fig-line)" />
      <rect x={x0 + 6 * k} y={120} width={5 * k} height={36} fill="var(--fig-box4)" stroke="var(--fig-line)" />
      <T x={x0 + 11 * k + 8} y={138} fs={11}>Web 6（2ワーカー × 3）＋ ジョブ 5 ＝ 11</T>
      <line x1={x0 + 151 * k} y1={20} x2={x0 + 151 * k} y2={170} stroke="var(--fig-accent)" strokeWidth={2} strokeDasharray="6 4" />
      <T x={x0 + 151 * k} y={188} fs={11} anchor="end" tone="acc">MySQL の max_connections（既定 151）</T>
      <T x={x0} y={208} fs={11} tone="muted">同じ MySQL を使うほかのアプリケーションの接続も、この 151 の中に入ります。</T>
    </Svg>
  )
}

/* ---------- 図4 メモリーと CPU で決まるワーカー数 ---------- */
function MemoryBudgetFigure() {
  const k = 560 / 4096
  const x0 = 180
  const rows = [
    { label: ['この章のアプリ', '1ワーカー 140 MB'], worker: 140, master: 82 },
    { label: ['大きいアプリの例', '1ワーカー 600 MB'], worker: 600, master: 300 },
  ]
  return (
    <Svg id={figure(4)} w={780} h={250} label="4 GiB の実行環境で、OS などに 1 GiB を残した残りに何ワーカー置けるかを比べた図。この章のアプリは1ワーカー 140 MB に3割の余裕を見て、メモリーの上では16ワーカー置けるが、2 vCPU なので CPU の目安は2〜3ワーカー。1ワーカー 600 MB のアプリでは、メモリーの上で3ワーカーまで。">
      {rows.map((r, i) => {
        const y = 30 + i * 90
        const per = r.worker * 1.3
        const fit = Math.floor((3072 - r.master) / per)
        return (
          <g key={r.label[0]}>
            <Box x={20} y={y} w={150} h={44} lines={r.label} fs={11} fill="bg" subTone="muted" />
            <rect x={x0} y={y + 4} width={1024 * k} height={36} fill="var(--fig-bg)" stroke="var(--fig-line)" strokeDasharray="4 3" />
            <T x={x0 + 4} y={y + 22} fs={10} tone="muted">OS など 1 GiB</T>
            <rect x={x0 + 1024 * k} y={y + 4} width={r.master * k} height={36} fill="var(--fig-box4)" stroke="var(--fig-line)" />
            {Array.from({ length: fit }, (_, j) => (
              <rect key={j} x={x0 + (1024 + r.master + j * per) * k} y={y + 4} width={per * k} height={36} fill={j < 2 ? 'var(--fig-box5)' : 'var(--fig-box)'} stroke="var(--fig-line)" strokeWidth={0.6} />
            ))}
            <T x={x0} y={y + 58} fs={11}>{`メモリーの上では ${fit} ワーカーまで（マスター ${r.master} MB、1ワーカー ${r.worker} MB × 1.3）`}</T>
          </g>
        )
      })}
      <line x1={x0 + 4096 * k} y1={24} x2={x0 + 4096 * k} y2={210} stroke="var(--fig-accent)" strokeWidth={2} />
      <T x={x0 + 4096 * k} y={226} fs={11} anchor="end" tone="acc">4 GiB</T>
      <rect x={x0} y={216} width={14} height={12} fill="var(--fig-box5)" stroke="var(--fig-line)" />
      <T x={x0 + 20} y={222} fs={11}>2 vCPU での CPU の目安（2ワーカー）</T>
    </Svg>
  )
}

/* ---------- 図5 設定ごとの p95 と成功件数 ---------- */
const RESULTS = [
  { cfg: '1 × 3', r100: { p95: 2724, ok: 1000 }, r150: { p95: 2929, ok: 254 } },
  { cfg: '1 × 6', r100: { p95: 208, ok: 1000 }, r150: { p95: 1229, ok: 1500 } },
  { cfg: '2 × 3', r100: { p95: 262, ok: 1000 }, r150: { p95: 547, ok: 1500 } },
  { cfg: '2 × 6', r100: { p95: 205, ok: 1000 }, r150: { p95: 330, ok: 1500 } },
]

function LoadResultFigure() {
  const py = (ms: number) => 240 - ((Math.log10(ms) - 2) / (Math.log10(3000) - 2)) * 190
  return (
    <Svg id={figure(5)} w={780} h={300} label="ワーカー数 × スレッド数の4つの設定で、成功した要求の p95 を対数の縦軸で比べた棒グラフ。毎秒100件では 1×3 が 2,724 ms で、ほかは 205〜262 ms。毎秒150件では 1×3 が 2,929 ms で成功は1,500件中254件、1×6 が 1,229 ms、2×3 が 547 ms、2×6 が 330 ms。">
      {[100, 300, 1000, 3000].map((ms) => (
        <g key={ms}>
          <line x1={80} y1={py(ms)} x2={760} y2={py(ms)} stroke="var(--fig-line)" strokeOpacity={0.25} />
          <T x={74} y={py(ms)} fs={10} anchor="end" tone="muted">{`${ms.toLocaleString('en-US')} ms`}</T>
        </g>
      ))}
      <line x1={80} y1={240} x2={760} y2={240} stroke="var(--fig-line)" />
      {RESULTS.map((r, i) => {
        const x = 110 + i * 165
        return (
          <g key={r.cfg}>
            <rect x={x} y={py(r.r100.p95)} width={50} height={240 - py(r.r100.p95)} fill="var(--fig-box)" stroke="var(--fig-line)" />
            <rect x={x + 56} y={py(r.r150.p95)} width={50} height={240 - py(r.r150.p95)} fill="var(--fig-box5)" stroke="var(--fig-line)" />
            <T x={x + 25} y={py(r.r100.p95) + 12} fs={10} anchor="middle">{`${r.r100.p95}`}</T>
            <T x={x + 81} y={py(r.r150.p95) + 12} fs={10} anchor="middle">{`${r.r150.p95}`}</T>
            <T x={x + 53} y={256} fs={12} anchor="middle" bold>{r.cfg}</T>
            <T x={x + 53} y={274} fs={10} anchor="middle" tone={r.r150.ok < 1500 ? 'danger' : 'muted'}>{`150件/秒の成功 ${r.r150.ok}`}</T>
          </g>
        )
      })}
      <rect x={560} y={14} width={14} height={12} fill="var(--fig-box)" stroke="var(--fig-line)" />
      <T x={580} y={20} fs={11}>毎秒100件</T>
      <rect x={660} y={14} width={14} height={12} fill="var(--fig-box5)" stroke="var(--fig-line)" />
      <T x={680} y={20} fs={11}>毎秒150件</T>
      <T x={20} y={20} fs={11} tone="muted">成功した要求の p95（縦軸は対数）</T>
      <T x={760} y={294} fs={10} anchor="end" tone="muted">横軸はワーカー数 × スレッド数</T>
    </Svg>
  )
}

/* ---------- 図6 タイムアウトの長さの順 ---------- */
function TimeoutFigure() {
  const rows: [string, number, string][] = [
    ['利用者・クライアント', 575, 'アプリの作り方による'],
    ['ロードバランサー', 515, 'ALB のアイドルタイムアウト 既定 60 秒'],
    ['Nginx', 455, 'proxy_read_timeout 既定 60 秒'],
    ['Rails の処理', 380, 'Puma は要求の処理時間に上限を持たない'],
    ['MySQL の1文', 300, 'max_execution_time 既定 0（上限なし）'],
  ]
  return (
    <Svg id={figure(6)} w={780} h={260} label="上から利用者、ロードバランサー、Nginx、Rails の処理、MySQL の1文の順に、待つ時間の上限を横棒で描いた図。内側の処理ほど上限を短くすると、外側が待つのをやめる前に内側が先に打ち切られる。各層の既定値は、ALB と Nginx が 60 秒、Puma は上限なし、MySQL の max_execution_time は 0。">
      {rows.map(([label, w, note], i) => (
        <g key={label}>
          <T x={20} y={40 + i * 44} fs={12}>{label}</T>
          <rect x={170} y={26 + i * 44} width={w} height={28} rx={3} fill={i === 3 ? 'var(--fig-box5)' : 'var(--fig-box)'} stroke="var(--fig-line)" />
          <T x={178} y={40 + i * 44} fs={11} tone="muted">{note}</T>
        </g>
      ))}
      <Arrow x1={760} y1={232} x2={760} y2={30} accent />
      <T x={750} y={250} fs={11} anchor="end" tone="acc">外側ほど長く、内側ほど短くする</T>
    </Svg>
  )
}

const chapter: Chapter = {
  number: 113,
  part: 10,
  title: "Puma と DB の同時処理能力を設計する",
  summary: "Puma のワーカーとスレッド、Active Record のプール、MySQL の上限を、CPU・I/O 待ち・メモリーの実測から一緒に見積もります。",
  goals: [
    "CPU コア数・I/O 待ちの割合・メモリーからワーカー数とスレッド数を見積もる",
    "Web とジョブのプロセスを含めて、MySQL に向かう接続の合計を計算する",
    "同じ到着率で設定を一つずつ変え、p95 と成功件数で比べる",
    "スケールアップとスケールアウト、タイムアウトの長さを制約に応じて決める",
  ],
  prerequisites: [15, 23, 111, 112],
  sections: [
    {
      id: "workers",
      title: "ワーカー、スレッド、待ち行列",
      body: (
        <>
          <p>Web アプリケーションには同じ時間帯に多くの要求が届きます。Rails が同じ時点で処理できる要求数（同時処理能力）は Puma の設定と MySQL に開ける接続数で決まり、少なすぎると要求が順番を待って応答が遅れ、多すぎるとメモリー不足や MySQL の接続上限超過で新しい接続が拒否されます。</p>
          <p>主な設定は、Rails プロセス数であるワーカー数（<code>WEB_CONCURRENCY</code>）と、1プロセスの中で要求を処理するスレッド数（<code>RAILS_MAX_THREADS</code>）です。この章では接続プールと MySQL の上限も合わせて決めます。仕組み、GVL、<code>preload_app!</code> とコピーオンライトは <ChapterLink n={23} section="cluster" />・<ChapterLink n={23} section="gvl" />・<ChapterLink n={23} section="preload" /> で実験とともに説明されているので、ここではこの章で使う点だけ確認します。</p>
          <p>クラスタモードではワーカーごとに Rails プロセスとスレッドプールがあります。2ワーカー×最大4スレッドなら最大8本です。8本が同時に Ruby を実行できるかは、CPU のコア数、コンテナに割り当てた CPU、CRuby の GVL などで変わります。GVL は1プロセスで Ruby のコードを実行できるスレッドを同時に1本に限る仕組みです。</p>
          <p>スレッドを増やすと、あるスレッドが DB の応答などの I/O 完了を待つ間に、同じプロセスの別スレッドが別の要求を実行できる場合があります。I/O を待つスレッドは GVL を手放すからです。一方、Ruby の計算が長い要求が多いと、増やしたスレッドは GVL が空くのを待つだけなので、スレッド数を増やす効果は限られます。ワーカーを増やすと複数のプロセスが別々の CPU で Ruby を実行できますが、ワーカーごとにメモリーを使い、DB 接続も増えることがあります。</p>
          <p>Puma は受け取った接続を、スレッドが空くまで待ち行列に置きます。これが <code>backlog</code> で、まだ受け取っていない接続は OS 側で待ちます（<ChapterLink n={104} section="backlog" />）。</p>
          <p>処理を始めた後も、SQL を送るには接続プールから接続を借り、空きがなければ返却まで待ちます。借りた後は MySQL が SQL を実行します。</p>
          <Figure title="1件の要求が待つ場所" caption="模式図。枠を強調した箱は、空きがないときに要求が待つ場所です。">
            <WaitPlacesFigure />
          </Figure>
          <p>スレッド待ち、接続待ち、SQL 実行は分けて測ります。スレッドの空き待ちは SQL の実行時間に現れず、接続待ちも SQL を送ってからの時間には現れないことがあります。要求全体と Puma 待ち・接続待ち・SQL を対応づけます（<ChapterLink n={111} section="latency" />）。</p>
          <Figure n={figure(1)} title="測る値と、それから決める設定" caption="右の列はこの章の実験で測った値です。4つの値のうち最も厳しい制約が設定の上限を決めます。">
            <SettingsFigure />
          </Figure>
          <p>図 {figure(1)} の4つの値はそれぞれ別の設定を制約します。Puma の説明書はワーカー数を CPU コア数（x86 では vCPU）に合わせ、スレッドを使うなら1ワーカー1コアを勧めています。<Ref n={7} /> vCPU（仮想 CPU）はクラウドの仮想マシンに割り当てる CPU の単位です。スレッド数は I/O 待ち、台数はメモリー、プール×台数は MySQL の上限から決まります。次の節から1つずつ測ります。</p>
          <p>この章では設定ごとの応答時間を <Term en="95th percentile">p95</Term> で比べます。p95 は 95 パーセンタイルの略で、測った応答時間を短い順に並べたとき全体の95%がその値以下になる値です。1,000件なら短い方から950番目で、遅い5%がどれだけ待ったかを表します。平均は、一部の要求が長く待っても小さく出ることがあります。この章のスクリプトは成功応答を並べ、件数×0.95の切り上げ番目を p95 とします。</p>
          <Ref n={1} /><Ref n={2} />
        </>
      ),
    },
    {
      id: "io-ratio",
      title: "I/O 待ちの割合からスレッド数を見積もる",
      body: (
        <>
          <p>スレッド増加が効くのは I/O 待ちが長い場合です。決める前に、1件の CPU 時間と待ち時間の割合を測ります。</p>
          <p>実験は Rails 8.1.4.1 を1ファイルで定義したアプリです。<code>/articles</code> は MySQL で30 ms待つ <code>SELECT SLEEP(0.03)</code> の後、記事200件を読んで JSON を返します。外部 API や遅いクエリを待つ時間と、Ruby で応答を作る時間の両方を持つ例です。MySQL 8.4.13 の <code>ag_113</code> に200件を入れています。</p>
          <Code lang="ruby" title="app.rb（config/database.yml で ag_113 に接続し、max_connections は環境変数 DB_POOL で指定）" code={`require "rails"
require "active_record/railtie"
require "action_controller/railtie"

class DemoApp < Rails::Application
  config.load_defaults 8.1
  config.eager_load = true
  config.secret_key_base = "0" * 64
  config.logger = Logger.new(nil)
  config.hosts.clear
  routes.append do
    get "/articles" => "articles#index"
  end
end

class Article < ActiveRecord::Base; end

class ArticlesController < ActionController::API
  # DB で 30 ms 待ってから、記事 200 件を JSON にする
  def index
    Article.connection.select_value("SELECT SLEEP(0.03)")
    render json: Article.order(:id).map { |a| { id: a.id, title: a.title, body: a.body } }
  end
end

DemoApp.initialize!`} />
          <p>測り方は <ChapterLink n={111} section="constraints" /> と同じです。経過時間は時計で測った処理の開始から終了まで、CPU 時間はそのうちスレッドが実際に CPU で計算した時間で、DB の応答待ちでは増えません。経過時間から CPU 時間を引いた残りが待ち時間です。</p>
          <p>スクリプトは <code>Rack::MockRequest</code> で Puma を通さず Rails を直接呼びます。HTTP 通信をしないテスト用クラスなので、Puma のスレッド待ちを除いて Rails の処理だけを測れます。200回の2時間を合計します。</p>
          <Code lang="ruby" title="io_ratio.rb" code={`require_relative "app"
require "rack/mock"

request = Rack::MockRequest.new(DemoApp)
20.times { request.get("/articles") } # 予行
wall = cpu = 0.0
200.times do
  w0 = Process.clock_gettime(Process::CLOCK_MONOTONIC)
  c0 = Process.clock_gettime(Process::CLOCK_THREAD_CPUTIME_ID)
  raise unless request.get("/articles").status == 200
  cpu += Process.clock_gettime(Process::CLOCK_THREAD_CPUTIME_ID) - c0
  wall += Process.clock_gettime(Process::CLOCK_MONOTONIC) - w0
end
printf "1件あたり 経過 %.1f ms  CPU %.1f ms  CPU 以外 %.1f ms（%.0f%%）\\n",
       wall / 200 * 1e3, cpu / 200 * 1e3, (wall - cpu) / 200 * 1e3, (wall - cpu) / wall * 100`} />
          <Code lang="text" title="実行結果（CPU を2つに制限したコンテナ、RAILS_ENV=production、Ruby 4.0.9・YJIT あり。2回実行）" code={`1件あたり 経過 40.1 ms  CPU 7.3 ms  CPU 以外 32.8 ms（82%）
1件あたり 経過 39.3 ms  CPU 7.5 ms  CPU 以外 31.8 ms（81%）`} />
          <p>1件は経過40 msのうち CPU 約7.3 msで、約82%が MySQL などの待ちです。2回目は経過39.3 ms、CPU 7.5 ms、待ち81%でした。YJIT は Ruby を実行中に機械語へ変換する CRuby の機能で、<code>load_defaults 8.1</code> は production で有効にするため、この値は YJIT ありです（<ChapterLink n={112} section="plan" />）。</p>
          <Figure n={figure(2)} title="I/O 待ちの割合と、1プロセスに必要なスレッド数の目安" caption="右の曲線は単純化したモデルです。待ち時間と CPU の時間が要求ごとに一定で、スレッドの切り替えや GC の費用が無いと仮定しています。">
            <IoRatioFigure />
          </Figure>
          <p>DB 待ちの間に別スレッドが Ruby を実行できます。40.1 ms 中 CPU 7.3 ms なら、計算と待ちがずれると仮定して 40.1 ÷ 7.3 ≒ 5.5 本が目安です。</p>
          <p>I/O 待ちの割合を f とすると CPU は 1 − f で、目安は 1 ÷ (1 − f) 本です。増やすと GVL 待ちや GC 負担も増え得るため、負荷で確かめます。</p>
          <p>Rails ガイドは N+1 や遅い SQL の無いアプリケーションの I/O 待ちは処理時間の50%を超えないことが多く、プロセスあたり3スレッドを既定にしています。<Ref n={4} /> Puma の説明書も、I/O 待ちが50%以上でない限りスレッド数を既定から増やさないよう勧めています。<Ref n={7} /> この例は82%と大きいので、既定の3より多いスレッドが候補です。自分のアプリケーションでは、主な要求の割合を測ってから決めます。測るには、APM（本番の要求ごとの処理時間を集めて表示するサービス）か、Rails が処理の区間ごとに発行する <code>ActiveSupport::Notifications</code> のイベントが持つ <code>cpu_time</code> と <code>idle_time</code>（<ChapterLink n={112} section="notifications" />）を使います。</p>
        </>
      ),
    },
    {
      id: "capacity",
      title: "接続を借りる数と DB の上限",
      body: (
        <>
          <p>SQL を送るには MySQL 接続が1本必要です。Active Record の接続プールは、一度作った接続をプロセス内に残しておき、SQL を送るスレッドに貸し出して、使い終わったら返してもらう仕組みです（<ChapterLink n={15} section="pool" />）。プールは接続先の設定ごとに1つで、プロセスが開く接続数に上限があります。</p>
          <p>例えば、一つの Puma ワーカーでプールに <code>max_connections: 3</code> を設定すると、そのプールは最大3接続です。4本のスレッドが同時に借りようとし、先に借りた3本が返していないなら、残りの1本は待ちます。<code>checkout_timeout</code> はこの待ち時間の上限で、超えても借りられなければ <code>ActiveRecord::ConnectionTimeoutError</code> で要求は失敗します。<Ref n={2} /> そのためプール上限はワーカーのスレッド数以上にします。</p>
          <h3>Web とジョブの接続を実際に数える</h3>
          <p>MySQL に接続するのは Puma だけではありません。メール送信などのジョブ（利用者への応答とは別に後で実行する処理）を実行するプロセスも同じ DB に接続し、Sidekiq は1プロセスで複数スレッドを動かします。</p>
          <p>前のアプリを2ワーカー×3スレッド（プール3）の Puma で起動し、毎秒80件の要求を送りました。同時に、ジョブを実行するプロセスを別コンテナで動かしました。このプロセスは Sidekiq の既定の同時実行数と同じ5スレッドで、それぞれ DB で1秒待つ処理を繰り返します（Sidekiq の代わりに同じ5スレッド・プール5のスクリプト）。その間に MySQL の接続を接続元 IP ごとに数え、コンテナごとに IP が違うので Puma とジョブを分けます。</p>
          <Code lang="sql" title="count.sql" code={`SELECT SUBSTRING_INDEX(host, ':', 1) AS client_ip, COUNT(*) AS connections
FROM information_schema.processlist
WHERE db = 'ag_113' AND id <> CONNECTION_ID()
GROUP BY client_ip;`} />
          <Code lang="text" title="実行結果（MySQL 8.4.13。172.29.0.6 が Puma、172.29.0.10 がジョブのコンテナ）" code={`+-------------+-------------+
| client_ip   | connections |
+-------------+-------------+
| 172.29.0.6  |           6 |
| 172.29.0.10 |           5 |
+-------------+-------------+

mysql> SHOW GLOBAL STATUS LIKE 'Threads_connected';
Threads_connected	22

mysql> SHOW VARIABLES LIKE 'max_connections';
max_connections	151

# ジョブのプロセスの ActiveRecord::Base.connection_pool.stat
{size: 5, connections: 5, busy: 5, waiting: 0}`} />
          <p>Puma は 2×3=6本、ジョブは5本で合計11本でした。各ワーカーとジョブが自分のプールを上限まで開いています。<code>Threads_connected</code> は22で、この MySQL は本書のほかの実験とも共有しているため、ほかのデータベースへの接続も含みます。<code>max_connections</code> はサーバー全体の上限で、同じ MySQL を使う全アプリと運用の接続が入ります。<Ref n={3} /></p>
          <h3>接続の合計を計算する</h3>
          <p>本番例は Web 3台 × 2ワーカー × プール3で、その DB に向けた Web 枠は最大 2 × 3 × 3 = 18です。ジョブ2プロセス × 4で8、合計26です。これは上限の合計で、起動直後に全枠を使う意味ではありません。</p>
          <p>Sidekiq の同時実行数は <code>-c</code> か設定、なければ <code>RAILS_MAX_THREADS</code>、それもなければ5です。<Ref n={5} /> Web と同じ環境変数なら Web のスレッド変更でジョブ側も変わります。ジョブのプール上限は同時実行数以上にします。</p>
          <p>同じ MySQL への接続には、Rails の複数データベース機能でロールやシャードごとに作るプール、管理用、マイグレーション、監視も加えます。デプロイは新台起動後に旧台を止めるため一時的に台数が増え、Web 1台分なら6（2×3）を足します。MySQL サーバー全体で接続数を見た上で、監視や運用のためにも余裕を取ります。MySQL は <code>max_connections</code> に1本加えた接続を受け付け、その1本を <code>CONNECTION_ADMIN</code> 権限用に予約します。<Ref n={12} /> 上限まで使っても管理者が接続して調べられます。</p>
          <Figure n={figure(3)} title="MySQL に向かう接続数の見積もり" caption="上は計算例、下はこの節の実測です。稼働中にはプールごとの使用数（busy）や待機数（waiting）も測ります。">
            <ConnectionBudgetFigure />
          </Figure>
          <Code lang="yaml" title={"Rails 8.1 で既存の DB 設定へ加える例"} code={"production:\n  adapter: mysql2\n  url: <%= ENV.fetch(\"DATABASE_URL\") %>\n  max_connections: <%= Integer(ENV.fetch(\"WEB_DB_POOL\", \"3\")) %>\n  checkout_timeout: 1"} />
          <p>この設定はプール上限を環境変数 <code>WEB_DB_POOL</code> から読み（指定がなければ3）、<code>checkout_timeout: 1</code> で接続を1秒待っても借りられなければエラーにします。1秒は例で、利用者の応答に許される時間、接続を得てから残る処理時間、Nginx やロードバランサーが応答を待つ上限（「Nginx・ロードバランサーのタイムアウトとの関係」の節）を見て決めます。環境変数なので Web とジョブで同じファイルでも実行環境ごとに指定できます。Rails 8.1 では <code>pool</code> が <code>max_connections</code> に変わり、違う値を併記すると起動時にエラーになります。<Ref n={6} /></p>
          <p>次の図はワーカー・スレッド・プール・到着数を変えて待ち場所を試せます。初期値 2×6・プール2では接続待ちと期限超過が出ます。プール6で接続待ちは消え、ワーカー6・DB 上限12にするとアプリ全体の接続上限で待ちます。</p>
        </>
      ),
    },
    {
      id: "budgets",
      title: "ワーカー内の待ちとサーバー全体の枠を比べる",
      body: (
        <>
          <p>接続の上限は2か所にあります。ワーカーごとのプールの上限と、MySQL サーバー全体の <code>max_connections</code> です。ワーカー内の接続待ちをなくそうとプールを1上げると、全体の接続枠は「台数 × ワーカー数」本増え、サーバー全体の上限に近づきます。</p>
          <p>前の節の計算例（3台 × 2ワーカー、プールの上限3、ジョブの8接続）で、ワーカーあたりのスレッド数を4に増やした場合を考えます。同じワーカーの4本がすべて DB を使う状態が続くと、プール3では1本が接続を待ちます。上限を4にすると、6ワーカーの Web 枠は18から24に増え、ジョブ8を加えて32です。デプロイで Web が1台増えれば追加2 × 4で合計40です。MySQL の151本のうち、このアプリに割り当てた枠が35なら、平時は足りても入れ替え時に超えます。</p>
          <p>接続枠を増やせない場合は、プール上限を広げる代わりに、1本の接続を借りている時間を調べます。SQL を送っていなくても、返すまでほかのスレッドはその接続を使えません。SQL の結果を受け取った後に Ruby だけで時間を使う処理中も、接続を返していなければ借りたままです。返却時期は取得方法やトランザクションの有無で変わるため、使用範囲を明確にし、外部 API と通信している間に不要なトランザクションやロックを保持していないか確認します。</p>
          <p>平均接続数はリトルの法則で見積もれます。<Term en="Little's law">リトルの法則</Term>は、範囲（待ち場所と処理場所の合計）内の平均仕事数 L が、到着数 λ と平均滞在時間 W の積になる関係です（L = λ × W）。到着と完了が長期で釣り合えば、間隔や処理時間のばらつきによらず成り立ちます。</p>
          <p>範囲を接続プールに取ると、毎秒80件がそれぞれ平均30 ms接続を借りるとき、使用中の接続は平均 80 × 0.03 = 2.4本です。範囲を Puma のスレッドに取ると、同時数 L の最大がスレッド数なので、3本が1件を約40 ms使うなら 3 ÷ 0.04 = 毎秒75件が上限です。平均の式で、一時的な集中や p95 は分かりません。導き方は <ChapterLink n={111} section="little" /> にあります。</p>
          <p>あるワーカーのプールに空きがなくても、別のワーカーのプールには空きがあることがあります。プールはワーカーのプロセスの中にあり、空きをワーカー間で融通しません。そのため、全体平均だけでなく、接続を待つスレッド（<code>waiting</code>）が多いワーカーと、そこへ流れた要求の種類を比べます。</p>
        </>
      ),
    },
    {
      id: "memory",
      title: "1ワーカーの RSS を測って台数と実行環境の大きさを決める",
      body: (
        <>
          <p>ワーカーを増やすとメモリーも増えます。1台に置けるワーカー数の上限を決めるために各プロセスのメモリーを測り、要求処理で増えるため負荷後に測ります。RSS（物理メモリーに載っているページの合計）と PSS（共有ページをプロセス数で割って配分した値）の意味と、<code>preload_app!</code> による共有は <ChapterLink n={23} section="memory" /> と <ChapterLink n={103} section="allocation" /> で扱っています。</p>
          <p>2×6・<code>preload_app!</code> で毎秒150件を10秒送った後、コンテナ内で <code>/proc/PID/smaps_rollup</code> を読みました。Linux がプロセス別のメモリーを集計するファイルで、Rss と Pss の行があります。<Ref n={11} /></p>
          <Code lang="bash" title="rss.sh（Puma のコンテナの中で、puma のプロセスごとに RSS と PSS を MB で表示する）" code={`for d in /proc/[0-9]*; do
  cmd=$(tr "\\0" " " < $d/cmdline 2>/dev/null)
  case "$cmd" in *puma*)
    rss=$(awk '/^Rss:/ {print int($2/1024)}' $d/smaps_rollup)
    pss=$(awk '/^Pss:/ {print int($2/1024)}' $d/smaps_rollup)
    echo "PID \${d#/proc/}  RSS \${rss}MB  PSS \${pss}MB  $(echo $cmd | cut -c1-40)";;
  esac
done`} />
          <Code lang="text" title="実行結果（Puma 8.0.2・Rails 8.1.4.1・Ruby 4.0.9）" code={`PID 1  RSS 82MB  PSS 49MB  puma 8.0.2 (tcp://0.0.0.0:3000) [work]
PID 13  RSS 113MB  PSS 83MB  puma: cluster worker 1: 1 [work]
PID 9  RSS 112MB  PSS 82MB  puma: cluster worker 0: 1 [work]`} />
          <p>ワーカーを起動して見張るマスター（PID 1）は RSS 82 MB、ワーカーは112〜113 MBでした。別実行（負荷側の CPU 不足で Puma 前の待ちが長い回）では135〜139 MBまで増えています。同じアプリケーションでも、待っている要求や処理したデータの量でメモリーは変わります。代表負荷とピーク負荷の大きい方を使い、ここでは140 MBとします。</p>
          <h3>台数と実行環境の大きさを決める例</h3>
          <p>2 vCPU・4 GiB の実行環境で、OS・ログの収集・監視エージェントに1 GiBを残し、残りの3 GiB（3,072 MB）を Puma に使うと仮定します。1ワーカー140 MBには長時間稼働で増える分として3割の余裕を見て182 MB、マスター82 MBを引くと (3,072 − 82) ÷ 182 ≒ 16ワーカーです。CPU は2つなので目安は2で、CPU が先に上限になりメモリーは余ります。CPU 比でメモリーの少ない環境や、同じ CPU でメモリーを減らしても足ります。</p>
          <Figure n={figure(4)} title="メモリーと CPU で決まるワーカー数" caption="計算例です。OS などに残す 1 GiB と、3割の余裕は仮定の値です。実際の値はワーカーの RSS を数時間から数日測って決めます。">
            <MemoryBudgetFigure />
          </Figure>
          <p>業務のアプリケーションでは読み込む gem やキャッシュが多く、1ワーカーが数百 MBになることがよくあります。Puma の説明書は1ワーカー約512 MB〜1 GB、マスター約1 GBとしています。<Ref n={7} /> 600 MBなら同じ4 GiBに3ワーカーまでしか置けません。メモリーが先に上限になり、大きい環境を選ぶか、メモリーの使い方を見直します（<ChapterLink n={112} section="memory" />）。</p>
          <p>必要台数はピーク時の到着数と1台で処理できる件数から求めます。「利用中の接続と待ちを見て設定を選ぶ」の節の実験では2×6の1台が毎秒150件を p95 330 msで処理したので、毎秒400件なら 400 ÷ 150 ≒ 2.7 を切り上げて3台、1台が止まっても処理できるように4台が候補です。単純な割り算なので同じ構成の負荷試験で確かめます。</p>
        </>
      ),
    },
    {
      id: "scaling",
      title: "何を増やせば完了件数が増えるか",
      body: (
        <>
          <p><Term en="scale up">スケールアップ</Term>は1台を CPU やメモリーの大きいものに替えて資源を増やし、<Term en="scale out">スケールアウト</Term>は台やコンテナを増やしてロードバランサーで要求を分けます。ロードバランサーは届いた要求を複数の台に振り分ける機器やサービスです。Puma はどちらも、増えた CPU コアを使えるようにワーカー数を合わせて変えます。アップは1台の上限があり、アウトは DB 接続が台数比例で増えます。どちらも共有 MySQL の処理能力は増えません。条件の比較は <ChapterLink n={111} section="scaling" /> にあります。</p>
          <p>CPU を使い切っているなら、コアを増やすか台を分ければ完了件数が増える可能性があります。1台のコアを増やしてワーカーに使わせるか、別の台に負荷を分けます。</p>
          <p>長いクエリやロック待ちが多いと、Web を増やしても DB 負荷が増えるだけの可能性があります。接続待ちも DB の余裕を確かめます。プールを広げて待ちが減っても、SQL の実行時間や失敗が増えたなら待ちが MySQL に移っただけです。</p>
          <div className="table-wrap"><table>
            <caption>観測した状態と、増やすものの候補</caption>
            <thead><tr><th scope="col">観測した状態</th><th scope="col">増やすものの候補</th><th scope="col">同時に確かめること</th></tr></thead>
            <tbody>
              <tr><th scope="row">Puma の backlog が増え、CPU に余裕があり、I/O 待ちの割合が高い</th><td>ワーカーあたりのスレッド数</td><td>プールの上限、MySQL の接続数の合計</td></tr>
              <tr><th scope="row">CPU が飽和し、1台のコア数を増やせる</th><td>大きい実行環境とワーカー数（スケールアップ）</td><td>1台が止まったときに失う処理能力</td></tr>
              <tr><th scope="row">CPU が飽和し、セッションやアップロードなどの状態を台の外に置いている</th><td>台数（スケールアウト）</td><td>台数 × ワーカー数 × プールの上限</td></tr>
              <tr><th scope="row">メモリーが上限に近く、CPU に余裕がある</th><td>メモリーの大きい実行環境、または割り当ての削減</td><td>RSS の増え方（時間とともに増え続けないか）</td></tr>
              <tr><th scope="row">MySQL の実行中のスレッドやロック待ちが多い</th><td>Web は増やさない。SQL と索引を直す</td><td>DB のスケールアップや読み取り用のレプリカ（データを複製した読み取り専用の DB）</td></tr>
            </tbody>
          </table></div>
          <p>Web を複数台にすると、アップロードやセッションを1台のローカルファイルに残す設計では、次の要求が別の台に届いたときに読めない場合があります。データをどこに置くか、ロードバランサーで負荷をどう分けるか、台数が減った状態でも必要な処理を行えるかを考えます。スケールアップでも1台故障で失う能力を考えます。</p>
          <p>Puma の説明書は1台（Kubernetes では1 Pod）で4ワーカー以上を勧めます。待ち行列は台ごとにできるため、1ワーカー×4台より4ワーカー×1台の方が空きワーカーに要求が渡りやすく、待ち時間が短くなるからです。<Ref n={7} /> 1ワーカー台では、LB が渡した要求は他台が空いていても待ちますが、4ワーカーなら空きが処理を始めます。<ChapterLink n={111} section="queueing" /> のシミュレーションで処理枠3つの列が1枠より待ちが短かったのと同じ関係で、台数を増やしても1台のワーカーを減らしすぎません。</p>
        </>
      ),
    },
    {
      id: "verify",
      title: "利用中の接続と待ちを見て設定を選ぶ",
      body: (
        <>
          <p>前の節までの見積もりが正しいかは、負荷をかけて確かめます。実際の利用に近い要求を送り、次の値を同じ時間帯で比べます。</p>
          <ul>
            <li>Puma の <code>backlog</code>（スレッドが空くのを待つ接続の数）</li>
            <li>Active Record のプールで使用中の接続数（<code>busy</code>）と、接続を待っているスレッド数（<code>waiting</code>）</li>
            <li>MySQL の接続数と SQL の実行状況</li>
          </ul>
          <p>接続枠を使い切った時刻と遅い応答が出た時刻が合えば、接続待ちがどう生じたかを調べられます。ただし、時刻が一致しただけで設定が原因とは決められません。接続を長く返さない処理も確認します。</p>
          <p>ワーカー数、最大スレッド数、プールの上限を一度に変えると、どの変更で良くなったか分かりません。1つずつ変え、同じ到着率（1秒あたりに届く要求数）で成功率・応答時間・完了数・メモリーを比べます。本番に適用する候補が決まったら、デプロイで台数が増える間、減った状態、ジョブが多い時間帯も上限内か確認します。</p>
          <h3>Puma のスレッド数を変えて待ちを測る</h3>
          <p>まず Rails と DB を使わない小さな実験で、待つ処理に対するスレッド効果だけを確かめます。Puma 8.0.2 と Rack 3.2.8 を使い、Rack アプリ（要求を受けてステータス・ヘッダー・本文を返す Ruby オブジェクト。Puma がこれを呼び出します）は50 ms <code>sleep</code> します。CPU を使わない待ちなので DB 待ちの代わりになります。</p>
          <Code lang="ruby" title="config.ru" code={`run lambda { |_env|
  sleep 0.05
  [200, {"content-type" => "text/plain"}, ["ok\\n"]]
}`} />
          <p>まず1スレッドの Puma を起動し、別の端末から <code>ruby load-http.rb</code> を実行します。この Puma を終了した後、同じアプリを4スレッドで起動し、同じクライアントを実行します。</p>
          <Code lang="bash" title="スレッド数を指定する起動コマンド" code={`# 1回目
puma -b tcp://127.0.0.1:9292 -t 1:1 config.ru

# 2回目（1回目を終了してから）
puma -b tcp://127.0.0.1:9292 -t 4:4 config.ru`} />
          <Code lang="ruby" title="load-http.rb" code={`require "net/http"

request = -> {
  Net::HTTP.start("127.0.0.1", 9292, nil, open_timeout: 2, read_timeout: 2) do |http|
    http.get("/")
  end
}

raise "warmup failed" unless request.call.code == "200"

start = Process.clock_gettime(Process::CLOCK_MONOTONIC)
clients = Array.new(4) do
  Thread.new do
    Array.new(10) do
      sent_at = Process.clock_gettime(Process::CLOCK_MONOTONIC)
      response = request.call
      elapsed = Process.clock_gettime(Process::CLOCK_MONOTONIC) - sent_at
      [response.code, elapsed]
    end
  end
end
results = clients.flat_map(&:value)
total = Process.clock_gettime(Process::CLOCK_MONOTONIC) - start
statuses = results.map(&:first).tally
raise "unexpected responses: #{statuses.inspect}" unless statuses == {"200" => 40}

latencies = results.map(&:last).sort
p95 = latencies.fetch((latencies.length * 0.95).ceil - 1)
printf "200s=%d, throughput=%.1f requests/s, p95=%.1f ms\\n",
       results.length, results.length / total, p95 * 1_000`} />
          <p>クライアントは予行の1回を計測対象から外し、4スレッドで各10件を送ります。各スレッドは前の応答を受け取るたびに次を送るため、到着率は応答時間で変わります。p95 には40件の応答時間を並べた38番目を使い、応答時間には TCP 接続も含みます。</p>
          <div className="table-wrap"><table>
            <caption>CPU の割り当て上限を1にした Docker コンテナ内での計測例（CRuby 4.0.9）</caption>
            <thead><tr><th scope="col">Puma のスレッド数</th><th scope="col">成功件数</th><th scope="col">1秒あたりの完了件数</th><th scope="col">p95</th></tr></thead>
            <tbody>
              <tr><th scope="row">1</th><td>40件</td><td>19.6件</td><td>205.4 ms</td></tr>
              <tr><th scope="row">4</th><td>40件</td><td>76.1件</td><td>57.5 ms</td></tr>
            </tbody>
          </table></div>
          <p>1スレッドは待ち中に次を処理できず、50 msから 1 ÷ 0.05 = 毎秒20件が上限で実測19.6件でした。4スレッドは待ちが重なり 4 ÷ 0.05 = 毎秒80件が上限で実測76.1件です。確認したのは待機だけで、Rails では Ruby 計算と DB 接続待ちのどちらが上限か測ります。</p>
          <h3>Rails と MySQL で、設定ごとの p95 と成功件数を比べる</h3>
          <p>次に <code>/articles</code> を Puma で動かし、ワーカー数とスレッド数を変えて比べます。Puma は CPU 2つ、<code>preload_app!</code> 有効、プール上限=スレッド数です。負荷側は別コンテナ（CPU 2つ）で、前の応答を待たず固定間隔で送ります（<ChapterLink n={112} section="load" />）。利用者は他人の応答を待たないため、前の実験と違って到着率を固定し、3秒で失敗と数えます。</p>
          <Code lang="ruby" title="puma.rb" code={`workers Integer(ENV.fetch("WEB_CONCURRENCY", "1"))
threads_count = Integer(ENV.fetch("RAILS_MAX_THREADS", "3"))
threads threads_count, threads_count
bind "tcp://0.0.0.0:3000"
preload_app!`} />
          <Code lang="ruby" title="load.rb（ruby load.rb 1秒あたりの件数 秒数）" code={`require "net/http"

rate, seconds = Integer(ARGV.fetch(0)), Integer(ARGV.fetch(1))
uri = URI("http://ag-113-web:3000/articles")
Net::HTTP.get(uri) # 予行

start = Process.clock_gettime(Process::CLOCK_MONOTONIC)
threads = Array.new(rate * seconds) do |i|
  at = start + i.fdiv(rate)
  sleep [at - Process.clock_gettime(Process::CLOCK_MONOTONIC), 0].max
  Thread.new do
    t0 = Process.clock_gettime(Process::CLOCK_MONOTONIC)
    code = begin
      Net::HTTP.start(uri.host, uri.port, open_timeout: 3, read_timeout: 3) { |h| h.get(uri.path).code }
    rescue => e
      e.class.name.split("::").last
    end
    [code, (Process.clock_gettime(Process::CLOCK_MONOTONIC) - t0) * 1_000]
  end
end
results = threads.map(&:value)
ok = results.select { |code, _| code == "200" }.map(&:last).sort
pct = ->(p) { ok.empty? ? 0 : ok[(ok.size * p).ceil - 1] }
printf "送信 %d件  成功 %d件  失敗 %s  成功の p50 %.0f ms  p95 %.0f ms  最大 %.0f ms\\n",
       results.size, ok.size, results.reject { |c, _| c == "200" }.map(&:first).tally, pct.(0.5), pct.(0.95), ok.last.to_f`} />
          <Code lang="text" title="実行結果（4コアのホスト、load average 3〜4。各設定を10秒ずつ）" code={`== workers=1 threads=3 pool=3 rate=100/s 10s
送信 1000件  成功 1000件  失敗 {}  成功の p50 1624 ms  p95 2724 ms  最大 2897 ms
== workers=1 threads=6 pool=6 rate=100/s 10s
送信 1000件  成功 1000件  失敗 {}  成功の p50 36 ms  p95 208 ms  最大 322 ms
== workers=2 threads=3 pool=3 rate=100/s 10s
送信 1000件  成功 1000件  失敗 {}  成功の p50 46 ms  p95 262 ms  最大 373 ms
== workers=2 threads=6 pool=6 rate=100/s 10s
送信 1000件  成功 1000件  失敗 {}  成功の p50 37 ms  p95 205 ms  最大 284 ms
== workers=1 threads=3 pool=3 rate=150/s 10s
送信 1500件  成功 254件  失敗 {"ReadTimeout" => 1246}  成功の p50 2267 ms  p95 2929 ms  最大 3002 ms
== workers=1 threads=6 pool=6 rate=150/s 10s
送信 1500件  成功 1500件  失敗 {}  成功の p50 765 ms  p95 1229 ms  最大 1253 ms
== workers=2 threads=3 pool=3 rate=150/s 10s
送信 1500件  成功 1500件  失敗 {}  成功の p50 349 ms  p95 547 ms  最大 677 ms
== workers=2 threads=6 pool=6 rate=150/s 10s
送信 1500件  成功 1500件  失敗 {}  成功の p50 38 ms  p95 330 ms  最大 472 ms`} />
          <Figure n={figure(5)} title="ワーカー数 × スレッド数ごとの p95 と成功件数" caption="上の実行結果の p95 を描いたグラフです。p95 は成功した要求だけで計算しています。1 × 3 の毎秒150件では1,500件のうち1,246件が3秒以内に応答を受け取れませんでした。">
            <LoadResultFigure />
          </Figure>
          <p>結果は前節までの見積もりで説明できます。p95 は成功した要求だけで計算しています。1×3 は3本 × 約40 ms で 3 ÷ 0.04 = 毎秒75件ほどしか処理できず、毎秒100件では待ち行列が伸びて p95 2.7秒です。1×6 はスレッド枠で 6 ÷ 0.04 = 150件/秒まで処理できますが、GVL のため1プロセスでは Ruby の計算を1件ずつしか進められず、CPU 7.4 ms なので 1 ÷ 0.0074 ≒ 135件/秒が上限です。毎秒100件は p95 208 ms、150件は上限超えで1.2秒でした。2×6 は2 CPU を使い、どちらの到着数でも最短です。毎秒150件では1×3の1,500件中1,246件が3秒を超えました。</p>
          <p>毎秒150件の1×3は成功254/1,500でした。処理能力の上限75件/秒なら10秒で約750件処理できるはずです。それでも少ないのは、クライアントが3秒で諦めた要求も Puma が先着順で処理し続けるためです。諦めた要求の処理に時間を使うほど、まだ待つ要求の応答も遅れます。タイムアウト設計につながります。</p>
          <p>最初は負荷側 CPU 1つで、2ワーカーが1×6より遅い見積もりと合わない結果でした。負荷側を CPU 2つにすると上の結果です。負荷側が先に詰まると、サーバーの差ではなくクライアントの限界を測るため、CPU とネットワークの余裕を確かめます。</p>
          <p>2 vCPU なら 2ワーカー×6スレッド（プール6）が候補で、I/O 待ちから見積もった5.5本とも合います。要求種別で I/O 待ちは違うため、主な要求の割合で同じ実験をします。</p>
        </>
      ),
    },
    {
      id: "timeouts",
      title: "Nginx・ロードバランサーのタイムアウトとの関係",
      body: (
        <>
          <p>前節ではクライアントが諦めた後も Puma が処理を続け、1×3・毎秒150件の成功は254/1,500でした。本番では、要求はブラウザーからロードバランサー、Nginx（Puma の前で要求を中継するサーバー）を通って Puma に届きます。各段は次の相手の応答を待つ時間の上限（タイムアウト）を持ちます。Nginx は諦めると504（中継先が時間内に応答しない状態）を返し、その後も Rails が最後まで処理してログに200を残す例は <ChapterLink n={25} section="timeouts" /> で確認できます。同じ要求が利用者には失敗、Rails のログでは成功に見えます。</p>
          <Figure n={figure(6)} title="タイムアウトの長さの順" caption="模式図です。棒の長さは順序を表し、実際の秒数の比ではありません。Puma 自身は要求の処理時間に上限を持ちません。">
            <TimeoutFigure />
          </Figure>
          <p>利用者に近い側を外側、MySQL に近い側を内側と呼び、図 {figure(6)} のように内側ほど上限を短くします。外側が先に諦めると、Puma のスレッドと DB 接続が受け取られない応答を作り続け、混雑しているときほどこの無駄が増えて成功件数が減ります。AWS のロードバランサーである ALB のアイドルタイムアウト（データのやり取りがないまま待つ上限）は既定60秒、Nginx の <code>proxy_read_timeout</code> も60秒です。<Ref n={8} /><Ref n={9} /> Puma は処理時間に上限がなく（<ChapterLink n={23} section="restart-timeout" />）、MySQL の <code>max_execution_time</code>（SELECT の実行時間上限）は既定0で上限なしです。<Ref n={10} /></p>
          <p>そこで内側に上限を設けます。たとえば、遅い SELECT を <code>max_execution_time</code> で打ち切り、外部 API に短い <code>open_timeout</code> と <code>read_timeout</code> を付け、<code>checkout_timeout</code> を短くする方法です。値は利用者の待てる時間、中断時のデータ不整合、再試行の有無から決めます。</p>
          <p>タイムアウトの長さは同時処理能力の見積もりにも関係します。1件が長く待つほど同時に使うスレッドと接続が増えます。外部 API が障害で30秒応答しないと毎秒10件でも 10 × 30 = 300本必要で、どんな設定でも足りません。3秒上限なら30本です。タイムアウトは障害時にスレッドと接続を使い切らないための上限です。</p>
        </>
      ),
    },
    {
      id: "tradeoffs",
      title: "判断基準とトレードオフ",
      body: (
        <>
          <p>この章の手順をまとめると、次の順に決めます。</p>
          <ol>
            <li>主な要求の CPU 時間と I/O 待ちの割合を測る。</li>
            <li>CPU コア数からワーカー数を、I/O 待ちの割合からスレッド数を見積もる。</li>
            <li>1ワーカーの RSS から、実行環境の大きさとメモリーの上限を確かめる。</li>
            <li>台数 × ワーカー数 × プールの上限とジョブのプロセスの接続を足し、MySQL の上限と比べる。</li>
            <li>同じ到着率で設定を一つずつ変えて、p95・成功件数・メモリーを比べる。</li>
            <li>タイムアウトを外側ほど長く設定する。</li>
          </ol>
          <p>スレッド増は I/O を重ねられる一方、同じプロセスの Ruby 実行が GVL を取り合い、CPU を使う要求の応答が遅れます。メモリーと接続も増えます。ワーカー増はコアを使えますが、ワーカーごとにメモリーとプールが必要です。台数増は故障の影響を小さくしますが、接続と運用の手間が増え、DB がボトルネックなら効果がありません。</p>
          <p>本書ではまず rails new が生成する設定の値（3スレッド。Puma 自体の既定は5スレッド）と、vCPU の数と同じワーカー数から始め、I/O 待ちが50%を大きく超えると測って確かめた場合だけスレッドを増やします。設計上の意見で、Rails ガイドと Puma の説明書の推奨に沿います。<Ref n={4} /><Ref n={7} /> この章の実験の数値（2×6 が最も短い p95）は I/O 待ち82%のアプリでの結果で、別のアプリにそのまま当てはまるとは限りません。</p>
          <p>関連する章（<ChapterLink n={15} section="pool">プールの仕組み</ChapterLink>、<ChapterLink n={23}>Puma の内部</ChapterLink>、<ChapterLink n={25} section="timeouts">ロードバランサーと Nginx のタイムアウト</ChapterLink>、<ChapterLink n={111}>レイテンシと待ち行列</ChapterLink>、<ChapterLink n={112}>プロファイリングとベンチマーク</ChapterLink>、<ChapterLink n={115}>容量を判断する事例</ChapterLink>）</p>
        </>
      ),
    },
  ],
  sources: [
    {
      title: "Puma README",
      publisher: "Puma",
      url: "https://github.com/puma/puma/blob/v8.0.2/README.md",
      accessed: "2026-11-27",
      version: "Puma 8.0.2",
      note: "スレッドプールとクラスタモード",
    },
    {
      title: "ConnectionPool",
      publisher: "Ruby on Rails",
      url: "https://github.com/rails/rails/blob/v8.1.4.1/activerecord/lib/active_record/connection_adapters/abstract/connection_pool.rb",
      accessed: "2026-11-27",
      version: "Rails 8.1.4.1",
      note: "接続の貸し出し、容量、チェックアウトのタイムアウト、stat",
    },
    {
      title: "Server System Variables（max_connections）",
      publisher: "MySQL",
      url: "https://dev.mysql.com/doc/refman/8.4/en/server-system-variables.html#sysvar_max_connections",
      accessed: "2026-11-27",
      version: "MySQL 8.4",
      note: "max_connections とサーバー全体の接続数、CONNECTION_ADMIN 用の1本",
    },
    {
      title: "Tuning Performance for Deployment",
      publisher: "Ruby on Rails Guides",
      url: "https://guides.rubyonrails.org/v8.1/tuning_performance_for_deployment.html",
      accessed: "2026-11-27",
      version: "Rails 8.1",
      note: "I/O 待ちの割合とスレッド数、プロセス数と CPU コア",
    },
    {
      title: "lib/sidekiq/config.rb と lib/sidekiq/cli.rb",
      publisher: "Sidekiq",
      url: "https://github.com/sidekiq/sidekiq/blob/v8.1.7/lib/sidekiq/config.rb",
      accessed: "2026-11-27",
      version: "Sidekiq 8.1.7",
      note: "concurrency の既定値 5（config.rb）、RAILS_MAX_THREADS を読む処理（cli.rb の290行目）",
    },
    {
      title: "activerecord/lib/active_record/database_configurations/hash_config.rb",
      publisher: "Ruby on Rails",
      url: "https://github.com/rails/rails/blob/v8.1.4.1/activerecord/lib/active_record/database_configurations/hash_config.rb",
      accessed: "2026-11-27",
      version: "Rails 8.1.4.1",
      note: "max_connections、pool の非推奨、両方を違う値で指定したときのエラー",
    },
    {
      title: "docs/deployment.md",
      publisher: "Puma",
      url: "https://github.com/puma/puma/blob/v8.0.2/docs/deployment.md",
      accessed: "2026-11-27",
      version: "Puma 8.0.2",
      note: "CPU コアとワーカーの比、I/O 待ち 50% とスレッド数、1台あたりのワーカー数、ワーカーのメモリー",
    },
    {
      title: "Module ngx_http_proxy_module（proxy_read_timeout）",
      publisher: "nginx",
      url: "https://nginx.org/en/docs/http/ngx_http_proxy_module.html#proxy_read_timeout",
      accessed: "2026-11-27",
      version: "nginx 1.30",
      note: "既定値 60s",
    },
    {
      title: "Application Load Balancers: Load balancer attributes",
      publisher: "AWS",
      url: "https://docs.aws.amazon.com/elasticloadbalancing/latest/application/application-load-balancers.html#load-balancer-attributes",
      accessed: "2026-11-27",
      version: "Elastic Load Balancing",
      note: "idle_timeout.timeout_seconds の既定値 60 秒",
    },
    {
      title: "Server System Variables（max_execution_time）",
      publisher: "MySQL",
      url: "https://dev.mysql.com/doc/refman/8.4/en/server-system-variables.html#sysvar_max_execution_time",
      accessed: "2026-11-27",
      version: "MySQL 8.4",
      note: "SELECT 文の実行時間の上限。既定値 0 は上限なし",
    },
    {
      title: "The /proc Filesystem（smaps_rollup）",
      publisher: "The Linux Kernel documentation",
      url: "https://docs.kernel.org/filesystems/proc.html",
      accessed: "2026-11-27",
      version: "Linux カーネルの文書",
      note: "Rss と Pss の意味",
    },
    {
      title: "Too many connections",
      publisher: "MySQL",
      url: "https://dev.mysql.com/doc/refman/8.4/en/too-many-connections.html",
      accessed: "2026-11-27",
      version: "MySQL 8.4",
      note: "max_connections + 1 の接続を受け付け、1本を CONNECTION_ADMIN 用に予約すること",
    },
  ],
}

export default chapter
