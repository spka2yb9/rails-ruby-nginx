import { useState } from 'react'
import type { Chapter } from '../content/types'
import { chapterNumber } from '../content/label'
import { Callout, ChapterLink, Code, Figure, Ref, Term } from '../components/content'
import { Arrow, Box, Svg, T } from '../components/diagram'
import { Stepper } from '../sims/Stepper'
import { FigureChoices } from '../visuals/study-figure'

const figure = (n: number) => `${chapterNumber(114)}-${n}`
const GH = 'https://github.com/rails/rails/blob/v8.1.4.1'
const MY = 'https://dev.mysql.com/doc/refman/8.4/en'

/* ---------- 判断の流れの図（各事例で共通の形） ---------- */
type Step = { q: string[]; yes: string[] }

/** 上から問いに答え、「はい」なら右の案、「いいえ」なら下の問いへ進む図。 */
function DecisionFigure({ id, label, start, steps, last }: { id: string; label: string; start?: string[]; steps: Step[]; last: string[] }) {
  const top = start ? 100 : 20
  const rowH = 92
  const h = top + steps.length * rowH + 76
  return (
    <Svg id={id} w={780} h={h} label={label}>
      {start && (
        <>
          <Box x={20} y={20} w={360} h={56} lines={start} fill="box5" />
          <Arrow x1={200} y1={76} x2={200} y2={top - 2} />
        </>
      )}
      {steps.map((s, i) => {
        const y = top + i * rowH
        return (
          <g key={i}>
            <Box x={20} y={y} w={360} h={60} lines={s.q} fill="box" />
            <Arrow x1={380} y1={y + 30} x2={438} y2={y + 30} accent />
            <T x={409} y={y + 18} fs={11} anchor="middle" tone="acc">はい</T>
            <Box x={440} y={y} w={320} h={60} lines={s.yes} fill="box4" />
            <Arrow x1={200} y1={y + 60} x2={200} y2={y + rowH - 2} />
            <T x={208} y={y + 76} fs={11} tone="muted">いいえ</T>
          </g>
        )
      })}
      <Box x={20} y={top + steps.length * rowH} w={360} h={56} lines={last} fill="bg" dashed />
    </Svg>
  )
}

/* ---------- 図：OFFSET とキーセットが読む範囲 ---------- */
function OffsetKeysetFigure() {
  const x0 = 40
  const x1 = 740
  const mid = x0 + (x1 - x0) / 2
  return (
    <Svg id={figure(2)} w={780} h={290} label="注文 200,000 件を作成時刻と ID の新しい順に並べた帯。OFFSET 100000 では先頭から 100,000 件を読み飛ばした後の 50 件を返す。キーセットでは前のページの末尾の作成時刻と ID の位置を索引で探し、そこから 50 件だけを読む">
      <T x={x0} y={22} bold>(created_at, id) の新しい順に並べた注文 200,000 件</T>
      <rect x={x0} y={38} width={x1 - x0} height={22} rx={3} fill="var(--fig-box)" stroke="var(--fig-line)" />
      <T x={x0} y={74} fs={11} tone="muted">1 件目（最新）</T>
      <T x={mid} y={74} fs={11} tone="muted" anchor="middle">100,001 件目</T>
      <T x={x1} y={74} fs={11} tone="muted" anchor="end">200,000 件目</T>
      <T x={x0} y={104} bold fs={12.5}>OFFSET 100000 LIMIT 50</T>
      <rect x={x0} y={116} width={mid - x0} height={22} rx={3} fill="none" stroke="var(--fig-line)" strokeDasharray="5 4" />
      <T x={x0 + (mid - x0) / 2} y={127} fs={11.5} anchor="middle">並べ替えてから読み飛ばす 100,000 件</T>
      <rect x={mid} y={116} width={14} height={22} rx={2} fill="var(--fig-box5)" stroke="var(--fig-accent)" strokeWidth={2} />
      <T x={mid + 22} y={127} fs={11.5}>返す 50 件</T>
      <T x={x0} y={156} fs={11} tone="muted">実測：MySQL は索引を使わず 200,000 行を読み、上位 100,050 行を並べ替えた（27.8 秒）</T>
      <T x={x0} y={196} bold fs={12.5}>キーセット：created_at と id が末尾の値より小さい行</T>
      <Arrow d={`M ${x0 + 10} 216 C ${x0 + 120} 252, ${mid - 120} 252, ${mid - 4} 226`} accent />
      <T x={x0 + 150} y={266} fs={11.5}>B-Tree で (2026-08-03 06:10:47, 62842) の位置を探す</T>
      <rect x={mid} y={212} width={14} height={22} rx={2} fill="var(--fig-box5)" stroke="var(--fig-accent)" strokeWidth={2} />
      <T x={mid + 22} y={223} fs={11.5}>50 件だけ読む（28.4 ms）</T>
    </Svg>
  )
}

/* ---------- 図：preload と eager_load が受け取る行 ---------- */
function LoadShapesFigure() {
  const orderRow = (x: number, y: number, w: number, key: number) => (
    <rect key={key} x={x} y={y} width={w} height={12} rx={2} fill="var(--fig-box)" stroke="var(--fig-line)" />
  )
  const itemRow = (x: number, y: number, w: number, key: number) => (
    <rect key={key} x={x} y={y} width={w} height={12} rx={2} fill="var(--fig-box4)" stroke="var(--fig-line)" />
  )
  return (
    <Svg id={figure(4)} w={780} h={330} label="preload では注文 50 行と明細 150 行を別々の SQL で受け取る。eager_load で LIMIT と has_many を組み合わせると、先に注文の ID を DISTINCT で 50 個取り、次に注文と明細を結合した 150 行を受け取る。結合した行には注文の列が明細の数だけ繰り返される">
      <T x={20} y={20} bold>preload(:order_items)：SQL 2 回</T>
      <Box x={20} y={34} w={350} h={44} lines={['SELECT orders.* … LIMIT 50', '注文 50 行（note は 1 行 720 バイト）']} fs={12} mono fill="box" subTone="muted" />
      {[0, 1, 2].map((i) => orderRow(20, 88 + i * 16, 220, i))}
      <T x={250} y={110} fs={11} tone="muted">… 50 行</T>
      <Box x={20} y={150} w={350} h={44} lines={['SELECT order_items.* WHERE order_id IN (…)', '明細 150 行（明細の列だけ）']} fs={12} mono fill="box4" subTone="muted" />
      {[0, 1, 2, 3, 4, 5].map((i) => itemRow(20, 204 + i * 16, 70, i))}
      <T x={100} y={250} fs={11} tone="muted">… 150 行</T>
      <T x={410} y={20} bold>eager_load(:order_items)：SQL 2 回</T>
      <Box x={410} y={34} w={350} h={44} lines={['SELECT DISTINCT orders.id … LIMIT 50', '先に表示する注文の ID を 50 個決める']} fs={12} mono fill="box" subTone="muted" />
      <Box x={410} y={90} w={350} h={44} lines={['SELECT orders.*, order_items.* … JOIN', '注文と明細を結合した 150 行']} fs={12} mono fill="box" subTone="muted" />
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <g key={i}>
          {orderRow(410, 146 + i * 16, 220, i)}
          {itemRow(632, 146 + i * 16, 70, i + 100)}
        </g>
      ))}
      <T x={710} y={170} fs={11} tone="muted">… 150 行</T>
      <T x={410} y={258} fs={11.5}>同じ注文の列（note を含む）が明細の数だけ繰り返される</T>
      <rect x={410} y={300} width={14} height={12} fill="var(--fig-box)" stroke="var(--fig-line)" />
      <T x={430} y={306} fs={11}>注文の列</T>
      <rect x={520} y={300} width={14} height={12} fill="var(--fig-box4)" stroke="var(--fig-line)" />
      <T x={540} y={306} fs={11}>明細の列</T>
    </Svg>
  )
}

/* ---------- 図：顧客 3 の履歴で索引を読む範囲 ---------- */
function IndexPathFigure() {
  // 左：作成時刻の索引。顧客 3 の注文（accent）は古い側に偏っている
  const left = Array.from({ length: 18 }, (_, i) => i)
  const hit = new Set([4, 11, 14, 15, 16, 17])
  return (
    <Svg id={figure(6)} w={780} h={330} label="左は (created_at, id) の索引を新しい順に読み、customer_id が 3 の行を探す計画。顧客 3 の注文は古い側に偏っているので、20 件を見つけるまでに 123,557 件を読んだ。右は (customer_id, created_at) の索引で、顧客 3 の注文が連続して並ぶので、その末尾から 20 件だけを読んだ">
      <T x={20} y={20} bold>変更前：idx_orders_created_at_id を逆向きに読む</T>
      {left.map((i) => (
        <rect key={i} x={20 + i * 19} y={40} width={17} height={30} rx={2} fill={hit.has(i) ? 'var(--fig-box5)' : 'var(--fig-box)'} stroke={hit.has(i) ? 'var(--fig-accent)' : 'var(--fig-line)'} />
      ))}
      <Arrow x1={20} y1={86} x2={360} y2={86} accent />
      <T x={20} y={104} fs={11} tone="muted">新しい注文</T>
      <T x={360} y={104} fs={11} tone="muted" anchor="end">古い注文</T>
      <T x={20} y={132} fs={12}>顧客 3 の行（色付き）以外も 1 件ずつ読んで捨てる</T>
      <T x={20} y={152} fs={12}>読んだ索引の項目：123,557 件 → 返した行：20 件</T>
      <T x={20} y={172} fs={12}>実測：10,736 ms（30 回の平均）</T>
      <T x={410} y={20} bold>変更後：idx_orders_customer_created</T>
      <Box x={410} y={40} w={100} h={30} lines="顧客 1" fs={12} fill="box" />
      <Box x={514} y={40} w={60} h={30} lines="顧客 2" fs={12} fill="box" />
      <Box x={578} y={40} w={182} h={30} lines="顧客 3（3,030 件）" fs={12} fill="box5" accent />
      <Arrow d="M 470 96 C 560 120, 700 120, 752 74" accent />
      <T x={410} y={132} fs={12}>customer_id = 3 の末尾（最新）へ B-Tree で移動し</T>
      <T x={410} y={152} fs={12}>created_at の逆順に 20 件だけ読む</T>
      <T x={410} y={172} fs={12}>実測：1.1 ms（30 回の平均）</T>
      <T x={20} y={220} bold fs={12.5}>どちらの計画も EXPLAIN ANALYZE の 1 行目は Limit: 20 row(s)</T>
      <T x={20} y={244} fs={12}>違いは Limit の下の行の rows（索引から読んだ件数）に出る：</T>
      <T x={20} y={266} fs={12} mono>Index scan … idx_orders_created_at_id (reverse) … rows=123557</T>
      <T x={20} y={288} fs={12} mono>Index lookup … idx_orders_customer_created (customer_id=3) (reverse) … rows=20</T>
      <T x={20} y={314} fs={11} tone="muted">左の帯の色の並びは模式的なもの。実際の索引は B-Tree のページに分かれて格納されている</T>
    </Svg>
  )
}

/* ---------- 図：ロック中に外部 API を待つ場合と待たない場合 ---------- */
function LockTimelineFigure() {
  const x0 = 140
  const s = 0.55 // 1ms あたりの幅
  const lane = (y: number, label: string) => (
    <T x={20} y={y + 9} fs={11.5}>{label}</T>
  )
  return (
    <Svg id={figure(9)} w={780} h={330} label="上はロックを取ってから外部 API を 200ms 待つ場合で、購入者 2 以降はロックが空くまで待つため、4 人目の確定は約 800ms 後になる。下は外部 API を先に呼び、短いトランザクションで在庫を減らす場合で、4 人とも約 200ms 後に確定する">
      <T x={20} y={20} bold>D：ロックを取ってから外部 API を待つ</T>
      {[0, 1, 2, 3].map((i) => (
        <g key={i}>
          {lane(36 + i * 26, `購入者 ${i + 1}`)}
          {i > 0 && <rect x={x0} y={36 + i * 26} width={i * 200 * s} height={18} rx={3} fill="none" stroke="var(--fig-line)" strokeDasharray="3 3" />}
          <rect x={x0 + i * 200 * s} y={36 + i * 26} width={200 * s} height={18} rx={3} fill="var(--fig-box5)" stroke="var(--fig-accent)" />
        </g>
      ))}
      <T x={x0 + 800 * s + 10} y={123} fs={11} tone="muted">4 人目の確定は約 800ms 後</T>
      <T x={20} y={162} bold>E：外部 API を先に呼び、短いトランザクションで在庫を減らす</T>
      {[0, 1, 2, 3].map((i) => (
        <g key={i}>
          {lane(178 + i * 26, `購入者 ${i + 1}`)}
          <rect x={x0} y={178 + i * 26} width={200 * s} height={18} rx={3} fill="var(--fig-box4)" stroke="var(--fig-line)" />
          <rect x={x0 + 200 * s + i * 6} y={178 + i * 26} width={6} height={18} rx={1} fill="var(--fig-box5)" stroke="var(--fig-accent)" />
        </g>
      ))}
      <T x={x0 + 230 * s + 20} y={265} fs={11} tone="muted">4 人とも約 200ms 後に確定</T>
      <rect x={20} y={296} width={14} height={12} fill="var(--fig-box5)" stroke="var(--fig-accent)" />
      <T x={40} y={302} fs={11}>行ロックを保持</T>
      <rect x={160} y={296} width={14} height={12} fill="none" stroke="var(--fig-line)" strokeDasharray="3 3" />
      <T x={180} y={302} fs={11}>ロックが空くのを待つ</T>
      <rect x={340} y={296} width={14} height={12} fill="var(--fig-box4)" stroke="var(--fig-line)" />
      <T x={360} y={302} fs={11}>外部 API の応答を待つ（ロックなし）</T>
    </Svg>
  )
}

