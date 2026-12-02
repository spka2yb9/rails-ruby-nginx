import { useState } from 'react'
import type { Chapter } from '../content/types'
import { chapterNumber } from '../content/label'
import { ChapterLink, Code, Figure, Ref, Term } from '../components/content'
import { Arrow, Box, Svg, T } from '../components/diagram'
import { FigureChoices } from '../visuals/study-figure'

const figure = (n: number) => `${chapterNumber(112)}-${n}`

/* ---------- 図1 問いと道具の対応 ---------- */
function ToolLadderFigure() {
  const rows: [string, string][] = [
    ['どの要求が、いつ遅いか', 'ログ・APM（件数・失敗・p95）'],
    ['その要求のどの区間か', 'Notifications・rack-mini-profiler'],
    ['その区間のどのメソッドか', 'stackprof・vernier'],
    ['どこでオブジェクトを作るか', 'memory_profiler'],
    ['直した版は速くなったか', 'Benchmark・benchmark-ips'],
    ['全体で何件処理できるか', '負荷試験の道具'],
  ]
  return (
    <Svg id={figure(1)} w={780} h={330} label="上から順に、どの要求が遅いかはログと APM、要求のどの区間かは ActiveSupport::Notifications と rack-mini-profiler、区間のどのメソッドかは stackprof と vernier、どこでオブジェクトを作るかは memory_profiler で調べる。その後、直した版が速いかを Benchmark と benchmark-ips で、全体で何件処理できるかを負荷試験で確かめる。">
      <T x={150} y={18} bold fs={12}>知りたいこと</T>
      <T x={500} y={18} bold fs={12}>使う道具</T>
      {rows.map(([q, tool], i) => (
        <g key={q}>
          <Box x={150} y={30 + i * 48} w={280} h={36} lines={q} fs={12} fill={i < 4 ? 'box' : 'box4'} />
          <Arrow x1={430} y1={48 + i * 48} x2={468} y2={48 + i * 48} />
          <Box x={470} y={30 + i * 48} w={290} h={36} lines={tool} fs={12} fill="bg" mono={i > 0 && i < 5} />
        </g>
      ))}
      <Arrow x1={110} y1={34} x2={110} y2={214} accent />
      <T x={20} y={110} fs={11} tone="acc">範囲を</T>
      <T x={20} y={128} fs={11} tone="acc">狭める</T>
      <Arrow x1={110} y1={226} x2={110} y2={310} accent />
      <T x={20} y={262} fs={11} tone="acc">直した後</T>
      <T x={20} y={280} fs={11} tone="acc">に比べる</T>
    </Svg>
  )
}

/* ---------- 図2 経過時間と割り当て数の再現性 ---------- */
function VarianceFigure() {
  const runs = [
    { label: '1回目', records: 265.4, values: 36.5 },
    { label: '2回目', records: 80.3, values: 19.2 },
  ]
  const tx = (ms: number) => ms * 1.05
  const ax = (n: number) => n / 300
  return (
    <Svg id={figure(2)} w={780} h={250} label="左は経過時間の中央値。select と map は1回目 265.4 ms、2回目 80.3 ms、pluck は 36.5 ms と 19.2 ms で、実行ごとに大きく変わった。右は割り当て数の中央値で、どちらの実行でも select と map が 90,800 個、pluck が 30,740 個で同じだった。">
      <T x={20} y={20} bold fs={12}>経過時間の中央値（10回の読み取り）</T>
      <T x={430} y={20} bold fs={12}>割り当て数の中央値</T>
      {runs.map((r, i) => {
        const y = 44 + i * 96
        return (
          <g key={r.label}>
            <T x={20} y={y + 30} fs={12}>{r.label}</T>
            <rect x={80} y={y} width={tx(r.records)} height={26} fill="var(--fig-box)" stroke="var(--fig-line)" />
            <rect x={80} y={y + 32} width={tx(r.values)} height={26} fill="var(--fig-box5)" stroke="var(--fig-line)" />
            <T x={84 + tx(r.records)} y={y + 13} fs={11}>{`${r.records} ms`}</T>
            <T x={84 + tx(r.values)} y={y + 45} fs={11}>{`${r.values} ms`}</T>
            <rect x={430} y={y} width={ax(90800)} height={26} fill="var(--fig-box)" stroke="var(--fig-line)" />
            <rect x={430} y={y + 32} width={ax(30740)} height={26} fill="var(--fig-box5)" stroke="var(--fig-line)" />
            <T x={434 + ax(90800)} y={y + 13} fs={11}>90,800</T>
            <T x={434 + ax(30740)} y={y + 45} fs={11}>30,740</T>
          </g>
        )
      })}
      <rect x={80} y={226} width={14} height={12} fill="var(--fig-box)" stroke="var(--fig-line)" />
      <T x={100} y={232} fs={11}>select + map</T>
      <rect x={200} y={226} width={14} height={12} fill="var(--fig-box5)" stroke="var(--fig-line)" />
      <T x={220} y={232} fs={11}>pluck</T>
    </Svg>
  )
}

/* ---------- 図3 1回目の遅さと YJIT の準備 ---------- */
function WarmupFigure() {
  const firstCalls = [24.01, 0.32, 0.13, 0.07, 0.07]
  const ly = (ms: number) => 200 - ((Math.log10(ms) + 2) / 4) * 160
  const interp = [42, 45, 42, 41, 40, 40, 44, 42, 40, 40]
  const yjit = [7, 4, 3, 4, 6, 15, 8, 15, 3, 4]
  const by = (ms: number) => 200 - (ms / 50) * 160
  return (
    <Svg id={figure(3)} w={780} h={250} label="左は Article.find(1) を5回続けて呼んだ時間を対数の縦軸で描いたもの。1回目は 24.01 ms、2回目は 0.32 ms、4回目以降は 0.07 ms。右は fib(27) を10回呼んだ時間で、YJIT なしは毎回 40〜45 ms、YJIT ありは1回目が 7 ms、その後は多くが 3〜8 ms。">
      <T x={20} y={18} bold fs={12}>Article.find(1) を続けて呼ぶ（縦軸は対数）</T>
      {[0.01, 0.1, 1, 10, 100].map((v) => (
        <g key={v}>
          <line x1={66} y1={ly(v)} x2={330} y2={ly(v)} stroke="var(--fig-line)" strokeOpacity={0.25} />
          <T x={60} y={ly(v)} fs={10} anchor="end" tone="muted">{`${v} ms`}</T>
        </g>
      ))}
      {firstCalls.map((ms, i) => (
        <g key={i}>
          <rect x={80 + i * 50} y={ly(ms)} width={34} height={200 - ly(ms)} fill={i ? 'var(--fig-box)' : 'var(--fig-box5)'} stroke="var(--fig-line)" />
          <T x={97 + i * 50} y={216} fs={10} anchor="middle" tone="muted">{`${i + 1}回目`}</T>
        </g>
      ))}
      <T x={120} y={ly(24.01) - 2} fs={11} tone="acc">24.01 ms</T>
      <T x={420} y={18} bold fs={12}>fib(27) を10回呼ぶ</T>
      {[0, 25, 50].map((v) => (
        <g key={v}>
          <line x1={446} y1={by(v)} x2={760} y2={by(v)} stroke="var(--fig-line)" strokeOpacity={0.25} />
          <T x={440} y={by(v)} fs={10} anchor="end" tone="muted">{`${v}`}</T>
        </g>
      ))}
      {interp.map((ms, i) => (
        <g key={i}>
          <rect x={452 + i * 30} y={by(ms)} width={12} height={200 - by(ms)} fill="var(--fig-box)" stroke="var(--fig-line)" />
          <rect x={465 + i * 30} y={by(yjit[i])} width={12} height={200 - by(yjit[i])} fill="var(--fig-box5)" stroke="var(--fig-line)" />
        </g>
      ))}
      <T x={452} y={216} fs={10} tone="muted">1回目</T>
      <T x={752} y={216} fs={10} anchor="end" tone="muted">10回目</T>
      <rect x={452} y={228} width={14} height={12} fill="var(--fig-box)" stroke="var(--fig-line)" />
      <T x={472} y={234} fs={11}>YJIT なし</T>
      <rect x={560} y={228} width={14} height={12} fill="var(--fig-box5)" stroke="var(--fig-line)" />
      <T x={580} y={234} fs={11}>YJIT あり（ms）</T>
    </Svg>
  )
}

/* ---------- 番号なしの図 サンプリングでスタックを記録する ---------- */
function SamplingFigure() {
  const gsub = ['render_comments', 'serialize', 'strip_tags', 'String#gsub']
  const samples = [gsub, gsub, ['render_comments', 'serialize', 'format_time', 'Time#strftime'], gsub]
  const colX = (i: number) => 40 + i * 146
  return (
    <Svg id="ch112-sampling" w={640} h={244} label="0.5 ms ごとに4回スタックを記録した模式図。1回目、2回目、4回目は下から render_comments、serialize、strip_tags、String#gsub。3回目は render_comments、serialize、format_time、Time#strftime。一番上に現れた回数（SAMPLES）は String#gsub が3、Time#strftime が1。どこかに現れた回数（TOTAL）は render_comments と serialize が4、strip_tags が3。">
      {samples.map((stack, i) => (
        <g key={i}>
          <T x={colX(i) + 64} y={24} fs={12} anchor="middle">{`${i + 1}回目（${((i + 1) * 0.5).toFixed(1)} ms）`}</T>
          {stack.map((name, level) => (
            <Box key={level} x={colX(i)} y={146 - level * 28} w={128} h={24} rx={2} lines={name} fs={11} mono fill={level === 3 ? 'box5' : 'box'} />
          ))}
          <circle cx={colX(i) + 64} cy={182} r={4} fill="var(--fig-accent)" />
        </g>
      ))}
      <Arrow x1={30} y1={182} x2={598} y2={182} />
      <T x={604} y={182} fs={11} tone="muted">時間</T>
      <T x={40} y={210} fs={12}>一番上に現れた回数（SAMPLES）：String#gsub 3、Time#strftime 1</T>
      <T x={40} y={232} fs={12}>どこかに現れた回数（TOTAL）：render_comments 4、serialize 4、strip_tags 3</T>
    </Svg>
  )
}

