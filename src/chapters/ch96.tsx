import { useState } from 'react'
import { figureNumber } from '../content/label'
import type { Chapter } from '../content/types'
import { Callout, ChapterLink, Code, Figure, Ref, Term } from '../components/content'
import { Arrow, Box, Svg, T } from '../components/diagram'
import { Stepper } from '../sims/Stepper'
import { FigureChoices } from '../visuals/study-figure'

const GH = 'https://github.com/rails/rails/blob/v8.1.4.1'
const RD = 'https://docs.ruby-lang.org/en/4.0'

/* ---------- 図 1 Enumerable のメソッドが each を呼ぶ順 ---------- */
function EnumerableFigure() {
  const lanes = [
    { x: 110, label: '呼び出し側' },
    { x: 390, label: 'Enumerable#map' },
    { x: 650, label: 'ArticleList#each' },
  ]
  const yields = [
    { y: 130, v: '"Ruby"', r: '"ruby"' },
    { y: 165, v: '"Rails"', r: '"rails"' },
    { y: 200, v: '"HTTP"、"SQL"', r: '"http"、"sql"' },
  ]
  return (
    <Svg id={figureNumber(96, 1)} w={780} h={305}
      label="list.map(&:downcase) を呼ぶと、Enumerable の map が ArticleList の each を呼ぶ。each は Ruby、Rails、HTTP、SQL を1つずつ yield し、map は受け取った値を小文字にして結果の配列に追加する。each が終わると、map は配列を呼び出し側に返す。ArticleList が定義したのは each だけで、map は Enumerable のメソッド">
      {lanes.map((lane) => (
        <g key={lane.label}>
          <T x={lane.x} y={20} anchor="middle" bold fs={12} mono={lane.x > 200}>{lane.label}</T>
          <line x1={lane.x} y1={32} x2={lane.x} y2={278} stroke="var(--fig-line)" strokeDasharray="4 4" />
        </g>
      ))}
      <T x={250} y={52} anchor="middle" fs={11} mono>list.map(&amp;:downcase)</T>
      <Arrow x1={110} y1={62} x2={388} y2={62} />
      <T x={520} y={87} anchor="middle" fs={11}>each を呼ぶ（map のブロックを渡す）</T>
      <Arrow x1={390} y1={97} x2={648} y2={97} />
      {yields.map((item) => (
        <g key={item.y}>
          <T x={520} y={item.y - 8} anchor="middle" fs={11} mono>{`yield ${item.v}`}</T>
          <Arrow x1={650} y1={item.y} x2={392} y2={item.y} />
          <T x={384} y={item.y + 12} anchor="end" fs={10.5} tone="muted">{`${item.r} を結果に追加`}</T>
        </g>
      ))}
      <T x={520} y={227} anchor="middle" fs={11} tone="muted">each が終わる</T>
      <Arrow x1={650} y1={237} x2={392} y2={237} dashed />
      <T x={250} y={256} anchor="middle" fs={11} mono>{'["ruby", "rails", "http", "sql"]'}</T>
      <Arrow x1={390} y1={266} x2={112} y2={266} accent />
      <T x={20} y={294} fs={11} tone="muted">ArticleList が定義したのは each だけ。map・select・find などは Enumerable が each を呼んで実現する</T>
    </Svg>
  )
}

/* ---------- 図 3 reduce と each_with_object の途中の値 ---------- */
function AccumulatorFigure() {
  const sums = [['sum = 0', '初期値'], ['20', '0 + 20'], ['28', '20 + 8'], ['42', '28 + 14'], ['73', '42 + 31（戻り値）']]
  const hashes = [['（空）'], ['ruby: 20'], ['ruby: 20', 'rails: 8'], ['ruby: 20', 'rails: 8', 'web: 14'], ['ruby: 51', 'rails: 8', 'web: 14']]
  return (
    <Svg id={figureNumber(96, 3)} w={780} h={270}
      label="reduce(0) では、ブロックの戻り値が次の sum になり、0、20、28、42、73 と変わって 73 が戻り値になる。each_with_object(Hash.new(0)) では、同じ1つの Hash を書き換え続け、最後に ruby 51、rails 8、web 14 になった Hash が戻り値になる。each_with_object(0) で sum += と書くと、変数 sum に新しい値を代入するだけなので、戻り値は 0 のまま">
      <T x={20} y={18} bold fs={12} mono>{'reduce(0) { |sum, a| sum + a.views }'}</T>
      <T x={330} y={18} fs={11} tone="muted">ブロックの戻り値が次の sum になる</T>
      {sums.map((lines, i) => (
        <g key={i}>
          <Box x={20 + i * 150} y={30} w={130} h={44} lines={lines} fs={12} subTone="muted" fill={i === 4 ? 'box5' : 'box'} accent={i === 4} />
          {i < 4 && <Arrow x1={150 + i * 150} y1={52} x2={168 + i * 150} y2={52} />}
        </g>
      ))}
      <T x={20} y={102} bold fs={12} mono>{'each_with_object(Hash.new(0)) { |a, views| views[a.category] += a.views }'}</T>
      <T x={20} y={120} fs={11} tone="muted">同じ1つの Hash を書き換え続け、最後にその Hash を返す</T>
      {hashes.map((lines, i) => (
        <g key={i}>
          <Box x={20 + i * 150} y={132} w={130} h={58} lines={lines} fs={11} mono fill={i === 4 ? 'box5' : 'box4'} accent={i === 4} />
          {i < 4 && <Arrow x1={150 + i * 150} y1={161} x2={168 + i * 150} y2={161} />}
        </g>
      ))}
      <T x={20} y={222} bold fs={12} mono>{'each_with_object(0) { |a, sum| sum += a.views }  # => 0'}</T>
      <T x={20} y={244} fs={11} tone="muted">sum += は変数 sum に新しい Integer を代入するだけで、each_with_object が持っている 0 は変わらない</T>
    </Svg>
  )
}

/* ---------- 図 4 通常の評価と lazy の評価の順 ---------- */
function LazyOrderFigure() {
  const eager = ['sel 1', 'sel 2', 'sel 3', 'sel 4', 'sel 5', 'sel 6', 'map 2', 'map 4', 'map 6']
  const lazy = ['sel 1', 'sel 2', 'map 2', 'sel 3', 'sel 4', 'map 4']
  const cell = (label: string, i: number, y: number) => (
    <Box key={`${y}-${i}`} x={250 + i * 58} y={y} w={54} h={30} lines={label} fs={11} mono fill={label.startsWith('map') ? 'box5' : 'box'} />
  )
  return (
    <Svg id={figureNumber(96, 4)} w={780} h={200}
      label="(1..6) に select と map と first(2) を続けた場合のブロックの実行順。通常は select のブロックが 1 から 6 まで6回動いてから、map のブロックが 2、4、6 で3回動く。lazy を付けると、select 1、select 2、map 2、select 3、select 4、map 4 の順に1要素ずつ流れ、2件そろった時点で止まる">
      <T x={20} y={32} fs={12}>通常</T>
      <T x={20} y={50} fs={11} tone="muted" mono>select→map→first(2)</T>
      {eager.map((label, i) => cell(label, i, 26))}
      <T x={20} y={92} fs={12}>.lazy を付けた場合</T>
      <T x={20} y={110} fs={11} tone="muted" mono>lazy.select→map→first(2)</T>
      {lazy.map((label, i) => cell(label, i, 86))}
      <Box x={250 + 6 * 58} y={86} w={110} h={30} lines="2件そろって終了" fs={11} dashed fill="none" />
      <T x={20} y={150} fs={11} tone="muted">sel は select のブロック、map は map のブロックの1回の実行。数字はブロックに渡った要素（lazy_trace.rb の出力）</T>
      <T x={20} y={172} fs={11} tone="muted">1,000,000 要素で first(10) にすると、通常は select 1,000,000 回・map 500,000 回、lazy は select 20 回・map 10 回</T>
    </Svg>
  )
}

/* ---------- 図 6 SQL で絞る場合と Ruby で絞る場合 ---------- */
function RelationFigure() {
  const rows = [
    { y: 26, code: 'Article.where(published: true).map(&:title)', sql: ['SQL に WHERE が付く', 'published = TRUE'], result: ['3行を受け取る', 'モデル 3件'], bad: false },
    { y: 106, code: 'Article.all.select(&:published)', sql: ['SQL に WHERE がない', '全行を読む'], result: ['6行・モデル 6件', 'Ruby の select で3件に'], bad: true },
    { y: 186, code: 'Article.where(published: true).pluck(:title)', sql: ['SELECT title だけ', 'WHERE が付く'], result: ['3行を受け取る', 'モデル 0件（文字列）'], bad: false },
  ]
  return (
    <Svg id={figureNumber(96, 6)} w={780} h={285}
      label="where で絞ると SQL に WHERE が付き、公開済みの3行だけを受け取ってモデルを3件作る。all.select にブロックを渡すと WHERE のない SQL で全6行を読み、モデルを6件作ってから Ruby で3件に絞る。pluck は title の列だけを WHERE 付きで読み、モデルを作らずに文字列の配列を返す">
      {rows.map((row) => (
        <g key={row.y}>
          <Box x={20} y={row.y} w={300} h={48} lines={row.code} fs={11} mono />
          <Arrow x1={320} y1={row.y + 24} x2={348} y2={row.y + 24} />
          <Box x={350} y={row.y} w={210} h={48} lines={row.sql} fs={12} fill="box4" subTone="muted" />
          <Arrow x1={560} y1={row.y + 24} x2={588} y2={row.y + 24} />
          <Box x={590} y={row.y} w={170} h={48} lines={row.result} fs={12} fill={row.bad ? 'box5' : 'box'} accent={row.bad} subTone="muted" />
        </g>
      ))}
      <T x={20} y={258} fs={11} tone="muted">MySQL 8.4.13、articles 6行（公開済み3行）での実行結果。B の行数とモデルの数は、テーブルの全行数に応じて増える</T>
      <T x={6} y={50} fs={11} bold>A</T>
      <T x={6} y={130} fs={11} bold>B</T>
      <T x={6} y={210} fs={11} bold>C</T>
    </Svg>
  )
}

/* ---------- 図 8 begin・rescue・else・ensure の実行経路 ---------- */
function FlowFigure() {
  const cols = ['"42"（変換できる）', '"abc"（ArgumentError）', 'nil（TypeError）']
  const rows: { label: string; cells: string[] }[] = [
    { label: 'begin（変換の前）', cells: ['実行', '実行', '実行'] },
    { label: 'begin（変換の後）', cells: ['実行', '—', '—'] },
    { label: 'rescue ArgumentError', cells: ['—', '実行', '—'] },
    { label: 'else', cells: ['実行', '—', '—'] },
    { label: 'ensure', cells: ['実行', '実行', '実行'] },
    { label: 'メソッドの結果', cells: [':ok（else の値）', ':invalid（rescue の値）', '呼び出し元へ TypeError'] },
  ]
  const x0 = 200
  const cw = 190
  return (
    <Svg id={figureNumber(96, 8)} w={780} h={300}
      label="load_article に 42、abc、nil を渡したときに実行された節。42 では begin の全体、else、ensure が動き、結果は else の値 :ok。abc では begin の途中で ArgumentError が起き、rescue と ensure が動き、結果は rescue の値 :invalid。nil では TypeError が起き、対応する rescue がないので ensure だけが動いて、例外が呼び出し元へ伝わる。ensure の最後の式は結果にならない">
      {cols.map((c, i) => (
        <T key={c} x={x0 + i * cw + cw / 2} y={20} anchor="middle" fs={12} mono={false}>{c}</T>
      ))}
      {rows.map((row, r) => (
        <g key={row.label}>
          <T x={16} y={52 + r * 38} fs={12} mono={r < 5}>{row.label}</T>
          {row.cells.map((cell, i) => {
            const on = cell !== '—'
            const result = r === 5
            return (
              <g key={i}>
                <rect x={x0 + i * cw + 4} y={36 + r * 38} width={cw - 8} height={32} rx={4}
                  fill={result ? (i === 2 ? 'var(--fig-box5)' : 'var(--fig-box4)') : on ? 'var(--fig-box)' : 'none'}
                  stroke={result && i === 2 ? 'var(--fig-accent)' : 'var(--fig-line)'} strokeDasharray={on ? undefined : '3 3'} />
                <T x={x0 + i * cw + cw / 2} y={52 + r * 38} anchor="middle" fs={12} tone={on ? undefined : 'muted'}>{cell}</T>
              </g>
            )
          })}
        </g>
      ))}
      <T x={16} y={286} fs={11} tone="muted">ensure の最後の式（:ignored）はどの場合もメソッドの結果にならない（flow.rb の実行結果）</T>
    </Svg>
  )
}