/* ---------- 図：2つのトランザクションで在庫の行を更新する（操作できる図） ---------- */
type StockSnap = { label: string; who: 1 | 2; wait?: boolean; sql: string; t1: string[]; t2: string[]; row: number; pending?: string; lock: string; orders: number; text: string }

const STOCK_METHODS = ['A ロックなし', 'B FOR UPDATE', 'C 条件付き UPDATE'] as const
const STOCK_STARTS = [5, 1] as const

function stockSteps(method: number, s: number): StockSnap[] {
  const ok = s >= 2
  const pend = (v: number, by: string) => `${by} の変更 ${v}（未確定）`
  const measured = '実験（在庫 5 に 20 人）では B も C も 5 件が確定し、15 件が在庫切れになりました。'
  if (method === 0)
    return [
      { label: 'T1 が読む', who: 1, sql: 'SELECT … WHERE id = ?', t1: [`在庫 ${s} を読んだ`], t2: ['開始前'], row: s, lock: 'なし', orders: 0, text: 'ロックを付けない SELECT はロックを取らずにスナップショットを読みます。' },
      { label: 'T2 が読む', who: 2, sql: 'SELECT … WHERE id = ?', t1: [`在庫 ${s} を読んだ`], t2: [`在庫 ${s} を読んだ`], row: s, lock: 'なし', orders: 0, text: 'T1 はまだ書いていないので、T2 も同じ値を読みます。どちらも在庫が 1 以上なので、買えると判断します。' },
      { label: 'T1 が書く', who: 1, sql: `UPDATE … SET available = ${s - 1}、INSERT`, t1: [`${s - 1} を書いた`, '注文を INSERT'], t2: [`在庫 ${s} を読んだ`], row: s, pending: pend(s - 1, 'T1'), lock: 'T1', orders: 0, text: `update! は Ruby で計算した値 ${s - 1} を SET に書いた UPDATE を送り、在庫の行に排他ロックを取ります。` },
      { label: 'T2 が待つ', who: 2, wait: true, sql: `UPDATE … SET available = ${s - 1}`, t1: [`${s - 1} を書いた`, '注文を INSERT'], t2: [`${s - 1} を書こうとして`, 'T1 のロックを待つ'], row: s, pending: pend(s - 1, 'T1'), lock: 'T1', orders: 0, text: `T2 も自分が読んだ ${s} から計算した ${s - 1} を書こうとし、T1 のロックが外れるまで待ちます。` },
      { label: 'T1 がコミット', who: 1, sql: 'COMMIT', t1: ['コミットした'], t2: [`${s - 1} を書こうとして`, 'ロックを取った'], row: s - 1, lock: 'T2', orders: 1, text: 'T1 のロックが外れ、待っていた T2 の UPDATE がロックを取ります。' },
      { label: 'T2 が書いてコミット', who: 2, sql: `UPDATE … SET available = ${s - 1}、INSERT、COMMIT`, t1: ['コミットした'], t2: [`${s - 1} を書いた`, 'コミットした'], row: s - 1, lock: 'なし', orders: 2, text: `${ok ? `T2 は T1 の結果を見ずに ${s - 1} を書きました。注文は 2 件確定し、在庫は 1 しか減っていません。` : '在庫 1 個に対して注文が 2 件確定しました。'}実験では在庫 5 に 20 件の注文が確定し、在庫は 4 でした。` },
    ]
  if (method === 1)
    return [
      { label: 'T1 がロックして読む', who: 1, sql: 'SELECT … WHERE id = ? FOR UPDATE', t1: [`在庫 ${s} を読んだ`], t2: ['開始前'], row: s, lock: 'T1', orders: 0, text: 'FOR UPDATE を付けた SELECT は読んだ行に排他ロックを取ります。' },
      { label: 'T2 が待つ', who: 2, wait: true, sql: 'SELECT … WHERE id = ? FOR UPDATE', t1: [`在庫 ${s} を読んだ`], t2: ['まだ読めず', 'T1 のロックを待つ'], row: s, lock: 'T1', orders: 0, text: 'T2 の SELECT … FOR UPDATE は T1 のロックが外れるまで待ちます。この時点で T2 は在庫を読んでいません。' },
      { label: 'T1 が書く', who: 1, sql: `UPDATE … SET available = ${s - 1}、INSERT`, t1: [`${s - 1} を書いた`, '注文を INSERT'], t2: ['まだ読めず', 'T1 のロックを待つ'], row: s, pending: pend(s - 1, 'T1'), lock: 'T1', orders: 0, text: 'T1 は読んだ値から 1 を引いて書き、注文を追加します。' },
      { label: 'T1 がコミット', who: 1, sql: 'COMMIT', t1: ['コミットした'], t2: ['ロックを取った'], row: s - 1, lock: 'T2', orders: 1, text: 'T1 のロックが外れ、待っていた T2 の SELECT … FOR UPDATE がロックを取ります。' },
      { label: 'T2 が最新の値を読む', who: 2, sql: 'SELECT … FOR UPDATE（待った後）', t1: ['コミットした'], t2: [`在庫 ${s - 1} を読んだ`], row: s - 1, lock: 'T2', orders: 1, text: `ロックを付けた読み取りはスナップショットではなく最新の確定した値を読みます。T2 は T1 が書いた ${s - 1} を読みます。` },
      ok
        ? { label: 'T2 が書いてコミット', who: 2, sql: `UPDATE … SET available = ${s - 2}、INSERT、COMMIT`, t1: ['コミットした'], t2: [`${s - 2} を書いた`, 'コミットした'], row: s - 2, lock: 'なし', orders: 2, text: `在庫は 2 減り、注文は 2 件です。${measured}` }
        : { label: 'T2 がロールバック', who: 2, sql: 'raise OutOfStock → ROLLBACK', t1: ['コミットした'], t2: ['在庫切れ', 'ロールバックした'], row: 0, lock: 'なし', orders: 1, text: `在庫が 0 なので OutOfStock を発生させ、ロールバックします。注文は 1 件だけです。${measured}` },
    ]
  const cond = 'UPDATE … SET available = available - 1 WHERE id = ? AND available >= 1'
  return [
    { label: 'T1 が条件付きで更新', who: 1, sql: cond, t1: ['1 行を更新した'], t2: ['開始前'], row: s, pending: pend(s - 1, 'T1'), lock: 'T1', orders: 0, text: 'UPDATE は条件に合う行に排他ロックを取り、判定と更新を 1 文で行います。update_all は更新した行数 1 を返します。' },
    { label: 'T2 が待つ', who: 2, wait: true, sql: cond, t1: ['1 行を更新した'], t2: ['同じ UPDATE で', 'T1 のロックを待つ'], row: s, pending: pend(s - 1, 'T1'), lock: 'T1', orders: 0, text: 'T2 の UPDATE も同じ行を更新しようとし、T1 のロックが外れるまで待ちます。' },
    { label: 'T1 がコミット', who: 1, sql: 'INSERT、COMMIT', t1: ['注文を INSERT', 'コミットした'], t2: ['ロックを取った'], row: s - 1, lock: 'T2', orders: 1, text: 'T1 のロックが外れ、待っていた T2 の UPDATE が再開します。' },
    ok
      ? { label: 'T2 が条件を確かめる', who: 2, sql: cond, t1: ['コミットした'], t2: ['1 行を更新した'], row: s - 1, pending: pend(s - 2, 'T2'), lock: 'T2', orders: 1, text: `UPDATE は最新の確定した値 ${s - 1} で条件を確かめます。1 以上なので更新し、update_all は 1 を返します。` }
      : { label: 'T2 が条件を確かめる', who: 2, sql: cond, t1: ['コミットした'], t2: ['0 行を更新した'], row: 0, lock: 'T2', orders: 1, text: 'UPDATE は最新の確定した値 0 で条件を確かめます。available >= 1 に合わないので更新せず、update_all は 0 を返します。' },
    ok
      ? { label: 'T2 がコミット', who: 2, sql: 'INSERT、COMMIT', t1: ['コミットした'], t2: ['注文を INSERT', 'コミットした'], row: s - 2, lock: 'なし', orders: 2, text: `在庫は 2 減り、注文は 2 件です。${measured}` }
      : { label: 'T2 がロールバック', who: 2, sql: 'raise OutOfStock → ROLLBACK', t1: ['コミットした'], t2: ['在庫切れ', 'ロールバックした'], row: 0, lock: 'なし', orders: 1, text: `更新した行数が 0 なので OutOfStock を発生させ、ロールバックします。注文は 1 件だけです。${measured}` },
  ]
}

function StockSnapshot({ i, snap, start }: { i: number; snap: StockSnap; start: number }) {
  const expected = start - snap.orders
  const mismatch = expected !== snap.row
  const rowLines = ['在庫の行（available）', `確定した値 ${snap.row}`, snap.pending ?? '未確定の変更なし', `ロック：${snap.lock}`]
  return (
    <Svg id={`${figure(8)}-${i}`} w={760} h={150} label={`T1：${snap.t1.join('、')}。在庫の行：${rowLines.slice(1).join('、')}。T2：${snap.t2.join('、')}。確定した注文 ${snap.orders} 件。`}>
      <Box x={10} y={24} w={220} h={72} lines={['T1', ...snap.t1]} fs={12} bold subTone="muted" accent={snap.who === 1} />
      <Box x={270} y={10} w={220} h={100} lines={rowLines} fs={12} bold fill="box4" subTone="muted" />
      <Box x={530} y={24} w={220} h={72} lines={['T2', ...snap.t2]} fs={12} bold subTone="muted" accent={snap.who === 2} fill={snap.wait ? 'bg' : 'box'} dashed={snap.wait} />
      <Arrow x1={232} y1={60} x2={268} y2={60} accent={snap.who === 1} />
      <Arrow x1={528} y1={60} x2={492} y2={60} accent={snap.who === 2} dashed={snap.wait} />
      <T x={10} y={136} fs={11.5} tone={mismatch ? 'danger' : 'muted'}>
        {`確定した注文 ${snap.orders} 件。最初の在庫 ${start} − 注文 ${snap.orders} = ${expected}${mismatch ? `、在庫の行の確定した値は ${snap.row}（合わない）` : '（在庫の行の確定した値と一致）'}`}
      </T>
    </Svg>
  )
}

function StockRaceFigure() {
  const [method, setMethod] = useState(0)
  const [startIndex, setStartIndex] = useState(0)
  const start = STOCK_STARTS[startIndex]
  const steps = stockSteps(method, start).map((snap, i) => ({
    label: snap.label,
    detail: (
      <>
        <StockSnapshot i={i + 1} snap={snap} start={start} />
        <p><code>{snap.sql}</code></p>
        <p>{snap.text}</p>
      </>
    ),
  }))
  return (
    <Figure
      n={figure(8)}
      title="2つのトランザクションが同じ在庫の行を更新する順序"
      caption="概念モデルです。T1 が先に動く1つの順序だけを描いています。20 スレッドの実験では、どのトランザクションが先に読むか、先にロックを取るかは実行ごとに変わります。各段階で待つかどうかと読んだ値は、この順序で2つの接続を動かし、MySQL 8.4.13（REPEATABLE READ）で確かめました。"
    >
      <FigureChoices label="方式" options={STOCK_METHODS} selected={method} onSelect={setMethod} />
      <FigureChoices label="最初の在庫" options={STOCK_STARTS.map((v) => `${v} 個`)} selected={startIndex} onSelect={setStartIndex} />
      <Stepper key={`${method}-${start}`} steps={steps} />
    </Figure>
  )
}

/* ---------- 図：一意性の検証と一意索引の競合 ---------- */
function RaceFigure() {
  const col = (x: number, title: string) => <T x={x + 80} y={50} fs={12} bold anchor="middle">{title}</T>
  const step = (x: number, y: number, lines: string[], tone: 'box' | 'box4' | 'box5' = 'box', accent = false) => (
    <Box x={x} y={y} w={160} h={44} lines={lines} fs={11.5} fill={tone} accent={accent} subTone="muted" />
  )
  return (
    <Svg id={figure(11)} w={780} h={330} label="左は一意索引がない場合。2 つのスレッドがどちらも検証の SELECT で該当なしと判断し、どちらも INSERT に成功して同じ番号の行が 2 つできる。右は一意索引がある場合。後から INSERT したスレッドは Duplicate entry のエラーを受け、ActiveRecord::RecordNotUnique になる">
      <T x={20} y={20} bold>一意性の検証だけ</T>
      <T x={410} y={20} bold>一意索引あり</T>
      {col(20, 'スレッド 0')}
      {col(200, 'スレッド 1')}
      {col(410, 'スレッド 0')}
      {col(590, 'スレッド 1')}
      {[20, 200, 410, 590].map((x) => <g key={x}>{step(x, 66, ['検証の SELECT', '該当する行なし'])}</g>)}
      {[20, 200, 410, 590].map((x) => <Arrow key={x} x1={x + 80} y1={110} x2={x + 80} y2={128} />)}
      {[20, 200, 410, 590].map((x) => <g key={x}>{step(x, 130, ['INSERT', "(1, 'A-1001')"])}</g>)}
      {[20, 200, 410, 590].map((x) => <Arrow key={x} x1={x + 80} y1={174} x2={x + 80} y2={192} />)}
      {step(20, 194, ['保存', 'COMMIT'], 'box4')}
      {step(200, 194, ['保存', 'COMMIT'], 'box4')}
      {step(410, 194, ['保存', 'COMMIT'], 'box4')}
      {step(590, 194, ['Duplicate entry', 'RecordNotUnique'], 'box5', true)}
      <T x={20} y={266} fs={12} tone="danger">同じ番号の行が 2 つ残る（実測）</T>
      <T x={410} y={266} fs={12}>行は 1 つ。後のスレッドは例外を受け取る</T>
      <T x={410} y={288} fs={12}>（実測）。例外を捕まえて既存の行と比べる</T>
      <T x={20} y={318} fs={11} tone="muted">実験では検証と INSERT の間に 200ms 待たせて、毎回この順序になるようにした</T>
    </Svg>
  )
}