/* ---------- 図4 フレームグラフ ---------- */
function FlameGraphFigure() {
  const s = 740 / 244
  const top = (level: number) => 46 + (6 - level) * 30
  const frames: { level: number; start: number; n: number; label: string; fill?: 'box' | 'box5' | 'box4' | 'bg'; fs?: number }[] = [
    { level: 0, start: 0, n: 216, label: '<main> から Integer#times まで（5段をまとめて表示）', fill: 'bg' },
    { level: 0, start: 216, n: 28, label: 'GC（28）', fill: 'box4' },
    { level: 1, start: 0, n: 216, label: 'Object#render_comments（216）' },
    { level: 1, start: 216, n: 16, label: 'sweep', fill: 'box4', fs: 10 },
    { level: 1, start: 232, n: 12, label: 'mark', fill: 'box4', fs: 10 },
    { level: 2, start: 0, n: 203, label: 'Array#map（203）' },
    { level: 2, start: 203, n: 13, label: 'JSON', fs: 10 },
    { level: 3, start: 0, n: 203, label: 'render_comments のブロック（203）' },
    { level: 3, start: 203, n: 13, label: 'C 拡張', fs: 10 },
    { level: 4, start: 0, n: 202, label: 'Object#serialize（202）' },
    { level: 5, start: 0, n: 173, label: 'Object#strip_tags（173）' },
    { level: 5, start: 173, n: 23, label: 'format_time', fs: 10 },
    { level: 6, start: 0, n: 169, label: 'String#gsub（169）', fill: 'box5' },
    { level: 6, start: 173, n: 22, label: 'strftime', fill: 'box5', fs: 10 },
  ]
  return (
    <Svg id={figure(4)} w={780} h={290} label="stackprof の CPU プロファイル 244 サンプルを描いたフレームグラフ。下の段が呼び出し元、上の段が呼び出し先で、横幅はサンプル数。render_comments が 216、その中の serialize が 202、strip_tags が 173、一番上の String#gsub が 169 で全体の 69%。format_time の上の Time#strftime は 22。右端の GC が 28。">
      <T x={20} y={20} fs={11} tone="acc">一番上に出ている幅が、そのメソッド自身が CPU を使った時間です（String#gsub は 169 / 244）</T>
      {frames.map((f) => (
        <Box key={`${f.level}-${f.start}`} x={20 + f.start * s} y={top(f.level)} w={f.n * s} h={26} rx={2} lines={f.label} fs={f.fs ?? 11}
          fill={f.fill ?? 'box'} mono={/^[A-Z<]/.test(f.label) && f.level > 0} />
      ))}
      <T x={20 + 202 * s + 4} y={top(5) + 13} fs={10} tone="muted">← serialize 自身（6）</T>
      <T x={20} y={276} fs={11} tone="muted">横幅＝サンプル数（合計 244）。下が呼び出し元、上が呼び出し先。左右の並びは時刻の順ではありません。</T>
    </Svg>
  )
}

/* ---------- 図5 クラスごとの割り当て数 ---------- */
function AllocationFigure() {
  const k = 600 / 9064
  const bars = [
    { label: 'select + map', total: 9064, parts: [['Hash', 3009, 'box5'], ['String', 2003, 'box'], ['Array', 1038, 'box4'], ['LazyAttributeSet', 1000, 'box2'], ['その他', 2014, 'bg']] as [string, number, 'box' | 'box2' | 'box4' | 'box5' | 'bg'][] },
    { label: 'pluck', total: 3058, parts: [['String', 2003, 'box'], ['Array', 1035, 'box4'], ['Hash', 5, 'box5'], ['その他', 15, 'bg']] as [string, number, 'box' | 'box2' | 'box4' | 'box5' | 'bg'][] },
  ]
  return (
    <Svg id={figure(5)} w={780} h={200} label="1,000件の題名を読む1回で作ったオブジェクトの数をクラスごとに積んだ横棒。select と map は合計 9,064 個で、Hash 3,009、String 2,003、Array 1,038、ActiveModel::LazyAttributeSet 1,000、その他 2,014。pluck は合計 3,058 個で、String 2,003、Array 1,035、Hash 5、その他 15。">
      {bars.map((b, i) => {
        let x = 130
        const y = 30 + i * 70
        return (
          <g key={b.label}>
            <T x={20} y={y + 17} fs={12} mono>{b.label}</T>
            {b.parts.map(([name, n, fill]) => {
              const w = n * k
              const el = (
                <g key={name}>
                  <rect x={x} y={y} width={Math.max(w, 1)} height={34} fill={`var(--fig-${fill})`} stroke="var(--fig-line)" strokeWidth={0.8} />
                  {w > name.length * 7 + 8 && <T x={x + w / 2} y={y + 17} fs={10} anchor="middle" mono={name !== 'その他'}>{name}</T>}
                  {w <= name.length * 7 + 8 && n >= 500 && <T x={x + w / 2} y={y - 8} fs={10} anchor="middle" mono>{name}</T>}
                </g>
              )
              x += w
              return el
            })}
            <T x={x + 8} y={y + 17} fs={11}>{`${b.total.toLocaleString('en-US')} 個`}</T>
          </g>
        )
      })}
      <T x={130} y={180} fs={11} tone="muted">String と Array はどちらにもあります。select + map だけに Hash と LazyAttributeSet（モデルの属性の入れ物）が多く出ます。</T>
    </Svg>
  )
}

/* ---------- 図6 入れ子の区間と待ち時間 ---------- */
function EventsFigure() {
  const k = 600 / 52.5
  const x = (ms: number) => 150 + ms * k
  return (
    <Svg id={figure(6)} w={780} h={230} label="export.demo の 52.50 ms の中に、load.demo 1.52 ms（その中に sql.active_record 0.55 ms）、upload.demo 50.12 ms、encode.demo 0.60 ms が順に入っている。upload.demo はほぼすべてが待ち時間で、CPU 時間は 0.06 ms。">
      {[0, 10, 20, 30, 40, 50].map((ms) => (
        <T key={ms} x={x(ms)} y={204} fs={10} anchor="middle" tone="muted">{`${ms} ms`}</T>
      ))}
      <T x={20} y={52} fs={12} mono>export.demo</T>
      <rect x={x(0)} y={40} width={52.5 * k} height={24} fill="var(--fig-bg)" stroke="var(--fig-line)" />
      <rect x={x(0)} y={40} width={2.45 * k} height={24} fill="var(--fig-box5)" stroke="none" />
      <T x={x(52.5) - 6} y={52} fs={11} anchor="end">経過 52.50 ms・CPU 2.45 ms・割り当て 6,219</T>
      <T x={20} y={102} fs={12} mono>1段下</T>
      <rect x={x(0)} y={90} width={1.52 * k} height={24} fill="var(--fig-box5)" stroke="var(--fig-line)" />
      <rect x={x(1.6)} y={90} width={50.12 * k} height={24} fill="var(--fig-box4)" stroke="var(--fig-line)" strokeDasharray="4 3" />
      <rect x={x(51.8)} y={90} width={0.6 * k} height={24} fill="var(--fig-box5)" stroke="var(--fig-line)" />
      <T x={x(26)} y={102} fs={11} anchor="middle" mono>upload.demo 50.12 ms（CPU 0.06 ms）</T>
      <T x={20} y={152} fs={12} mono>2段下</T>
      <rect x={x(0.4)} y={140} width={0.55 * k} height={24} fill="var(--fig-box)" stroke="var(--fig-line)" />
      <Arrow x1={x(0.8)} y1={176} x2={x(0.8)} y2={166} />
      <T x={x(0)} y={184} fs={11} mono>sql.active_record 0.55 ms（load.demo の中）</T>
      <Arrow x1={x(0.8)} y1={82} x2={x(0.8)} y2={89} />
      <T x={x(0)} y={74} fs={11} mono>load.demo 1.52 ms</T>
      <Arrow x1={x(52.1)} y1={128} x2={x(52.1)} y2={116} />
      <T x={x(52.5)} y={136} fs={11} anchor="end" mono>encode.demo 0.60 ms</T>
      <rect x={150} y={212} width={14} height={12} fill="var(--fig-box5)" stroke="var(--fig-line)" />
      <T x={170} y={218} fs={11}>CPU を使った時間</T>
      <rect x={300} y={212} width={14} height={12} fill="var(--fig-box4)" stroke="var(--fig-line)" strokeDasharray="3 2" />
      <T x={320} y={218} fs={11}>待ち時間（idle_time）</T>
    </Svg>
  )
}

/* ---------- 図7 閉じたモデルと開いたモデル ---------- */
function LoadModelFigure() {
  const x = (ms: number) => 160 + ms
  const closed = [0, 50, 100, 150, 200, 250, 300, 450]
  const closedLen = (s: number) => (s < 300 ? 50 : 150)
  const arrivals = Array.from({ length: 12 }, (_, i) => i * 50)
  return (
    <Svg id={figure(7)} w={780} h={250} label="上は前の応答を受け取ってから次を送る負荷のかけ方。前半は 50 ms ごとに6件送るが、後半に応答が 150 ms に延びると2件しか送らない。下は到着の間隔を決めて送るかけ方で、応答が遅くなっても 50 ms ごとに送り続けるので、サーバーの前に待つ要求が増える。">
      <T x={20} y={40} fs={12} bold>前の応答を</T>
      <T x={20} y={58} fs={12} bold>待って送る</T>
      {closed.map((s) => (
        <rect key={s} x={x(s) + 1} y={36} width={closedLen(s) - 2} height={24} rx={3} fill={s < 300 ? 'var(--fig-box)' : 'var(--fig-box5)'} stroke="var(--fig-line)" />
      ))}
      <T x={x(0)} y={80} fs={11} tone="muted">前半 300 ms で6件</T>
      <T x={x(300)} y={80} fs={11} tone="muted">応答が 150 ms に延びると後半は2件</T>
      <T x={20} y={140} fs={12} bold>到着の間隔を</T>
      <T x={20} y={158} fs={12} bold>決めて送る</T>
      {arrivals.map((a) => (
        <g key={a}>
          <line x1={x(a)} y1={126} x2={x(a)} y2={170} stroke="var(--fig-accent)" strokeWidth={2} />
        </g>
      ))}
      <T x={x(0)} y={186} fs={11} tone="muted">50 ms ごとに送り続ける（縦線が到着）</T>
      <T x={x(300)} y={206} fs={11} tone="acc">応答が延びても到着は減らず、待つ要求が増える</T>
      {[0, 100, 200, 300, 400, 500, 600].map((ms) => (
        <T key={ms} x={x(ms)} y={232} fs={10} anchor="middle" tone="muted">{`${ms} ms`}</T>
      ))}
    </Svg>
  )
}

/* ---------- 図8 負荷のかけ方を切り替える（操作できる図） ---------- */
const SLOW_AT = 400
const LOAD_END = 1200

/** 1件ずつ順に処理するサーバーに要求を送ったときの、到着・処理開始・終了の時刻（ms） */
function simulateLoad(open: boolean, slow: number) {
  const reqs: { a: number; s: number; e: number }[] = []
  let free = 0
  for (let a = 0; a < LOAD_END; ) {
    const s = Math.max(a, free)
    const e = s + (s < SLOW_AT ? 40 : slow)
    reqs.push({ a, s, e })
    free = e
    a = open ? a + 50 : e + 10
  }
  const after = reqs.filter((r) => r.a >= SLOW_AT)
  const times = after.map((r) => r.e - r.a)
  return {
    reqs,
    after: after.length,
    avg: times.reduce((x, y) => x + y, 0) / times.length,
    max: Math.max(...times),
    waiting: reqs.filter((r) => r.s >= LOAD_END).length,
  }
}

const LOAD_MODES = ['前の応答を待って送る（閉ループ）', '50 ms ごとに送る（開ループ）'] as const