/* ---------- 図（番号なし） 捕捉されなかった例外が呼び出し元へ伝わる ---------- */
function PropagationFigure() {
  const levels = [
    { y: 16, lines: ['呼び出し元', 'begin … rescue TypeError'], note: '③ rescue TypeError と型が合い、ここで捕捉する', sub: '' },
    { y: 96, lines: ['load_article(nil)', 'rescue ArgumentError … ensure'], note: '② rescue ArgumentError とは型が合わない', sub: 'ensure を実行してから load_article を抜ける' },
    { y: 176, lines: ['Integer(nil)', ''], note: '① TypeError を起こす', sub: '' },
  ]
  return (
    <Svg id="ch96-propagation" w={640} h={236}
      label="flow.rb で load_article に nil を渡したときの流れ。呼び出し元が load_article を呼び、load_article が Integer を呼ぶ。Integer が TypeError を起こす。load_article の rescue ArgumentError は型が合わないので、ensure を実行してから load_article を抜け、例外は呼び出し元へ伝わる。呼び出し元の rescue TypeError は型が合うので、そこで例外を捕捉する">
      {levels.map((lv) => (
        <g key={lv.y}>
          <Box x={20} y={lv.y} w={250} h={44} lines={lv.lines[1] ? lv.lines : lv.lines[0]} fs={12} mono subTone="muted" />
          <T x={300} y={lv.y + (lv.sub ? 17 : 27)} fs={12}>{lv.note}</T>
          {lv.sub && <T x={318} y={lv.y + 37} fs={12} tone="muted">{lv.sub}</T>}
        </g>
      ))}
      <Arrow x1={70} y1={60} x2={70} y2={94} />
      <Arrow x1={70} y1={140} x2={70} y2={174} />
      <T x={78} y={82} fs={11} tone="muted">呼ぶ</T>
      <T x={78} y={162} fs={11} tone="muted">呼ぶ</T>
      <Arrow x1={220} y1={174} x2={220} y2={142} accent />
      <Arrow x1={220} y1={94} x2={220} y2={62} accent />
      <T x={212} y={162} anchor="end" fs={11} tone="danger">TypeError</T>
      <T x={212} y={82} anchor="end" fs={11} tone="danger">TypeError</T>
    </Svg>
  )
}

/* ---------- 図 11 例外クラスの階層 ---------- */
function HierarchyFigure() {
  const outside = ['NoMemoryError', 'ScriptError（LoadError など）', 'SecurityError', 'SignalException（Interrupt など）', 'SystemExit（exit で発生）', 'SystemStackError']
  return (
    <Svg id={figureNumber(96, 11)} w={780} h={345}
      label="Exception の直下には StandardError のほか、NoMemoryError、ScriptError、SecurityError、SignalException、SystemExit、SystemStackError がある。rescue => e が捕まえるのは StandardError とその子孫だけで、ArgumentError、IndexError と KeyError と ParameterMissing、NameError と NoMethodError、TypeError、ZeroDivisionError、RuntimeError と FrozenError と Timeout::Error、JSON::ParserError、Active Record の例外、自作の例外がここに入る">
      <Box x={320} y={8} w={140} h={32} lines="Exception" fs={13} bold />
      <Arrow x1={360} y1={40} x2={140} y2={66} />
      <Arrow x1={420} y1={40} x2={515} y2={66} />
      {outside.map((name, i) => (
        <Box key={name} x={20} y={70 + i * 34} w={230} h={28} lines={name} fs={11} dashed fill="none" />
      ))}
      <T x={20} y={290} fs={11} tone="muted">rescue =&gt; e では捕まえない</T>
      <rect x={270} y={62} width={490} height={250} rx={8} fill="none" stroke="var(--fig-accent)" strokeWidth={2} />
      <Box x={290} y={72} w={450} h={30} lines="StandardError（rescue => e が捕まえる範囲）" fs={12} fill="box5" bold />
      <Box x={290} y={114} w={225} h={28} lines="ArgumentError" fs={11} mono align="start" />
      <Box x={290} y={148} w={225} h={60} lines={['IndexError', '└ KeyError', '   └ ParameterMissing（Rails）']} fs={11} align="start" />
      <Box x={290} y={214} w={225} h={44} lines={['NameError', '└ NoMethodError']} fs={11} align="start" />
      <Box x={290} y={264} w={225} h={28} lines="TypeError・ZeroDivisionError" fs={11} align="start" />
      <Box x={525} y={114} w={225} h={44} lines={['RuntimeError', '└ FrozenError・Timeout::Error']} fs={11} align="start" />
      <Box x={525} y={164} w={225} h={44} lines={['JSON::JSONError', '└ JSON::ParserError']} fs={11} align="start" />
      <Box x={525} y={214} w={225} h={44} lines={['ActiveRecord::ActiveRecordError', '└ RecordNotFound・RecordInvalid']} fs={11} align="start" />
      <Box x={525} y={264} w={225} h={28} lines="自作の例外（Payments::Error など）" fs={11} align="start" fill="box2" />
      <T x={20} y={332} fs={11} tone="muted">rescue Exception =&gt; e は左の列も捕まえるので、exit や Ctrl-C（Interrupt）による終了も止めてしまう</T>
    </Svg>
  )
}

/* ---------- 図 5（段階送り）ブロックが1回ずつ動く順 ---------- */
// lazy_trace.rb の出力の順。s は select、m は map のブロックの1回の実行、f は first(2) が配列から2件を取る処理
const EAGER = ['s1', 's2', 's3', 's4', 's5', 's6', 'm2', 'm4', 'm6', 'f']
const LAZY = ['s1', 's2', 'm2', 's3', 's4', 'm4']

function LazyPanel({ x0, title, events, k }: { x0: number; title: string; events: string[]; k: number }) {
  const done = events.slice(0, k)
  const lazy = events === LAZY
  const taken = (n: number) => n <= 4 && n % 2 === 0 && done.includes(lazy ? `m${n}` : 'f')
  const rows = [
    { name: 'select', key: (n: number) => `s${n}`, value: (n: number) => String(n % 2 === 0) },
    { name: 'map', key: (n: number) => `m${n}`, value: (n: number) => String(n * 10) },
    { name: 'first(2)', key: (n: number) => (lazy ? `m${n}` : 'f'), value: (n: number) => String(n * 10) },
  ]
  const blocks = done.filter((e) => e !== 'f').length
  const eagerNote = k < 6 ? 'select が全要素を調べ終えるまで、map は動かない' : k === 6 ? 'select が配列 [2, 4, 6] を作った' : k < 9 ? 'map が配列 [2, 4, 6] を前から処理している' : k === 9 ? 'map が配列 [20, 40, 60] を作った' : 'first(2) が先頭の2件を取り、[20, 40] を返した'
  const lazyNote = k < 3 ? 'first(2) が受け取った値：まだない' : k < 6 ? 'first(2) が受け取った値：20' : k === 6 ? '2件そろったので止まる。結果は [20, 40]' : '終わっている（要素5と6は調べない）'
  return (
    <g>
      <T x={x0} y={18} fs={12} bold>{title}</T>
      {[1, 2, 3, 4, 5, 6].map((n) => <T key={n} x={x0 + 101 + (n - 1) * 46} y={42} fs={11} anchor="middle" tone="muted">{n}</T>)}
      {rows.map((row, r) => (
        <g key={row.name}>
          <T x={x0} y={67 + r * 32} fs={11} mono>{row.name}</T>
          {[1, 2, 3, 4, 5, 6].map((n) => {
            const on = row.name === 'first(2)' ? taken(n) : done.includes(row.key(n))
            const current = on && events[k - 1] === row.key(n)
            return (
              <g key={n}>
                <rect x={x0 + 80 + (n - 1) * 46} y={54 + r * 32} width={42} height={26} rx={4}
                  fill={current ? 'var(--fig-box5)' : on ? 'var(--fig-box)' : 'none'}
                  stroke={current ? 'var(--fig-accent)' : 'var(--fig-line)'} strokeWidth={current ? 2 : 1} strokeDasharray={on ? undefined : '3 3'} />
                {on && <T x={x0 + 101 + (n - 1) * 46} y={67 + r * 32} fs={11} anchor="middle" mono>{row.value(n)}</T>}
              </g>
            )
          })}
        </g>
      ))}
      <T x={x0} y={166} fs={11.5}>{`ブロックの実行 ${blocks} 回`}</T>
      <T x={x0} y={186} fs={11} tone="muted">{lazy ? lazyNote : eagerNote}</T>
    </g>
  )
}

const lazyTexts = [
  <>どちらも select のブロックが要素1を調べます。1は奇数なので false を返します。</>,
  <>どちらも select のブロックが要素2を調べて true を返します。ここから先の順が分かれます。</>,
  <>通常の書き方では、select が次の要素3を調べます。lazy では、select を通った要素2がすぐに map へ渡って 20 になり、first(2) に届きます。</>,
  <>通常の書き方は要素4を、lazy は要素3を select で調べます。lazy は1つの要素を map まで流してから次の要素へ進みます。</>,
  <>通常の書き方は要素5を、lazy は要素4を select で調べます。通常の書き方では、map はまだ1回も動いていません。</>,
  <>通常の書き方では、select が要素6を調べ終えて、偶数だけの配列 [2, 4, 6] を作ります。lazy では要素4が map で 40 になり、first(2) に2件そろったので、ここで止まります。要素5と6は一度も調べません。</>,
  <>通常の書き方では、ここから map が配列 [2, 4, 6] を前から処理します。要素2が 20 になります。lazy はすでに終わっています。</>,
  <>map が要素4を 40 にします。</>,
  <>map が要素6を 60 にして、配列 [20, 40, 60] を作ります。60 は次の first(2) で使われませんが、通常の書き方では計算します。</>,
  <>first(2) が配列の先頭2件を取り、[20, 40] を返します。結果は lazy と同じですが、ブロックは通常の書き方が9回、lazy が6回動きました。</>,
]

const lazySteps = lazyTexts.map((text, i) => ({
  label: i < 9 ? `${i + 1}回目` : 'first(2)',
  detail: (
    <>
      <Svg id={`${figureNumber(96, 5)}-${i + 1}`} w={780} h={198}
        label={`通常の書き方とlazyで、select・map・first(2)がそれぞれどの要素を処理したかを表にした図。${i + 1}段階目。`}>
        <LazyPanel x0={10} title="通常（select → map → first(2)）" events={EAGER} k={i + 1} />
        <LazyPanel x0={400} title=".lazy を付けた場合" events={LAZY} k={i + 1} />
      </Svg>
      <p>{text}</p>
    </>
  ),
}))