const measureCode = `
# common.rb（抜粋）：SQL の回数・経過時間・割り当て数を測る
def measure(label, runs: 1)
  sqls = []
  sub = ActiveSupport::Notifications.subscribe("sql.active_record") do |*, payload|
    sqls << payload[:sql] unless %w[SCHEMA TRANSACTION].include?(payload[:name])
  end
  result = nil
  GC.start
  a0 = GC.stat(:total_allocated_objects)
  t0 = Process.clock_gettime(Process::CLOCK_MONOTONIC)
  runs.times { result = yield }
  ms = (Process.clock_gettime(Process::CLOCK_MONOTONIC) - t0) * 1000 / runs
  alloc = (GC.stat(:total_allocated_objects) - a0) / runs
  ActiveSupport::Notifications.unsubscribe(sub)
  printf("%-38s SQL %3d回  %8.1f ms  割り当て %9d 個\\n", label, sqls.size / runs, ms, alloc)
  [result, sqls]
end
`

const schemaCode = `
# seed.rb（抜粋）：MySQL 8.4.13 のデータベース ag_114 に作った表
ActiveRecord::Schema.define do
  create_table :customers do |t|
    t.string :name, null: false
    t.string :email, null: false
    t.timestamps
  end
  create_table :orders do |t|
    t.references :customer, null: false   # index_orders_on_customer_id ができる
    t.string :status, null: false
    t.integer :total_cents, null: false
    t.text :note                            # 一覧では使わない長い列
    t.timestamps
  end
  create_table :order_items do |t|
    t.references :order, null: false
    t.string :product_name, null: false
    t.integer :quantity, null: false
    t.integer :price_cents, null: false
  end
end
`

const queryCode = `
# query.rb（抜粋）。各行を measure で囲み、runs: の回数の平均を出した
# A 最初の実装：全件を読み込んでから Ruby で並べ替える
Order.all.sort_by { |o| [o.created_at, o.id] }.reverse.first(50)
# B 並べ替えと件数の制限を SQL に移す
Order.order(created_at: :desc, id: :desc).limit(50).to_a
# C さらに画面で使う 3 列だけを取り出す
Order.order(created_at: :desc, id: :desc).limit(50).pluck(:id, :status, :created_at)

# ここで索引を追加して B と C を測り直す
ActiveRecord::Base.connection.add_index :orders, [:created_at, :id], name: "idx_orders_created_at_id"

base = Order.order(created_at: :desc, id: :desc)
# D 100,000 件目からの 50 件を OFFSET で取る
base.offset(100_000).limit(50).pluck(:id, :status, :created_at)
# E 100,000 件目の (created_at, id) を末尾として、その後ろの 50 件を取る
base.where("created_at < ? OR (created_at = ? AND id < ?)", last_at, last_at, last_id)
    .limit(50).pluck(:id, :status, :created_at)
`

const queryOut = `
== 索引なし（主キーと customer_id の索引だけ）
A Ruby で並べ替える           SQL 1回  43299.8 ms  割り当て 2410326 個
B DB で並べ替えて 50 件       SQL 1回  22185.7 ms  割り当て     763 個
C 必要な 3 列だけ pluck       SQL 1回  23616.7 ms  割り当て     444 個
A・B・C の 50 件の ID は同じ: 90649, 91446, ... 23827
-> Limit: 50 row(s)  (cost=24295 rows=50)
    -> Sort: orders.created_at DESC, orders.id DESC, limit input to 50 row(s) per chunk
        -> Table scan on orders  (cost=24295 rows=189486)

== 索引 (created_at, id) を追加
add_index: 15.1 秒
B DB で並べ替えて 50 件       SQL 1回     46.5 ms  割り当て     667 個
C 必要な 3 列だけ pluck       SQL 1回     43.7 ms  割り当て     370 個
-> Limit: 50 row(s)  (cost=1.54 rows=50)
    -> Index scan on orders using idx_orders_created_at_id (reverse)  (cost=1.54 rows=50)

== 2001 ページ目（100,000 件目から 50 件）
D OFFSET 100000               SQL 1回  27834.7 ms  割り当て     409 個
E 末尾の (created_at, id) から SQL 1回     28.4 ms  割り当て     389 個
D と E の 50 件は同じ
`

const explainOffsetOut = `
-- D の EXPLAIN ANALYZE（索引があっても全件を読んで並べ替えた）
-> Limit/Offset: 50/100000 row(s)  (actual time=29977..29977 rows=50 loops=1)
    -> Sort: orders.created_at DESC, orders.id DESC, limit input to 100050 row(s) per chunk
           (actual time=29814..29932 rows=100050 loops=1)
        -> Table scan on orders  (actual time=17.8..27359 rows=200000 loops=1)

-- E の EXPLAIN ANALYZE（索引の該当位置から 50 件だけ読んだ）
-> Limit: 50 row(s)  (actual time=89.7..89.7 rows=50 loops=1)
    -> Index range scan on orders using idx_orders_created_at_id over
       (created_at < '2026-08-03 06:10:47.000000') OR (created_at = '2026-08-03 06:10:47.000000' AND id < 62842)
       (reverse)  (actual time=89.6..89.6 rows=50 loops=1)
`

const controllerCode = `
# app/controllers/admin/orders_controller.rb（アプリケーションに組み込む形）
class Admin::OrdersController < ApplicationController
  PER_PAGE = 50

  def index
    scope = Order.order(created_at: :desc, id: :desc).limit(PER_PAGE)
    if (cursor = params[:before]).present?
      time, id = cursor.split(",", 2)
      scope = scope.where("created_at < :t OR (created_at = :t AND id < :id)",
                          t: Time.iso8601(time), id: Integer(id))
    end
    @orders = scope.select(:id, :status, :created_at).to_a
    last = @orders.last
    # マイクロ秒まで含めて次のページの条件を作る（created_at は datetime(6)）
    @next_cursor = last && [last.created_at.iso8601(6), last.id].join(",")
  rescue ArgumentError, TypeError
    head :bad_request   # 形式の違うカーソルは 400 にする
  end
end
`

const nplus1Code = `
# nplus1.rb（抜粋）。base は前の事例と同じ「新しい順に 50 件」の Relation
base = -> { Order.order(created_at: :desc, id: :desc).limit(50) }

measure("遅延読み込み（そのまま）", runs: 5) { base.call.map { |o| o.customer.name } }
measure("preload(:customer)", runs: 5)       { base.call.preload(:customer).map { |o| o.customer.name } }
measure("eager_load(:customer)", runs: 5)    { base.call.eager_load(:customer).map { |o| o.customer.name } }
measure("includes(:customer)", runs: 5)      { base.call.includes(:customer).map { |o| o.customer.name } }

measure("遅延読み込み（そのまま）", runs: 5) { base.call.map { |o| o.order_items.sum(&:quantity) } }
measure("preload(:order_items)", runs: 5)    { base.call.preload(:order_items).map { |o| o.order_items.sum(&:quantity) } }
measure("eager_load(:order_items)", runs: 5) { base.call.eager_load(:order_items).map { |o| o.order_items.sum(&:quantity) } }

begin
  base.call.strict_loading.each { |o| o.customer.name }
rescue ActiveRecord::StrictLoadingViolationError => e
  puts "#{e.class}: #{e.message}"
end
`

const nplus1Out = `
== 注文 50 件と顧客名
遅延読み込み（そのまま）    SQL 51回   105.5 ms  割り当て 7790 個
   SELECT \`customers\`.* FROM \`customers\` WHERE \`customers\`.\`id\` = 1534 LIMIT 1
   SELECT \`customers\`.* FROM \`customers\` WHERE \`customers\`.\`id\` = 728 LIMIT 1   ……
preload(:customer)          SQL  2回     5.7 ms  割り当て 1721 個
   SELECT \`customers\`.* FROM \`customers\` WHERE \`customers\`.\`id\` IN (1534, 728, 925, …)
eager_load(:customer)       SQL  1回    11.5 ms  割り当て 2268 個
includes(:customer)         SQL  2回     4.1 ms  割り当て 1744 個

== 注文 50 件と明細（1 件の注文に明細 3 行）
遅延読み込み（そのまま）    SQL 51回   302.9 ms  割り当て 9632 個
preload(:order_items)       SQL  2回    26.5 ms  割り当て 3435 個
eager_load(:order_items)    SQL  2回    36.0 ms  割り当て 5128 個
   SELECT DISTINCT \`orders\`.\`created_at\` AS alias_0, \`orders\`.\`id\` AS alias_1, \`orders\`.\`id\`
     FROM \`orders\` LEFT OUTER JOIN \`order_items\` ON … LIMIT 50
   SELECT \`orders\`.\`id\` AS t0_r0, … \`orders\`.\`note\` AS t0_r4, … FROM \`orders\` LEFT OUTER JOIN …
   結合の結果: 150 行（注文の列を明細の数だけ繰り返す。note は 1 行 720 バイト）

== strict_loading で遅延読み込みを例外にする
ActiveRecord::StrictLoadingViolationError: \`Order\` is marked for strict_loading.
  The Customer association named \`:customer\` cannot be lazily loaded.
`

const specCode = `
# order_list_spec.rb：一覧の SQL の回数を固定する spec
require_relative "common"

def recent_orders_for_list
  Order.order(created_at: :desc, id: :desc).limit(50).preload(:customer)
end

def count_queries
  count = 0
  counter = ->(*, payload) { count += 1 unless %w[SCHEMA TRANSACTION].include?(payload[:name]) }
  ActiveSupport::Notifications.subscribed(counter, "sql.active_record") { yield }
  count
end

RSpec.describe "注文一覧の読み込み" do
  it "表示件数が増えても SQL は 2 回" do
    queries = count_queries { recent_orders_for_list.each { |order| order.customer.name } }
    expect(queries).to eq 2
  end

  it "先読みを外すと失敗する（この spec が N+1 を検出できることの確認）" do
    queries = count_queries { Order.order(created_at: :desc, id: :desc).limit(50).each { |order| order.customer.name } }
    expect(queries).to eq 2
  end
end
`

const specOut = `
$ rspec order_list_spec.rb
.F

  1) 注文一覧の読み込み 先読みを外すと失敗する（この spec が N+1 を検出できることの確認）
     Failure/Error: expect(queries).to eq 2

       expected: 2
            got: 51

2 examples, 1 failure
`

const indexOut = `
== customer_id の索引と (created_at, id) の索引だけ
顧客 1（20,147 件） 20 件    SQL 1回      6.8 ms
   -> Limit: 20 row(s)  (actual time=0.118..0.526 rows=20 loops=1)
       -> Filter: (orders.customer_id = 1)  (actual time=0.116..0.523 rows=20 loops=1)
           -> Index scan on orders using idx_orders_created_at_id (reverse)  (actual time=0.037..0.506 rows=209 loops=1)
顧客 2（29 件） 20 件        SQL 1回      1.3 ms
   -> Limit: 20 row(s)  (actual time=0.246..0.251 rows=20 loops=1)
       -> Sort: orders.created_at DESC, orders.id DESC, limit input to 20 row(s) per chunk
           -> Index lookup on orders using index_orders_on_customer_id (customer_id=2)  (… rows=29 loops=1)
顧客 3（3,030 件） 20 件     SQL 1回  10736.4 ms
   -> Limit: 20 row(s)  (actual time=538..5274 rows=20 loops=1)
       -> Filter: (orders.customer_id = 3)  (actual time=538..5274 rows=20 loops=1)
           -> Index scan on orders using idx_orders_created_at_id (reverse)  (actual time=6.17..5268 rows=123557 loops=1)

add_index (customer_id, created_at): 2.8 秒
== (customer_id, created_at) を追加（id は書かない）
顧客 1（20,147 件） 20 件    SQL 1回      1.0 ms
   -> Index lookup on orders using idx_orders_customer_created (customer_id=1) (reverse)  (… rows=20 loops=1)
顧客 2（29 件） 20 件        SQL 1回      0.5 ms
   -> Index lookup on orders using idx_orders_customer_created (customer_id=2) (reverse)  (… rows=20 loops=1)
顧客 3（3,030 件） 20 件     SQL 1回      1.1 ms
   -> Index lookup on orders using idx_orders_customer_created (customer_id=3) (reverse)  (… rows=20 loops=1)

== 重複した索引（sys.schema_redundant_indexes）
   index_orders_on_customer_id | customer_id | idx_orders_customer_created | customer_id,created_at

== 索引の大きさ（mysql.innodb_index_stats, 16KB ページ）
   PRIMARY                        164.7 MB
   idx_orders_created_at_id         5.5 MB
   idx_orders_customer_created      6.5 MB
   index_orders_on_customer_id      7.5 MB
`

const indexCode = `
# index.rb（抜粋）
def history(customer_id) = Order.where(customer_id: customer_id).order(created_at: :desc, id: :desc).limit(20)

[1, 2, 3].each do |cid|
  measure("顧客 #{cid} 20 件", runs: 30) { history(cid).pluck(:id, :status, :created_at) }
  puts conn.select_all("EXPLAIN ANALYZE #{history(cid).select(:id, :status, :created_at).to_sql}").rows.flatten.first
end

conn.add_index :orders, [:customer_id, :created_at], name: "idx_orders_customer_created", algorithm: :inplace
# 追加後に同じ 3 人を測り直し、sys.schema_redundant_indexes と mysql.innodb_index_stats を読む
`