function LoadModeSim() {
  const [mode, setMode] = useState(0)
  const [slow, setSlow] = useState(120)
  const results = [simulateLoad(false, slow), simulateLoad(true, slow)]
  const shown = results[mode]
  const x = (ms: number) => 150 + Math.min(ms, LOAD_END) / 2
  const rowY = (i: number) => 44 + i * 8
  return (
    <Figure
      n={figure(8)}
      title="負荷のかけ方を切り替えて、サーバーが遅くなったときの記録を比べる"
      caption="概念モデル。サーバーは1件ずつ処理し、400 ms 以降に処理を始めた要求だけ処理時間がスライダーの値、それ以前は 40 ms と仮定します。閉ループは送り手1つで、応答の10 ms 後に次を送ります。実際の道具は送り手が複数あり、Puma も並行処理するため待ちの伸び方は変わります。"
    >
      <FigureChoices label="負荷のかけ方" options={LOAD_MODES} selected={mode} onSelect={setMode} />
      <label className="sim-range">
        <span>400 ms 以降の処理時間 <output>{slow}</output> ms</span>
        <input type="range" min={40} max={200} step={10} value={slow} onChange={(e) => setSlow(e.target.valueAsNumber)} />
      </label>
      <Svg
        id={figure(8)}
        w={780}
        h={276}
        label={`${LOAD_MODES[mode]}。0〜1,200 ms に ${shown.reqs.length} 件を送った。400 ms 以降に届いた要求は ${shown.after} 件で、応答時間の平均は ${Math.round(shown.avg)} ms、最大は ${Math.round(shown.max)} ms。`}
      >
        <T x={20} y={18} fs={12} bold>要求ごとの待ち（破線の枠）と処理（塗り）。1行が1件で、上から届いた順</T>
        <line x1={x(SLOW_AT)} y1={36} x2={x(SLOW_AT)} y2={rowY(24)} stroke="var(--fig-accent)" strokeDasharray="4 3" />
        <T x={x(SLOW_AT) + 6} y={34} fs={11} tone="acc">ここから遅くなる</T>
        <T x={20} y={60} fs={11} tone="muted">{`送った要求 ${shown.reqs.length} 件`}</T>
        <T x={20} y={78} fs={11} tone="muted">{`400 ms 以降 ${shown.after} 件`}</T>
        {shown.reqs.map((r, i) => (
          <g key={i}>
            {r.s > r.a && <rect x={x(r.a)} y={rowY(i)} width={x(r.s) - x(r.a)} height={6} fill="none" stroke="var(--fig-line)" strokeDasharray="2 2" />}
            {r.s < LOAD_END && <rect x={x(r.s)} y={rowY(i)} width={Math.max(1, x(r.e) - x(r.s))} height={6} fill={r.s < SLOW_AT ? 'var(--fig-box)' : 'var(--fig-box5)'} stroke="var(--fig-line)" />}
          </g>
        ))}
        <line x1={x(0)} y1={rowY(24) + 4} x2={x(LOAD_END)} y2={rowY(24) + 4} stroke="var(--fig-line)" />
        {[0, 400, 800, 1200].map((ms) => (
          <T key={ms} x={x(ms)} y={rowY(24) + 18} fs={10} anchor="middle" tone="muted">{`${ms.toLocaleString('en-US')} ms`}</T>
        ))}
      </Svg>
      <div className="table-wrap" aria-live="polite">
        <table>
          <thead>
            <tr>
              <th scope="col">負荷のかけ方</th>
              <th scope="col">400 ms 以降に届いた要求</th>
              <th scope="col">その応答時間（平均／最大）</th>
              <th scope="col">1,200 ms の時点で待っている要求</th>
            </tr>
          </thead>
          <tbody>
            {results.map((r, i) => (
              <tr key={i}>
                <th scope="row">{LOAD_MODES[i]}</th>
                <td>{r.after} 件</td>
                <td>{`${Math.round(r.avg).toLocaleString('en-US')} ／ ${Math.round(r.max).toLocaleString('en-US')} ms`}</td>
                <td>{r.waiting} 件</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Figure>
  )
}

const chapter: Chapter = {
  number: 112,
  part: 10,
  title: "Rails のプロファイリングとベンチマーク",
  summary: "遅い処理の内訳を調べ、候補を絞ってから、条件をそろえた計測で改善を確かめます。",
  goals: [
    "ログ、計測イベント、プロファイル、ベンチマークを目的に応じて選ぶ",
    "CPU 時間・経過時間・割り当てを区別し、ウォームアップ・GC・キャッシュの影響を除いて比べる",
    "stackprof のフレームグラフと memory_profiler の出力を読む",
    "比較の条件と計測結果の適用範囲を記録する",
  ],
  prerequisites: [111],
  sections: [
    {
      id: "observe",
      title: "どの区間に時間がかかるかを観測する",
      body: (
        <>
          <p>記事一覧の API が遅いときは、すぐにコードを書き換えるのではなく、まず時間の使い道を調べます。原因が SQL なら Ruby を直しても応答は速くならないからです。調べ方は2種類あります。</p>
          <p><Term en="profiling">プロファイリング</Term>は実行中の処理を観測し、どのメソッドや処理に時間やメモリーを使ったかを調べる作業です。「1回の要求の 300 ms のうち、どのメソッドに何 ms 使ったか」に答えます。道具をプロファイラー、結果をプロファイルと呼びます。<Term en="benchmark">ベンチマーク</Term>は入力と条件を決めて実行し、処理時間や完了件数を測る作業で、「書き換える前と後で、同じ処理に何 ms かかるか」に答えます。一覧 API では、プロファイルで候補を探し、ベンチマークで前後を比べます。</p>
          <p>調べ始めるときは、URL やリクエスト ID（要求ごとに付く番号。<ChapterLink n={28} section="rails-log" />）を手掛かりに、遅かった要求の応答時間とエラーをログから見つけます。Nginx と Rails の時間は区別します（<ChapterLink n={111} section="latency" />）。Nginx は要求を受信してから応答を送り終えるまで、Rails はアクションに入ってから応答を組み立て終えるまで測るため、Nginx の時間には Rails の時間が含まれます。足すと二重計上になります。Nginx から Rails を引いた残りが、Rails の外（通信や Puma での待ち）の目安です。</p>
          <Figure n={figure(1)} title="知りたいことと使う道具" caption="上の4段で範囲を狭め、下の2段で直した結果を確かめます。各段の道具は Docker の実行結果とともに扱います。">
            <ToolLadderFigure />
          </Figure>
          <p>図 {figure(1)} の上の4段は、上ほど広い範囲を少ない負荷で観測でき、下ほど狭い範囲を詳しく調べられます。下の2段は、直した結果を確かめるための計測です。いきなり全体にプロファイラーをかけると関係の無い処理も混ざるため、次の順に狭めます。</p>
          <ol>
            <li>ログや APM（本番の要求時間を集計するサービス。「rack-mini-profiler と本番の APM」の節で扱います）で、遅い URL を決めます。</li>
            <li>その要求の区間（SQL の実行、画面の描画など）を測り、SQL と Ruby のどちらに時間を使ったかを分けます。</li>
            <li>時間を使っていた区間だけをプロファイラーにかけ、どのメソッドかを探します。</li>
          </ol>
          <p>図のうち benchmark-ips・stackprof・vernier・memory_profiler は標準添付でない gem なので、Gemfile に追加します。</p>
          <Ref n={1} />
        </>
      ),
    },
    {
      id: "plan",
      title: "計測の前に決めること：何を・どの条件で・何回",
      body: (
        <>
          <p>計測前に、何を・どの条件で・何回測るかを決めて書き出します。決めないと、前後で条件がずれ、差が変更の効果か条件の違いか分かりません。</p>
          <div className="table-wrap"><table>
            <caption>計測の前に決めることと、その例</caption>
            <thead><tr><th scope="col">決めること</th><th scope="col">例</th><th scope="col">決めないと起きること</th></tr></thead>
            <tbody>
              <tr><th scope="row">何を測るか</th><td>経過時間、CPU 時間、割り当て数、SQL の回数、1秒あたりの完了件数</td><td>経過時間だけを比べ、待ちが減ったのか計算が減ったのか分からない</td></tr>
              <tr><th scope="row">入力とデータ</th><td>記事 1,000 件、コメント 0〜800 件の分布、本番と同じ索引</td><td>開発用の 10 件のデータでは差が出ない</td></tr>
              <tr><th scope="row">実行環境</th><td>Ruby 4.0.9、YJIT の有無、RAILS_ENV、使える CPU の数、同時に動く処理</td><td>development と production でキャッシュや YJIT の設定が違う</td></tr>
              <tr><th scope="row">状態</th><td>予行の回数、クエリキャッシュ、GC の直後か</td><td>1回目だけ遅い結果を改善前の値として使ってしまう</td></tr>
              <tr><th scope="row">回数と集計</th><td>7回繰り返して中央値、最小と最大も記録、実行順を入れ替える</td><td>1回の値が偶然の揺れか差なのか判断できない</td></tr>
            </tbody>
          </table></div>
          <p>測る値は目的に合わせます。応答を速くしたいなら経過時間を測り、中身を分けるには CPU 時間（スレッドが実際に CPU を使った時間）と残りの待ち時間を別に取ります（<ChapterLink n={111} section="constraints" />）。</p>
          <p>メモリーや GC の負担を減らしたいなら割り当て数を数えます。割り当て数は処理中に Ruby が新しく作ったオブジェクトの数で、作るほどメモリーを使い、GC（不要になったオブジェクトのメモリーを回収する処理）の仕事も増えます。</p>
          <p>RAILS_ENV の違いは大きく影響します。development はコード再読み込みのためファイルの変更確認が入ります。また Rails 8.1 の <code>load_defaults 8.1</code> は development と test で YJIT を有効にしません。<Ref n={13} /> YJIT は実行中に Ruby コードを機械語へ変換して速くする仕組みで、「ウォームアップ・GC・キャッシュの影響」の節で扱います。本番性能は production と同じ設定で測ります。</p>
          <p>回数は揺れを確かめられる数にします。この章の実験は、ほかの作業も動く4コアのホストで、CPU を1つに制限した Docker コンテナ（ruby:4.0、Ruby 4.0.9）を使いました。同じスクリプトでも経過時間は2倍以上変わることがあるため、1回で判断せず、中央値と最小・最大を記録します。</p>
        </>
      ),
    },
    {
      id: "benchmark",
      title: "変更する条件を一つに絞る",
      body: (
        <>
          <p>2つの書き方を比べるときは、入力・回数・実行環境をそろえ、違いを書き方の1点だけにします。すると時間差を書き方の違いによるものと考えられます。数行のコードを同じ入力で何度も繰り返す計測を<Term en="microbenchmark">マイクロベンチマーク</Term>と呼びます。</p>
          <p>次の例では Ruby の <code>Benchmark</code> で、1 から 10,000 までの各数を2乗して合計する map then sum と sum with block を比べます。前者は2乗した配列を作ってから合計し、後者は配列を作らずに足します。測る前に <code>raise unless</code> で結果が同じことを確かめます。違えば別の処理を比べているからです。</p>
          <p>Ruby 4.0 では <code>benchmark</code> が default gem（Ruby に同梱され Gemfile 不要）から bundled gem（同梱されるが Bundler のアプリでは Gemfile に必要）に変わりました。Rails アプリで <code>require "benchmark"</code> するには <code>gem "benchmark"</code> を Gemfile に書きます。<Ref n={10} /></p>
          <Code lang="ruby" title="bmbm.rb" code={`require "benchmark"

values = (1..10_000).to_a
raise unless values.map { |n| n * n }.sum == values.sum { |n| n * n }

Benchmark.bmbm do |bench|
  bench.report("map then sum") { 100.times { values.map { |n| n * n }.sum } }
  bench.report("sum with block") { 100.times { values.sum { |n| n * n } } }
end`} />
          <Code lang="text" title="実行結果（CPU を1つに制限したコンテナ、Ruby 4.0.9、YJIT なし、benchmark 0.5.0）" code={`Rehearsal --------------------------------------------------
map then sum     0.094788   0.000000   0.094788 (  0.107846)
sum with block   0.083065   0.000000   0.083065 (  0.085728)
----------------------------------------- total: 0.177853sec

                     user     system      total        real
map then sum     0.099047   0.000000   0.099047 (  0.121873)
sum with block   0.086423   0.000000   0.086423 (  0.129590)`} />
          <p><code>bmbm</code> は同じ処理を2回実行し、前半の Rehearsal が予行、後半が本計測です。列の意味は次のとおりです。<Ref n={3} /></p>
          <ul>
            <li>user：このプロセス自身のコードを実行するのに CPU を使った秒数</li>
            <li>system：このプロセスの依頼で OS のカーネルが働き、メモリー確保やファイル入出力などに CPU を使った秒数</li>
            <li>total：user と system の合計</li>
            <li>括弧の中の real：開始から終了までを時計で測った経過時間</li>
          </ul>
          <p>本計測の user は sum with block（0.086 秒）が map then sum（0.099 秒）より短いのに、real は逆でした。real には他処理の CPU 待ちも入るためです。計算量は user や total、待ちを含む体感は real で比べます。</p>
          <p>予行は、先に実行した処理が GC 時間など後の条件を変えることがあるためです。ただし実行順や負荷の影響は残るので、Ruby のバージョン、JIT、入力、試行回数、環境を記録し、順序を逆にした試行でも傾向を確認します。数行の計算の結果から Rails 応答全体の改善量は見積もれません。</p>
          <h3>SQL の本数が同じでも Ruby 側の費用は変わる</h3>
          <p>次は Rails のコードで、記事の題名一覧を <code>select(:title).map(&amp;:title)</code> と <code>pluck(:title)</code> で比べます。SELECT はどちらも1回で、返る配列も同じです。前者は行ごとに Article モデルを作って題名を取り、後者はモデルを作らず列値の配列を返します。<Ref n={5} /> ここでの <code>title</code> は Rails が列から作る読み取りメソッドで、独自処理はありません。</p>
          <p><code>benchmark-ar.rb</code> は Active Record 8.1.4.1 と sqlite3 2.10.2 の Ruby 4.0.9 で、<code>ruby benchmark-ar.rb</code> として実行します。内容は次のとおりです。</p>
          <ul>
            <li>メモリー上に専用の DB を作り、記事を 1,000 件入れます。2つの書き方が返す題名 1,000 件が、順序も含めて一致することを確かめます。</li>
            <li>クエリキャッシュ（同じ SQL の2回目以降を DB に問い合わせず返す仕組み）を <code>Article.uncached</code> で無効にします。</li>
            <li>読み取り10回を1試行とし、2つの書き方を7試行ずつ測ります。先に測る書き方は試行ごとに入れ替えます。</li>
            <li>経過時間は <code>Process.clock_gettime</code> の単調増加時計（時刻合わせで巻き戻らない時計）で測ります。<Ref n={6} /></li>
            <li>割り当て数は <code>GC.stat(:total_allocated_objects)</code> の差で測ります。プロセス開始からの総数なので、試行前後の差がその試行で作った数です。</li>
          </ul>
          <Code lang="ruby" title="benchmark-ar.rb" code={`require "active_record"

ActiveRecord::Base.establish_connection(adapter: "sqlite3", database: ":memory:")
ActiveRecord::Schema.verbose = false
ActiveRecord::Schema.define do
  create_table(:articles) { |table| table.string :title, null: false }
end

class Article < ActiveRecord::Base; end
Article.insert_all!(1_000.times.map { |n| { title: "Article #{n}" } })

workloads = {
  records: -> { Article.order(:id).select(:title).map(&:title) },
  values: -> { Article.order(:id).pluck(:title) }
}

def select_count(work)
  count = 0
  subscriber = ->(_name, _start, _finish, _id, payload) do
    count += 1 if payload[:sql].start_with?("SELECT") && !payload[:cached]
  end
  ActiveSupport::Notifications.subscribed(subscriber, "sql.active_record", &work)
  count
end

def measure(work)
  before = GC.stat(:total_allocated_objects)
  start = Process.clock_gettime(Process::CLOCK_MONOTONIC)
  10.times { work.call }
  elapsed_ms = (Process.clock_gettime(Process::CLOCK_MONOTONIC) - start) * 1_000
  [elapsed_ms, GC.stat(:total_allocated_objects) - before]
end

Article.uncached do
  results = workloads.values.map(&:call)
  raise "results differ" unless results[0].size == 1_000 && results[0] == results[1]

  samples = { records: [], values: [] }
  workloads.each { |name, work| puts "#{name}: SELECT=#{select_count(work)}" }
  7.times do |i|
    order = i.even? ? workloads.keys : workloads.keys.reverse
    order.each { |name| samples.fetch(name) << measure(workloads.fetch(name)) }
  end
  samples.each do |name, trials|
    times, allocations = trials.transpose
    printf "%s: median %.1f ms, median %d objects\\n",
           name, times.sort.fetch(3), allocations.sort.fetch(3)
  end
end`} />
          <Code lang="text" title="同じスクリプトを2回実行した結果（CPU を1つに制限したコンテナ、CRuby 4.0.9・JIT なし・SQLite 3.54.1）" code={`# 1回目（ホストの load average が 20 前後）
records: SELECT=1
values: SELECT=1
records: median 265.4 ms, median 90800 objects
values: median 36.5 ms, median 30740 objects

# 2回目
records: SELECT=1
values: SELECT=1
records: median 80.3 ms, median 90800 objects
values: median 19.2 ms, median 30740 objects`} />
          <Figure n={figure(2)} title="経過時間は実行ごとに変わり、割り当て数は変わらない" caption="上の2回の実行結果。経過時間はホストの混み具合で3倍以上変わったが、割り当て数は同じでした。">
            <VarianceFigure />
          </Figure>
          <p>SELECT はどちらも1回でした。モデルを作る方式は経過時間が長く、割り当て数も約3倍です。一方、経過時間は1回目 265.4 ms、2回目 80.3 ms と大きく違います。ホストの負荷で絶対値は変わるため、同じコードと入力で毎回同じ割り当て数の方が Ruby 側の仕事量を比べやすい指標です。</p>
          <p>割り当て数は試行中に作った数で、残存オブジェクト数や実使用メモリーは表しません。それらは <ChapterLink n={97} section="diagnostics">GC の計測</ChapterLink>で別に測ります。またこの経過時間は SQLite と Ruby の処理だけです。pluck に替える前に、画面がモデル定義メソッド（題名の整形など）を使っていないか確かめ、使うならモデルが必要です。DB 処理や応答生成を含む条件で改めて測ります。</p>
        </>
      ),
    },
    {
      id: "ips",
      title: "benchmark-ips で1秒あたりの実行回数を比べる",
      body: (
        <>
          <p><code>Benchmark</code> では繰り返し回数（bmbm.rb では100回）を自分で決めます。少なすぎると時計の誤差に埋もれ、多すぎると待ち時間が長くなります。benchmark-ips は回数を自動で決め、既定5秒間に実行できた回数から1秒あたりの実行回数（iterations per second、i/s）を表示します。<Ref n={7} /> 標準偏差も出すので、差が誤差の範囲かを判断できます。</p>
          <p>次の例はコメント1万件を記事ごとに数える3つの書き方です。<code>Comment</code> は id と記事 id だけの <code>Struct</code> で、記事 id は <code>Random.new(1)</code> で種を固定するため毎回同じです。測る前に3つの結果が同じことを確かめます。</p>
          <Code lang="ruby" title="ips.rb" code={`require "benchmark/ips"

Comment = Struct.new(:id, :article_id)
rng = Random.new(1)
comments = Array.new(10_000) { |i| Comment.new(i, rng.rand(1..1_000)) }

group = -> { comments.group_by(&:article_id).transform_values(&:size) }
tally = -> { comments.map(&:article_id).tally }
count = -> { comments.each_with_object(Hash.new(0)) { |c, h| h[c.article_id] += 1 } }
raise "results differ" unless [group, tally, count].map(&:call).uniq.size == 1

Benchmark.ips do |x|
  x.config(warmup: 2, time: 5)
  x.report("group_by + size") { group.call }
  x.report("map + tally") { tally.call }
  x.report("each_with_object") { count.call }
  x.compare!
end`} />
          <Code lang="text" title="実行結果（CPU を1つに制限したコンテナ、Ruby 4.0.9、benchmark-ips 2.15.1）" code={`ruby 4.0.9 (2026-10-23 revision 3e93b23afc) +PRISM [x86_64-linux]
Warming up --------------------------------------
     group_by + size    46.000 i/100ms
         map + tally    47.000 i/100ms
    each_with_object    11.000 i/100ms
Calculating -------------------------------------
     group_by + size    549.773 (±12.0%) i/s    (1.82 ms/i) -      2.760k in   5.020250s
         map + tally    476.034 (±41.8%) i/s    (2.10 ms/i) -      2.397k in   5.035358s
    each_with_object    276.585 (±40.9%) i/s    (3.62 ms/i) -      1.386k in   5.011113s

Comparison:
 group_by + size:      549.8 i/s
     map + tally:      476.0 i/s - same-ish: difference falls within error
each_with_object:      276.6 i/s - 1.99x  slower`} />
          <p>Warming up は2秒の予行で、100 ms あたりの実行回数（i/100ms）から本計測の回数を決めます。Calculating が5秒の本計測です。<code>549.773 (±12.0%) i/s</code> は毎秒約550回、±12.0% は標準偏差が値の約12%、<code>(1.82 ms/i)</code> は1回あたりの時間です。</p>
          <p>Comparison は最速に対する倍率です。map + tally は数字上 group_by + size より遅いものの、<code>same-ish: difference falls within error</code>（差が誤差の範囲内）でした。benchmark-ips は誤差の範囲が重なるとこの表示にします。この実行は ±41.8% と揺れが大きく、差があるとは言えません。each_with_object は 1.99 倍遅い表示ですが ±40.9% の揺れがあります。揺れが大きいときは、ほかの処理を止める、実行時間を延ばす、複数回で順位が同じか見る、のいずれかで確かめます。</p>
          <p>benchmark-ips は数行のコードの比較向けです。1回が数百 ms を超える処理や DB 状態が変わる処理では回数が減り、標準偏差も不安定になります。その場合は前節のように回数を決め、<code>Benchmark</code> や単調増加時計で測ります。</p>
        </>
      ),
    },
    {
      id: "warmup",
      title: "ウォームアップ・GC・キャッシュの影響",
      body: (
        <>
          <p>同じ処理でも1回目と2回目以降は大きく違うことがあります。1回目にはクラス読み込み、列情報の取得、SQL の準備、どのメソッドを呼ぶかの記憶などが入るためです。本計測前に同じ処理を実行して準備を済ませることを<Term en="warm-up">ウォームアップ</Term>と呼び、この章の「予行」がこれに当たります。</p>
          <p>1回目の準備に加え、GC とクエリキャッシュも測る時点の状態で結果を変えます。次のスクリプトで3つを順に確かめます。</p>
          <ol>
            <li><code>Article.find(1)</code> を5回続けて呼び、1回ごとの時間を表示します。</li>
            <li>1,000 件の題名を大文字にする処理を300回繰り返す仕事を5回測り、毎回の GC の回数と時間を表示します。前半はそのまま、後半は毎回 <code>GC.start</code>（その場で GC を実行するメソッド）を呼んでから測ります。</li>
            <li><code>ActiveRecord::Base.cache</code> のブロックでクエリキャッシュを有効にし、同じ SQL を2回実行します。</li>
          </ol>
          <Code lang="ruby" title="warmup.rb" code={`require "active_record"

ActiveRecord::Base.establish_connection(adapter: "sqlite3", database: ":memory:")
db = ActiveRecord::Base.connection
db.execute("CREATE TABLE articles (id INTEGER PRIMARY KEY, title TEXT NOT NULL)")
db.execute("WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 1000) INSERT INTO articles (title) SELECT 'Article ' || i FROM n")
class Article < ActiveRecord::Base; end

def ms
  t = Process.clock_gettime(Process::CLOCK_MONOTONIC)
  yield
  (Process.clock_gettime(Process::CLOCK_MONOTONIC) - t) * 1_000
end

puts "== 1. 同じ処理の1回目と2回目以降"
5.times { |i| printf "%d回目: %6.2f ms\\n", i + 1, ms { Article.find(1) } }

puts "== 2. GC の回数と時間"
titles = Article.pluck(:title)
work = -> { 300.times { titles.map(&:upcase) } }
[false, true].each do |gc_first|
  rows = 5.times.map do
    GC.start if gc_first
    count, time, pages = GC.count, GC.total_time, GC.stat(:heap_allocated_pages)
    elapsed = ms(&work)
    [elapsed, GC.count - count, (GC.total_time - time) / 1e6, GC.stat(:heap_allocated_pages) - pages]
  end
  puts gc_first ? "毎回 GC.start してから測る:" : "そのまま続けて測る:"
  rows.each { |e, c, t, pg| printf "  経過 %6.2f ms  GC %2d 回  GC の時間 %5.2f ms  増えたヒープのページ %d\\n", e, c, t, pg }
end

puts "== 3. クエリキャッシュ"
ActiveSupport::Notifications.subscribe("sql.active_record") do |event|
  next unless event.payload[:sql].include?("articles")
  printf "  %-5s %.3f ms  cached=%s\\n", event.payload[:name] || "SQL", event.duration, event.payload[:cached].inspect
end
ActiveRecord::Base.cache do
  2.times { Article.where(id: 1..100).to_a }
end`} />
          <Code lang="text" title="実行結果（CPU を1つに制限したコンテナ、Ruby 4.0.9・Active Record 8.1.4.1）" code={`== 1. 同じ処理の1回目と2回目以降
1回目:  24.01 ms
2回目:   0.32 ms
3回目:   0.13 ms
4回目:   0.07 ms
5回目:   0.07 ms
== 2. GC の回数と時間
そのまま続けて測る:
  経過 134.29 ms  GC 12 回  GC の時間 30.30 ms  増えたヒープのページ 25
  経過 113.05 ms  GC 13 回  GC の時間 14.62 ms  増えたヒープのページ 0
  経過 116.38 ms  GC 13 回  GC の時間 15.12 ms  増えたヒープのページ 0
  経過 129.43 ms  GC 12 回  GC の時間 13.65 ms  増えたヒープのページ 0
  経過 103.19 ms  GC 13 回  GC の時間 13.99 ms  増えたヒープのページ 0
毎回 GC.start してから測る:
  経過 111.41 ms  GC 12 回  GC の時間 14.29 ms  増えたヒープのページ 0
  経過 118.49 ms  GC 12 回  GC の時間 13.16 ms  増えたヒープのページ 0
  経過 185.55 ms  GC 12 回  GC の時間 14.43 ms  増えたヒープのページ 0
  経過 185.14 ms  GC 12 回  GC の時間 15.07 ms  増えたヒープのページ 0
  経過 214.03 ms  GC 12 回  GC の時間 18.44 ms  増えたヒープのページ 0
== 3. クエリキャッシュ
  Article Load 0.800 ms  cached=nil
  Article Load 0.021 ms  cached=true`} />
          <p>1つ目は1回目 24.01 ms、4回目以降 0.07 ms でした。1回目には列情報を DB から読んで属性を定義する処理などが入ります。改善前は1回目、改善後は準備済みで測ると無関係な差が出ます。逆にデプロイ直後の最初の要求を速くしたいなら、準備済みだけを測っても目的を確かめられません。</p>
          <p>2つ目は1回目だけ GC 時間が 30.30 ms で、2回目以降の約2倍でした。この試行でヒープのページが25増えています。ヒープは Ruby がオブジェクトを置く領域で、不足するとページ単位で広がり、必要な大きさになるまで GC が多く働きます。2回目以降は GC の回数も時間もほぼ同じなのに、経過時間は 103〜214 ms と変わりました。<code>GC.start</code> の有無ではなくホストの負荷によるものです。GC の影響を見るときは経過時間と GC の回数・時間を一緒に記録します。仕組みは <ChapterLink n={97} section="gc" /> で扱います。</p>
          <p>3つ目は <code>ActiveRecord::Base.cache</code> の中で同じ SQL を2回実行し、2回目は <code>cached=true</code> で DB に問い合わせていません。Rails の要求内ではクエリキャッシュが既定で有効なので、同じ処理を繰り返すベンチマークは2回目以降 DB 時間を含みません。<code>benchmark-ar.rb</code> の <code>Article.uncached</code> はこのためです。</p>
          <h3>YJIT の準備</h3>
          <p>Ruby は通常、ソースを Ruby 命令列に変換し、1つずつ読んで実行します。YJIT はよく呼ばれるコードを実行中に CPU が直接実行できる機械語へ変換し、以後はそれを実行するので読み取りの手間が減ります。実行中に機械語へ変換する仕組みを JIT コンパイラーと呼びます（<ChapterLink n={97} section="jit" />）。</p>
          <p>変換は実行中に進むため、YJIT 有効時の計測は変換前後で時間が変わります。次の例は fib(27) を10回呼び、YJIT なしとありを比べます。</p>
          <Code lang="ruby" title="yjit.rb（ruby yjit.rb と ruby --yjit yjit.rb で実行）" code={`def fib(n) = n < 2 ? n : fib(n - 1) + fib(n - 2)

times = 10.times.map do
  t = Process.clock_gettime(Process::CLOCK_MONOTONIC)
  fib(27)
  (Process.clock_gettime(Process::CLOCK_MONOTONIC) - t) * 1_000
end
puts "YJIT=#{RubyVM::YJIT.enabled?}: #{times.map { |t| format('%.0f', t) }.join(' ')} ms"`} />
          <Code lang="text" title="実行結果（CPU を1つに制限したコンテナ、Ruby 4.0.9）" code={`YJIT=false: 42 45 42 41 40 40 44 42 40 40 ms
YJIT=true: 7 4 3 4 6 15 8 15 3 4 ms`} />
          <Figure n={figure(3)} title="1回目の遅さと YJIT の準備" caption="上の2つの実行結果。左の縦軸は対数です。YJIT ありの 15 ms はホスト負荷による揺れと考えられます。">
            <WarmupFigure />
          </Figure>
          <p>YJIT ありは1回目 7 ms、その後は多くが 3〜4 ms で、1回目の中で変換が進んでいます。メソッド呼び出しの多い計算なので差が大きく出ました。DB 応答待ちが長い Rails の要求では、YJIT は Ruby コードだけを速くし DB 待ちは変わらないため差は小さくなります。効果はウォームアップ後と起動直後を分けて記録します。</p>
        </>
      ),
    },
    {
      id: "profile",
      title: "CPU・経過時間・割り当てを見る",
      body: (
        <>
          <p>この節の stackprof と vernier はサンプリング型プロファイラーです。スタックは、ある時点で実行中のメソッドと呼び出し元をさかのぼって並べたもので、<code>render_comments</code> → <code>serialize</code> → <code>strip_tags</code> の最中なら下からその順に積まれ、一番上が実行中のメソッドです。</p>
          <p>一定間隔（たとえば 0.5 ms）ごとにスタックを記録し、1回分をサンプルと呼びます。時間を多く使うメソッドほど多くのサンプルに現れるので、サンプル数から時間の使い道が分かります。全呼び出しを記録するより実行を遅くしにくい一方、結果は呼び出し回数ではなくサンプルへの出現回数です。</p>
          <Figure title="サンプリングでスタックを記録する" caption="模式図。render.rb の処理を 0.5 ms ごとに4回記録した場合。各列の下が呼び出し元、一番上が記録時の実行メソッドです。SAMPLES と TOTAL は stackprof の出力にある列名です。">
            <SamplingFigure />
          </Figure>
          <p>StackProf には記録の間隔を何で数えるかによって3つのモードがあります。<Ref n={2} /></p>
          <ul>
            <li><code>:cpu</code>：CPU 時間で数えます。CPU 使用中だけ時計が進むので、DB や外部の応答待ちは記録されません。Ruby の計算が重い場合に使います。</li>
            <li><code>:wall</code>：経過時間で数えます。待ち時間も記録するため、接続先の待ちを含めて調べたいときに使います。</li>
            <li><code>:object</code>：オブジェクトを一定の数だけ作るごとに記録します。大量の一時オブジェクトを作っていると見られる処理で、どこで割り当てが起きたかを調べます。</li>
          </ul>
          <p>DB や外部サービスの待ちは、プロファイラーでは内部の内訳まで分かりません。接続先の計測値も使って切り分けます。</p>
          <h3>stackprof で CPU を使ったメソッドを探す</h3>
          <p>render.rb はコメント2,000件を JSON にし、<code>render_comments</code> が各件に <code>serialize</code> を適用します。<code>serialize</code> は HTML タグを除く <code>strip_tags</code> と日時を整える <code>format_time</code> を呼びます。stackprof_cpu.rb は1回予行した後、100回の呼び出しを <code>StackProf.run</code> で記録し、メソッド別に集計します。</p>
          <Code lang="ruby" title="render.rb" code={`require "json"
require "time"

Comment = Struct.new(:id, :body, :created_at)
COMMENTS = Array.new(2_000) do |i|
  Comment.new(i, "<p>コメント #{i} です。<b>Ruby</b> の話</p>" * 5, Time.at(1_700_000_000 + i * 60))
end

def strip_tags(html) = html.gsub(/<[^>]+>/, "")
def format_time(time) = time.strftime("%Y年%m月%d日 %H:%M")
def serialize(comment)
  { id: comment.id, body: strip_tags(comment.body), created_at: format_time(comment.created_at) }
end
def render_comments(comments) = JSON.generate(comments.map { |c| serialize(c) })`} />
          <Code lang="ruby" title="stackprof_cpu.rb" code={`require "stackprof"
require_relative "render"

render_comments(COMMENTS) # 予行
profile = StackProf.run(mode: :cpu, interval: 500, raw: true) do
  100.times { render_comments(COMMENTS) }
end
File.binwrite("stackprof-cpu.dump", Marshal.dump(profile))
StackProf::Report.new(profile).print_text(false, 8)`} />
          <Code lang="text" title="実行結果（CPU を1つに制限したコンテナ、Ruby 4.0.9、stackprof 0.2.28）" code={`==================================
  Mode: cpu(500)
  Samples: 244 (0.00% miss rate)
  GC: 28 (11.48%)
==================================
     TOTAL    (pct)     SAMPLES    (pct)     FRAME
       169  (69.3%)         169  (69.3%)     String#gsub
        22   (9.0%)          22   (9.0%)     Time#strftime
        16   (6.6%)          16   (6.6%)     (sweeping)
        13   (5.3%)          13   (5.3%)     JSON::Ext::Generator::State.generate
        12   (4.9%)          12   (4.9%)     (marking)
       202  (82.8%)           6   (2.5%)     Object#serialize
       173  (70.9%)           4   (1.6%)     Object#strip_tags
       216  (88.5%)           1   (0.4%)     Object#render_comments`} />
          <p><code>interval: 500</code> は CPU 時間 500 マイクロ秒ごとの採取で、244 サンプルが集まりました。SAMPLES はそのメソッドがスタックの一番上にいた回数、TOTAL はスタックのどこかにいた回数です。<code>String#gsub</code> は両方 169 で全体の 69.3%、<code>Object#serialize</code> は TOTAL 202 でも SAMPLES 6 で、時間の大半を呼び出し先で使っています。GC の 28 サンプル（11.48%）は GC 処理中の採取で、(marking) と (sweeping) の合計です。</p>
          <p>改修候補は <code>strip_tags</code> の <code>gsub</code> です。<code>format_time</code>（<code>Time#strftime</code> の22サンプル）を速くしても全体の約9%にしか効きません（<ChapterLink n={111} section="amdahl" />）。</p>
          <h3>フレームグラフの読み方</h3>
          <p>上の表はメソッド別合計で、呼び出し元は分かりません。呼び出し関係も見るには<Term en="flame graph">フレームグラフ</Term>を使います。<code>raw: true</code> でサンプルごとのスタックが残り、<code>stackprof --d3-flamegraph stackprof-cpu.dump &gt; flamegraph.html</code> でブラウザー用 HTML を作れます。<Ref n={2} /> 次の図は同じ244サンプルの集計です。</p>
          <Figure n={figure(4)} title="stackprof の CPU プロファイルのフレームグラフ" caption="上の raw データを print_stackcollapse で集計した図。最下段の5フレーム（<main>、StackProf.run、ブロック、Integer#times、ブロック）は1つにまとめています。">
            <FlameGraphFigure />
          </Figure>
          <p>フレームグラフは下が呼び出し元、上が呼び出し先で、箱の横幅がサンプル数です。左右は時刻順ではなく、同じ呼び出し元の中でまとまっています。</p>
          <p>幅の広い箱を上へたどると、render_comments → map のブロック → serialize → strip_tags → gsub です。箱の上に何も載っていない部分がそのメソッド自身の CPU 時間で、gsub は幅いっぱい、serialize は右端の6サンプルです。</p>
          <p>採取自体が実行時間に影響することもあるので、範囲と期間を限定し、比較条件をそろえます。間隔より短い処理は現れないか回数が実際の割合とずれるため、結論前にサンプル数（この例は244）が十分か確かめます。</p>
          <h3>vernier で GVL と GC の待ちも記録する</h3>
          <p>vernier は Ruby 3.3 以降で使えるサンプリング型プロファイラーで、複数スレッドのスタックを記録でき、次の時間も記録します。<Ref n={9} /></p>
          <ul>
            <li>GVL の取得待ち：GVL は1プロセスで Ruby コードを実行できるスレッドを同時に1つに限る仕組みです（<ChapterLink n={111} section="constraints" />）。ほかのスレッドの実行中は順番を待ちます。</li>
            <li>GC の停止：GC が動いている間、プログラムが止まっていた時間です。</li>
            <li>待機：スリープや I/O の応答などを待っていた時間です。</li>
          </ul>
          <p>結果は JSON に保存し、Firefox Profiler をもとにした vernier.prof などの画面で、フレームグラフや時刻順のスタックを見ます。同じ <code>render_comments</code> を記録しました。</p>
          <Code lang="ruby" title="vernier_run.rb" code={`require "vernier"
require "json"
require_relative "render"

render_comments(COMMENTS) # 予行
Vernier.profile(out: "vernier.json") do
  100.times { render_comments(COMMENTS) }
end
data = JSON.parse(File.read("vernier.json"))
thread = data.fetch("threads").first
puts "形式: #{data.dig("meta", "product")}  スレッド数: #{data["threads"].size}  サンプル数: #{thread.dig("samples", "length")}"
puts "記録したマーカーの種類: #{thread.dig("stringArray").grep(/GVL|GC/).uniq.first(6).join(", ")}"`} />
          <Code lang="text" title="実行結果（Ruby 4.0.9、vernier 1.12.0。出力の vernier.json は 79 KB）" code={`形式: Ruby/Vernier  スレッド数: 1  サンプル数: 1622
記録したマーカーの種類: GC end sweeping, GC pause, GC start, GC end marking`} />
          <p>vernier は既定で経過時間に基づくため、stackprof の <code>:cpu</code> より多い 1,622 サンプルでした。GC の開始・停止はマーカーとして同じ時間軸に並びます。Puma のように複数スレッドが動き、GVL 待ちを調べたいときは vernier、1スレッドの CPU 使用箇所だけなら stackprof の出力が短く読めます。</p>
        </>
      ),
    },
    {
      id: "memory",
      title: "memory_profiler で割り当てを数える",
      body: (
        <>
          <p>「変更する条件を一つに絞る」の benchmark-ar.rb では、select + map が pluck の約3倍のオブジェクトを作りました。どのクラスをどの行で作ったかは memory_profiler で調べられます。ブロック中の割り当てを、作られた数（allocated）と終了後も残る数（retained）に分け、gem・ファイル・行・クラス別に集計します。<Ref n={8} /></p>
          <p>memory.rb は同じ1,000件の articles を作り、2つの書き方を1回ずつ <code>MemoryProfiler.report</code> で実行して、割り当て数・量と上位4クラスを表示します。最後に pluck の作成場所を上位3件表示します。</p>
          <Code lang="ruby" title="memory.rb" code={`require "active_record"
require "memory_profiler"

ActiveRecord::Base.establish_connection(adapter: "sqlite3", database: ":memory:")
ActiveRecord::Schema.verbose = false
ActiveRecord::Schema.define { create_table(:articles) { |t| t.string :title, null: false } }
class Article < ActiveRecord::Base; end
Article.insert_all!(1_000.times.map { |n| { title: "Article #{n}" } })

work = {
  "select + map" => -> { Article.order(:id).select(:title).map(&:title) },
  "pluck" => -> { Article.order(:id).pluck(:title) },
}
work.each_value(&:call) # 予行

Article.uncached do
  work.each do |name, job|
    report = MemoryProfiler.report { job.call }
    printf "== %s: 割り当て %d 個（%.1f KB）、残った %d 個\\n", name,
           report.total_allocated, report.total_allocated_memsize / 1024.0, report.total_retained
    report.allocated_objects_by_class.first(4).each { |row| printf "   %-28s %6d\\n", row[:data], row[:count] }
  end
  puts "== pluck の詳細（allocated objects by location の上位3件）"
  report = MemoryProfiler.report { work.fetch("pluck").call }
  report.allocated_objects_by_location.first(3).each do |row|
    printf "   %6d  %s\\n", row[:count], row[:data].sub(%r{\\A/usr/local/bundle/gems/}, "")
  end
end`} />
          <Code lang="text" title="実行結果（Ruby 4.0.9、Active Record 8.1.4.1、memory_profiler 1.1.0）" code={`== select + map: 割り当て 9064 個（1058.9 KB）、残った 0 個
   Hash                           3009
   String                         2003
   Array                          1038
   ActiveModel::LazyAttributeSet   1000
== pluck: 割り当て 3058 個（140.5 KB）、残った 0 個
   String                         2003
   Array                          1035
   Hash                              5
   ActiveRecord::Relation            3
== pluck の詳細（allocated objects by location の上位3件）
     2000  sqlite3-2.10.2-x86_64-linux-gnu/lib/sqlite3/statement.rb:159
     1000  activemodel-8.1.4.1/lib/active_model/type/string.rb:39
        2  activerecord-8.1.4.1/lib/active_record/connection_adapters/sqlite3/database_statements.rb:123`} />
          <Figure n={figure(5)} title="1回の読み取りで作ったオブジェクトのクラス別の数" caption="上の実行結果を描いた図です。その他は表示した上位4クラス以外の合計です。">
            <AllocationFigure />
          </Figure>
          <p>1回の読み取りで、select + map は 9,064 個、pluck は 3,058 個を作りました。<code>benchmark-ar.rb</code> の10回分 90,800 個と 30,740 個の約10分の1で一致します。差の大半は Hash と <code>ActiveModel::LazyAttributeSet</code>（行ごとのモデルの属性入れ物）で、メモリー量は 1,058.9 KB と 140.5 KB、約7.5倍です。</p>
          <p>pluck も行ごとに3個作っています。sqlite3 gem の <code>statement.rb</code>:159（<code>val = step</code>。1行を配列と文字列で受け取る）が2,000個、Active Model の <code>type/string.rb</code>:39（<code>::String.new(value)</code>。型変換の複製）が1,000個です。さらに減らすには取得する行や列を減らします。</p>
          <p>retained はどちらも0個でした。返した配列が呼び出し元で使われず捨てられるためです。retained が多い場合は、キャッシュやクラス変数などに参照が残っている可能性があり、メモリーが増え続ける原因を調べる手掛かりになります。memory_profiler はすべての割り当てを記録して実行時間を数倍以上に延ばすので、本番で常時かけず、開発環境の特定処理で使います。Ruby の割り当てと保持の測り方は <ChapterLink n={97} section="diagnostics" /> にあります。</p>
        </>
      ),
    },
    {
      id: "notifications",
      title: "ActiveSupport::Notifications で区間の時間を取る",
      body: (
        <>
          <p>プロファイラーはメソッド単位ですが、「記事を読む」「外部に送る」のような仕事のまとまりの時間を知りたいことがあります。その用途には ActiveSupport::Notifications を使います。</p>
          <p>Rails はアクションを1つ処理したときや SQL を1本実行したときに、その区間名と時間を通知します。SQL なら <code>sql.active_record</code> で文と時間を通知します。この通知を<Term>計測イベント</Term>と呼び、通知することを「発行する」、受け取るブロックの登録を「購読する」と言います。自分のコードも <code>ActiveSupport::Notifications.instrument</code> で発行し、<code>subscribe</code> で購読できます。<Ref n={1} /> 仕組みとイベント一覧は <ChapterLink n={22} section="notifications" /> にあり、ここでは受け取った値を見ます。</p>
          <p>Rails 8.1 のイベント（<code>ActiveSupport::Notifications::Event</code>）は、次の値を持ちます。<Ref n={11} /></p>
          <ul>
            <li><code>duration</code>：区間の経過時間</li>
            <li><code>cpu_time</code>：その区間でスレッドが CPU を使った時間</li>
            <li><code>idle_time</code>：経過時間から CPU 時間を引いた時間</li>
            <li><code>allocations</code>：その区間の割り当て数</li>
            <li><code>gc_time</code>：その区間で GC に使った時間</li>
          </ul>
          <p>次の <code>export_titles</code> は、全体の <code>export.demo</code> の中で3つの区間を順に発行します。<code>load.demo</code> で題名を読み、<code>upload.demo</code> で外部送信を待ち、<code>encode.demo</code> で JSON にします。外部送信は 50 ms の <code>sleep</code> で代用しました。</p>
          <Code lang="ruby" title="notify.rb" code={`require "active_record"
require "json"

ActiveRecord::Base.establish_connection(adapter: "sqlite3", database: ":memory:")
ActiveRecord::Schema.verbose = false
ActiveRecord::Schema.define { create_table(:articles) { |t| t.string :title, null: false } }
class Article < ActiveRecord::Base; end
Article.insert_all!(1_000.times.map { |n| { title: "Article #{n}" } })

# 自分のコードの区間に名前を付けて、イベントを発行する
def export_titles
  ActiveSupport::Notifications.instrument("export.demo", format: "json") do
    titles = ActiveSupport::Notifications.instrument("load.demo") { Article.order(:id).pluck(:title) }
    ActiveSupport::Notifications.instrument("upload.demo") { sleep 0.05 } # 外部への送信を待つ代わり
    ActiveSupport::Notifications.instrument("encode.demo") { JSON.generate(titles.map { |t| { title: t.upcase } }) }
  end
end

export_titles # 予行
ActiveSupport::Notifications.subscribe(/\\.demo\\z|\\Asql\\.active_record\\z/) do |event|
  printf "%-18s 経過 %6.2f ms  CPU %5.2f ms  待ち %5.2f ms  割り当て %5d  GC %4.2f ms\\n",
         event.name, event.duration, event.cpu_time, event.idle_time, event.allocations, event.gc_time
end
export_titles`} />
          <Code lang="text" title="実行結果（CPU を1つに制限したコンテナ、Ruby 4.0.9、Active Support 8.1.4.1。3回実行した3回目）" code={`sql.active_record  経過   0.55 ms  CPU  0.55 ms  待ち  0.00 ms  割り当て  2010  GC 0.00 ms
load.demo          経過   1.52 ms  CPU  1.51 ms  待ち  0.00 ms  割り当て  3124  GC 0.00 ms
upload.demo        経過  50.12 ms  CPU  0.06 ms  待ち 50.06 ms  割り当て     0  GC 0.00 ms
encode.demo        経過   0.60 ms  CPU  0.60 ms  待ち  0.00 ms  割り当て  3002  GC 0.00 ms
export.demo        経過  52.50 ms  CPU  2.45 ms  待ち 50.06 ms  割り当て  6219  GC 0.00 ms`} />
          <Figure n={figure(6)} title="入れ子のイベントと待ち時間" caption="上の実行結果を時間の順に描いた図です。イベントは終わった順に通知されるので、出力では内側のイベントが先に並びます。">
            <EventsFigure />
          </Figure>
          <p>イベントは終了順に通知されるため、内側の <code>sql.active_record</code>、<code>load.demo</code> の順に出て、外側の <code>export.demo</code> が最後です。外側の値は内側を含み、<code>export.demo</code> の割り当て 6,219 は <code>load.demo</code> の 3,124 と <code>encode.demo</code> の 3,002 などの合計です。入れ子の値を足して全体を求めてはいけません。</p>
          <p><code>upload.demo</code> は経過 50.12 ms のうち CPU 0.06 ms で、ほぼすべて待ちです。速くするには Ruby ではなく送信先の応答時間や送り方を変える必要があります。<code>idle_time</code> には、ほかのスレッドが GVL を持っていた時間やホスト CPU が混んでいた時間も含まれます。最初の実行では <code>load.demo</code> の待ちが 49 ms と出ました。I/O 待ちと CPU 待ちはこの値だけでは区別できないため、何回か実行して確かめます。</p>
          <p>一時的に購読するには <code>ActiveSupport::Notifications.subscribed</code> を使います。<code>benchmark-ar.rb</code> の <code>select_count</code> は、ブロック実行中だけ <code>sql.active_record</code> を購読して SELECT を数えます。イベントにはペイロードという付加情報のハッシュが付き、<code>sql.active_record</code> にはキャッシュ応答（<code>cached: true</code>）やテーブル構造の問い合わせ（<code>name: "SCHEMA"</code>）も含まれるため、目的に合わせて除外します。購読中は同じプロセスのほかのスレッドの発行分も受け取ります。区間の時間をログや監視サービスへ送る方法は <ChapterLink n={25} /> で扱います。</p>
        </>
      ),
    },
    {
      id: "reading-results",
      title: "計測値から次に調べる場所を決める",
      body: (
        <>
          <p>例として、一覧の応答が 300 ミリ秒かかり、<code>sql.active_record</code> の合計が 180 ミリ秒だったとします。同じ形の短い問い合わせが数十回あるなら N+1 を疑い、関連をまとめて読む方法を検討します。1つの問い合わせが大半を占めるなら、その実行計画やデータの分布を調べます。合計が同じでも選ぶ改修は異なります。</p>
          <p>300 − 180 = 120 ミリ秒を「SQL 以外にかかった時間」と言えるのは、二重計上やほかの要求の時間が混ざっていない場合だけです。SQL を含む <code>load.demo</code> と中の <code>sql.active_record</code> を両方足したり、購読中に別スレッドが実行した SQL を数えたりすると、180 ミリ秒は実際より大きくなります。重なりを取り除いた残りに画面描画・接続待ち・外部通信が含まれるなら、それぞれをさらに測ります。</p>
          <p>残った 120 ミリ秒で CPU 時間が長ければ stackprof の <code>:cpu</code>、CPU が短く待ちが長ければ <code>:wall</code> や vernier で待ち先を調べます。割り当てが多く GC 時間も長ければ、memory_profiler で割り当ての多い行を探します。<code>cpu_time</code>・<code>idle_time</code>・<code>allocations</code>・<code>gc_time</code> が道具選びの材料です。</p>
          <p>初回だけ遅い場合は、定数読み込み、DB 接続、各層のキャッシュ準備が原因の場合があります。通常時の比較で事前実行をするなら、その回数と条件も記録します。デプロイ直後の応答を改善したいなら、準備済みだけを測っても目的の達成は分かりません。</p>
        </>
      ),
    },
    {
      id: "tools",
      title: "rack-mini-profiler と本番の APM",
      body: (
        <>
          <p>ここまでの道具は特定の処理をスクリプトやコンソールで調べるものでした。画面を開いたときの内訳は rack-mini-profiler で見られます。Rack のミドルウェアとして組み込み、要求ごとの処理時間と SQL を HTML の隅に表示します。<code>?pp=flamegraph</code> で stackprof のフレームグラフ、<code>?pp=profile-memory</code> で memory_profiler の割り当てを表示します。<Ref n={12} /> 導入と Bullet などとの使い分けは <ChapterLink n={28} section="profiling" /> で扱っています。</p>
          <p>本番ではデータ量、同時に届く要求、キャッシュ状態が実際の値になります。本番の遅い要求は APM（Application Performance Monitoring）で調べます。New Relic、Datadog、Skylight などがあります。</p>
          <p>APM はサービス提供の gem（エージェント）をアプリに入れて使います。Ruby のエージェントは Rails の計測イベントを購読して要求ごとの区間時間を集めます（<ChapterLink n={22} section="notifications" />）。画面にはアクション別の件数・失敗・応答時間の分布が表示され、サービスによっては一部の要求でスタックもサンプリングします。</p>
          <p>APM では費用と負荷、データの扱い、抽出を事前に確かめます。エージェントは要求ごとに処理を加え、送信量に応じて料金がかかります。SQL 文やパラメーターに個人情報が含まれる場合は送信前に伏せます。すべての要求を記録しない設定では、まれな遅い要求が残らないことがあります。OpenTelemetry のような共通形式で要求を区間ごとに記録したトレースを送る方法は <ChapterLink n={25} /> で扱います。</p>
          <div className="table-wrap"><table>
            <caption>道具ごとの用途と、使う環境</caption>
            <thead><tr><th scope="col">道具</th><th scope="col">分かること</th><th scope="col">使う環境</th><th scope="col">実行への負荷</th></tr></thead>
            <tbody>
              <tr><th scope="row">APM</th><td>どの要求が、いつ、どれだけ遅いか</td><td>本番</td><td>小〜中（抽出の設定による）</td></tr>
              <tr><th scope="row">ActiveSupport::Notifications</th><td>名前を付けた区間の時間・CPU・割り当て</td><td>本番・開発</td><td>小（購読する処理による）</td></tr>
              <tr><th scope="row">rack-mini-profiler</th><td>画面1つ分の区間と SQL、必要に応じてフレームグラフ</td><td>開発・検証</td><td>中</td></tr>
              <tr><th scope="row">stackprof・vernier</th><td>時間を使ったメソッド</td><td>開発・検証（本番は限定して）</td><td>小〜中（採取の間隔による）</td></tr>
              <tr><th scope="row">memory_profiler</th><td>割り当てと保持の場所・クラス</td><td>開発</td><td>大</td></tr>
              <tr><th scope="row">Benchmark・benchmark-ips</th><td>2つの書き方の速さの差</td><td>開発・検証</td><td>計測専用</td></tr>
            </tbody>
          </table></div>
          <p>負荷の欄は本書での目安です。実際の負荷はアプリと設定で変わるため、本番で新しい道具を有効にする前後で応答時間と CPU 使用率を比べます。</p>
        </>
      ),
    },
    {
      id: "load",
      title: "HTTP の計測と SQL の実行計画を使い分ける",
      body: (
        <>
          <p>SQL の改善では、テーブルの件数や値の分布を本番に近づけてから実行計画を見ます。MySQL の <code>EXPLAIN</code> は実行手順を決めるオプティマイザーが選んだ計画を表示し、<code>EXPLAIN ANALYZE</code> は文を実際に実行して時間や読んだ行数を示します。<Ref n={4} /> 実行する場合は DB への影響と負荷を確認し、調査用のデータで確かめます。読み方は <ChapterLink n={37} /> で扱います。</p>
          <p>アプリ全体の性能は負荷試験で確かめます。多数の要求を送り続け、応答時間や完了件数の変化を測る試験です。到着率（1秒あたりの要求数）、同時接続数、要求の種類と割合、継続時間を指定し、負荷を少しずつ上げると、待ちが増え始める条件を確認できます。</p>
          <p>送り方は2つあります。前の応答を受けてから次を送る方式を<Term en="closed-loop">閉ループ</Term>、応答と関係なく決めた間隔で送る方式を<Term en="open-loop">開ループ</Term>と呼びます。図 {figure(7)} は送り手が1つの場合の2方式です。</p>
          <Figure n={figure(7)} title="前の応答を待って送る試験と、到着の間隔を決めて送る試験" caption="模式図。1つの送り手が 50 ms ごとに送ります。前の応答を待つ方式はサーバーが遅くなると送る数が減り、待ち時間の増え方が実際より小さく見えます。">
            <LoadModelFigure />
          </Figure>
          <p>閉ループでは同時に存在する要求が送り手の数を超えず、サーバーが遅くなると送る数も減るため、要求が並ぶ状態を作れません。開ループは利用者がサーバーの状態と関係なく到着する本番に近く、<ChapterLink n={111} section="queueing" /> の待ち行列の伸びを再現できます。方式は結果と一緒に記録します。Rails ガイドは、自作スクリプトではなく負荷試験用プログラムを使い、本番と同等のハードウェアでウォームアップを含めて測ることを勧めています。<Ref n={14} /> Puma の設定実験は <ChapterLink n={113} section="verify" /> で扱います。</p>
          <p>図 {figure(8)} では2方式を切り替えて、サーバーが遅くなったときの記録を比べられます。閉ループは遅くなると送る要求が減り、応答時間は処理時間と同じままです。開ループは到着数が変わらず、処理時間が送る間隔の 50 ms を超えると後に届いた要求ほど長く待ちます。閉ループだけを見ると、到着の減少に気付かず悪化を小さく見積もります。</p>
          <LoadModeSim />
        </>
      ),
    },
    {
      id: "record",
      title: "計測結果の記録と、判断基準・トレードオフ",
      body: (
        <>
          <p>計測結果は同じ条件で測り直せる形で残します。数値だけでは半年後に条件が分からないため、プルリクエストや作業記録に次の項目を書きます。</p>
          <Code lang="text" title="計測の記録の例（この章の pluck の比較）" code={`目的: 記事の題名一覧で、モデルを作らない方式の効果を確かめる
仮説: select + map を pluck にすると、割り当て数と経過時間が減る
対象: Article.order(:id).select(:title).map(&:title) → .pluck(:title)
データ: 記事 1,000 件（SQLite のメモリー上の DB）、題名はすべて一致することを確認
環境: ruby:4.0 コンテナ、CPU 1つに制限、Ruby 4.0.9、YJIT なし、Active Record 8.1.4.1
状態: 予行 1回、クエリキャッシュ無効（uncached）、実行順を交互に入れ替え
手順: ruby benchmark-ar.rb を2回実行（スクリプトは作業記録に添付）
結果: 割り当て数の中央値 90,800 → 30,740（2回とも同じ）
      経過時間の中央値 265.4 → 36.5 ms（1回目）、80.3 → 19.2 ms（2回目）
注意: 経過時間はホストの負荷で3倍以上変わった。比率は 4〜7 倍で揺れた
結論: 題名だけを使う画面では pluck に替える。モデルのメソッドを使う画面には当てはまらない`} />
          <p>結論には適用範囲も書きます。この例は SQLite で 1,000 件を読んだ結果なので、MySQL で 10 万件を読む画面に同じ倍率が出るとは限りません。条件が違う場面で同じ数字を根拠に使うのを防げます。</p>
          <h3>判断基準とトレードオフ</h3>
          <p>道具は知りたい範囲で選びます。遅い要求が分からない段階でプロファイラーをかけると、無関係な結果が多く出ます。広い範囲を安い道具で絞り、狭い範囲を詳しい道具で調べると、計測時間と実行への負荷を抑えられます。</p>
          <p>ベンチマークの結果は比べた条件の中でだけ成り立ちます。2倍速い書き方でも、対象が要求全体の 1% なら応答はほとんど変わりません（<ChapterLink n={111} section="amdahl" />）。改修候補はプロファイルで時間を使っていた場所から選び、ベンチマークで効果を確かめます。本書では、読みやすさを下げる書き換えを、要求全体の一定割合（たとえば 10% 以上）を占めると確認できた場所に限ることを勧めます。これは設計上の意見で、割合はチームで決めます。</p>
          <p>経過時間、CPU 時間、割り当て数は揺れ方が違います。割り当て数は再現しやすく小さな差も確かめられますが、体感の速さそのものではありません。経過時間は体感に近い一方、環境で大きく揺れます。両方を記録し、割り当て数で変更の効果を、経過時間で利用者への影響を確かめます。</p>
          <p>関連する章：性能の指標と待ち行列は <ChapterLink n={111} />、Puma と DB の同時処理能力は <ChapterLink n={113} />、N+1 の見つけ方と直し方は <ChapterLink n={13} section="n-plus-one" />、計測してから直す進め方の事例は <ChapterLink n={22} />、Ruby の GC と割り当ては <ChapterLink n={97} /> にあります。</p>
        </>
      ),
    },
  ],
  sources: [
    {
      title: "Active Support Instrumentation",
      publisher: "Ruby on Rails",
      url: "https://guides.rubyonrails.org/v8.1/active_support_instrumentation.html",
      accessed: "2026-11-27",
      version: "Rails 8.1",
      note: "計測イベントと購読",
    },
    {
      title: "StackProf README",
      publisher: "StackProf",
      url: "https://github.com/tmm1/stackprof/blob/v0.2.28/README.md",
      accessed: "2026-11-27",
      version: "stackprof 0.2.28",
      note: "cpu・wall・object のモード、interval、raw と d3-flamegraph",
    },
    {
      title: "Benchmark",
      publisher: "Ruby",
      url: "https://github.com/ruby/benchmark",
      accessed: "2026-11-27",
      version: "benchmark 0.5.0（Ruby 4.0 の bundled gem）",
      note: "bmbm の予行と、user・system・total・real の列",
    },
    {
      title: "EXPLAIN Statement",
      publisher: "MySQL",
      url: "https://dev.mysql.com/doc/refman/8.4/en/explain.html",
      accessed: "2026-11-27",
      version: "MySQL 8.4",
      note: "計画および実行時の情報",
    },
    {
      title: "ActiveRecord::Calculations#pluck",
      publisher: "Ruby on Rails",
      url: "https://github.com/rails/rails/blob/v8.1.4.1/activerecord/lib/active_record/relation/calculations.rb",
      accessed: "2026-11-27",
      version: "Rails 8.1.4.1",
      note: "未読込の Relation で、選択した列を取得して型を変換する処理",
    },
    {
      title: "Process.clock_gettime",
      publisher: "Ruby Documentation",
      url: "https://docs.ruby-lang.org/en/4.0/Process.html#method-c-clock_gettime",
      accessed: "2026-11-27",
      version: "Ruby 4.0",
      note: "経過時間の差を求めるための単調増加時計",
    },
    {
      title: "benchmark-ips README",
      publisher: "benchmark-ips",
      url: "https://github.com/evanphx/benchmark-ips/blob/v2.15.1/README.md",
      accessed: "2026-11-27",
      version: "benchmark-ips 2.15.1",
      note: "1秒あたりの実行回数、標準偏差、warmup と time の設定、compare!",
    },
    {
      title: "memory_profiler README",
      publisher: "memory_profiler",
      url: "https://github.com/SamSaffron/memory_profiler/blob/v1.1.0/README.md",
      accessed: "2026-11-27",
      version: "memory_profiler 1.1.0",
      note: "allocated と retained、gem・ファイル・行・クラスごとの集計",
    },
    {
      title: "Vernier README",
      publisher: "Vernier",
      url: "https://github.com/jhawthorn/vernier/blob/v1.12.0/README.md",
      accessed: "2026-11-27",
      version: "vernier 1.12.0",
      note: "Ruby 3.3 以上、複数スレッド・GVL・GC・待機の記録、結果の表示",
    },
    {
      title: "NEWS for Ruby 4.0.0",
      publisher: "Ruby Documentation",
      url: "https://docs.ruby-lang.org/en/4.0/NEWS_md.html",
      accessed: "2026-11-27",
      version: "Ruby 4.0",
      note: "benchmark が default gem から bundled gem になったこと",
    },
    {
      title: "activesupport/lib/active_support/notifications/instrumenter.rb",
      publisher: "Ruby on Rails",
      url: "https://github.com/rails/rails/blob/v8.1.4.1/activesupport/lib/active_support/notifications/instrumenter.rb",
      accessed: "2026-11-27",
      version: "Rails 8.1.4.1",
      note: "Event の duration・cpu_time・idle_time・allocations・gc_time",
    },
    {
      title: "rack-mini-profiler README",
      publisher: "MiniProfiler",
      url: "https://github.com/MiniProfiler/rack-mini-profiler",
      accessed: "2026-11-27",
      version: "README",
      note: "pp=flamegraph と pp=profile-memory、stackprof と memory_profiler の利用",
    },
    {
      title: "railties/lib/rails/application/configuration.rb",
      publisher: "Ruby on Rails",
      url: "https://github.com/rails/rails/blob/v8.1.4.1/railties/lib/rails/application/configuration.rb",
      accessed: "2026-11-27",
      version: "Rails 8.1.4.1",
      note: "load_defaults 8.1 で config.yjit を Rails.env.local? でない環境だけ true にする",
    },
    {
      title: "Tuning Performance for Deployment",
      publisher: "Ruby on Rails Guides",
      url: "https://guides.rubyonrails.org/v8.1/tuning_performance_for_deployment.html",
      accessed: "2026-11-27",
      version: "Rails 8.1",
      note: "負荷試験の道具、本番と同等の環境、ウォームアップ、平均ではなくパーセンタイル",
    },
  ],
}

export default chapter