/* ---------- 図 10 例外の有無と種類で変わる経路（選ぶと通る節が光る） ---------- */
type Clause = 'begin' | 'rescueArg' | 'rescueTemp' | 'else' | 'ensure'
const CLAUSES: { key: Clause; y: number; h: number; lines: string[] }[] = [
  { key: 'begin', y: 28, h: 58, lines: ['begin', '  attempts += 1', '  value = 処理(input)  # ここで例外が起きる'] },
  { key: 'rescueArg', y: 94, h: 40, lines: ['rescue ArgumentError', '  :invalid'] },
  { key: 'rescueTemp', y: 142, h: 58, lines: ['rescue TemporaryFailure', '  retry if attempts < 3', '  raise'] },
  { key: 'else', y: 208, h: 40, lines: ['else', '  :ok'] },
  { key: 'ensure', y: 256, h: 40, lines: ['ensure', '  後片付け'] },
]
const PATHS: { option: string; trace: [Clause, string][]; result: string; text: string }[] = [
  {
    option: '例外なし',
    trace: [['begin', 'begin（1回目）：最後まで進む'], ['else', 'else：:ok を結果にする'], ['ensure', 'ensure：後片付け']],
    result: '結果は :ok（else の値）',
    text: '例外が起きないので begin の最後まで進み、else と ensure が動きます。結果は begin の最後の式ではなく、else の最後の式 :ok です。',
  },
  {
    option: 'ArgumentError',
    trace: [['begin', 'begin（1回目）：ArgumentError'], ['rescueArg', 'rescue ArgumentError：:invalid'], ['ensure', 'ensure：後片付け']],
    result: '結果は :invalid（rescue の値）',
    text: 'ArgumentError が起きると begin の残りを飛ばし、型が合う rescue ArgumentError に移ります。else は動きません。',
  },
  {
    option: 'TypeError（対応する rescue なし）',
    trace: [['begin', 'begin（1回目）：TypeError'], ['ensure', 'ensure：後片付け']],
    result: '呼び出し元へ TypeError が伝わる',
    text: 'TypeError に合う rescue がないので、ensure だけが動いてから、例外が呼び出し元に伝わります。',
  },
  {
    option: 'TemporaryFailure が2回',
    trace: [
      ['begin', 'begin（1回目）：TemporaryFailure'], ['rescueTemp', 'rescue TemporaryFailure：retry'],
      ['begin', 'begin（2回目）：TemporaryFailure'], ['rescueTemp', 'rescue TemporaryFailure：retry'],
      ['begin', 'begin（3回目）：最後まで進む'], ['else', 'else：:ok を結果にする'], ['ensure', 'ensure：後片付け'],
    ],
    result: '結果は :ok（else の値）',
    text: 'retry は begin の先頭に戻ります。attempts は begin の外で 0 にしているので、戻っても回数は残ります。retry で戻るときには ensure は動かず、3回目で成功して begin 全体を抜けるときに1回だけ動きます。',
  },
  {
    option: 'TemporaryFailure が3回',
    trace: [
      ['begin', 'begin（1回目）：TemporaryFailure'], ['rescueTemp', 'rescue TemporaryFailure：retry'],
      ['begin', 'begin（2回目）：TemporaryFailure'], ['rescueTemp', 'rescue TemporaryFailure：retry'],
      ['begin', 'begin（3回目）：TemporaryFailure'], ['rescueTemp', 'rescue TemporaryFailure：raise'], ['ensure', 'ensure：後片付け'],
    ],
    result: '呼び出し元へ TemporaryFailure が伝わる',
    text: '3回目も失敗すると、attempts が 3 なので retry せず、引数なしの raise で同じ例外を伝え直します。呼び出し元へ伝わる前に、ensure が1回だけ動きます。',
  },
]

function ExceptionPathFigure() {
  const [selected, setSelected] = useState(0)
  const path = PATHS[selected]
  const retried = path.trace.some(([, t]) => t.endsWith('retry'))
  return (
    <Figure n={figureNumber(96, 10)} title="例外の有無と種類で変わる経路（選ぶと通る節が光る）" caption="flow.rb の load_article に retry.rb の再試行を足した形の概念モデルです。経路は同じ形のメソッドを Ruby 4.0.9 で5つの場合について実行して確かめました。実際のコードでは再試行の前に待ち時間を入れ、例外を記録します。">
      <FigureChoices label="begin の中で起きること" options={PATHS.map((p) => p.option)} selected={selected} onSelect={setSelected} />
      <Svg id={figureNumber(96, 10)} w={780} h={330} label={`${path.option}の場合、${path.trace.map(([, t]) => t).join('、')}の順に動き、${path.result}。`}>
        <T x={24} y={14} fs={11.5} mono>attempts = 0</T>
        {CLAUSES.map((c) => {
          const order = path.trace.flatMap(([k], i) => (k === c.key ? [i + 1] : []))
          return (
            <g key={c.key}>
              <Box x={20} y={c.y} w={330} h={c.h} lines={c.lines} fs={11.5} mono align="start"
                fill={order.length ? 'box5' : 'none'} accent={order.length > 0} dashed={!order.length} />
              {order.length > 0 && <T x={362} y={c.y + c.h / 2} fs={12} bold>{order.join('・')}</T>}
            </g>
          )
        })}
        <T x={24} y={312} fs={11.5} mono>end</T>
        {retried && <Arrow d="M20,171 L8,171 L8,57 L18,57" accent />}
        <T x={430} y={14} fs={12} bold>実行の順</T>
        {path.trace.map(([, t], i) => <T key={i} x={430} y={40 + i * 24} fs={11.5}>{`${i + 1}  ${t}`}</T>)}
        <T x={430} y={40 + path.trace.length * 24 + 8} fs={12} bold tone={path.result.startsWith('呼び出し元') ? 'danger' : undefined}>{path.result}</T>
      </Svg>
      <p aria-live="polite">{path.text}</p>
    </Figure>
  )
}