const indexMigration = `
# db/migrate/20261127000001_add_customer_history_index_to_orders.rb
class AddCustomerHistoryIndexToOrders < ActiveRecord::Migration[8.1]
  def change
    # ALGORITHM=INPLACE を付け、テーブルを複製する方式になる場合は失敗させる
    add_index :orders, [:customer_id, :created_at],
              name: "idx_orders_customer_created", algorithm: :inplace
  end
end

# db/migrate/20261204000001_remove_redundant_customer_index_from_orders.rb
# 新しい索引で計画が切り替わったことを本番で確かめてから、別のリリースで消す
# customer_id で絞って id の順に並べる SQL があれば、その計画も消す前に確かめる
class RemoveRedundantCustomerIndexFromOrders < ActiveRecord::Migration[8.1]
  def change
    remove_index :orders, :customer_id, name: "index_orders_on_customer_id"
  end
end
`

const dropOut = `
-- orders を複製した表で、customer_id だけの索引を削除する前後に実行（cost は省略）
EXPLAIN ANALYZE SELECT id, status FROM orders_dropcheck
  WHERE customer_id = ? ORDER BY id DESC LIMIT 20;

== 削除前（customer_id の索引と (customer_id, created_at) の索引がある）
顧客 1  -> Filter: (orders_dropcheck.customer_id = 1)
            -> Index scan on orders_dropcheck using PRIMARY (reverse)  (actual time=0.0503..0.13 rows=174 loops=1)
顧客 2  -> Index lookup on orders_dropcheck using index_orders_on_customer_id (customer_id=2) (reverse)  (actual time=0.147..8.46 rows=20 loops=1)
顧客 3  -> Index lookup on orders_dropcheck using index_orders_on_customer_id (customer_id=3) (reverse)  (actual time=51.8..51.8 rows=20 loops=1)

== 削除後（(customer_id, created_at) の索引だけ）
顧客 1  -> Filter: (orders_dropcheck.customer_id = 1)
            -> Index scan on orders_dropcheck using PRIMARY (reverse)  (actual time=0.0204..0.0963 rows=174 loops=1)
顧客 2  -> Sort: orders_dropcheck.id DESC, limit input to 20 row(s) per chunk  (actual time=18.6..18.6 rows=20 loops=1)
            -> Index lookup on orders_dropcheck using idx_orders_customer_created (customer_id=2)  (actual time=6.57..18.6 rows=29 loops=1)
顧客 3  -> Filter: (orders_dropcheck.customer_id = 3)  (actual time=1.37..337 rows=20 loops=1)
            -> Index scan on orders_dropcheck using PRIMARY (reverse)  (actual time=0.0794..324 rows=137742 loops=1)
`

const txCode = `
# transaction.rb（抜粋）。在庫の表 inventory_items と注文の表 stock_orders を使う
class OutOfStock < StandardError; end
def fake_payment_api = sleep(0.2)   # 外部の決済 API の応答を 200ms と仮定

# A ロックせずに読んで書く（最初の実装）
ActiveRecord::Base.transaction do
  item = InventoryItem.find(id)
  raise OutOfStock if item.available < 1
  sleep 0.01                                  # 読んでから書くまでの処理
  item.update!(available: item.available - 1)
  StockOrder.create!(inventory_item_id: id, status: "confirmed")
end

# B lock で行をロックする（SELECT ... FOR UPDATE）
ActiveRecord::Base.transaction do
  item = InventoryItem.lock.find(id)
  raise OutOfStock if item.available < 1
  sleep 0.01
  item.update!(available: item.available - 1)
  StockOrder.create!(inventory_item_id: id, status: "confirmed")
end

# C 条件付きの UPDATE と、更新した行数の確認
ActiveRecord::Base.transaction do
  changed = InventoryItem.where(id: id).where("available >= 1").update_all("available = available - 1")
  raise OutOfStock if changed == 0
  StockOrder.create!(inventory_item_id: id, status: "confirmed")
end

# D は B の sleep 0.01 を fake_payment_api に置き換えたもの（ロック中に外部 API を待つ）
# E は fake_payment_api を transaction の前で呼び、中身は C と同じもの
`

const txOut = `
== 最後の 5 個を 20 人が同時に買う
A ロックせずに読んで書く   在庫  5 に 20 人: 確定 20 件・在庫切れ  0 件・残り在庫 4・注文行 20・ 987 ms
B lock で行をロック        在庫  5 に 20 人: 確定  5 件・在庫切れ 15 件・残り在庫 0・注文行  5・ 257 ms
C 条件付きの UPDATE        在庫  5 に 20 人: 確定  5 件・在庫切れ 15 件・残り在庫 0・注文行  5・ 305 ms

== 在庫 10 個を 10 人が同時に買う（外部 API 200ms）
D ロック中に外部 API を待つ          在庫 10 に 10 人: 確定 10 件・残り在庫 0・2332 ms
E 外部 API をトランザクションの前に  在庫 10 に 10 人: 確定 10 件・残り在庫 0・ 980 ms

== B の 1 件分の SQL
   BEGIN
   SELECT \`inventory_items\`.* FROM \`inventory_items\` WHERE \`inventory_items\`.\`id\` = 6 LIMIT 1 FOR UPDATE
   UPDATE \`inventory_items\` SET \`inventory_items\`.\`available\` = 0 WHERE \`inventory_items\`.\`id\` = 6
   INSERT INTO \`stock_orders\` (\`inventory_item_id\`, \`status\`) VALUES (6, 'confirmed')
   COMMIT
`

const integrityOut = `
== 1. 一意性バリデーションだけで、同じ番号を 2 つのスレッドが同時に登録
スレッド0: 保存
スレッド1: 保存
   保存された行: 2

== 2. 既存の重複を探す
   SELECT store_id, external_number, COUNT(*) AS n, MIN(id) AS keep_id FROM channel_orders
   GROUP BY store_id, external_number HAVING COUNT(*) > 1
   => [1, "A-1001", 2, 1]

== 3. 重複が残ったまま一意索引を作る
   ActiveRecord::RecordNotUnique: Mysql2::Error: Duplicate entry '1-A-1001' for key 'channel_orders.idx_channel_orders_store_number'

== 4. 重複を片付けてから一意索引を作り、同じ競合を起こす
スレッド0: 保存
スレッド1: ActiveRecord::RecordNotUnique: Mysql2::Error: Duplicate entry '1-A-1001' for key 'channel_orders.idx_channel_orders_store_number'
   保存された行: 1

== 5. NULL は一意索引で重複とみなされない
   store_id=1 で external_number が NULL の行: 2
   NOT NULL にできない: ActiveRecord::StatementInvalid: Mysql2::Error: Invalid use of NULL value
   NULL の行を片付けた後、NOT NULL に変更

== 6. 一意制約の違反を、再送と別内容の競合に分ける
   A-2001 1200円 → id=7 を返す
   A-2001 1200円 → id=7 を返す
   A-2001 9900円 → DuplicateOrderConflict: A-2001 は別の内容で登録済み

== 7. CHECK 制約で在庫を負にしない
   ActiveRecord::CheckViolation: Mysql2::Error: Check constraint 'stock_levels_available_non_negative' is violated.
`

const integrityModel = `
# integrity.rb（抜粋）
class ChannelOrder < ActiveRecord::Base
  validates :external_number, uniqueness: { scope: :store_id }
  # 実験用：検証の SELECT と INSERT の間を 200ms 空けて、競合を毎回起こす
  before_create { sleep 0.2 }
end

# 同じ番号を 2 つのスレッドから同時に登録する
2.times.map do |i|
  Thread.new do
    ActiveRecord::Base.connection_pool.with_connection do
      ChannelOrder.create!(store_id: 1, external_number: "A-1001", amount_cents: 4_800)
      "スレッド#{i}: 保存"
    rescue => e
      "スレッド#{i}: #{e.class}: #{e.message}"
    end
  end
end.map(&:value)
`

const integrityMigration = `
# db/migrate/20261127000002_add_unique_external_number_to_channel_orders.rb
# 前提：重複と NULL の行は、業務の担当者が残す行を決めて片付け済み
class AddUniqueExternalNumberToChannelOrders < ActiveRecord::Migration[8.1]
  def change
    change_column_null :channel_orders, :external_number, false
    add_index :channel_orders, [:store_id, :external_number],
              unique: true, name: "idx_channel_orders_store_number"
  end
end

# 在庫の数のように、値の範囲の規則は CHECK 制約にできる
class AddNonNegativeCheckToStockLevels < ActiveRecord::Migration[8.1]
  def change
    add_check_constraint :stock_levels, "available >= 0",
                         name: "stock_levels_available_non_negative"
  end
end
`

const registerCode = `
class DuplicateOrderConflict < StandardError; end

# モールから届いた注文を登録する。同じ番号が来たら、内容を比べて扱いを分ける
def register(store_id:, number:, amount_cents:)
  ChannelOrder.create!(store_id: store_id, external_number: number, amount_cents: amount_cents)
rescue ActiveRecord::RecordNotUnique, ActiveRecord::RecordInvalid
  existing = ChannelOrder.find_by!(store_id: store_id, external_number: number)
  raise DuplicateOrderConflict, "#{number} は別の内容で登録済み" unless existing.amount_cents == amount_cents
  existing                                        # 同じ内容の再送：登録済みの行を返す
end
`

const chapter: Chapter = {
  number: 114,
  part: 11,
  title: "一覧の検索と注文の整合性を改善する",
  summary: "注文一覧のクエリ、N+1、索引、在庫の引き当てのトランザクション、外部注文番号の一意性を、MySQL 8.4.13 で測った結果から判断する五つの事例です。",
  goals: [
    "SQL の回数・読んだ行数・割り当て数を測り、クエリの書き方と索引を選ぶ",
    "preload と eager_load を、関連の種類と使い方から選ぶ",
    "トランザクションに入れる処理と、ロックの方式を決める",
    "DB の制約とバリデーションの役割を分け、制約に違反したときの扱いを決める",
  ],
  prerequisites: [12, 13, 15, 37, 38, 100],
  sections: [
    {
      id: "overview",
      title: "この章で扱う五つの事例と読み方",
      body: (
        <>
          <p>この章では EC サイトの管理画面と注文処理で起きた五つの問題を扱います。対象は、一覧の並べ替えとページ送り、N+1（一覧の行ごとに関連を読む SQL が増えること）、顧客別履歴の索引、在庫引き当てのトランザクション、外部注文番号の一意性です。症状は SQL 101回、履歴10秒、在庫5に注文20件、注文番号の二重登録でした。数値は MySQL 8.4.13・注文200,000件の実測で、時間はマシン負荷でも変わるため読んだ行数も根拠にします。</p>
          <p>各事例は「課題、原因や背景、解決方法の選択肢、判断基準、具体的な実装例、メリット・デメリット、トレードオフ」の順に書きます。仕組みは既存章（N+1 と読み込み方式は <ChapterLink n={13} section="n-plus-one" />、索引と実行計画は <ChapterLink n={37} />、ロックと分離レベルは <ChapterLink n={38} />、トランザクション API は <ChapterLink n={15} section="transaction" />、列とページ送りは <ChapterLink n={100} />）に任せ、この章は「この状況ではどの案を選ぶか」を決める手順に絞ります。五つの事例は同じ orders テーブルを使い、判断の流れ図を添えます。図は上から問いに答え、「はい」なら右の案、「いいえ」なら下の問いへ進み、複数案を組み合わせる場合もあります。</p>
        </>
      ),
    },
    {
      id: "setup",
      title: "検証に使ったデータと計測の方法",
      body: (
        <>
          <p>検証には Docker の MySQL 8.4.13 と、Ruby 4.0.9・Active Record 8.1.4.1・mysql2 0.5.7 を使いました。Rails 全体は作らず、Active Record だけを読み込んだ Ruby スクリプトから接続しています。モデル定義と生成 SQL は Rails アプリと同じです。</p>
          <Code lang="ruby" title="検証に使った表" code={schemaCode} />
          <p>データは顧客 5,000 人、注文 200,000 件、明細 600,000 行です。注文の作成時刻（created_at）は 2026 年 5 月から 10 月までの約 180 日に散らばっています。時刻は秒の単位でそろえたので、同じ時刻の注文が 1,262 組あります。顧客 1 は法人の顧客で、注文の約 10%（20,147 件）を占めます。顧客 3 は 5 月の古い注文を中心に 3,030 件を持ちます。注文の note 列には一覧では使わない 720 バイトの文字列を入れました。</p>
          <p>計測には次の measure を使いました。ActiveSupport::Notifications の <code>sql.active_record</code> を購読して SQL を数え、<code>Process.clock_gettime</code> で経過時間を、<code>GC.stat(:total_allocated_objects)</code> の増分で Ruby が割り当てたオブジェクトの数を測ります<Ref n={16} /><Ref n={17} />。スキーマ情報の取得（name が SCHEMA）と BEGIN・COMMIT（name が TRANSACTION）は回数に含めません。</p>
          <Code lang="ruby" title="common.rb の計測用メソッド" code={measureCode} />
          <p>測定は Intel Core i7-1270P の WSL2 上で、Docker に 4 vCPU・15GB を割り当てました。MySQL の <code>innodb_buffer_pool_size</code> は既定の 128MB で、orders テーブルの約 165MB は収まりません<Ref n={15} />。そのため全行を読む SQL はディスク読み込みが多く、時間が長く出ます。測定中の負荷平均は 2〜30 で、クエリの事例は 20〜30 の時間帯に測っています。</p>
          <Callout kind="note" title="読んだ行数で比べる">
            <p>時間の値はマシンや同時に動いている処理で大きく変わります。顧客 1 の注文履歴の SQL（索引の事例）は、負荷の違う 2 回の測定で 12.8 ms と 6.8 ms でした。この章では、同じ条件で続けて測った案どうしの比と、<code>EXPLAIN ANALYZE</code> が示す読んだ行数（rows）を判断の根拠にします。読んだ行数はマシンの負荷では変わりません<Ref n={2} />。自分のアプリケーションで判断するときは、本番に近いデータ量と分布で同じ値を測ります。</p>
          </Callout>
        </>
      ),
    },
    {
      id: "query",
      title: "注文一覧の並べ替えとページ送りを DB に任せる",
      body: (
        <>
          <h3>1. 課題</h3>
          <p>管理画面の「最近の注文」は ID・状態・作成時刻を新しい順に50件ずつ表示します。200,000件を超えたころから開くたびに数十秒かかり、「次へ」の後ろほど遅くなりました。運用担当者は数千件前までさかのぼるため、同じ作成時刻でもページ境界で重複・欠落しない並び順が必要です。</p>
          <h3>2. 原因や背景</h3>
          <p>最初の実装は、注文が数百件だった時期に書かれた次のコードでした。</p>
          <Code lang="ruby" title="最初の実装" code={`@orders = Order.all.sort_by { |o| [o.created_at, o.id] }.reverse.first(50)`} />
          <p><code>Order.all</code> は無条件の SELECT 1回で全行をモデル化し、Ruby が並べ替えて先頭50件を取ります。SQL 1回なので回数だけ見ると気づきませんが、約241万個を割り当てて43秒かかり、不要な note 列（1行720バイト）も200,000行分受け取ります。</p>
          <p>ページ送りは <code>OFFSET</code> でした。<code>OFFSET 100000</code> は先頭100,000行を読み飛ばす指定で、DB は読み飛ばす行も並べ替えて数えるため、後ろのページほど読む行が増えます<Ref n={6} />。</p>
          <h3>3. 解決方法の選択肢</h3>
          <ul>
            <li>案 1：並べ替えと件数の制限を SQL に移す（<code>order</code> と <code>limit</code>）。Ruby が受け取る行は 50 行になる。</li>
            <li>案 2：案 1 に加えて、画面で使う列だけを取得する（<code>select</code> または <code>pluck</code>）。</li>
            <li>案 3：(created_at, id) の索引を作り、DB が並べ替えずに索引の順に読めるようにする。</li>
            <li>案 4：OFFSET の代わりに、前のページの末尾の (created_at, id) より後ろを取る<Term en="keyset pagination">キーセットページネーション</Term>にする（<ChapterLink n={100} section="pagination" />）。</li>
          </ul>
          <h3>4. 判断基準</h3>
          <p>最初に確かめるのは、変更の前後で画面に出る注文が変わらないことです。並び順は (created_at, id) で一意に決めます。created_at だけでは同じ時刻の注文の順序が決まらず、OFFSET でもキーセットでも、ページの境目で同じ注文が二度出たり抜けたりします。</p>
          <p>Ruby に渡す行数が画面の50件より多ければ、案1を採用します。50件しか使わないなら、それ以上を渡す理由はありません。</p>
          <p>並べ替えに使う列に索引がなければ、DB は LIMIT 50 でも全行を読んで並べ替えます。一覧を何度も開く画面なら案 3 の索引を作ります。索引は書き込みのたびに更新され、容量も使います。</p>
          <p>ページ送りは任意のページ番号へ移動する必要があるかで決めます。必要なら OFFSET を残し、深いページを開けないように上限を設けるか、日付や注文番号で絞る検索を用意します。「次へ」と「前へ」だけで足りるなら案4にします。</p>
          <p>列を絞る案2は、受け取る行が少ないときは効果が小さく、<code>pluck</code> にすると戻り値が配列になってモデルのメソッドを使えなくなります。表示にモデルのメソッドを使うなら <code>select</code>、使わないなら <code>pluck</code> を選び、測った差が小さければ変えない、という順に考えます。</p>
          <Figure n={figure(1)} title="一覧のクエリを直す判断の流れ" caption="上から順に問いに答えます。図は判断の順序を単純化したもので、実際には複数の案を組み合わせます（この事例では案 1・3・4 を採用）。">
            <DecisionFigure
              id={figure(1)}
              label="一覧のクエリを直す判断の流れ。画面が使う行数より多くを Ruby に渡していれば order と limit を SQL に移す。ORDER BY の列に合う索引がなければ索引を作る。深いページまで次へでたどるならキーセットにする。割り当てや転送量が応答時間の大部分なら列を絞る。どれにも当てはまらなければ、ほかの区間を計測する"
              steps={[
                { q: ['画面が使う行数より多くの行を', 'Ruby に渡しているか'], yes: ['order と limit を SQL に移す'] },
                { q: ['ORDER BY の列に合う索引がないか'], yes: ['(created_at, id) の索引を作る'] },
                { q: ['深いページまで「次へ」でたどるか'], yes: ['前のページ末尾の (created_at, id)', 'より後ろを取る'] },
                { q: ['割り当てや転送量が', '応答時間の大部分を占めるか'], yes: ['select や pluck で列を絞る'] },
              ]}
              last={['今の取得方法のまま、', 'ほかの区間（描画など）を測る']}
            />
          </Figure>
          <h3>5. 具体的な実装例</h3>
          <p>前の節の measure を使い、5 つの書き方を測りました。A は最初の実装、B は案 1、C は案 2、D は OFFSET のページ送り、E は案 4 です。B と C は索引を作る前と後の両方で測っています。</p>
          <Code lang="ruby" title="測った 5 つの書き方" code={queryCode} />
          <Code lang="text" title="実行結果（MySQL 8.4.13、負荷平均 20〜30 の時間帯）" code={queryOut} />
          <p>A と B は SQL 1回ですが、割り当ては 2,410,326個から763個に減り、時間は43.3秒から22.2秒になりました。3つの書き方で返る50件の ID も一致しています。</p>
          <p>B が22秒かかる理由は索引前の計画です。<code>Table scan on orders</code> が全200,000行を読み、<code>Sort … limit input to 50 row(s) per chunk</code> が上位50件を残す並べ替えを示します<Ref n={5} />。バッファープールに収まらず、多くがディスク読み込みでした。索引前後で B は22.2秒から46.5 msになり、索引が支配的だったことが分かります。</p>
          <p>(created_at, id) の索引後、B は46.5 msでした。計画は <code>Index scan on orders using idx_orders_created_at_id (reverse)</code> で、索引を新しい側から逆向きに50件読んで止まります。InnoDB の昇順索引を逆向きに読めば降順の ORDER BY を満たせるため、並べ替えの段がなくなります。C は43.7 msで、B との差は約3 msです。50行では列を絞る効果が小さいことが分かります。</p>
          <p>深いページの D と E はどちらも同じ 50 件を返しました。違いは読んだ行数です。</p>
          <Code lang="text" title="D と E の EXPLAIN ANALYZE" code={explainOffsetOut} />
          <p>D は索引があっても全200,000行を読み、上位100,050行を並べ替えました。索引順に読んで表本体を参照するより、全行を読んで並べ替える方が安いと見積もったためです。E は前ページ末尾の位置から50件だけを読み、27.8秒と28.4 msで約1,000倍の差です。</p>
          <Figure n={figure(2)} title="OFFSET とキーセットが読む範囲" caption="上の実測値をもとにした模式図。帯の長さは件数の比を表します。">
            <OffsetKeysetFigure />
          </Figure>
          <p>組み込むときはコントローラーで前ページ末尾を受け取ります。測定は E と同じ Relation の直接実行で、このコントローラー自体は実行していません。</p>
          <Code lang="ruby" title="キーセットのページ送りを組み込む例" code={controllerCode} />
          <p>カーソルの <code>created_at</code> はマイクロ秒まで含めます。Rails 8.1 の MySQL は datetime を既定で datetime(6) にするため、秒までにすると同秒内で末尾より新しい注文を読み直したり、読み落としたりします<Ref n={22} />。</p>
          <h3>6. メリット・デメリット</h3>
          <p>利点は割り当てが241万個から数百個に減り、一覧が46 ms前後、深いページも28 msで位置によらずほぼ一定になることです。前ページ末尾を条件にするため、閲覧中に新しい注文が入っても次ページに同じ注文は再び出ません。</p>
          <p>欠点は3つです。索引が5.5MBで注文ごとに更新され、作成に15.1秒かかりました。キーセットはページ番号で移動できず、「全4,000ページ中2,001ページ目」は件数 SQL が別に要ります。<code>select</code> で絞った未読込属性（note など）をビューで参照すると <code>ActiveModel::MissingAttributeError</code> になります。</p>
          <h3>7. トレードオフ</h3>
          <p>この事例ではページ番号での移動をあきらめて、どの深さのページでも同じ時間で表示できることを選びました。運用担当者が「2,001ページ目」ではなく「10月3日ごろの注文」を探しているなら、日付で絞る検索欄を用意すれば、キーセットのまま目的を満たせます。並び順には値が変わらない列を使い、<code>updated_at</code> のような更新列では閲覧中に行がページ間を移動します。</p>
          <p>案2は50行で3 msの差しか出ませんでした。ビュー変更と MissingAttributeError の危険を避け、モデルのメソッドを使わない部分だけ <code>select</code> にしています。CSV のように数万行を出す処理では、列を絞る効果が大きくなります（<ChapterLink n={100} section="projection" />）。</p>
          <Ref n={1} />
        </>
      ),
    },
    {
      id: "eager-loading",
      title: "一覧の顧客名と明細で発生する N+1 を解消する",
      body: (
        <>
          <h3>1. 課題</h3>
          <p>前の事例で直した注文一覧に顧客名と明細の点数を足すと、表示が再び遅くなりました。1回の表示で SQL が101回実行され、顧客の SELECT 50回と明細の SELECT 50回がありました。</p>
          <h3>2. 原因や背景</h3>
          <p>ビューで <code>order.customer.name</code> と <code>order.order_items.sum(&amp;:quantity)</code> を呼び、customer も order_items も未読込なので注文ごとに関連 SQL が走ります。これが N+1 です（<ChapterLink n={13} section="n-plus-one" />）。コントローラーは変わっていないため、そこだけ読んでも原因は分かりません。</p>
          <p>開発環境は注文20件で SQL 21回、各数 ms なので目立ちませんでした。クエリキャッシュも顧客 ID が違えば別 SQL になるため、回数を減らしません（<ChapterLink n={12} section="query-cache" />）。</p>
          <h3>3. 解決方法の選択肢</h3>
          <ul>
            <li>案 1：<code>preload</code> で、関連を別の SQL でまとめて読む（<code>WHERE id IN (…)</code>）。</li>
            <li>案 2：<code>eager_load</code> で、LEFT OUTER JOIN の SQL で注文と関連を一緒に読む。</li>
            <li>案 3：<code>includes</code> に任せる。関連の表を条件に使っていなければ preload、使っていれば eager_load になる（<ChapterLink n={13} section="includes" />）。</li>
            <li>案 4：明細の点数のように集計した値だけを使うなら、SQL で集計するか、注文の表に件数の列を持たせる（counter_cache。<ChapterLink n={13} section="counter-inverse" />）。</li>
          </ul>
          <h3>4. 判断基準</h3>
          <p>まず、関連先の列で絞り込みや並べ替えをしているかを確かめます。「顧客名で検索する」のように customers の列を WHERE や ORDER BY に使うなら、注文と顧客を結合する必要があるので eager_load（または joins と preload の組み合わせ）を選びます。この一覧は注文の作成時刻だけで並べるため、結合は不要です。</p>
          <p>次に、関連が一対一（belongs_to）か一対多（has_many）かを見ます。一対多を結合すると、注文1件が明細数分の行になり、注文の列が繰り返し送られます。LIMIT と組み合わせると、Rails は表示する注文 ID を先に決める SQL を別に実行します<Ref n={18} />。一対多は preload を基本にします。</p>
          <p>集計した値だけを使うなら、明細の行そのものを Ruby に渡す必要はありません。ただし counter_cache は書き込みのたびに件数の列を更新するので、明細の追加と削除が多い表では費用が増えます。一覧の表示と書き込みのどちらが多いかで決めます。</p>
          <p><code>includes</code> は条件によって SQL の形が変わります。コードレビューで SQL の形を読み取りやすくするために、この一覧では preload を明示します。これは本書の設計上の意見で、includes を使っても結果は同じです。</p>
          <Figure n={figure(3)} title="N+1 を解消する方法を選ぶ判断の流れ" caption="SQL の回数が表示件数に比例して増えていることをログで確かめてから使う図です。案を組み合わせることもあります（この事例では顧客にも明細にも preload を採用）。">
            <DecisionFigure
              id={figure(3)}
              label="N+1 を解消する方法を選ぶ判断の流れ。関連先の列で絞り込みや並べ替えをするなら eager_load、関連の値を集計した数だけを表示するなら SQL の集計か counter_cache、表示する全行で関連を使うなら preload を選ぶ。どれでもなければ必要な行だけ遅延読み込みのままにする"
              start={['SQL の回数が表示件数に', '比例して増えていることを確かめる']}
              steps={[
                { q: ['関連先の列で絞り込みや', '並べ替えをするか'], yes: ['eager_load（または joins と', 'preload の組み合わせ）'] },
                { q: ['関連の値を集計した数だけを', '表示するか'], yes: ['SQL の集計か counter_cache'] },
                { q: ['表示する全行で関連を使うか'], yes: ['preload で別の SQL にまとめる'] },
              ]}
              last={['一部の行だけで使うなら', '遅延読み込みのままにする']}
            />
          </Figure>
          <h3>5. 具体的な実装例</h3>
          <p>顧客名と明細の点数のそれぞれについて、読み込み方を変えて 5 回ずつ測りました。<code>base</code> は前の事例と同じ「新しい順に 50 件」の Relation です。測定の前に 1 回実行して、スキーマ情報の取得を済ませています。</p>
          <Code lang="ruby" title="読み込み方を変えて測る" code={nplus1Code} />
          <Code lang="text" title="実行結果（5 回の平均）" code={nplus1Out} />
          <p>顧客名は遅延読み込みの51回（105.5 ms）が preload の2回（5.7 ms）になりました。eager_load は SQL 1回でも11.5 msで、結合 SQL の全列を1行ずつ振り分けるため、preload より時間も割り当ても増えました。includes は関連の表を条件に使っていないため、preload と同じ2回です。</p>
          <p>明細では eager_load も2回でした。1回目の <code>SELECT DISTINCT orders.id … LIMIT 50</code> で注文を決め、2回目で結合した150行を受け取ります。結合結果にそのまま LIMIT 50 を付けると50件の注文ではなく50行の明細になるため、Rails は先に注文 ID を決めます<Ref n={18} />。150行には注文の列（note 720バイトを含む）が明細数分繰り返し入ります。</p>
          <Figure n={figure(4)} title="preload と eager_load が受け取る行" caption="上の実行結果の SQL をもとに、受け取る行の形を描いた図。行の数は省略して描いています。">
            <LoadShapesFigure />
          </Figure>
          <p><code>strict_loading</code> を付けた Relation では、読み込んでいない関連を参照したときに <code>ActiveRecord::StrictLoadingViolationError</code> が発生します（<ChapterLink n={13} section="strict-loading" />）。preload と組み合わせれば例外は起きません。開発環境とテストで有効にすると、ビューに列を足して N+1 が戻った時点で気づけます。</p>
          <p>テストでも SQL の回数を固定できます。次の spec は一覧の SQL を数え、2つ目は先読みを外してこの spec が N+1 を検出できることを確かめるために書きました。</p>
          <Code lang="ruby" title="SQL の回数を数える RSpec の例" code={specCode} />
          <Code lang="text" title="実行結果（rspec-core 3.13.7）" code={specOut} />
          <p>先読みがある例は通り、先読みを外した例は「expected: 2, got: 51」で失敗しました。実際のアプリケーションでは 2 つ目の例は残さず、1 つ目だけを request spec などに置きます。</p>
          <h3>6. メリット・デメリット</h3>
          <p>preload なら表示が100件でも SQL は注文・顧客・明細の3回です。顧客名は105.5 msから5.7 ms、明細の点数は302.9 msから26.5 msになりました。</p>
          <p>欠点は IN の ID が表示件数分増え、先読みした関連をメモリーに置くことです。50件なら問題ありませんが、数万件では IN が長くメモリーも増えるため、<code>find_each</code> でバッチに分け、バッチごとに preload します（<ChapterLink n={100} section="batches" />）。使わなくなった関連の preload も残りやすいので、ビューを変えたら見直します。</p>
          <h3>7. トレードオフ</h3>
          <p>顧客名は SQL 回数だけなら eager_load の1回が最少でした。それでも preload より顧客名で2倍、明細で1.4倍遅くなりました（明細の eager_load は LIMIT のため2回です）。回数を減らすことと扱うデータ量を減らすことは別の目標です。2回で十分少ないと判断し、データ量の少ない preload を選びました。</p>
          <p>顧客名検索を加えるなら、customers 列の絞り込みには結合、表示には preload を使う <code>joins(:customer).where(customers: &#123; name: … &#125;).preload(:customer)</code> を検討します。変更後は SQL の回数と時間を測り直します。</p>
          <Ref n={1} />
        </>
      ),
    },
    {
      id: "index",
      title: "顧客ごとの注文履歴に複合インデックスを加える",
      body: (
        <>
          <h3>1. 課題</h3>
          <p>マイページの注文履歴は顧客の注文を新しい順に20件表示します。大半は数 ms ですが、一部の顧客だけ10秒以上かかりました。最多の顧客1は速く、遅いのは半年前にまとめ買いして最近注文がない顧客3で、注文総数が増えるほど遅くなります。</p>
          <h3>2. 原因や背景</h3>
          <p>索引は主キー、<code>t.references</code> の <code>index_orders_on_customer_id</code>、前事例の <code>idx_orders_created_at_id</code> の3つです。SQL は <code>WHERE customer_id = ? ORDER BY created_at DESC, id DESC LIMIT 20</code> で、顧客ごとに計画が違いました（実装例参照）。</p>
          <p>顧客3は (created_at, id) 索引を新しい側から読み、customer_id が3の行だけを残します。20件見つけるまでに123,557件を読みます。MySQL は ORDER BY と LIMIT があると並び順のそろった索引を優先し（<code>prefer_ordering_index</code>、既定で on）<Ref n={6} />、件数は均等分散を仮定するため、偏りで見積もりが大きく外れます。</p>
          <p>前の事例で一覧用の索引を加えたことで、この SQL の計画も変わりました。索引を加えるときは、目的の SQL だけでなく同じ表を読むほかの SQL の計画も確かめます。</p>
          <h3>3. 解決方法の選択肢</h3>
          <ul>
            <li>案 1：(customer_id, created_at) の複合索引を加える。InnoDB では索引の末尾に主キーの id が自動で付く<Ref n={7} />。</li>
            <li>案 2：(customer_id, created_at, id) と id まで明示した複合索引を加える。</li>
            <li>案 3：索引を加えず、optimizer hints（<code>Order.optimizer_hints("INDEX(orders index_orders_on_customer_id)")</code>）で customer_id の索引を使わせる。</li>
            <li>案 4：status など表示する列も索引に含めて、表の本体を読まずに済ませる（カバリングインデックス）。</li>
          </ul>
          <h3>4. 判断基準</h3>
          <p>複合索引の列の順は WHERE の等価条件の列を先に、ORDER BY の列を後に置きます（<ChapterLink n={37} section="composite-index" />）。こうすると、customer_id が同じ行が created_at の順に連続して並ぶので、目的の顧客の末尾から 20 件読めば終わります。</p>
          <p>索引は件数・分布の違う顧客を複数選び、計画と読んだ行数を確かめて決めます。平均的な顧客だけでは顧客3の偏りを見逃すため、顧客1（多い）、顧客2（少ない）、顧客3（古い注文に偏る）を選びました。</p>
          <p>案3の hints は計画を固定できますが、顧客1では20,147件を読んで並べ替えることになり、データの分布が変わっても計画は変わりません。索引で解決できるなら hints は使わず、索引を加えられない事情があるときの方法として残します。案4は20行の表示では本体を読む回数が20回なので、効果が小さいと判断しました。</p>
          <p>索引を加えた後は、重複する索引がないかも確かめます。(customer_id, created_at) の索引があれば、customer_id で絞る検索は新しい索引の先頭部分でも行えます。ただし、索引の中の並び順は変わります。InnoDB の二次索引は末尾に主キーの id を持つので、customer_id だけの索引は (customer_id, id) の順に、新しい索引は (customer_id, created_at, id) の順に並びます。customer_id で絞って id の順に並べる SQL は、古い索引を削除すると計画が変わることがあります（実装例で確かめます）。外部キー制約がある列でも、先頭が customer_id の索引が一つあれば MySQL の条件を満たします<Ref n={19} />。</p>
          <Figure n={figure(5)} title="索引を加えるかを決める判断の流れ" caption="この事例の流れです。範囲条件や OR を含む SQL では列の順の決め方が変わります（詳しくは本文で案内した節）。">
            <DecisionFigure
              id={figure(5)}
              label="索引を加えるかを決める判断の流れ。件数や分布の違う値で EXPLAIN ANALYZE を実行し、読む行数が返す行数に近ければ索引は変えない。等価条件の後に ORDER BY が続くなら等価の列を先頭にした複合索引を作る。書き込みが多く索引を増やせないなら既存の索引で読む範囲を条件で狭める。どれでもなければ範囲条件の列を含む索引を EXPLAIN で比べる"
              start={['件数や分布の違う値で', 'EXPLAIN ANALYZE を実行する']}
              steps={[
                { q: ['どの値でも、読む行数が', '返す行数に近いか'], yes: ['索引は変えない。', '転送や描画の時間を測る'] },
                { q: ['WHERE が等価条件で、', 'その後に ORDER BY が続くか'], yes: ['等価の列を先頭にした', '複合索引を作る'] },
                { q: ['書き込みが多く、', '索引を増やせない表か'], yes: ['既存の索引で読む範囲を', '条件で狭める'] },
              ]}
              last={['範囲条件の列を含む索引を', 'EXPLAIN で比べる']}
            />
          </Figure>
          <h3>5. 具体的な実装例</h3>
          <p>3 人の顧客について、履歴の SQL を 30 回ずつ実行した平均時間と、EXPLAIN ANALYZE の計画を記録しました。次に (customer_id, created_at) の索引を加え、同じ測定をしています。</p>
          <Code lang="ruby" title="顧客ごとに計画と時間を測る" code={indexCode} />
          <Code lang="text" title="実行結果（30 回の平均、負荷平均 2〜20）" code={indexOut} />
          <p>索引前は3人で3通りでした。顧客1は (created_at, id) を逆向きに読み209件で20件でした。注文全体の約10%が顧客1なので読む件数は少なく済みます。顧客2は customer_id 索引で29件読んで並べ替え、顧客3は顧客1と同じ計画で123,557件・10.7秒でした。</p>
          <p>索引後は3人とも <code>Index lookup on orders using idx_orders_customer_created (customer_id=N) (reverse)</code> で20件、0.5〜1.1 msです。ORDER BY の id は索引に書かなくても並べ替えが出ません。InnoDB の二次索引末尾の主キーを MySQL が並び順に使うためです（<code>use_index_extensions</code>、既定で on）<Ref n={7} />。案1と2はこの SQL では同じ計画です。</p>
          <Figure n={figure(6)} title="顧客 3 の履歴で索引を読む範囲" caption="上の EXPLAIN ANALYZE の値をもとにした図。左の帯の色の並びは模式的なものです。">
            <IndexPathFigure />
          </Figure>
          <p>索引作成は200,000行で2.8秒でした。<code>algorithm: :inplace</code> を付けると、Rails は <code>ALGORITHM = INPLACE</code> を付けた CREATE INDEX を実行します。InnoDB は二次索引を表の複製なしで追加し、作成中も行の追加・更新を受け付けます<Ref n={8} />。表の複製が必要な変更なら MySQL がエラーを返すため、意図しない長時間ロックを避けられます。</p>
          <p><code>sys.schema_redundant_indexes</code> は customer_id 単独索引が新索引の先頭部分と重なると示しました<Ref n={9} />。ただし書いた列だけの比較で、末尾の主キー順を使う SQL は分かりません。orders の複製表で customer_id 索引を削除し、<code>WHERE customer_id = ? ORDER BY id DESC LIMIT 20</code> の前後を比べました。</p>
          <Code lang="text" title="customer_id だけの索引を削除する前後の計画（MySQL 8.4.13）" code={dropOut} />
          <p>削除の前は、顧客 2 と顧客 3 は customer_id の索引を逆向きに読み、並べ替えずに 20 件で止まりました。削除の後、顧客 2 は新しい索引で 29 件を読んでから id で並べ替える計画（Sort）になりました。顧客 3 は主キーを新しい側から読んで customer_id が 3 の行を探す計画に変わり、137,742 件を読んでいます。課題の SQL と同じく、古い注文に偏った顧客で読む件数が増える計画です。顧客 1 は削除の前後とも主キーを逆向きに読みました。</p>
          <p>id 順の SQL は古い索引を消すと計画が変わります。削除前に表を読む SQL を集め、件数違いで EXPLAIN し、変わるなら ORDER BY を索引順に合わせるか古い索引を残します。外部キー制約も新索引で満たします。本番で新索引の計画を確認してから、別リリースで削除します。</p>
          <Code lang="ruby" title="索引の追加と、重複する索引の削除" code={indexMigration} />
          <h3>6. メリット・デメリット</h3>
          <p>利点は顧客3が10,736 msから1.1 msになり、顧客差がなくなったことです。注文が古くても読むのは20件で、古い索引を消せば索引数も増えません。</p>
          <p>欠点は容量と書き込み費用です。新索引は6.5MBで注文ごとに更新され、古い索引を消すまでは索引が1つ多い状態です。書き込み費用は未測定なので、書き込みの多い表では INSERT の前後を測ります（<ChapterLink n={37} section="index-cost" />）。</p>
          <p>後から作った複合索引6.5MBは customer_id 単独索引7.5MBより小さい結果でした。単独索引は行追加で育ち、ページ分割の空きが残ったと考えられます。InnoDB の一括作成は並べ替え済みデータでページを埋めるため<Ref n={20} />、作り方の差であり、列が多いほど小さいという意味ではありません。</p>
          <h3>7. トレードオフ</h3>
          <p>この事例では6.5MBと書き込みの更新を払って、顧客による表示時間の差をなくしました。注文履歴は注文の作成より何倍も読まれるため、読みが多い SQL ではこの交換が成り立ちます。</p>
          <p>この索引は「顧客で絞り、作成時刻で並べる」SQL 専用です。「状態が shipped の注文を新しい順に」のような別条件の検索が増えたら、同じ手順で計画を確かめます。条件ごとに索引を増やすと書き込み費用が増えるため、条件の多い画面では専用表やサービスも比べます。分布が変われば計画も変わるので、件数・分布の違う顧客で確かめる手順を残します。</p>
          <Ref n={2} />
        </>
      ),
    },
    {
      id: "transaction",
      title: "在庫の引き当てでトランザクションに入れる処理を決める",
      body: (
        <>
          <h3>1. 課題</h3>
          <p>在庫5個の限定商品に20人が同時注文し、20件すべて確定して在庫が4になりました。在庫と注文の数が合わず、15人に注文取り消しの連絡が必要です。</p>
          <p>別の問題もあります。在庫確認と決済 API を1つのトランザクションに入れると、応答200 msの API を人気商品で順番に待ち、後の人ほど遅くなりました。</p>
          <h3>2. 原因や背景</h3>
          <p>最初は在庫を読み、残りがあれば1を引いて書く処理をトランザクションで囲みました（A）。MySQL 既定の REPEATABLE READ ではロックなし SELECT がスナップショットを読むため、20件が同時に在庫5を読んで4を書き、更新の消失で在庫4・注文20になりました（<ChapterLink n={38} section="concurrent-updates" />）。トランザクションは失敗時の取り消しを保証しますが、同時に読んだ値の書き戻しは防ぎません。</p>
          <p>決済 API の待ちは、行ロックを持ったまま外部の応答を待ったためです。在庫行を排他ロックしてから API を呼ぶと、200 ms の間ほかの取引は <code>SELECT … FOR UPDATE</code> で待ち、応答がなければ <code>innodb_lock_wait_timeout</code>（既定50秒）で <code>ActiveRecord::LockWaitTimeout</code> になります<Ref n={10} /><Ref n={14} />。</p>
          <h3>3. 解決方法の選択肢</h3>
          <ul>
            <li>案 1：<code>lock.find</code> で在庫の行に排他ロックを取ってから読み、判定して更新する（悲観的ロック。<ChapterLink n={15} section="pessimistic" />）。</li>
            <li>案 2：<code>UPDATE … SET available = available - 1 WHERE id = ? AND available &gt;= 1</code> を実行し、更新した行数で成否を判定する（<ChapterLink n={49} section="stock-update" />）。</li>
            <li>案 3：lock_version を使う楽観的ロックで、競合したら再試行するか利用者にやり直してもらう（<ChapterLink n={15} section="optimistic" />）。</li>
            <li>案 4：決済 API の呼び出しをトランザクションの外に出す。先に与信（支払いの枠の確保）を取り、短いトランザクションで在庫と注文を確定し、在庫切れなら与信を取り消す。</li>
          </ul>
          <p>案 1〜3 は同時の更新を防ぐ方法、案 4 はトランザクションに何を入れるかの方法で、案 4 は案 1 か案 2 と組み合わせます。</p>
          <h3>4. 判断基準</h3>
          <p>トランザクションに入れるのは、一緒に確定しなければ矛盾が生じる DB の変更だけです。この事例では「在庫を1減らす」と「注文を確定にする」が該当します。片方だけが確定すると在庫と注文の数が合わなくなります。決済 API、メール、ファイル作成は DB のトランザクションで取り消せないので、外に出して失敗時の処理を別に書きます（<ChapterLink n={34} section="transaction-design" />）。</p>
          <p>ロック方式は判定に使う条件の形で選びます。「残りが1以上なら1減らす」を UPDATE の WHERE に書けるなら案2にします。判定と更新が1文で終わり、ロックは UPDATE からコミットまでです。セット商品で複数行を読んで判断するなど、SQL 1文に書けないなら案1にし、デッドロックを避けて ID 順など決まった順にロックします（<ChapterLink n={38} section="deadlock" />）。</p>
          <p>案3は競合がまれで、利用者にやり直してもらえる管理画面向けです。発売直後の在庫引き当ては競合が頻繁で再試行が増えるため選びません。</p>
          <Figure n={figure(7)} title="在庫の引き当てでロックの方式を選ぶ判断の流れ" caption="最初の箱は、どの方式でも先に行う手順です。図は判断の順序を単純化したもので、方式を組み合わせる場合もあります。">
            <DecisionFigure
              id={figure(7)}
              label="在庫の引き当てでロックの方式を選ぶ判断の流れ。先に外部 API やメールをトランザクションの外に出す。残数の判定を SQL の条件 1 つで書けるなら条件付き UPDATE と更新件数の確認。複数の行を読んで判断してから更新するなら lock で行をロックし、ID の順に取る。競合が少なく利用者にやり直しを頼めるなら楽観的ロック。どれでもなければ lock で行をロックし、保持時間を測る"
              start={['外部 API やメールを', 'トランザクションの外に出す']}
              steps={[
                { q: ['残数の判定を', 'SQL の条件 1 つで書けるか'], yes: ['条件付き UPDATE と', '更新した行数の確認'] },
                { q: ['複数の行を読んで判断してから', '更新するか'], yes: ['lock で行をロック', '（ID の順に取る）'] },
                { q: ['競合が少なく、', '利用者にやり直しを頼めるか'], yes: ['楽観的ロック（lock_version）'] },
              ]}
              last={['lock で行をロックし、', 'ロックの保持時間を測る']}
            />
          </Figure>
          <h3>5. 具体的な実装例</h3>
          <p>在庫表と注文表を作り、接続プール上限25で全スレッドが同時接続できる状態にしました。在庫5に20スレッドを A〜C の3方式、在庫10に10スレッドを決済 API の扱い違い D/E で測ります。</p>
          <Code lang="ruby" title="5 つの方式" code={txCode} />
          <Code lang="text" title="実行結果" code={txOut} />
          <p>A は20件確定・在庫4で課題を再現し、B/C は5件確定・15件在庫切れ・在庫0でした。B の <code>lock.find</code> は <code>SELECT … FOR UPDATE</code> でコミットまで排他ロックを持ち、後から来たトランザクションはロックが外れるまで SELECT で待って最新在庫を読みます<Ref n={10} />。C は WHERE の <code>available &gt;= 1</code> が判定を兼ね、在庫0の行は更新されないので <code>update_all</code> が0を返します。</p>
          <p>図 {figure(8)} では方式と最初の在庫を選び、2つのトランザクション（T1 と T2）が同じ在庫の行を更新する順序を段階ごとに確かめられます。A では、T2 は T1 が書く前に読んだ値から次の値を計算するので、注文が 2 件確定しても在庫は 1 しか減りません。B では T2 は読む前に、C では UPDATE の途中で T1 のロックを待ちます。どちらも T1 のコミットの後の値で在庫を判定します。</p>
          <StockRaceFigure />
          <p>D は2,332 ms（3回で2,259〜2,385 ms）で、10人 × 200 ms の API 待ちが直列に並んだ時間とほぼ同じです。E は最初の実行が980 ms（接続確立を含む）で、続く3回は437〜621 msでした。10人が API を同時に待ち、短いトランザクションだけが順番に実行されます。</p>
          <Figure n={figure(9)} title="ロック中に外部 API を待つ場合と待たない場合" caption="10 人のうち 4 人を描いた模式図。実測では 10 人で D が約 2.3 秒、E が 0.44〜0.98 秒でした。">
            <LockTimelineFigure />
          </Figure>
          <p>E を組み込むと、在庫切れ時の与信取り消しが必要です。取り消しも失敗し得るため、失敗した与信を記録して後で再試行します。外部仕様で変わる部分なのでここでは実行していません。手順は <ChapterLink n={55} section="stage2" /> で扱います。</p>
          <h3>6. メリット・デメリット</h3>
          <p>条件付き UPDATE（C）なら在庫と確定注文が一致し、ロックは UPDATE からコミットまで、SQL 1文に判定が見えます。決済 API を外に出すと、同じ商品に注文が集中しても決済待ちが積み上がりません。</p>
          <p>欠点は与信取り消し・失敗記録・再試行が増えることと、C の WHERE が複雑になると読みにくいことです。SQL 1文に収まらなければ B に切り替えます。</p>
          <h3>7. トレードオフ</h3>
          <p>この事例では在庫の正しさを最優先し、次に集中時の完了時間を短くしました（10人同時購入で2.3秒から0.44〜0.98秒）。代わりに与信取り消しの失敗処理と、その運用費用を受け入れています。</p>
          <p>トランザクションの範囲を広げると取り消せる範囲は増えますが、ロック時間も伸びます。狭めると手戻りが増えます。外部 API のように DB の外にある処理は範囲に入れても取り消せないので、狭くする方向で考えます。それでも API 不調時に50秒ロックを持ち続ける危険が残るため、外部呼び出しは外に出します。</p>
          <Ref n={3} />
        </>
      ),
    },
    {
      id: "integrity",
      title: "外部の注文番号の重複を DB の制約で防ぐ",
      body: (
        <>
          <h3>1. 課題</h3>
          <p>外部モールの注文は store_id と external_number の組で区別します。同じ番号が2件取り込まれ、二重発送しました。モールは Webhook を再送し、夜間の一括取り込みも同じ注文を同時処理し得ます。</p>
          <p>既存データにも同じ番号があり、external_number が NULL の行もあって、どの注文かを特定できませんでした。</p>
          <h3>2. 原因や背景</h3>
          <p>モデルには <code>validates :external_number, uniqueness: &#123; scope: :store_id &#125;</code> がありましたが、保存前の SELECT で調べるため、2プロセスが同時に「まだない」と判断して両方 INSERT します。Rails のガイドも、このバリデーションは一意を保証せず DB の一意索引が必要と説明しています<Ref n={4} />。</p>
          <p>バリデーションは Active Record の save を通る書き込みだけです。<code>insert_all</code>、<code>update_all</code>、直接 SQL、別アプリの書き込みでは効かず、夜間の一括取り込みは速度のため <code>insert_all</code> を使っていました。</p>
          <h3>3. 解決方法の選択肢</h3>
          <ul>
            <li>案 1：バリデーションだけのまま、Webhook の処理と一括取り込みが同時に動かないように実行の時刻をずらす。</li>
            <li>案 2：(store_id, external_number) の一意索引と NOT NULL 制約を加える。バリデーションは利用者向けのメッセージのために残す。</li>
            <li>案 3：取り込みの前に店舗の行を <code>lock</code> でロックするなど、アプリケーションで取り込みを店舗ごとに順番に実行する。</li>
            <li>案 4：案 2 に加えて、一意索引の違反を「同じ注文の再送」と「同じ番号で内容が違う注文」に分けて扱う（<ChapterLink n={52} section="webhook" />）。</li>
          </ul>
          <h3>4. 判断基準</h3>
          <p>最初の基準は、その規則がどの書き込み経路でも守られる必要があるかです。「同じ注文番号の注文は一つ」は、Webhook、一括取り込み、管理画面の手入力のどれから書き込んでも成り立つ必要があります。どの経路からでも守らせる規則は DB の制約にします。案1と案3は、すべての経路が決まった手順を守る前提なので、新しい経路が増えると守られなくなります。</p>
          <p>次の基準は、既存データが制約を満たせるかです。一意索引は重複が残っていると作れません。どちらの行を残すかは発送記録や問い合わせ履歴を見て業務担当者が決め、マイグレーションで機械的に決めることではありません。</p>
          <p>NULL の扱いも決めます。MySQL の一意索引は NULL の値を何行でも許します<Ref n={11} />。注文番号のない注文を認めない仕様なら NOT NULL 制約を加えます。認める仕様なら、NULL 同士の重複は一意索引では防げないので別の方法で区別します。</p>
          <p>最後に、違反したときの応答を決めます。利用者が入力した値の誤りならバリデーションのメッセージで知らせます。同じ注文の再送なら、登録済みの注文を返して成功として扱います。同じ番号で金額が違うなら、どちらかのデータが間違っているので、競合として記録し担当者に知らせます。</p>
          <Figure n={figure(10)} title="一意制約に違反したときの扱いを決める判断の流れ" caption="最初の箱は、制約を加える前に済ませる作業です。この事例では再送と内容の違う競合を分けて扱います。">
            <DecisionFigure
              id={figure(10)}
              label="一意制約に違反したときの扱いを決める判断の流れ。先に既存の重複と NULL を片付け、一意索引と NOT NULL を加える。利用者の入力の誤りならバリデーションでメッセージを返す。同じ要求の再送で内容も同じなら登録済みの行を返す。同じ番号で内容が違うなら競合として記録し担当者に知らせる。どれでもなければ例外をそのまま上げて調べる"
              start={['既存の重複と NULL を片付け、', '一意索引と NOT NULL を加える']}
              steps={[
                { q: ['利用者が入力した値の誤りか'], yes: ['バリデーションで', 'メッセージを返す'] },
                { q: ['同じ要求の再送で、', '内容も同じか'], yes: ['登録済みの行を返す'] },
                { q: ['同じ番号で内容が違うか'], yes: ['競合として記録し、', '担当者に知らせる'] },
              ]}
              last={['例外をそのまま上げて調べる']}
            />
          </Figure>
          <h3>5. 具体的な実装例</h3>
          <p>channel_orders を作り、external_number の NULL 可・一意索引なしから始めました。検証 SELECT と INSERT の間に200 ms待ちを入れ、2スレッドを毎回競合させます（実験用で本番には入れません）。</p>
          <Code lang="ruby" title="一意性の検証と同時の登録" code={integrityModel} />
          <p>手順は7段階です。1で競合、2で重複探索、3で重複を残したまま索引作成、4で片付けて索引作成後の再競合、5で NULL、6で再送と内容違い、7で CHECK を確かめます。</p>
          <Code lang="text" title="実行結果" code={integrityOut} />
          <p>1では両方がバリデーションを通り2行保存されました。3では重複が残ると索引を作れず、MySQL のエラーが Rails で <code>RecordNotUnique</code> になります<Ref n={13} />。4では後から INSERT した側だけ <code>RecordNotUnique</code> を受け取り1行です。両方バリデーションを通っているため、防いだのは DB の一意索引です。</p>
          <Figure n={figure(11)} title="一意性の検証と一意索引の競合" caption="実行結果の 1 と 4 を時系列に並べた図です。">
            <RaceFigure />
          </Figure>
          <p>5では一意索引があっても NULL 行を2つ保存でき、NULL が残ると NOT NULL も付かず <code>Invalid use of NULL value</code> でした。片付けてから NOT NULL に変えます。</p>
          <Code lang="ruby" title="一意索引・NOT NULL・CHECK 制約のマイグレーション" code={integrityMigration} />
          <p>6では同じ内容の2回目が登録済みの id=7 を返し、金額違いの3回目が <code>DuplicateOrderConflict</code> になりました。順次ならバリデーションの <code>RecordInvalid</code>、同時なら一意索引の <code>RecordNotUnique</code> になるため、両方を捕まえて同じ処理にします。</p>
          <Code lang="ruby" title="再送と内容の違う注文を分ける" code={registerCode} />
          <p>7は在庫数などの範囲規則を CHECK にした例です。MySQL 8.4 は違反 UPDATE を拒否し<Ref n={12} />、Rails 8.1 は <code>ActiveRecord::CheckViolation</code> にします<Ref n={13} />。条件付き UPDATE と組み合わせれば、コードに誤りがあっても在庫が負になりません。</p>
          <h3>6. メリット・デメリット</h3>
          <p>利点はどの経路でも同時でも同じ注文番号が1行に限られ、<code>insert_all</code> でも DB が違反行を拒否し、再送を成功として二重発送しないことです。</p>
          <p>欠点は制約前の重複・NULL 調査と、<code>RecordNotUnique</code> を全登録経路に書くことです。<code>insert_all</code> は違反行を例外にせず飛ばすため（<code>insert_all!</code> は例外、<Ref n={21} />）、飛ばした番号を記録して内容比較するか、<code>register</code> で1件ずつ登録します。</p>
          <h3>7. トレードオフ</h3>
          <p>既存データの整理と例外処理を受け入れて、二重発送をなくしました。バリデーションは利用者向けメッセージ、DB 制約は同時書き込みと Rails 外の書き込みを守るため、両方を置きます。</p>
          <p>一意索引で区別できるのは「同じ番号か」だけで、「同じ注文の再送か」「別の注文か」は区別できません。再送か別注文かは金額など内容の比較で決めます。比較項目はモール仕様で決まる値（金額と商品の組など）にします。CHECK は範囲を守りますが違反は DB エラーになるため、画面ではバリデーションでも同じ規則を確かめます。</p>
          <Ref n={4} />
        </>
      ),
    },
    {
      id: "judgment",
      title: "五つの事例の判断基準とトレードオフ",
      body: (
        <>
          <p>五つの事例で確かめた値、選んだ案、得たもの、払ったものを並べます。</p>
          <Figure n={figure(12)} title="五つの事例の判断のまとめ" caption="この章の実測値（MySQL 8.4.13、注文 200,000 件）をもとにした表です。">
            <div className="table-wrap">
              <table>
                <thead>
                  <tr><th>事例</th><th>最初に確かめた値</th><th>選んだ案</th><th>得たもの</th><th>払ったもの</th></tr>
                </thead>
                <tbody>
                  <tr><td>一覧のクエリ</td><td>Ruby に渡す行数と、EXPLAIN の読んだ行数</td><td>SQL での並べ替え、(created_at, id) の索引、キーセット</td><td>43 秒 → 46 ms。深いページ 27.8 秒 → 28 ms</td><td>ページ番号での移動、索引 5.5MB</td></tr>
                  <tr><td>N+1</td><td>1 回の表示の SQL の回数</td><td>preload</td><td>51 回 → 2 回（顧客・明細それぞれ）</td><td>IN のリストとメモリー</td></tr>
                  <tr><td>索引</td><td>顧客ごとの計画と読んだ行数</td><td>(customer_id, created_at) の索引</td><td>10,736 ms → 1.1 ms</td><td>索引 6.5MB、書き込み時の更新</td></tr>
                  <tr><td>トランザクション</td><td>確定した注文の数と在庫の数</td><td>条件付き UPDATE、決済 API はトランザクションの外</td><td>在庫どおりの確定、10 人で 2.3 秒 → 0.44〜0.98 秒</td><td>与信の取り消しの処理</td></tr>
                  <tr><td>整合性</td><td>同時に登録したときの行の数</td><td>一意索引、NOT NULL、再送の判定</td><td>同時に登録しても 1 行</td><td>既存データの整理、例外の処理</td></tr>
                </tbody>
              </table>
            </div>
          </Figure>
          <p>五つの事例に共通する手順は次の 4 つです。</p>
          <ol>
            <li>結果が変わらないことを先に決める。並び順を一意にする、在庫と注文の数を一致させる、同じ注文を一つにする、といった条件を満たさない案は、速くても採用しません。</li>
            <li>件数とともに増える値を測る。時間はマシンの負荷で変わるので、SQL の回数、EXPLAIN ANALYZE の読んだ行数、ロックを待つ時間のように、データ量や同時実行の数とともに増える値を根拠にします。</li>
            <li>測った値を減らす案のうち、変更の小さい案から試す。N+1 は preload を 1 行足すだけで解消し、索引の事例ではヒントより索引を先に試しました。</li>
            <li>新しく増える費用を数える。索引の書き込みと容量、例外を扱うコード、与信の取り消しのように、改善と引き換えに増えるものを書き出し、運用できるかを確かめます。</li>
          </ol>
          <p>事例の間の影響にも注意が必要です。一覧のために加えた (created_at, id) の索引は、顧客ごとの履歴の計画を変え、顧客 3 の表示を遅くしました。SELECT … FOR UPDATE は条件に使う列に索引がないと、目的の行より多くの行をロックします（<ChapterLink n={15} section="lock-index" />）。一つの変更の後で、同じ表を使うほかの SQL の計画とロックの範囲も確かめます。</p>
          <p>変更しない判断もあります。ある処理が SQL を数回余分に実行していても、利用者が待つ時間や DB の負荷に表れていなければ、その処理を直すより、測定で遅いと分かった別の箇所を直すほうが効果があります。どの処理から直すかは、<ChapterLink n={112} section="reading-results" /> の手順で、時間のかかっている区間から決めます。これは本書の意見で、どの程度の余分を許すかはサービスの要件で変わります。</p>
        </>
      ),
    },
    {
      id: "related",
      title: "関連する章",
      body: (
        <>
          <p>この章の事例で使った仕組みは次の章で詳しく扱っています。</p>
          <ul>
            <li>N+1 と読み込み方式：<ChapterLink n={13} section="preload" />、<ChapterLink n={13} section="eager-load" />、<ChapterLink n={13} section="strict-loading" /></li>
            <li>索引と実行計画：<ChapterLink n={37} section="composite-index" />、<ChapterLink n={37} section="explain-rails" />、<ChapterLink n={37} section="index-cost" /></li>
            <li>取得する列・バッチ・ページ送り：<ChapterLink n={100} section="projection" />、<ChapterLink n={100} section="pagination" /></li>
            <li>ロックと同時の更新：<ChapterLink n={38} section="lost-update-fix" />、<ChapterLink n={38} section="deadlock" />、<ChapterLink n={15} section="pessimistic" /></li>
            <li>在庫の減算と楽観的ロック：<ChapterLink n={49} section="stock-update" /></li>
            <li>再送と重複の扱い：<ChapterLink n={52} section="webhook" /></li>
            <li>計測の手順：<ChapterLink n={112} section="benchmark" /></li>
          </ul>
          <p>Puma のスレッド数、接続プール、キャッシュ、ジョブを選ぶ事例は <ChapterLink n={115} />、設計をどこまで変えるかを判断する事例は <ChapterLink n={116} /> で扱います。</p>
        </>
      ),
    },
  ],
  sources: [
    { title: "Active Record Query Interface", publisher: "Ruby on Rails Guides", url: "https://guides.rubyonrails.org/v8.1/active_record_querying.html", accessed: "2026-11-27", version: "Rails 8.1", note: "order、limit、pluck、select、preload・eager_load・includes、strict_loading、lock" },
    { title: "EXPLAIN Statement", publisher: "MySQL Reference Manual", url: `${MY}/explain.html`, accessed: "2026-11-27", version: "MySQL 8.4", note: "EXPLAIN FORMAT=TREE と EXPLAIN ANALYZE の actual time と rows" },
    { title: "activerecord/lib/active_record/transactions.rb", publisher: "rails/rails（GitHub）", url: `${GH}/activerecord/lib/active_record/transactions.rb`, accessed: "2026-11-27", version: "Rails 8.1.4.1", note: "トランザクションと例外によるロールバック" },
    { title: "Active Record Validations（uniqueness）", publisher: "Ruby on Rails Guides", url: "https://guides.rubyonrails.org/v8.1/active_record_validations.html#uniqueness", accessed: "2026-11-27", version: "Rails 8.1", note: "一意性のバリデーションは一意であることを保証せず、DB の一意索引が必要であること" },
    { title: "ORDER BY Optimization", publisher: "MySQL Reference Manual", url: `${MY}/order-by-optimization.html`, accessed: "2026-11-27", version: "MySQL 8.4", note: "索引による並べ替えの省略と filesort" },
    { title: "LIMIT Query Optimization / Switchable Optimizations（prefer_ordering_index）", publisher: "MySQL Reference Manual", url: `${MY}/limit-optimization.html`, accessed: "2026-11-27", version: "MySQL 8.4", note: "ORDER BY と LIMIT の組み合わせ、OFFSET の行の読み飛ばし、並び順の索引を優先する設定" },
    { title: "Use of Index Extensions", publisher: "MySQL Reference Manual", url: `${MY}/index-extensions.html`, accessed: "2026-11-27", version: "MySQL 8.4", note: "InnoDB の二次索引が主キーの列を含み、use_index_extensions でそれを使うこと" },
    { title: "Online DDL Operations", publisher: "MySQL Reference Manual", url: `${MY}/innodb-online-ddl-operations.html`, accessed: "2026-11-27", version: "MySQL 8.4", note: "二次索引の追加を INPLACE で行い、作成中も DML を受け付けること" },
    { title: "The schema_redundant_indexes View", publisher: "MySQL Reference Manual", url: `${MY}/sys-schema-redundant-indexes.html`, accessed: "2026-11-27", version: "MySQL 8.4", note: "他の索引の先頭部分と重なる索引の一覧" },
    { title: "Locking Reads", publisher: "MySQL Reference Manual", url: `${MY}/innodb-locking-reads.html`, accessed: "2026-11-27", version: "MySQL 8.4", note: "SELECT ... FOR UPDATE が読んだ行に排他ロックを取ること" },
    { title: "CREATE INDEX Statement", publisher: "MySQL Reference Manual", url: `${MY}/create-index.html`, accessed: "2026-11-27", version: "MySQL 8.4", note: "UNIQUE 索引が NULL を含む行を複数許すこと" },
    { title: "CHECK Constraints", publisher: "MySQL Reference Manual", url: `${MY}/create-table-check-constraints.html`, accessed: "2026-11-27", version: "MySQL 8.4", note: "CHECK 制約の評価と違反時のエラー" },
    { title: "activerecord/lib/active_record/errors.rb", publisher: "rails/rails（GitHub）", url: `${GH}/activerecord/lib/active_record/errors.rb`, accessed: "2026-11-27", version: "Rails 8.1.4.1", note: "RecordNotUnique（228 行）、CheckViolation（296 行）、LockWaitTimeout（578 行）" },
    { title: "InnoDB Startup Options and System Variables（innodb_lock_wait_timeout）", publisher: "MySQL Reference Manual", url: `${MY}/innodb-parameters.html#sysvar_innodb_lock_wait_timeout`, accessed: "2026-11-27", version: "MySQL 8.4", note: "行ロックを待つ時間の上限（既定 50 秒）" },
    { title: "InnoDB Startup Options and System Variables（innodb_buffer_pool_size）", publisher: "MySQL Reference Manual", url: `${MY}/innodb-parameters.html#sysvar_innodb_buffer_pool_size`, accessed: "2026-11-27", version: "MySQL 8.4", note: "バッファープールの既定値 128MB" },
    { title: "Active Support Instrumentation（sql.active_record）", publisher: "Ruby on Rails Guides", url: "https://guides.rubyonrails.org/v8.1/active_support_instrumentation.html#sql-active-record", accessed: "2026-11-27", version: "Rails 8.1", note: "sql.active_record の payload（sql、name）" },
    { title: "GC.stat", publisher: "Ruby Documentation", url: "https://docs.ruby-lang.org/en/4.0/GC.html#method-c-stat", accessed: "2026-11-27", version: "Ruby 4.0", note: "total_allocated_objects。実測は Ruby 4.0.9" },
    { title: "activerecord/lib/active_record/relation/finder_methods.rb（apply_join_dependency）", publisher: "rails/rails（GitHub）", url: `${GH}/activerecord/lib/active_record/relation/finder_methods.rb#L458-L486`, accessed: "2026-11-27", version: "Rails 8.1.4.1", note: "LIMIT と has_many の eager_load で、先に主キーを DISTINCT で取得すること" },
    { title: "FOREIGN KEY Constraints", publisher: "MySQL Reference Manual", url: `${MY}/create-table-foreign-keys.html`, accessed: "2026-11-27", version: "MySQL 8.4", note: "参照する側の表に、外部キーの列を先頭に持つ索引が必要なこと" },
    { title: "Sorted Index Builds", publisher: "MySQL Reference Manual", url: `${MY}/sorted-index-builds.html`, accessed: "2026-11-27", version: "MySQL 8.4", note: "索引を一括で作るときにページを順に埋めること（innodb_fill_factor）" },
    { title: "activerecord/lib/active_record/relation.rb（insert_all）", publisher: "rails/rails（GitHub）", url: `${GH}/activerecord/lib/active_record/relation.rb#L680-L702`, accessed: "2026-11-27", version: "Rails 8.1.4.1", note: "一意索引に重複する行を飛ばすこと、unique_by は PostgreSQL と SQLite だけで使えること" },
    { title: "activerecord/lib/active_record/connection_adapters/abstract/schema_definitions.rb", publisher: "rails/rails（GitHub）", url: `${GH}/activerecord/lib/active_record/connection_adapters/abstract/schema_definitions.rb#L556-L558`, accessed: "2026-11-27", version: "Rails 8.1.4.1", note: "datetime 型の列の precision を既定で 6 にすること" },
  ],
}

export default chapter