const chapter: Chapter = {
  number: 96,
  part: 1,
  title: 'Enumerable と例外処理',
  summary: '記事の一覧から条件に合うものを選び、変換し、集計するメソッドを Ruby 4.0.9 で動かします。同じ書き方が ActiveRecord::Relation ではどんな SQL になるかを MySQL で確かめ、処理できなかった場合に例外をどこで捕捉し、Rails でどのステータスコードを返すかを考えます。',
  goals: [
    'each を定義したクラスに Enumerable を include すると map や select が使える仕組みを説明できる',
    '選択、変換、集計のメソッドを、戻り値と途中の値から使い分ける',
    'Relation で SQL を使って絞る場合と、配列にしてから Ruby で絞る場合の違いを SQL のログで確かめられる',
    'begin・rescue・else・ensure・retry の実行順と、例外クラスの階層をもとに捕捉する範囲を決める',
    '独自の例外クラスを定義し、rescue_from で例外ごとのステータスコードを返せる',
  ],
  prerequisites: [95, 4],
  sections: [
    { id: 'each', title: 'each をもとに一覧を処理する', body: <>
      <p>Rails では、一覧から公開済みを選ぶ、題名を取り出す、閲覧数を合計する、といった処理を <code>each</code>・<code>map</code>・<code>select</code> などで書きます。</p>
      <p><code>each</code> にブロックを渡すと、配列が要素を順に渡します。<ChapterLink n={95} section="conditions" />で見たとおり、<code>Array#each</code> はブロックの戻り値を集めず、レシーバの配列を返します。変換結果の一覧が必要な場合は <code>map</code> を使います。</p>
      <Code lang="ruby" title="each と map の戻り値（# => の後ろは p で表示した値）" code={`
titles = ["Ruby", "Rails"]
p titles.each { |title| title.downcase } # => ["Ruby", "Rails"]
p titles.map { |title| title.downcase }  # => ["ruby", "rails"]
`} />
      <p><code>downcase</code> は新しい文字列を返すので、<code>map</code> は元の配列を変えません。ただし、ブロックで <code>downcase!</code> のように書き換えるメソッドを呼ぶと元も変わります。表示用の変換では非破壊のメソッドを選びます。</p>
      <h3>Enumerable は each だけを前提にする</h3>
      <p>配列、ハッシュ、Range、Rails の検索結果など、要素を順に取り出せるオブジェクトは多数あります。<Term>Enumerable</Term> は選択・変換・集計をまとめたモジュールで、<code>each</code> を持つクラスに include すると <code>map</code> や <code>select</code> が使えます。</p>
      <p>自作クラスでは <code>include Enumerable</code> を書き（<ChapterLink n={3} section="module-include" />）、<code>each</code> を定義します<Ref n={1} />。ArticleList で確かめます。<code>each</code> の <code>yield title</code> は呼び出し側のブロックに <code>title</code> を渡し（<ChapterLink n={4} section="block-yield" />）、<code>@yielded</code> で渡した回数を数えます。</p>
      <Code lang="ruby" title="enumerable.rb" code={`
class ArticleList
  include Enumerable

  def initialize(*titles)
    @titles = titles
    @yielded = 0
  end
  attr_reader :yielded

  def each
    @titles.each do |title|
      @yielded += 1
      yield title
    end
    self
  end
end

list = ArticleList.new("Ruby", "Rails", "HTTP", "SQL")
p list.map(&:downcase)
p list.select { |t| t.length == 4 }
p list.sort_by(&:length)
p list.min_by(&:length)
p list.include?("HTTP")
p list.each_slice(2).to_a
p list.to_a
p list.yielded

list2 = ArticleList.new("Ruby", "Rails", "HTTP", "SQL")
p list2.find { |t| t.start_with?("R") }
p list2.yielded

p ArticleList.ancestors.take(3)
p ArticleList.instance_method(:map).owner
p Array.instance_method(:map).owner
p Array.instance_method(:each_slice).owner
p Hash.include?(Enumerable)
p Range.include?(Enumerable)
p Enumerable.instance_methods.size

class NoEach
  include Enumerable
end
begin
  NoEach.new.map { it }
rescue NoMethodError => e
  puts "NoMethodError: #{e.message}"
end
`} />
      <Code lang="text" title="実行結果（Ruby 4.0.9）" code={`
["ruby", "rails", "http", "sql"]
["Ruby", "HTTP"]
["SQL", "Ruby", "HTTP", "Rails"]
"SQL"
true
[["Ruby", "Rails"], ["HTTP", "SQL"]]
["Ruby", "Rails", "HTTP", "SQL"]
27
"Ruby"
1
[ArticleList, Enumerable, Object]
Enumerable
Array
Enumerable
true
true
61
NoMethodError: undefined method 'each' for an instance of NoEach
`} />
      <p>ArticleList の定義は <code>initialize</code> と <code>each</code> だけですが、<code>map</code>、<code>select</code>、<code>sort_by</code>、<code>min_by</code>、<code>include?</code>、<code>each_slice</code>、<code>to_a</code> が使えました。<code>&amp;:downcase</code> は各要素に <code>downcase</code> を呼ぶ短い書き方です。<code>ancestors</code> に Enumerable があり、<code>instance_method(:map).owner</code> は Enumerable でした。Enumerable の <code>map</code> は <code>each</code> を呼び、値を変換して配列に集めます（図 {figureNumber(96, 1)}）。</p>
      <Figure n={figureNumber(96, 1)} title="Enumerable#map が each を呼ぶ順" caption="enumerable.rb の list.map(&amp;:downcase) を時間の順に並べた模式図。Enumerable の実際の実装は C で書かれていて、内部の呼び出しはこの図より細かい。">
        <EnumerableFigure />
      </Figure>
      <p><code>yielded</code> の 27 は7つのメソッドが <code>each</code> から27回値を受け取った回数です。<code>include?("HTTP")</code> は3回で止まり、ほかの6つは4回ずつ、<code>find</code> は1回でした。必要な分だけ <code>each</code> を進めて止まれます。</p>
      <p>一方、Array の <code>map</code> の owner は Array でした。Array、Hash、Range はよく使うメソッドを、Ruby 本体と同じ C 言語で速く動くように書き直していますが、動作は Enumerable と同じです。<code>each_slice</code> のように書き直していないメソッドは Enumerable のものが使われます。</p>
      <p>Enumerable のメソッドは Ruby 4.0.9 で61個あります。<code>each</code> を定義しない NoEach で <code>map</code> を呼ぶと NoMethodError になりました。<code>{'{ it }'}</code> の <code>it</code> は、引数1つのブロックで引数を名付けずに参照する書き方です（Ruby 3.4 以降）。</p>
      <p>Hash の <code>each</code>、<code>map</code>、<code>select</code> は <code>{'hash.each { |key, value| ... }'}</code> のようにキーと値を受け取ります（<code>select</code> は Hash を、<code>map</code> は配列を返します）。</p>
    </> },
    { id: 'enumerator', title: 'ブロックを渡さない each と Enumerator', body: <>
      <p><code>each</code> や <code>map</code> をブロックなしで呼ぶと、エラーではなく Enumerator が返ります。Enumerator は要素を取り出す手順を覚えたオブジェクトで、まだ取り出していません。後からブロックを渡したり <code>next</code> で取り出したりでき<Ref n={4} />、<code>map.with_index</code> のように機能を続けられます。</p>
      <Code lang="ruby" title="enumerator.rb" code={`
titles = ["Ruby", "Rails", "HTTP"]
e = titles.each
p e.class
p e.next
p e.next
p e.next
begin
  e.next
rescue StopIteration => ex
  puts "StopIteration: #{ex.message}"
end
p titles.map.with_index(1) { |t, i| "#{i}. #{t}" }
p titles.each_with_index.to_a
p titles.each_slice(2).to_a
p titles.select.with_index { |_, i| i.even? }

class ArticleList
  include Enumerable
  def initialize(*titles) = @titles = titles
  def each
    return to_enum(:each) unless block_given?
    @titles.each { |t| yield t }
    self
  end
end
en = ArticleList.new("a", "b").each
p en.class
p en.next

fib = Enumerator.new do |y|
  a, b = 0, 1
  loop do
    y << a
    a, b = b, a + b
  end
end
p fib.take(10)
p fib.lazy.select(&:even?).first(5)
`} />
      <Code lang="text" title="実行結果（Ruby 4.0.9）" code={`
Enumerator
"Ruby"
"Rails"
"HTTP"
StopIteration: iteration reached an end
["1. Ruby", "2. Rails", "3. HTTP"]
[["Ruby", 0], ["Rails", 1], ["HTTP", 2]]
[["Ruby", "Rails"], ["HTTP"]]
["Ruby", "HTTP"]
Enumerator
"a"
[0, 1, 1, 2, 3, 5, 8, 13, 21, 34]
[0, 2, 8, 34, 144]
`} />
      <p><code>next</code> は要素を1つずつ取り出し、最後の後に呼ぶと StopIteration になります。<code>map.with_index(1)</code> は要素と1から始まる番号を渡すので「1. Ruby」を作れます。<code>select.with_index</code> も同様です。たとえば <code>titles.each</code> が返す Enumerator は、<code>titles</code> の <code>each</code> で要素を取り出す手順を覚えています。</p>
      <p>自作の <code>each</code> の先頭に <code>return to_enum(:each) unless block_given?</code> を書くと、ブロックなしで Enumerator を返せます。ないと <code>yield</code> の行で LocalJumpError になります。データベースを少しずつ読む <code>find_each</code>（「ActiveRecord::Relation と配列」の節）もブロックなしで Enumerator を返すので、<code>Article.find_each.with_index</code> と書けます<Ref n={12} />。</p>
      <p><code>Enumerator.new</code> なら <code>each</code> を持つクラスなしで作れます。ブロック内の <code>y &lt;&lt; a</code> が次の要素です。例の <code>fib</code> はフィボナッチ数を返し、<code>loop</code> は <code>break</code> まで繰り返すので終わりなく続きますが、<code>take(10)</code> で10個取れ、<code>lazy.select(...).first(5)</code> なら必要な分だけ処理します（「必要な分だけ処理する」の節）。</p>
    </> },
    { id: 'selection', title: '見つける、選ぶ、変換する', body: <>
      <p>公開済みを選ぶなら <code>select</code>、最初の1件なら <code>find</code>、あるかだけなら <code>any?</code> です。<code>find</code> と <code>any?</code> は見つかった時点で止まります。すべて使う処理で <code>find</code> を使うと1件しか返りません。</p>
      <Code lang="ruby" title="selection.rb（# => の後ろは p で表示した値）" code={`
articles = [
  { title: "Ruby", published: true, views: 20 },
  { title: "Rails", published: false, views: 8 },
  { title: "HTTP", published: true, views: 14 }
]

published = articles.select { |article| article.fetch(:published) }
p published.map { |article| article.fetch(:title) } # => ["Ruby", "HTTP"]
p articles.any? { |article| article.fetch(:views) > 15 } # => true
p articles.reject { |article| article.fetch(:published) }.size # => 1
pub, draft = articles.partition { |article| article.fetch(:published) }
p [pub.size, draft.size] # => [2, 1]
p articles.filter_map { |a| a.fetch(:title) if a.fetch(:views) > 10 } # => ["Ruby", "HTTP"]
`} />
      <p>記事には公開状態と閲覧数のキーが必ずあるものとして、なければ KeyError の <code>fetch</code> を使っています（<ChapterLink n={95} section="collections" />）。キーがない記事を下書きにするなら <code>fetch(:published, false)</code> と書き、既定値が false と分かります。</p>
      <p><code>reject</code> は <code>select</code> の逆です。<code>partition</code> は条件に合う要素と合わない要素の2配列を返し、<code>pub, draft = ...</code> のように受け取れます（多重代入）。<code>select</code> と <code>reject</code> を続けると2回たどりますが、<code>partition</code> は1回です。</p>
      <Figure n={figureNumber(96, 2)} title="同じコレクションを処理したときの戻り値" caption="空のときや該当する要素がないときの値も、呼び出し側が必要とする形に合わせる。"><div className="table-wrap"><table><thead><tr><th>欲しい結果</th><th>メソッド</th><th>該当する値がないとき</th></tr></thead><tbody>
        <tr><td>該当する全要素</td><td><code>select</code>（<code>filter</code>）</td><td><code>[]</code></td></tr>
        <tr><td>該当しない全要素</td><td><code>reject</code></td><td><code>[]</code></td></tr>
        <tr><td>該当する要素と、しない要素の組</td><td><code>partition</code></td><td><code>[[], [全要素]]</code></td></tr>
        <tr><td>最初の該当要素</td><td><code>find</code>（<code>detect</code>）</td><td>既定では <code>nil</code></td></tr>
        <tr><td>該当する要素があるか</td><td><code>any?</code></td><td><code>false</code></td></tr>
        <tr><td>全要素の変換結果</td><td><code>map</code>（<code>collect</code>）</td><td>空配列に対しては <code>[]</code></td></tr>
        <tr><td>変換結果のうち nil と false 以外</td><td><code>filter_map</code></td><td><code>[]</code></td></tr>
      </tbody></table></div></Figure>
      <p><code>filter_map</code> は nil と false 以外を集めるので、選択と変換を1回で行えます。変換後の false も除かれるため、false に意味があるなら <code>select</code> と <code>map</code> を分けます。</p>
      <p><code>select</code> のブロックの戻り値は、要素を残すかの判定にだけ使われ、結果の配列には入りません。題名を返しても元のハッシュ全体が残ります。題名だけなら <code>select</code> の後に <code>map</code>、または <code>filter_map</code> を使います。</p>
    </> },
    { id: 'aggregation', title: '複数の値から集計結果を作る', body: <>
      <p>集計では記事を、決まった属性を持つ小さなクラスを作る <code>Struct.new(:title, :category, :views, :published)</code> で表し、<code>a.views</code> で属性を読みます。</p>
      <Code lang="ruby" title="aggregate.rb" code={`
Article = Struct.new(:title, :category, :views, :published)
articles = [
  Article.new("Ruby の文字列", "ruby", 20, true),
  Article.new("Rails の起動", "rails", 8, false),
  Article.new("HTTP の基本", "web", 14, true),
  Article.new("Ruby の例外", "ruby", 31, true),
]

p articles.sum(&:views)
p articles.sort_by(&:views).map(&:views)
p articles.sort_by { -it.views }.map(&:views)
p articles.max_by(&:views).title
p articles.map(&:category).tally
p articles.group_by(&:category).transform_values { |list| list.map(&:title) }
p articles.count(&:published)

total = articles.reduce(0) do |sum, a|
  puts "  sum=#{sum} + #{a.views}"
  sum + a.views
end
p total

by_cat = articles.each_with_object(Hash.new(0)) do |a, views|
  views[a.category] += a.views
end
p by_cat

p articles.each_with_object(0) { |a, sum| sum += a.views }

begin
  articles.reduce({}) { |h, a| h[a.category] = a.views }
rescue => e
  puts "#{e.class}: #{e.message}"
end

p [].sum
p [].reduce(:+)
p ["a", "b"].sum("")
`} />
      <Code lang="text" title="実行結果（Ruby 4.0.9）" code={`
73
[8, 14, 20, 31]
[31, 20, 14, 8]
"Ruby の例外"
{"ruby" => 2, "rails" => 1, "web" => 1}
{"ruby" => ["Ruby の文字列", "Ruby の例外"], "rails" => ["Rails の起動"], "web" => ["HTTP の基本"]}
3
  sum=0 + 20
  sum=20 + 8
  sum=28 + 14
  sum=42 + 31
73
{"ruby" => 51, "rails" => 8, "web" => 14}
0
NoMethodError: undefined method '[]=' for an instance of Integer
0
nil
"ab"
`} />
      <p><code>sum(&amp;:views)</code> は閲覧数の合計、<code>sort_by</code> は小さい順の新しい配列で、大きい順は符号反転か <code>reverse</code> です。<code>max_by</code> と <code>min_by</code> は最大・最小の要素を返します。</p>
      <p><code>tally</code> は値の出現回数の Hash、<code>group_by</code> は値ごとに要素をまとめた Hash を返します。例では <code>transform_values</code> で題名の配列にしています。記事本体が要るなら <code>group_by</code>、件数だけならカテゴリの一覧を <code>tally</code> で数えられます。</p>
      <h3>reduce と each_with_object</h3>
      <p><code>reduce</code> は前回までの結果と現在の要素から次の値を作ります。<code>sum</code> は初期値 0 から 20、28、42 と変わり、最後の戻り値 73 が <code>reduce</code> の結果です。初期値を省略すると <code>[].reduce(:+)</code> は nil ですが、指定すれば空でも結果が定まります。</p>
      <p><code>each_with_object</code> は渡したオブジェクトを各回に渡し、最後に返します。ブロックの戻り値は使いません。Hash に集める処理は同じ Hash を書き換えるので、最後に Hash を返す式が不要な分だけ短くなります（図 {figureNumber(96, 3)}）。</p>
      <Figure n={figureNumber(96, 3)} title="reduce と each_with_object の途中の値" caption="aggregate.rb の実行結果をもとにした図。each_with_object の Hash は、図では「キー: 値」の形に簡略化して書いている。">
        <AccumulatorFigure />
      </Figure>
      <p>2つを取り違えると、実行結果の後半の2つの誤りになります。<code>each_with_object(0)</code> で <code>sum += a.views</code> と書くと、変数 <code>sum</code> に新しい Integer を代入するだけで、持っている 0 は変わらず戻り値は 0 でした。数値の合計には <code>sum</code> か <code>reduce</code> を使います。逆に <code>reduce({})</code> で Hash への代入式を最後に書くと、代入式の Integer が次の <code>h</code> になり、2回目に Integer の <code>[]=</code> を呼んで NoMethodError になりました。</p>
      <p><code>sum</code> や <code>tally</code> で表現できると計算内容が名前から分かります。Float の合計は <code>sum</code> と <code>reduce(:+)</code> で違うことがあり、<code>sum</code> は誤差を補正します<Ref n={7} />（<ChapterLink n={95} section="numbers" />）。文字列の連結には初期値 <code>""</code> を渡します。</p>
      <p>配列なら Ruby で集計できますが、件数だけのために全行を読み込むと転送と生成の費用がかかります。Rails では <code>where</code>、<code>group</code>、<code>count</code> でデータベースに任せられます。</p>
    </> },
    { id: 'lazy', title: '必要な分だけ処理する', body: <>
      <p><code>select</code> や <code>map</code> は通常、全要素を処理して配列を作ります。<code>(1..)</code> のような終わらない範囲では処理が終わりません。<code>lazy</code> は後続が必要とする分だけ実行する <code>Enumerator::Lazy</code> を作り、大量入力の先頭数件だけが要るときにも使えます<Ref n={5} />。</p>
      <Code lang="ruby" title="lazy_trace.rb" code={`
log = []
eager = (1..6).select { |n| log << "select #{n}"; n.even? }
              .map    { |n| log << "map #{n}"; n * 10 }
              .first(2)
p eager
puts log.join(" / ")

log = []
lazy = (1..6).lazy
             .select { |n| log << "select #{n}"; n.even? }
             .map    { |n| log << "map #{n}"; n * 10 }
             .first(2)
p lazy
puts log.join(" / ")

l = (1..6).lazy.map { |n| n * 10 }
p l.class
p l.to_a
`} />
      <Code lang="text" title="実行結果（Ruby 4.0.9）" code={`
[20, 40]
select 1 / select 2 / select 3 / select 4 / select 5 / select 6 / map 2 / map 4 / map 6
[20, 40]
select 1 / select 2 / map 2 / select 3 / select 4 / map 4
Enumerator::Lazy
[10, 20, 30, 40, 50, 60]
`} />
      <p>どちらも <code>[20, 40]</code> ですが順が違います。通常は <code>select</code> が1から6まで調べて <code>[2, 4, 6]</code> を作り、<code>map</code> が3回動いてから <code>first(2)</code> が2件取ります。<code>lazy</code> は1要素ずつ <code>select</code> から <code>map</code> へ流し、2件で止まりました（図 {figureNumber(96, 4)}）。<code>lazy</code> の後続は <code>Enumerator::Lazy</code> を返すだけで、<code>first</code> や <code>to_a</code> で実行されます。</p>
      <Figure n={figureNumber(96, 4)} title="通常の評価と lazy の評価の順" caption="lazy_trace.rb と lazy_count.rb の出力をもとにした図。">
        <LazyOrderFigure />
      </Figure>
      <p>図 {figureNumber(96, 5)} では、ブロックが1回動くごとに段階を進めます。通常の書き方と <code>lazy</code> で、どの要素がどの段階まで処理されたかを並べて確かめられます。</p>
      <Figure n={figureNumber(96, 5)} title="ブロックが1回ずつ動く順（段階送り）" caption="lazy_trace.rb の出力の順をもとにした概念モデルです。1段階はブロックの1回の実行で、かかる時間は表していません。lazy は要素ごとに処理を受け渡す手間がかかるため、同じ回数でも実際の時間は通常の書き方と同じにはなりません。">
        <Stepper steps={lazySteps} />
      </Figure>
      <p>1から1,000,000までで <code>select(&amp;:even?)</code>（偶数だけ）、<code>map</code>、<code>first(10)</code> を続けると、通常は select 1,000,000回・map 500,000回で500,000要素の配列を2つ作り、<code>lazy</code> は select 20回・map 10回でした。</p>
      <p>全要素を使うと <code>lazy</code> は速くなりません。同じ範囲で select、map、<code>sum</code> を5回ずつ実行した中央値は通常 2,109 ms、<code>lazy</code> 4,215 ms でした（Docker の ruby:4.0、Ruby 4.0.9、Core i7-1270P の4コアを割り当てた WSL2、load average 約22。絶対値ではなく比を参考）。要素ごとの受け渡しの手間が増えるためです。</p>
      <p>全件読み込み済みなら <code>lazy</code> でも読み込み時間とメモリーは減りません。<code>File.foreach</code> のように1行ずつ読む処理と組み合わせれば、全体をメモリーに載せずに先頭を探せます。データベースは次の節のように SQL で絞ります。</p>
    </> },
    { id: 'relation', title: 'ActiveRecord::Relation と配列', body: <>
      <p>記事は <code>Article</code> を通して読み込みます。<code>Article.where(published: true)</code> は条件を作り、配列ではなく ActiveRecord::Relation（Relation）を返します。Relation は条件を持ち、中身が必要になった時点で SQL を送ります。</p>
      <p>Relation も Enumerable を include するので <code>map</code> や <code>select</code> を呼べます<Ref n={8} />。ただし、条件を SQL に加えるものと、全行を読み込んで Ruby で絞るものがあります。数万件で後者を使うと時間とメモリーを多く使います。この節では送信 SQL で見比べます。</p>
      <p>データベースは行（記事1件）と列（題名、公開状態、閲覧数など）の表にデータを置きます。SQL は読む表・行・列と数え方を指示する言語です。結果に出る書き方は次のとおりです。</p>
      <ul>
        <li><code>SELECT 列 FROM 表</code>：表から指定した列を読みます。列に <code>*</code> を書くと、すべての列を読みます。</li>
        <li><code>WHERE 条件</code>：条件に合う行だけを読みます。<code>published = TRUE</code> なら公開済みの行だけです。複数の条件を <code>AND</code> でつなぐと、すべての条件に合う行だけになります。</li>
        <li><code>COUNT(*)</code>・<code>SUM(列)</code>：行の数や列の値の合計を計算し、1つの数にして返します。</li>
        <li><code>GROUP BY 列</code>：列の値が同じ行を1つのグループにまとめ、グループごとに COUNT などを計算します。</li>
        <li><code>ORDER BY 列</code>・<code>LIMIT n</code>：行を列の値の順に並べ、先頭から n 行だけを返します。</li>
      </ul>
      <p>SQL の <code>`articles`.`published`</code> は MySQL の名前の書き方で、articles 表の published 列です。Rails は絞った結果を受け取り、行ごとに Article を1件作ります。これを「モデル 3件」と書きます。SQL は <ChapterLink n={35} />、GROUP BY は <ChapterLink n={36} section="group-by" />で扱います。</p>
      <p>MySQL 8.4.13 の記事6件（公開3件）で、Active Record 8.1.4.1 の SQL とモデル数を記録しました。SQL は <code>sql.active_record</code>、モデル数は <code>instantiation.active_record</code> の通知で数えています。</p>
      <Code lang="ruby" title="relation.rb（抜粋。接続、テーブルの作成、通知の購読は省略）" code={`
r = Article.where(published: true)
p r.class
p r.class.ancestors.include?(Enumerable)
p r.loaded?

p r.map(&:title)                                  # A
arr = Article.all.select(&:published)             # B
p arr.class
p Article.select(:id, :title).where(published: true).map(&:title)
p Article.where(published: true).pluck(:title)    # C
p Article.where(published: true).count
p Article.where(published: true).length
p Article.where(published: true).sum(:views)
p Article.where(published: true).sum(&:views)
p Article.group(:category).count
p Article.all.group_by(&:category).transform_values(&:size)
Article.where(published: true).find_each(batch_size: 2) { |a| print a.title, " " }
`} />
      <Code lang="text" title="実行結果（Ruby 4.0.9、Rails 8.1.4.1、MySQL 8.4.13。SQL とモデルの数を各行の下に書いた）" code={`
Article::ActiveRecord_Relation
true
nil                     # where を作っただけでは SQL を実行しない
["記事1", "記事3", "記事5"]
  SQL: SELECT \`articles\`.* FROM \`articles\` WHERE \`articles\`.\`published\` = TRUE
  モデル 3件
Array
  SQL: SELECT \`articles\`.* FROM \`articles\`
  モデル 6件
["記事1", "記事3", "記事5"]
  SQL: SELECT \`articles\`.\`id\`, \`articles\`.\`title\` FROM \`articles\` WHERE \`articles\`.\`published\` = TRUE
  モデル 3件
["記事1", "記事3", "記事5"]
  SQL: SELECT \`articles\`.\`title\` FROM \`articles\` WHERE \`articles\`.\`published\` = TRUE
  モデル 0件
3
  SQL: SELECT COUNT(*) FROM \`articles\` WHERE \`articles\`.\`published\` = TRUE
3
  SQL: SELECT \`articles\`.* FROM \`articles\` WHERE \`articles\`.\`published\` = TRUE
  モデル 3件
45
  SQL: SELECT SUM(\`articles\`.\`views\`) FROM \`articles\` WHERE \`articles\`.\`published\` = TRUE
45
  SQL: SELECT \`articles\`.* FROM \`articles\` WHERE \`articles\`.\`published\` = TRUE
  モデル 3件
{"ruby" => 2, "rails" => 2, "web" => 2}
  SQL: SELECT COUNT(*) AS \`count_all\`, \`articles\`.\`category\` AS \`articles_category\` FROM \`articles\` GROUP BY \`articles\`.\`category\`
{"ruby" => 2, "rails" => 2, "web" => 2}
  SQL: SELECT \`articles\`.* FROM \`articles\`
  モデル 6件
記事1 記事3 記事5
  SQL: SELECT \`articles\`.* FROM \`articles\` WHERE \`articles\`.\`published\` = TRUE ORDER BY \`articles\`.\`id\` ASC LIMIT 2
  SQL: SELECT \`articles\`.* FROM \`articles\` WHERE \`articles\`.\`published\` = TRUE AND \`articles\`.\`id\` > 3 ORDER BY \`articles\`.\`id\` ASC LIMIT 2
  モデル 3件
`} />
      <p><code>where</code> で作った Relation は <code>loaded?</code> が nil で、まだ SQL を実行していません。<code>map</code> で WHERE 付き SQL が1回実行され、公開3行からモデル3件ができました。Relation の <code>each</code> や <code>length</code> は配列に処理を任せるため、最初に呼んだとき SQL を実行します<Ref n={9} />。実行時期は <ChapterLink n={12} section="lazy" />で扱います。</p>
      <p><code>Article.all</code> は全行対象の Relation です。<code>Article.all.select(&amp;:published)</code> は結果が同じ3件でも WHERE がなく、全6行からモデル6件を作って Ruby で絞りました。Relation の <code>select</code> はブロックなら Enumerable の <code>select</code>、引数の列名なら SELECT 句を作ります<Ref n={10} />。<code>select(:id, :title)</code> は2列になります。同じ名前でもブロックの有無で SQL と Ruby が変わります。</p>
      <p>C の行の <code>pluck(:title)</code> は title 列だけを読み、モデルを作らず文字列の配列を返します。題名だけなら <code>map(&amp;:title)</code> のように全列を読む必要はありません（図 {figureNumber(96, 6)}）。</p>
      <Figure n={figureNumber(96, 6)} title="SQL で絞る場合と Ruby で絞る場合" caption="relation.rb の実行結果をもとにした図。モデルの数は instantiation.active_record の通知で数えた。">
        <RelationFigure />
      </Figure>
      <p>件数や合計でも同じ違いが出ます。<code>count</code> と <code>sum(:views)</code> は COUNT/SUM の SQL でモデルを作りません。<code>length</code> は全行を読み、<code>sum(&amp;:views)</code> はブロックがあるので全行を Ruby で足します<Ref n={11} />。<code>size</code> は読み込み前なら COUNT、読み込み済みなら配列の長さです。<code>group(:category).count</code> は GROUP BY 1回、<code>all.group_by</code> は全行のモデルを作りました。</p>
      <Figure n={figureNumber(96, 7)} title="Relation で同じ結果を得る2つの書き方" caption="relation.rb の実行結果（Rails 8.1.4.1、MySQL 8.4.13）。モデルの数はこの6行のテーブルでの値。"><div className="table-wrap"><table><thead><tr><th>欲しい結果</th><th>SQL で処理する書き方（データベースが絞る・数える）</th><th>全行を読んで Ruby で処理する書き方</th></tr></thead><tbody>
        <tr><td>公開済みの記事</td><td><code>where(published: true)</code>（モデル 3件）</td><td><code>all.select(&amp;:published)</code>（モデル 6件）</td></tr>
        <tr><td>題名の一覧</td><td><code>pluck(:title)</code>（モデル 0件）</td><td><code>map(&amp;:title)</code>（モデル 3件）</td></tr>
        <tr><td>件数</td><td><code>count</code>（COUNT の SQL）</td><td><code>length</code>（全行を読む）</td></tr>
        <tr><td>合計</td><td><code>sum(:views)</code>（SUM の SQL）</td><td><code>sum(&amp;:views)</code>（全行を読む）</td></tr>
        <tr><td>カテゴリごとの件数</td><td><code>group(:category).count</code>（GROUP BY の SQL）</td><td><code>all.group_by(&amp;:category)</code>（モデル 6件）</td></tr>
        <tr><td>全件を順に処理</td><td><code>find_each</code>（バッチごとに SQL）</td><td><code>each</code>（1回の SQL で全行）</td></tr>
      </tbody></table></div></Figure>
      <p>最後の <code>find_each(batch_size: 2)</code> は主キー順に2行ずつ読み、2回目の SQL は <code>id &gt; 3</code> から続きます<Ref n={12} />。<code>each</code> は1回の SQL で全モデルを作るため、件数が多いとメモリーを使います。<code>find_each</code> は <code>batch_size</code>（既定1000）件までにします。バッチの決め方は <ChapterLink n={100} section="batches" />で扱います。</p>
      <p>SQL で書ける条件・並べ替え・集計は SQL で行い、文字列加工や外部データとの突き合わせだけを Ruby で行います。列や行の絞り方は <ChapterLink n={100} section="projection">取得する列や行を絞る節</ChapterLink>、N+1（関連を1件ずつ読むことで問い合わせが増える問題）は <ChapterLink n={13} section="n-plus-one" />で扱います。</p>
    </> },
    { id: 'exceptions', title: '例外を捕捉して後片付けをする', body: <>
      <p>ファイルがない、JSON を解釈できないなど、メソッドは<dfn>例外</dfn>を起こせます。例外は処理を続けられないことを知らせるオブジェクトで、種類ごとにクラスがあります（<ChapterLink n={95} section="objects" />）。起きると Ruby は処理を中断し、呼び出し元へ <code>rescue</code> を探します。<code>rescue</code> で受け止めることを<Term>捕捉</Term>すると言い、復旧できる例外だけを捕捉して処理を続けられます<Ref n={3} />。</p>
      <p><code>begin</code> に例外が起きる処理、<code>rescue</code> に例外時の処理を書きます。<code>else</code> は例外が起きなかったときだけ、<code>ensure</code> は最後に必ず実行されます。</p>
      <p>flow.rb の <code>load_article</code> は <code>Integer</code> を呼び、数字でない文字列で ArgumentError、nil で TypeError を起こします。メソッド本体に直接 <code>rescue</code> を書くと、<code>begin</code> を書かなくても本体全体が <code>begin</code> 内と同じ扱いです。</p>
      <Code lang="ruby" title="flow.rb" code={`
$stdout.sync = true
def load_article(input)
  puts "  begin: 処理を始める"
  value = Integer(input)
  puts "  begin: 変換できた"
  value
rescue ArgumentError => e
  puts "  rescue: #{e.class}"
  :invalid
else
  puts "  else: 例外が起きなかった"
  :ok
ensure
  puts "  ensure: 必ず実行する"
  :ignored
end

["42", "abc"].each do |input|
  puts "load_article(#{input.inspect})"
  p load_article(input)
end
puts "load_article(nil)"
begin
  load_article(nil)
rescue TypeError => e
  puts "  呼び出し元の rescue: #{e.class}: #{e.message}"
end

def swallow
  raise "保存に失敗"
ensure
  return :from_ensure
end
p swallow
`} />
      <Code lang="text" title="実行結果（Ruby 4.0.9）" code={`
load_article("42")
  begin: 処理を始める
  begin: 変換できた
  else: 例外が起きなかった
  ensure: 必ず実行する
:ok
load_article("abc")
  begin: 処理を始める
  rescue: ArgumentError
  ensure: 必ず実行する
:invalid
load_article(nil)
  begin: 処理を始める
  ensure: 必ず実行する
  呼び出し元の rescue: TypeError: can't convert nil into Integer
:from_ensure
`} />
      <p><code>"42"</code> では begin の最後まで進み、<code>else</code> と <code>ensure</code> が動き、結果は <code>else</code> の <code>:ok</code> です。<code>"abc"</code> では ArgumentError で begin の残りを飛ばして <code>rescue</code> に移りました。nil では TypeError に合う <code>rescue</code> がなく、<code>ensure</code> だけ動いて呼び出し元へ伝わりました（図 {figureNumber(96, 8)}）。</p>
      <Figure n={figureNumber(96, 8)} title="begin・rescue・else・ensure の実行経路" caption="flow.rb の3つの入力で、各節が実行されたかを表にした図。">
        <FlowFigure />
      </Figure>
      <p>捕捉されなかった例外は呼び出し元へ伝わります。どの段にも型の合う <code>rescue</code> がなければ、プログラムはメッセージを表示して止まります。</p>
      <Figure title="捕捉されなかった例外が呼び出し元へ伝わる順" caption="模式図。flow.rb で load_article に nil を渡した場合。下向きの矢印はメソッドの呼び出し、上向きの矢印は例外が伝わる向きを表す。">
        <PropagationFigure />
      </Figure>
      <p><code>ensure</code> は正常終了・例外・途中の <code>return</code> のどれでも実行されますが、最後の式は結果になりません。ただし <code>ensure</code> 内で <code>return</code> すると、元の結果や例外を覆い隠します。<code>swallow</code> は RuntimeError を起こしたのに <code>:from_ensure</code> を返し、例外が消えました。<code>ensure</code> には後片付けだけを書き、<code>return</code> は書きません。</p>
      <h3>例外の型で処理を分ける</h3>
      <p><code>rescue</code> の後にクラスを書くと、そのクラスだけを捕捉します。<code>parse_article</code> は <code>JSON.parse</code> の JSON::ParserError を捕捉し、Hash 以外の値は <code>is_a?(Hash)</code> で <code>:invalid_shape</code> にします。</p>
      <Code lang="ruby" title="parse_article.rb" code={`
require "json"

def parse_article(raw)
  result = JSON.parse(raw)
  return { error: :invalid_shape } unless result.is_a?(Hash)

  { article: result }
rescue JSON::ParserError
  { error: :invalid_json }
end

p parse_article('{"title":"Ruby"}')
p parse_article("not JSON")
p parse_article("[]")
`} />
      <Code lang="text" title="実行結果（Ruby 4.0.9）" code={`
{article: {"title" => "Ruby"}}
{error: :invalid_json}
{error: :invalid_shape}
`} />
      <Figure n={figureNumber(96, 9)} title="構文とデータの形で異なる戻り値" caption="呼び出し元は戻り値から失敗の種類を判別できる。"><div className="table-wrap"><table><thead><tr><th>入力</th><th>起きること</th><th>戻り値のキー</th></tr></thead><tbody>
        <tr><td>JSON オブジェクト</td><td>構文と形の検査を通る</td><td><code>article</code></td></tr>
        <tr><td>JSON 配列</td><td>構文は正しく、期待した形と異なる</td><td><code>error: :invalid_shape</code></td></tr>
        <tr><td>壊れた JSON</td><td><code>JSON::ParserError</code> を捕捉する</td><td><code>error: :invalid_json</code></td></tr>
      </tbody></table></div></Figure>
      <p><code>rescue</code> に型を書かないと StandardError と子孫を捕捉します。<code>parse_article</code> は JSON::ParserError だけに絞るので、NoMethodError などプログラムの誤りは呼び出し元へ伝わります。</p>
      <p>複数の <code>rescue</code> は上から照合し、最初に合った節だけを実行します。広い型を先に書くと細かい型に到達しません。同じ例外を伝え直すときは <code>rescue</code> 内で引数なしの <code>raise</code> を使えます。</p>
      <h3>raise と retry</h3>
      <p><code>raise クラス, メッセージ</code> は指定クラスの例外を起こします。<code>retry</code> は <code>rescue</code> から <code>begin</code> の先頭へ戻り、一時的な失敗の再試行に使います<Ref n={3} />。retry.rb の <code>fetch</code> は1回目と2回目に TemporaryFailure を起こし、3回目に <code>"応答"</code> を返します。</p>
      <Code lang="ruby" title="retry.rb" code={`
$stdout.sync = true
class TemporaryFailure < StandardError; end
calls = 0
fetch = -> { calls += 1; raise TemporaryFailure, "#{calls} 回目は応答なし" if calls < 3; "応答" }

attempts = 0
begin
  attempts += 1
  result = fetch.call
  puts "成功: #{result}（#{attempts} 回目）"
rescue TemporaryFailure => e
  puts "失敗: #{e.message}"
  if attempts < 3
    sleep 0.1 * attempts
    retry
  end
  raise
end

e1 = (raise "メッセージだけ" rescue $!)
p e1.class
e2 = (raise ArgumentError rescue $!)
p [e2.class, e2.message]
e3 = (raise ArgumentError, "page は1以上" rescue $!)
p [e3.class, e3.message]

begin
  begin
    Integer("abc")
  rescue ArgumentError
    raise TemporaryFailure, "ページ番号を読めない"
  end
rescue => e
  p [e.class, e.message]
  p [e.cause.class, e.cause.message]
end
`} />
      <Code lang="text" title="実行結果（Ruby 4.0.9）" code={`
失敗: 1 回目は応答なし
失敗: 2 回目は応答なし
成功: 応答（3 回目）
RuntimeError
[ArgumentError, "ArgumentError"]
[ArgumentError, "page は1以上"]
[TemporaryFailure, "ページ番号を読めない"]
[ArgumentError, "invalid value for Integer(): \\"abc\\""]
`} />
      <p><code>retry</code> は <code>rescue</code> 内だけで使えます。例は待ち時間を 0.1 秒、0.2 秒と延ばして3回まで試します。上限がないと失敗が続く限り繰り返すため、上限で引数なしの <code>raise</code> をします。<code>attempts</code> を <code>begin</code> の外で初期化するのは、<code>retry</code> で戻っても回数を残すためです。再試行の可否は副作用の有無で決めます（「どこで失敗を結果に変換するか」の節と <ChapterLink n={101} section="retries" />）。</p>
      <p><code>retry</code> で <code>begin</code> の先頭に戻るとき <code>ensure</code> は動かず、<code>begin</code> 全体を抜けるときに1回だけ動きます（図 {figureNumber(96, 10)}）。</p>
      <ExceptionPathFigure />
      <p><code>raise</code> は文字列だけなら RuntimeError、クラスだけならメッセージがクラス名の例外、クラスとメッセージならそのクラスの例外を起こします。<code>(式 rescue $!)</code> は rescue 修飾子で例外を値として取り出しています。</p>
      <p><code>rescue</code> 内で別の例外を起こすと、元の例外が新しい例外の <code>cause</code> に自動で入ります。TemporaryFailure の <code>cause</code> から元の ArgumentError とメッセージを読め、置き換えても調査情報は残ります。</p>
      <p>使い終わったら閉じるものを資源と呼びます。<code>File.open</code> はブロックを抜けると閉じるので、そうしたメソッドを使います。ない資源だけを、成功・失敗にかかわらず <code>ensure</code> で閉じます。</p>
    </> },
    { id: 'hierarchy', title: '例外クラスの階層と独自の例外', body: <>
      <p>例外クラスは継承でつながり、<code>rescue 親クラス</code> は子孫もまとめて捕捉します。<code>rescue =&gt; e</code> が StandardError だけを捕捉する理由と、<code>Exception</code> を捕捉したときの動作を Ruby 4.0.9 で確かめました<Ref n={6} />。</p>
      <p>前半は主な例外の <code>ancestors</code> を表示し、後半は <code>rescue =&gt; e</code> と <code>rescue Exception =&gt; e</code> で <code>exit 1</code> を捕捉できるか比べます。<code>exit</code> の引数は OS へ返す終了ステータスで、0 が正常終了です。</p>
      <Code lang="ruby" title="hierarchy.rb" code={`
$stdout.sync = true
require "json"
require "timeout"
[ArgumentError, KeyError, NoMethodError, JSON::ParserError, Timeout::Error,
 FrozenError, Interrupt, SystemExit, LoadError].each do |k|
  puts "#{k}: #{k.ancestors.take_while { it != Object }.reject { it.instance_of?(Module) }.join(' < ')}"
end

def save_all
  yield
rescue => e
  puts "rescue => e が捕捉: #{e.class}"
end
save_all { raise KeyError }
begin
  save_all { exit 1 }
rescue SystemExit => e
  puts "rescue => e は SystemExit を捕捉しない（status=#{e.status}）"
end

def swallow_all
  yield
rescue Exception => e
  puts "rescue Exception が捕捉: #{e.class}"
end
swallow_all { exit 1 }
puts "exit 1 を呼んだのにプログラムが続いている"
swallow_all { raise Interrupt }
`} />
      <Code lang="text" title="実行結果（Ruby 4.0.9。終了ステータスは 0）" code={`
ArgumentError: ArgumentError < StandardError < Exception
KeyError: KeyError < IndexError < StandardError < Exception
NoMethodError: NoMethodError < NameError < StandardError < Exception
JSON::ParserError: JSON::ParserError < JSON::JSONError < StandardError < Exception
Timeout::Error: Timeout::Error < RuntimeError < StandardError < Exception
FrozenError: FrozenError < RuntimeError < StandardError < Exception
Interrupt: Interrupt < SignalException < Exception
SystemExit: SystemExit < Exception
LoadError: LoadError < ScriptError < Exception
rescue => e が捕捉: KeyError
rescue => e は SystemExit を捕捉しない（status=1）
rescue Exception が捕捉: SystemExit
exit 1 を呼んだのにプログラムが続いている
rescue Exception が捕捉: Interrupt
`} />
      <p>アプリで起きる誤り（引数の誤り、キーがない、nil への呼び出し、JSON 構文の誤り、タイムアウト）は、どれも StandardError の子孫でした。一方、<code>exit</code> の SystemExit、Ctrl-C の Interrupt、<code>require</code> の失敗の LoadError は StandardError の外にあります（図 {figureNumber(96, 11)}）。<code>rescue =&gt; e</code> はこれらを捕捉しないので、<code>exit 1</code> で終了できます。</p>
      <Figure n={figureNumber(96, 11)} title="例外クラスの階層（抜粋）" caption="hierarchy.rb の ancestors の結果と Exception.subclasses をもとに、主なクラスだけを抜き出した図。Active Record と Action Controller の例外は Rails 8.1.4.1 で確かめた。">
        <HierarchyFigure />
      </Figure>
      <p><code>rescue Exception =&gt; e</code> は SystemExit も Interrupt も捕捉し、<code>exit 1</code> の後もプログラムが続いて終了ステータスは 0 でした。シグナルやメモリー不足まで捕捉してしまうため、アプリでは Exception を捕捉しません。Rails の内部は記録や応答に使った後、処理できないものを <code>raise</code> で伝え直します（<ChapterLink n={10} section="exceptions" />）。</p>
      <h3>独自の例外クラスを定義する</h3>
      <p>業務の失敗（カードが使えない、在庫が足りない）は、StandardError を継承した独自クラスにします。共通の親を作ると、呼び出し元は細かい種類を知らなくても親でまとめて捕捉できます。</p>
      <Code lang="ruby" title="custom_error.rb" code={`
module Payments
  class Error < StandardError; end

  class CardDeclined < Error
    attr_reader :code

    def initialize(code:, message: "カードが利用できません")
      @code = code
      super(message)
    end
  end

  class GatewayTimeout < Error; end
end

def charge(amount)
  raise Payments::CardDeclined.new(code: "insufficient_funds") if amount > 10_000
  raise Payments::GatewayTimeout, "決済サービスが 5 秒以内に応答しない" if amount == 0
  "決済完了"
end

[500, 20_000, 0].each do |amount|
  puts charge(amount)
rescue Payments::CardDeclined => e
  puts "#{e.class}: #{e.message}（code=#{e.code}）"
rescue Payments::Error => e
  puts "#{e.class}: #{e.message}"
end
p Payments::CardDeclined.ancestors.take(4)
`} />
      <Code lang="text" title="実行結果（Ruby 4.0.9）" code={`
決済完了
Payments::CardDeclined: カードが利用できません（code=insufficient_funds）
Payments::GatewayTimeout: 決済サービスが 5 秒以内に応答しない
[Payments::CardDeclined, Payments::Error, StandardError, Exception]
`} />
      <p><code>CardDeclined</code> は理由の <code>code</code> を属性に持ち、<code>initialize</code> の <code>super(message)</code> で <code>e.message</code> に渡します。属性があれば呼び出し元は文字列を解析せずに表示を変えられます。<code>do ... end</code> のブロックにも <code>rescue</code> を直接書けます（Ruby 2.5 以降）。</p>
      <p>rescue は細かい型（CardDeclined）を先、親（Payments::Error）を後に書きます。GatewayTimeout は専用の節がないので親で捕捉されました。新しい失敗を親の子にすれば、呼び出し元を変えずに捕捉範囲に入ります。例外クラスは、呼び出し元が異なる対処をする失敗ごとに分けると数を抑えられます。</p>
    </> },
    { id: 'rescue-modifier', title: 'rescue 修飾子が隠す誤り', body: <>
      <p><code>式 rescue 代わりの値</code> は文末に rescue を置く書き方で、ページ番号を整数にできなければ1を使う、など1行で書けます。型を指定できず、StandardError と子孫をすべて捕捉します<Ref n={3} />。</p>
      <Code lang="ruby" title="modifier.rb" code={`
def page_from(raw)
  Integer(raw) rescue 1
end
p page_from("3")
p page_from("abc")

def page_with_typo(raw)
  Integr(raw) rescue 1
end
p page_with_typo("3")

require "json"
def settings_from(raw)
  JSON.parse(raw) rescue {}
end
p settings_from('{"theme":"dark"}')
p settings_from("{broken")
p settings_from(nil)

value = Integer("abc") rescue 0
p value

def page_strict(raw)
  Integer(raw, 10)
rescue ArgumentError, TypeError
  1
end
p page_strict("abc")
`} />
      <Code lang="text" title="実行結果（Ruby 4.0.9）" code={`
3
1
1
{"theme" => "dark"}
{}
{}
0
1
`} />
      <p><code>page_with_typo</code> は <code>Integr</code> の打ち間違いでも、NoMethodError を捕捉して1を返しました。入力が不正な場合だけテストしていると、常に1を返す誤りに気づけません。<code>settings_from(nil)</code> も TypeError を <code>{'{}'}</code> に置き換えました。</p>
      <p><code>value = Integer("abc") rescue 0</code> は <code>value = (Integer("abc") rescue 0)</code> と同じく右辺に働き、<code>value</code> は 0 になります<Ref n={19} />。</p>
      <p>型が決まっているなら <code>page_strict</code> のように <code>rescue ArgumentError, TypeError</code> と並べます。打ち間違いは例外のまま伝わり、テストや記録で見つかります。rescue 修飾子は、代わりの値でよいと確かで捕捉範囲が広くても問題ない短い式に限ります。</p>
    </> },
    { id: 'rails-rescue', title: 'Rails の rescue_from と例外ごとのステータスコード', body: <>
      <p>コントローラーの例外をステータスにする方法は2つあり、どちらも1か所で決められます。<code>rescue_from</code> でハンドラを登録して応答を作る方法と、<ChapterLink n={94} section="status" />で見た <code>config.action_dispatch.rescue_responses</code> の対応表に登録して Rails のエラーページに任せる方法です<Ref n={15} /><Ref n={16} />。内部処理は <ChapterLink n={10} section="exceptions" />で読みます。</p>
      <p>railties と actionpack 8.1.4.1 で1ファイルのアプリを作り、<code>Rack::MockRequest</code> でサーバーを起動せずに要求を渡しました。production と同じく <code>consider_all_requests_local = false</code> です。</p>
      <p>各アクションはわざと例外を起こします。<code>show</code> は RecordNotFound、<code>create</code> の <code>params.require(:article)</code> は ParameterMissing を起こします。OrdersController の OutOfStock と AlreadyShipped は独自の例外です。</p>
      <Code lang="ruby" title="app.rb（抜粋。アプリの初期化と要求の送信は省略）" code={`
module Orders
  class OutOfStock < StandardError; end
  class AlreadyShipped < StandardError; end
end

# config に書く設定
config.action_dispatch.rescue_responses["Orders::AlreadyShipped"] = :conflict

class ApplicationController < ActionController::API
  rescue_from ActiveRecord::RecordNotFound, with: :not_found

  private

  def not_found(exception)
    render json: { error: "not_found", model: exception.model }, status: :not_found
  end
end

class ArticlesController < ApplicationController
  def show
    raise ActiveRecord::RecordNotFound.new("Couldn't find Article", "Article", "id", params[:id])
  end

  def create
    params.require(:article).permit(:title)
    head :created
  end
end

class OrdersController < ApplicationController
  rescue_from Orders::OutOfStock do |exception|
    render json: { error: "out_of_stock", message: exception.message }, status: :conflict
  end

  def create = raise(Orders::OutOfStock, "在庫が足りません")
  def update = raise(Orders::AlreadyShipped, "発送済みの注文は変更できません")
  def boom = raise("想定していない失敗")
end

class ReversedController < ActionController::API
  rescue_from ActiveRecord::RecordNotFound do
    render json: { error: "not_found" }, status: :not_found
  end
  rescue_from StandardError do |e|
    render json: { error: "internal" }, status: :internal_server_error
  end

  def show = raise(ActiveRecord::RecordNotFound)
end
`} />
      <Code lang="text" title="実行結果（Ruby 4.0.9、Rails 8.1.4.1）" code={`
GET    /articles/999  404 {"error":"not_found","model":"Article"}
POST   /articles      400 （本文なし）
POST   /orders/1      409 {"error":"out_of_stock","message":"在庫が足りません"}
PATCH  /orders/1      409 （本文なし）
GET    /boom          500 （本文なし）
GET    /reversed/1    500 {"error":"internal"}
`} />
      <Figure n={figureNumber(96, 12)} title="例外と、応答を作った場所" caption="app.rb の実行結果。本文なしの応答は public に該当するエラーページのファイルがないため。"><div className="table-wrap"><table><thead><tr><th>要求</th><th>起きた例外</th><th>応答を作った場所</th><th>ステータス</th></tr></thead><tbody>
        <tr><td><code>GET /articles/999</code></td><td>ActiveRecord::RecordNotFound</td><td>ApplicationController の rescue_from（not_found）</td><td>404</td></tr>
        <tr><td><code>POST /articles</code></td><td>ActionController::ParameterMissing</td><td>rescue_responses の既定の対応（bad_request）</td><td>400</td></tr>
        <tr><td><code>POST /orders/1</code></td><td>Orders::OutOfStock</td><td>OrdersController の rescue_from のブロック</td><td>409</td></tr>
        <tr><td><code>PATCH /orders/1</code></td><td>Orders::AlreadyShipped</td><td>config で追加した rescue_responses（conflict）</td><td>409</td></tr>
        <tr><td><code>GET /boom</code></td><td>RuntimeError</td><td>どちらにも登録がない</td><td>500</td></tr>
        <tr><td><code>GET /reversed/1</code></td><td>ActiveRecord::RecordNotFound</td><td>後に書いた <code>rescue_from StandardError</code></td><td>500</td></tr>
      </tbody></table></div></Figure>
      <p><code>rescue_from</code> は登録した例外で <code>with:</code> のメソッドかブロックを呼び、<code>render</code> した内容が応答になります。ApplicationController の登録は全コントローラーで有効です。ParameterMissing と AlreadyShipped は rescue_responses の対応で 400 と 409 になりました。409 Conflict は形式は正しいが現在の状態と食い違うことを表します。</p>
      <p>rescue_responses には ParameterMissing 400、RecordNotFound 404、RecordInvalid 422、StaleObjectError 409 が登録済みです<Ref n={17} /><Ref n={18} />。RecordInvalid は <code>save!</code> の検証失敗、StaleObjectError は楽観的ロック（更新前に読んだ値が変わっていないかを確かめる方式）の衝突（<ChapterLink n={15} section="optimistic" />）です。未登録の RuntimeError は 500 です。</p>
      <p>最後の行は RecordNotFound なのに 500 になりました。ReversedController は RecordNotFound の後に <code>rescue_from StandardError</code> を書いています。<code>rescue_from</code> は登録を末尾に追加し、後から登録したものから照合するため<Ref n={14} />、StandardError が先に一致しました。<code>begin</code>/<code>rescue</code> とは逆に、広い型を先、細かい型を後に書きます。</p>
      <Code lang="ruby" title="activesupport/lib/active_support/rescuable.rb（124〜133行目）" href={`${GH}/activesupport/lib/active_support/rescuable.rb#L124-L133`} code={`
        def find_rescue_handler(exception)
          if exception
            # Handlers are in order of declaration but the most recently declared
            # is the highest priority match, so we search for matching handlers
            # in reverse.
            _, handler = rescue_handlers.reverse_each.detect do |class_or_name, _|
              if klass = constantize_rescue_handler_class(class_or_name)
                klass === exception
              end
            end
`} />
      <p><code>rescue_handlers.reverse_each.detect</code> は配列を後ろからたどり、<code>klass === exception</code> が最初に真のハンドラを選びます。一致しなければ <code>cause</code> も同じように照合します（90〜103行目）。</p>
      <p>Rails ガイドは <code>rescue_from</code> に Exception や StandardError を指定すると Rails が例外を処理できなくなるため勧めていません<Ref n={15} />。実際に 404 が 500 に変わりました。想定外の例外はエラーページと記録に任せます。</p>
      <h3>どちらの方法を選ぶか</h3>
      <p>ステータスだけなら rescue_responses、本文に理由を入れたいなら rescue_from です。入力の誤りは 400/422、見つからないは 404、状態との競合は 409、権限なしは 403、予期しない誤りは 500 にしてログで調べます（<ChapterLink n={28} section="backtrace" />）。本文が Rails のエラーページ（<code>public/404.html</code> など）でよいなら rescue_responses です。</p>
    </> },
    { id: 'boundaries', title: 'どこで失敗を結果に変換するか', body: <>
      <p>同じ JSON::ParserError でも、利用者の入力なら 400 で送り直しを求め、外部サービスの応答なら原因が入力とは限らず説明もログも変わります。JSON を解釈するメソッドは失敗の種類までを返し、ステータスはデータの出所を知るコントローラーが決める分担にできます。</p>
      <p>保存は <code>save</code> の false と <code>save!</code> の RecordInvalid を使い分けます。フォームは <code>save</code> で検証エラーを表示し、複数保存を全部取り消す処理は <code>save!</code> の例外をトランザクション（複数の DB 更新をまとめて成功か失敗にする仕組み）の外へ伝えます（<ChapterLink n={15} section="transaction" />）。<code>rescue =&gt; e</code> で広く捕捉すると接続断まで入力の誤りとして表示するため、型と範囲を確かめます。</p>
      <p><code>rescue</code> と、ファイルや接続を閉じる <code>ensure</code>（またはブロック付きの <code>File.open</code>）は分けます。閉じる処理を特定の <code>rescue</code> にだけ書くと、成功時や別の例外で閉じられず、資源が増えます。外部通信の復旧条件は <ChapterLink n={101} section="failures">外部 API の失敗の分類</ChapterLink>で扱います。</p>
      <p>やり直す前に、どこまで変更が済んだかを確認します。DB の更新が取り消されても送信済みメールは戻らず、同じメールが2通届くことがあります。再試行してよいかは副作用の有無で決まります。</p>
      <p>呼び出し元が対処できない失敗を既定値にすると、全体が成功したように見えます。配送状況だけ取得できなくても画面を出せるなら例外を捕捉して部分的な失敗を表示できますが、注文を保存できなければ成功にはできません。失敗後も提供できる機能の範囲で決めます。</p>
    </> },
    { id: 'tradeoffs', title: '判断基準とトレードオフ', body: <>
      <p>この章の内容から、選択肢と判断の目安をまとめます。「判断の目安」は本書の推奨で、実行結果で確かめた事実は各節を参照してください。</p>
      <Figure n={figureNumber(96, 13)} title="選択肢と判断の目安" caption="判断の目安は設計上の意見。"><div className="table-wrap"><table><thead><tr><th>場面</th><th>選択肢</th><th>判断の目安</th></tr></thead><tbody>
        <tr><td>一覧を変換する</td><td><code>map</code>、<code>each</code> で別の配列に追加</td><td>結果の配列が欲しいなら <code>map</code>。<code>each</code> は表示や保存など副作用だけの処理に使う</td></tr>
        <tr><td>集計する</td><td><code>sum</code>・<code>tally</code>・<code>group_by</code>、<code>reduce</code>、<code>each_with_object</code></td><td>専用のメソッドがあればそれを使う。数値を順に計算して1つの値にするなら <code>reduce</code>、Hash や配列に集めるなら <code>each_with_object</code></td></tr>
        <tr><td>先頭の数件だけ使う</td><td>通常の書き方、<code>lazy</code></td><td>入力が大きいか終わりがないときだけ <code>lazy</code>。全件を使うなら通常の書き方のほうが速い</td></tr>
        <tr><td>DB の行を絞る・数える</td><td>Relation のメソッド（SQL）、配列にして Ruby のメソッド</td><td>SQL で書ける条件と集計は SQL で。ブロックを渡す <code>select</code>・<code>sum</code> や <code>length</code> は全行を読む</td></tr>
        <tr><td>全件を順に処理する</td><td><code>each</code>、<code>find_each</code></td><td>件数が増えるテーブルでは <code>find_each</code></td></tr>
        <tr><td>捕捉する例外の範囲</td><td>型を指定した <code>rescue</code>、<code>rescue =&gt; e</code>、rescue 修飾子、<code>rescue Exception</code></td><td>復旧方法が分かる型だけを指定する。<code>rescue Exception</code> はアプリのコードでは使わない</td></tr>
        <tr><td>業務の失敗を表す</td><td>独自の例外、戻り値（<code>false</code> や結果のオブジェクト）</td><td>呼び出し元がその場で分岐するなら戻り値、何段も上の呼び出し元で扱うなら例外</td></tr>
        <tr><td>例外を HTTP の応答にする</td><td><code>rescue_from</code>、<code>rescue_responses</code></td><td>本文を作るなら <code>rescue_from</code>、ステータスだけなら <code>rescue_responses</code>。StandardError は登録しない</td></tr>
      </tbody></table></div></Figure>
      <p>Enumerable は配列でも Relation でも同じ名前で書けるため、Relation に当てはめると全行を読む SQL になっていても気づきにくくなります。開発中は SQL ログで WHERE や COUNT を確かめます。rescue も範囲を広げるほど画面は静かになりますが原因はログから消えます。短さより、DB とログに何が残るかで選びます。</p>
      <Callout kind="note" title="例外とエラーの記録">
        <p>捕捉して応答に変えた例外はエラーページに届かず、記録されないことがあります。復旧したが調査したい失敗は <code>Rails.error.report</code> などで送ります。ログとバックトレースは <ChapterLink n={28} section="backtrace" />で扱います。</p>
      </Callout>
      <h3>関連する章</h3>
      <ul>
        <li>値の種類、nil と false の判定、Float と BigDecimal：<ChapterLink n={95} /></li>
        <li>ブロック、yield、Proc と lambda：<ChapterLink n={4} section="block-yield" />、<ChapterLink n={4} section="proc-lambda" /></li>
        <li>Relation が SQL を実行する時点：<ChapterLink n={12} section="lazy" /></li>
        <li>関連先の読み込みと N+1：<ChapterLink n={13} section="n-plus-one" /></li>
        <li>列と行の絞り込み、find_each のバッチ：<ChapterLink n={100} section="projection" />、<ChapterLink n={100} section="batches" /></li>
        <li>例外がエラー応答になるまで：<ChapterLink n={10} section="exceptions" /></li>
        <li>外部 API の失敗の分類と再試行：<ChapterLink n={101} section="failures" />、<ChapterLink n={101} section="retries" /></li>
      </ul>
    </> },
  ],
  sources: [
    { title: 'module Enumerable', publisher: 'Ruby Documentation', url: `${RD}/Enumerable.html`, accessed: '2026-11-27', version: 'Ruby 4.0', note: 'each を定義したクラスに include すると使えるメソッド、選択・変換・集計の API。実行例は Ruby 4.0.9 で実測。' },
    { title: 'Ruby Syntax', publisher: 'Ruby Documentation', url: `${RD}/syntax_rdoc.html`, accessed: '2026-11-27', version: 'Ruby 4.0', note: 'メソッド定義とブロックの構文の一覧。' },
    { title: 'Exception Handling', publisher: 'Ruby Documentation', url: `${RD}/syntax/exceptions_rdoc.html`, accessed: '2026-11-27', version: 'Ruby 4.0', note: 'rescue が既定で StandardError を捕捉すること、上から照合すること、retry、else と ensure の戻り値、rescue 修飾子。' },
    { title: 'class Enumerator', publisher: 'Ruby Documentation', url: `${RD}/Enumerator.html`, accessed: '2026-11-27', version: 'Ruby 4.0', note: 'ブロックなしの each が返す Enumerator、next と StopIteration、with_index、Enumerator.new。' },
    { title: 'class Enumerator::Lazy', publisher: 'Ruby Documentation', url: `${RD}/Enumerator/Lazy.html`, accessed: '2026-11-27', version: 'Ruby 4.0', note: 'lazy が要求された分だけ要素を評価すること、first や to_a で評価が始まること。' },
    { title: 'class Exception', publisher: 'Ruby Documentation', url: `${RD}/Exception.html`, accessed: '2026-11-27', version: 'Ruby 4.0', note: '組み込みの例外クラスの階層、message、cause。' },
    { title: 'class Array（sum）', publisher: 'Ruby Documentation', url: `${RD}/Array.html`, accessed: '2026-11-27', version: 'Ruby 4.0', note: 'Array#sum の初期値と Float の補正つき加算。' },
    { title: 'activerecord/lib/active_record/relation.rb', publisher: 'rails/rails（GitHub）', url: `${GH}/activerecord/lib/active_record/relation.rb#L67`, accessed: '2026-11-27', version: 'Rails 8.1.4.1', note: 'Relation が Enumerable を include すること（67行目）、size が読み込み前は count(:all) を呼ぶこと（363〜369行目）。' },
    { title: 'activerecord/lib/active_record/relation/delegation.rb', publisher: 'rails/rails（GitHub）', url: `${GH}/activerecord/lib/active_record/relation/delegation.rb#L100-L103`, accessed: '2026-11-27', version: 'Rails 8.1.4.1', note: 'each・length などを records に委譲すること。' },
    { title: 'activerecord/lib/active_record/relation/query_methods.rb', publisher: 'rails/rails（GitHub）', url: `${GH}/activerecord/lib/active_record/relation/query_methods.rb#L413-L420`, accessed: '2026-11-27', version: 'Rails 8.1.4.1', note: 'select にブロックを渡すと super（Enumerable#select）を呼ぶこと。' },
    { title: 'activerecord/lib/active_record/relation/calculations.rb', publisher: 'rails/rails（GitHub）', url: `${GH}/activerecord/lib/active_record/relation/calculations.rb#L171-L177`, accessed: '2026-11-27', version: 'Rails 8.1.4.1', note: 'sum にブロックを渡すと map(&block).sum になり、渡さないと SQL の SUM を使うこと。' },
    { title: 'ActiveRecord::Batches（find_each）', publisher: 'Ruby on Rails API', url: 'https://api.rubyonrails.org/v8.1/classes/ActiveRecord/Batches.html', accessed: '2026-11-27', version: 'Rails 8.1.4.1', note: 'find_each の batch_size の既定値 1000、ブロックなしで Enumerator を返すこと。batches.rb の85行目で定義を確かめた。' },
    { title: 'Active Record Query Interface（Retrieving Multiple Records in Batches）', publisher: 'Ruby on Rails Guides', url: 'https://guides.rubyonrails.org/v8.1/active_record_querying.html#retrieving-multiple-records-in-batches', accessed: '2026-11-27', version: 'Rails 8.1', note: 'find_each と find_in_batches の使い方。' },
    { title: 'activesupport/lib/active_support/rescuable.rb', publisher: 'rails/rails（GitHub）', url: `${GH}/activesupport/lib/active_support/rescuable.rb#L53-L133`, accessed: '2026-11-27', version: 'Rails 8.1.4.1', note: 'rescue_from が登録を末尾に追加すること（53〜74行目）、cause の照合（90〜103行目）、後から登録したものから照合すること（124〜133行目）。' },
    { title: 'Action Controller Advanced Topics（rescue_from）', publisher: 'Ruby on Rails Guides', url: 'https://guides.rubyonrails.org/v8.1/action_controller_advanced_topics.html#rescue-from', accessed: '2026-11-27', version: 'Rails 8.1', note: 'rescue_from の with: とブロック、Exception や StandardError を指定することを勧めないこと。' },
    { title: 'Configuring Rails Applications（config.action_dispatch.rescue_responses）', publisher: 'Ruby on Rails Guides', url: 'https://guides.rubyonrails.org/v8.1/configuring.html#config-action-dispatch-rescue-responses', accessed: '2026-11-27', version: 'Rails 8.1', note: '例外のクラス名とステータスの対応を設定すること。' },
    { title: 'actionpack/lib/action_dispatch/middleware/exception_wrapper.rb', publisher: 'rails/rails（GitHub）', url: `${GH}/actionpack/lib/action_dispatch/middleware/exception_wrapper.rb#L12-L25`, accessed: '2026-11-27', version: 'Rails 8.1.4.1', note: 'rescue_responses の既定値（表にない例外は internal_server_error、ParameterMissing は bad_request）。' },
    { title: 'activerecord/lib/active_record/railtie.rb', publisher: 'rails/rails（GitHub）', url: `${GH}/activerecord/lib/active_record/railtie.rb#L23-L26`, accessed: '2026-11-27', version: 'Rails 8.1.4.1', note: 'RecordNotFound を not_found、StaleObjectError を conflict、RecordInvalid を unprocessable_content として登録すること。' },
    { title: 'Operator Precedence', publisher: 'Ruby Documentation', url: `${RD}/syntax/precedence_rdoc.html`, accessed: '2026-11-27', version: 'Ruby 4.0', note: 'rescue 修飾子の優先順位。代入文に付けた場合の解釈は Ruby 4.0.9 の実行結果で確かめた。' },
  ],
}

export default chapter
