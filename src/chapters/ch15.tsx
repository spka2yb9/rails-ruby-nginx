import type { Chapter } from '../content/types'
import { withExplanations } from '../explanations/shared'
import { explanation15 } from '../explanations/database'
import { Callout, ChapterLink, Code, Figure, Ref, Term } from '../components/content'
import { Arrow, Box, Svg, T } from '../components/diagram'

const GH = 'https://github.com/rails/rails/blob/v8.1.4.1'

/* ---------- 図 25-1 アプリケーションと MySQL の接続 ---------- */
function ConnectionFigure() {
  const pairs = [
    { left: 'スレッド0', id: '260', y: 64 },
    { left: 'スレッド1', id: '259', y: 114 },
    { left: 'メインのスレッド', id: '262', y: 164 },
  ]
  return (
    <Svg
      id="25-1"
      w={760}
      h={320}
      label="rails runner のプロセスの3つのスレッドが、それぞれ別の接続（260・259・262）で MySQL のサーバーにつながっている。開発サーバーの Puma も接続 11 でつながっている。MySQL のサーバーは接続ごとに専用のスレッドで SQL を処理する。接続を作って閉じる処理は1回あたり約 4.19 ms、作った接続で SELECT 1 を送る処理は約 0.27 ms だった"
    >
      <rect x={20} y={20} width={240} height={190} rx={8} fill="var(--fig-bg)" stroke="var(--fig-line)" />
      <T x={32} y={40} bold fs={12.5}>
        rails runner のプロセス
      </T>
      <rect x={500} y={20} width={240} height={260} rx={8} fill="var(--fig-bg)" stroke="var(--fig-line)" />
      <T x={512} y={40} bold fs={12.5}>
        MySQL のサーバー
      </T>
      {pairs.map((p) => (
        <g key={p.id}>
          <Box x={40} y={p.y} w={200} h={36} lines={p.left} fs={12} fill="box5" />
          <Arrow x1={242} y1={p.y + 18} x2={518} y2={p.y + 18} both />
          <T x={380} y={p.y + 8} anchor="middle" fs={11} tone="muted">
            {`接続 ${p.id}`}
          </T>
          <Box x={520} y={p.y} w={200} h={36} lines={`接続 ${p.id} を処理するスレッド`} fs={11.5} fill="box4" />
        </g>
      ))}
      <Box x={20} y={226} w={240} h={40} lines="Puma（開発サーバー）" fs={12} />
      <Arrow x1={262} y1={246} x2={518} y2={246} both />
      <T x={380} y={236} anchor="middle" fs={11} tone="muted">
        接続 11
      </T>
      <Box x={520} y={228} w={200} h={36} lines="接続 11 を処理するスレッド" fs={11.5} fill="box4" />
      <T x={20} y={300} fs={11.5} tone="muted">
        接続を作って SELECT 1 を送り閉じる：1回あたり 4.19 ms　作った接続で SELECT 1：1回あたり 0.27 ms
      </T>
    </Svg>
  )
}

/* ---------- 図 25-2 トランザクションのスタック ---------- */
function StackFigure() {
  return (
    <Svg
      id="25-2"
      w={760}
      h={290}
      label="接続ごとに TransactionManager があり、開いているトランザクションをスタックで管理する。一番下の RealTransaction は BEGIN と COMMIT に対応する。requires_new: true の内側のトランザクションは SavepointTransaction になり、SAVEPOINT と ROLLBACK TO SAVEPOINT に対応する。requires_new を指定しない内側の transaction は、新しいトランザクションを作らず、今のトランザクションにそのまま参加する。どちらのトランザクションも、最初の SQL を送るときまで BEGIN や SAVEPOINT を送らない"
    >
      <Box x={20} y={20} w={300} h={250} fill="bg" lines={[]} />
      <T x={32} y={40} bold fs={12.5}>
        接続の TransactionManager
      </T>
      <T x={32} y={60} fs={11.5} tone="muted">
        @stack（上が現在のトランザクション）
      </T>
      <Box x={50} y={80} w={240} h={56} lines={['SavepointTransaction', 'SAVEPOINT active_record_1']} mono fs={11.5} fill="box2" subTone="muted" />
      <Box x={50} y={146} w={240} h={56} lines={['RealTransaction', 'BEGIN … COMMIT']} mono fs={11.5} fill="box" subTone="muted" />
      <T x={50} y={232} fs={11.5}>
        SQL を送るまで BEGIN を遅らせる
      </T>
      <T x={50} y={252} fs={11.5} tone="muted">
        （空の transaction は何も送らない）
      </T>

      <Box x={380} y={20} w={360} h={110} fill="bg" lines={[]} />
      <T x={392} y={40} mono fs={11.5} bold>
        transaction do（外側）
      </T>
      <T x={406} y={64} mono fs={11.5}>
        transaction(requires_new: true) do
      </T>
      <T x={420} y={86} fs={11.5} tone="muted">
        → SavepointTransaction を積む
      </T>
      <T x={406} y={110} mono fs={11.5}>
        end
      </T>
      <Arrow x1={378} y1={86} x2={292} y2={108} dashed />

      <Box x={380} y={150} w={360} h={120} fill="bg" lines={[]} />
      <T x={392} y={170} mono fs={11.5} bold>
        transaction do（外側）
      </T>
      <T x={406} y={194} mono fs={11.5}>
        transaction do  # requires_new なし
      </T>
      <T x={420} y={216} fs={11.5} tone="muted">
        → 新しく積まずに外側に参加
      </T>
      <T x={420} y={238} fs={11.5} tone="danger">
        中で raise Rollback しても外側は COMMIT
      </T>
      <Arrow x1={378} y1={194} x2={292} y2={174} dashed />
    </Svg>
  )
}

/* ---------- 図 25-3 ロックの範囲と索引 ---------- */
function LockRangeFigure() {
  const row = (x: number, y: number, label: string, locked: boolean, hit = false) => (
    <Box x={x} y={y} w={140} h={26} lines={label} mono fs={11} rx={0} fill={hit ? 'box5' : locked ? 'box2' : 'bg'} />
  )
  return (
    <Svg
      id="25-3"
      w={760}
      h={290}
      label="T1 が FOR UPDATE で行をロックしている間に、T2 が別の行を UPDATE した結果。title には索引が無いので、WHERE title = 記事100 の FOR UPDATE は表全体を走査し、走査したすべての行をロックする。そのため T2 の id=9000 の UPDATE は、T1 が COMMIT するまで約0.8秒待たされた。author_id には索引があるので、WHERE author_id = 13 の FOR UPDATE は索引で読んだ行だけをロックし、別の著者の行を更新する T2 は待たずに終わった"
    >
      <T x={20} y={20} bold fs={12.5}>
        WHERE title = '記事100'（索引なし）
      </T>
      {row(20, 34, 'id=1', true)}
      {row(20, 60, 'id=2', true)}
      {row(20, 86, '…（全行）', true)}
      {row(20, 112, 'id=100 ← 一致', true, true)}
      {row(20, 138, 'id=9000', true)}
      <T x={176} y={60} fs={11.5}>
        走査した行をすべてロック
      </T>
      <T x={176} y={150} fs={11.5} tone="danger">
        T2 の id=9000 の UPDATE は
      </T>
      <T x={176} y={170} fs={11.5} tone="danger">
        T1 の COMMIT まで待った（0.20s → 1.02s）
      </T>

      <T x={420} y={20} bold fs={12.5}>
        WHERE author_id = 13（索引あり）
      </T>
      {row(420, 34, 'author_id=13 の行', true, true)}
      {row(420, 60, 'author_id=13 の行', true, true)}
      {row(420, 86, '…（475件）', true, true)}
      {row(420, 112, '他の著者の行', false)}
      {row(420, 138, 'id=1（他の著者）', false)}
      <T x={576} y={60} fs={11.5}>
        索引で読んだ範囲だけロック
      </T>
      <T x={576} y={150} fs={11.5} tone="acc">
        T2 の UPDATE は待たずに終了
      </T>
      <T x={576} y={170} fs={11.5} tone="acc">
        （0.20s → 0.22s）
      </T>
      <Box x={20} y={200} w={720} h={74} fill="bg" lines={[]} />
      <Box x={32} y={210} w={22} h={16} fill="box2" rx={2} lines={[]} />
      <T x={60} y={218} fs={11.5}>
        ロックされた行
      </T>
      <Box x={176} y={210} w={22} h={16} fill="box5" rx={2} lines={[]} />
      <T x={204} y={218} fs={11.5}>
        条件に一致し、ロックされた行
      </T>
      <Box x={410} y={210} w={22} h={16} fill="bg" rx={2} lines={[]} />
      <T x={438} y={218} fs={11.5}>
        ロックされていない行（模式図）
      </T>
      <T x={32} y={244} fs={11.5} tone="muted">
        MySQL のマニュアルによると、ロックは走査した索引のレコードに付き、適した索引が無く表全体を走査すると
      </T>
      <T x={32} y={262} fs={11.5} tone="muted">
        表のすべての行がロックされる
      </T>
    </Svg>
  )
}

/* ---------- 図 25-4 スレッドと接続プール ---------- */
function PoolFigure() {
  return (
    <Svg
      id="25-4"
      w={760}
      h={250}
      label="max_connections が 2 の接続プールに対して、3つのスレッドが同時に接続を求めた結果。T1 と T2 は接続を借りて SELECT SLEEP(2) を実行した。T3 は空いた接続を checkout_timeout の1秒待ったが得られず、ConnectionTimeoutError になった。プールの状態は size 2、busy 2、waiting 1 だった。T1 と T2 は2秒後に接続を返した"
    >
      <Box x={20} y={30} w={140} h={36} lines="T1" mono fs={12} />
      <Box x={20} y={86} w={140} h={36} lines="T2" mono fs={12} />
      <Box x={20} y={142} w={140} h={36} lines="T3" mono fs={12} fill="bg" />
      <Box x={300} y={20} w={200} h={170} fill="bg" lines={[]} />
      <T x={312} y={40} bold fs={12} mono>
        ConnectionPool
      </T>
      <T x={312} y={58} fs={11} tone="muted" mono>
        max_connections: 2
      </T>
      <Box x={320} y={70} w={160} h={34} lines="接続 1（busy）" fs={11.5} fill="box4" />
      <Box x={320} y={114} w={160} h={34} lines="接続 2（busy）" fs={11.5} fill="box4" />
      <T x={312} y={172} fs={11} tone="muted" mono>
        waiting: 1
      </T>
      <Arrow x1={160} y1={48} x2={318} y2={86} />
      <Arrow x1={160} y1={104} x2={318} y2={130} />
      <Arrow x1={160} y1={160} x2={298} y2={168} dashed />
      <T x={170} y={186} fs={11} tone="danger">
        1秒待って
      </T>
      <Box x={540} y={70} w={200} h={78} lines={['MySQL', '（接続ごとに1つの', 'サーバー側スレッド）']} fs={12} fill="box4" subTone="muted" />
      <Arrow x1={482} y1={87} x2={538} y2={100} />
      <Arrow x1={482} y1={131} x2={538} y2={118} />
      <Box x={20} y={204} w={720} h={36} lines="T3: ActiveRecord::ConnectionTimeoutError: could not obtain a connection from the pool within 1.000 seconds" mono fs={11} fill="bg" subTone="danger" />
    </Svg>
  )
}

/* ---------- transaction の分岐と例外の行き先（番号なし） ---------- */
function TransactionBranchFigure() {
  return (
    <Svg
      id="ch15-tx-branch"
      w={760}
      h={512}
      label="接続の transaction を呼ぶと、requires_new を指定しておらず、current_transaction.joinable? が true かを調べる。はいなら if の側に進み、今のトランザクションに参加して yield でブロックを実行するだけで、BEGIN・COMMIT・ROLLBACK を送らない。いいえ（最初の transaction や requires_new: true のとき）なら else の側に進み、within_new_transaction が begin_transaction で新しいトランザクションを始めてブロックを実行する。例外が出なければ commit_transaction で確定し、出れば rollback_transaction で取り消して同じ例外を投げ直す。一番外側のトランザクションなら COMMIT と ROLLBACK を送る。どちらの側でも、ブロックから出た例外はメソッド全体に付いた rescue ActiveRecord::Rollback に届く。ActiveRecord::Rollback はそこで消えて呼び出し元に伝わらず、ほかの例外は呼び出し元へ伝わる。if の側で投げた ActiveRecord::Rollback は、取り消しの SQL を送らずに消える"
    >
      <Box x={230} y={14} w={300} h={36} lines="接続の transaction を呼ぶ" fs={12.5} />
      <Arrow x1={380} y1={50} x2={380} y2={74} />
      <Box x={220} y={76} w={320} h={50} lines={['requires_new を指定していない', 'かつ current_transaction.joinable? が true']} fs={12} />
      <Arrow d="M 220 101 H 190 V 166" />
      <T x={198} y={138} fs={11.5}>
        はい
      </T>
      <Arrow d="M 540 101 H 570 V 166" />
      <T x={578} y={138} fs={11.5}>
        いいえ
      </T>

      <Box
        x={20}
        y={168}
        w={340}
        h={90}
        lines={['if の側：今のトランザクションに参加', 'トランザクションが開いていて requires_new なしのとき', 'yield でブロックを実行するだけ', 'BEGIN・COMMIT・ROLLBACK を送らない']}
        fs={12.5}
        fill="bg"
        subTone="muted"
      />
      <Box
        x={400}
        y={168}
        w={340}
        h={90}
        lines={['else の側：within_new_transaction', '最初の transaction や requires_new: true のとき', 'begin_transaction で新しいトランザクションを始める']}
        fs={12.5}
        fill="bg"
        subTone="muted"
      />

      <Arrow x1={570} y1={258} x2={570} y2={280} />
      <Box x={400} y={282} w={340} h={36} lines="ブロックを実行" fs={12.5} fill="bg" />
      <Arrow x1={482} y1={318} x2={482} y2={346} />
      <T x={490} y={332} fs={11.5}>
        例外なし
      </T>
      <Arrow x1={658} y1={318} x2={658} y2={346} />
      <T x={666} y={332} fs={11.5}>
        例外あり
      </T>
      <Box x={400} y={348} w={164} h={50} lines={['commit_transaction', '一番外側なら COMMIT']} fs={12.5} fill="bg" subTone="muted" />
      <Box x={576} y={348} w={164} h={50} lines={['rollback_transaction', '一番外側なら ROLLBACK']} fs={12.5} fill="bg" subTone="muted" />
      <Arrow x1={658} y1={398} x2={658} y2={446} />
      <T x={650} y={422} anchor="end" fs={11.5}>
        同じ例外を投げ直す
      </T>

      <Arrow x1={190} y1={258} x2={190} y2={446} accent />
      <T x={200} y={340} fs={11.5}>
        ブロックから例外が出たとき
      </T>
      <T x={200} y={360} fs={11.5} tone="danger">
        取り消しの SQL は送らない
      </T>

      <Box
        x={20}
        y={448}
        w={720}
        h={50}
        lines={['rescue ActiveRecord::Rollback（def に付いているので、メソッド全体が対象）', 'ActiveRecord::Rollback はここで消え、呼び出し元に伝わらない。ほかの例外は呼び出し元へ伝わる']}
        fs={12.5}
        fill="bg"
        subTone="muted"
      />
    </Svg>
  )
}

/* ---------- 借り方ごとの接続を持つ区間（番号なし） ---------- */
function LeaseFigure() {
  const bracket = (x1: number, x2: number, y: number) => <Arrow d={`M ${x1} ${y + 8} V ${y} H ${x2} V ${y + 8}`} plain />
  return (
    <Svg
      id="ch15-lease"
      w={760}
      h={350}
      label="1つのスレッドが接続を持っている区間を、借り方ごとに左から右への時間で示した図。まだ接続を借りていないときの with_connection は、ブロックの始めに checkout で借り、ブロックを抜けるときに release_connection で返す。ensure に書いてあるので、例外でも返却処理を通る。lease_connection は、借りていなければ checkout で借りて sticky を真にし、ブロックをまたいで接続を持ち続ける。通常のリクエストでは、トランザクションを終えていれば Executor が終了処理で返す。すでに接続を借りているときの with_connection は、lease_connection や外側の with_connection で借りた接続をそのままブロックに渡し、ブロックを抜けても返さない"
    >
      <T x={20} y={20} fs={11.5} tone="muted">
        借り方
      </T>
      <T x={240} y={20} fs={11.5} tone="muted">
        1つのスレッドの処理（左から右へ時間が進む）
      </T>

      <T x={20} y={74} mono bold fs={12}>
        with_connection
      </T>
      <T x={20} y={94} fs={11.5} tone="muted">
        まだ借りていないとき
      </T>
      <T x={460} y={44} anchor="middle" fs={11.5}>
        ブロック
      </T>
      {bracket(330, 590, 56)}
      <Arrow x1={240} y1={82} x2={330} y2={82} plain />
      <Arrow x1={590} y1={82} x2={740} y2={82} plain />
      <Box x={330} y={68} w={260} h={28} lines="接続を持つ" fs={11.5} fill="box4" />
      <T x={330} y={114} anchor="middle" mono fs={11.5}>
        checkout
      </T>
      <T x={590} y={114} anchor="middle" mono fs={11.5}>
        release_connection
      </T>
      <T x={590} y={132} anchor="middle" fs={11.5} tone="muted">
        ensure なので例外が起きても返す
      </T>

      <T x={20} y={184} mono bold fs={12}>
        lease_connection
      </T>
      <T x={20} y={204} mono fs={11.5} tone="muted">
        lease.sticky = true
      </T>
      <Arrow x1={240} y1={192} x2={330} y2={192} plain />
      <Arrow x1={620} y1={192} x2={740} y2={192} plain />
      <Box x={330} y={178} w={290} h={28} lines="ブロックをまたいで接続を持ち続ける" fs={11.5} fill="box4" />
      <T x={330} y={222} anchor="middle" fs={11.5}>
        借りていなければ checkout
      </T>
      <T x={620} y={222} anchor="middle" fs={11.5}>
        リクエストの終わりに Executor が返す
      </T>
      <T x={620} y={240} anchor="middle" fs={11.5} tone="muted">
        トランザクションを終えていれば
      </T>

      <T x={20} y={300} mono bold fs={12}>
        with_connection
      </T>
      <T x={20} y={320} fs={11.5} tone="muted">
        すでに借りているとき
      </T>
      <T x={500} y={266} anchor="middle" fs={11.5}>
        ブロック：持っている接続をそのまま渡す
      </T>
      {bracket(390, 610, 278)}
      <Box x={240} y={290} w={500} h={28} lines="前から持っている接続（lease_connection や外側の with_connection）" fs={11.5} fill="box4" />
      <T x={610} y={336} anchor="middle" fs={11.5}>
        ブロックを抜けても返さない
      </T>
    </Svg>
  )
}

const ch15: Chapter = {
  number: 15,
  part: 3,
  title: 'トランザクション・ロック・接続プール',
  summary:
    '2人が同じ行を更新するときは、どの接続で、いつ値を読んだかが結果を左右します。Rails が MySQL の接続を貸し出すところから、更新の衝突や接続の空き待ちが起きるところまでを追います。',
  goals: [
    '入れ子の transaction で、どの範囲の変更を取り消せるかを説明できる',
    '古い値に基づく更新を検出する方法と、行を先にロックして待たせる方法を選べる',
    '行のロックを待っている場合と、接続プールの空きを待っている場合を区別できる',
  ],
  prerequisites: [8, 14, 38],
  sections: [
    {
      id: 'db-connection',
      title: 'データベースとの接続',
      body: (
        <>
          <p>
            Rails のアプリケーションと MySQL は別々のプログラムです。デモの MySQL は別のコンテナ（rbdemo-mysql）で動いています。SQL を送るには、アプリケーションが MySQL にネットワークでつなぎ、ユーザー名とパスワードで認証を受けます。このつながりを<Term en="connection">接続</Term>
            と呼び、デモの Rails は mysql2 という gem（MySQL と通信するライブラリ）で作ります。
          </p>
          <p>
            MySQL は接続ごとに番号を付け、専用のスレッドで認証と SQL を処理します
            <Ref n={9} />。スレッドは1つのプロセス内で同時に進む処理の流れです（<ChapterLink n={23} section="thread" />
            ）。デモでは2つのスレッドが接続を借りて待つ間に、メインのスレッドから PROCESSLIST（受け付けている接続の一覧）を読みました。
            <code>CONNECTION_ID()</code> は今の接続の番号を返す関数です。
          </p>
          <p>
            次のスクリプトは <code>Thread.new</code> で2つのスレッドを作り、それぞれが接続を借りて番号を表示し、1.5 秒待ちます。メインのスレッドは 0.5
            秒後に自分も接続を借りるので、その時点では3つが同時に使っています。<code>select_value</code> は SQL の結果の1行目1列目の値を返します。
          </p>
          <Code
            lang="ruby"
            title="conn.rb（bin/rails runner で実行。PROCESSLIST を表示する部分は省略）"
            code={`
threads = 2.times.map do |i|
  Thread.new do
    ActiveRecord::Base.with_connection do |c|
      puts "スレッド#{i}: CONNECTION_ID() = #{c.select_value("SELECT CONNECTION_ID()")}"
      sleep 1.5
    end
  end
end
sleep 0.5
ActiveRecord::Base.with_connection do |c|
  puts "メインのスレッド: CONNECTION_ID() = #{c.select_value("SELECT CONNECTION_ID()")}"
  # information_schema.PROCESSLIST から、このコンテナ（172.29.0.4）からの接続を表示する
end
`}
          />
          <Code
            lang="text"
            title="実行結果（Rails 8.1.4.1・MySQL 8.4.13。最後の行の SQL は一部を省略）"
            code={`
スレッド1: CONNECTION_ID() = 259
スレッド0: CONNECTION_ID() = 260
メインのスレッド: CONNECTION_ID() = 262
MySQL の PROCESSLIST（このコンテナからの接続）:
  11 | 172.29.0.4:47660 | demo_development | Sleep | 
  259 | 172.29.0.4:56514 | demo_development | Sleep | 
  260 | 172.29.0.4:56516 | demo_development | Sleep | 
  262 | 172.29.0.4:56524 | demo_development | Query | SELECT ID, HOST, DB, COMMAND, INFO FROM information_schema.PROCESSLIST ...
`}
          />
          <p>
            PROCESSLIST の各行は左から接続の番号、接続元のアドレスとポート、データベース、状態、実行中の SQL です。2つのスレッドとメインのスレッドは別の接続（259・260・262）を使い、11 は同じコンテナで動く開発サーバー（Puma）の接続です。COMMAND が Sleep
            の接続は、つながったまま次の SQL を待っています（図 25-1）。各スレッドは <code>with_connection</code> のブロックに入るときに接続を借り、抜けるときに返します。すでに接続を持つ場合の動作は「接続プール」の節で扱います。
          </p>
          <p>
            本番で SQL の応答が返ってこないときも、この一覧の COMMAND と実行中の SQL の列を見れば、どの接続が何を実行しているかを確かめられます。
          </p>
          <p>
            接続の作成には時間がかかります。mysql2 で、接続の作成から <code>SELECT 1</code> までと、作成済み接続の <code>SELECT 1</code> を200回ずつ比べました。
          </p>
          <Code
            lang="text"
            title="conntime.rb の実行結果（デモの Rails のコンテナから MySQL のコンテナへ接続）"
            code={`
接続を作って SELECT 1 を送り、閉じる: 1回あたり 4.19 ms
作った接続で SELECT 1 を送る:         1回あたり 0.27 ms
`}
          />
          <p>
            このデモでは、新たに接続して SQL を1つ送ると、作成済みの接続の約15倍かかりました。Rails は接続を残して次の SQL で再利用します。これが接続プールです。
          </p>
          <p>
            接続には、その接続だけの状態があります。トランザクション（複数の変更をまとめて確定し、まとめて取り消す仕組み。<ChapterLink n={38} section="transaction" />
            ）も接続ごとに管理します。たとえば接続 259 がトランザクションを始めても、接続 260 から送った SQL はそのトランザクションに入りません。
          </p>
          <Figure n="25-1" title="アプリケーションと MySQL の接続" caption="上の2つの実行結果をもとにした図。">
            <ConnectionFigure />
          </Figure>
        </>
      ),
    },
    {
      id: 'transaction',
      title: 'トランザクションの開始と終了',
      body: (
        <>

          <p>
            <code>ActiveRecord::Base.transaction</code> は、接続の <code>transaction</code> を呼びます。次の引用は、そのメソッドの引数と最後の分岐です。
          </p>
          <Code
            lang="ruby"
            title="activerecord/lib/active_record/connection_adapters/abstract/database_statements.rb（355〜382行目、一部省略）"
            href={`${GH}/activerecord/lib/active_record/connection_adapters/abstract/database_statements.rb#L355-L382`}
            code={`
      def transaction(requires_new: nil, isolation: nil, joinable: true, &block)
        # （テストを囲むトランザクションの中で isolation を扱う分岐は省略）

        if !requires_new && current_transaction.joinable?
          if isolation && current_transaction.isolation != isolation
            raise ActiveRecord::TransactionIsolationError, "cannot set isolation when joining a transaction"
          end
          yield current_transaction.user_transaction
        else
          within_new_transaction(isolation: isolation, joinable: joinable, &block)
        end
      rescue ActiveRecord::Rollback
        # rollbacks are silently swallowed
      end
`}
          />
          <p>
            すでにトランザクションが開いていて、<code>requires_new</code> を指定していなければ、新しいトランザクションを作らずに今のトランザクションに参加します。そうでなければ{' '}
            <code>within_new_transaction</code> で新しいトランザクションを始めます。ブロックの中で <code>ActiveRecord::Rollback</code> が投げられると、ここで捕捉され、呼び出し元には伝わりません
            <Ref n={1} />。引用の行とは次のように対応します。
          </p>
          <p>
            <code>current_transaction</code> は、その接続で今開いている一番内側のトランザクションを返します。何も開いていないときは <code>joinable?</code> が false を返す NullTransaction を返すため、最初の transaction は else の側に進みます。<code>joinable?</code> は参加できるかを返し、通常の transaction で始めたものは true です。開いていて <code>requires_new</code> を渡していなければ if の側に進み、<code>yield</code> でブロックを実行するだけで、BEGIN も COMMIT も ROLLBACK も送りません。これが「参加する」動作です。
          </p>
          <p>
            最後の <code>rescue ActiveRecord::Rollback</code> は <code>def</code> に付いているのでメソッド全体が対象で、どちらの側のブロックの例外もここで捕捉されます。rescue の中にはコメントしか無いので、例外はここで消えます。
          </p>
          <p>
            else の側の <code>within_new_transaction</code>（transaction.rb）は、次の順に進みます。
          </p>
          <p>
            <code>begin_transaction</code> で新しいトランザクションを始めてブロックを実行し、例外が出たら <code>rollback_transaction</code> で取り消して同じ例外を投げ直します。例外が無ければ <code>commit_transaction</code> で確定します。一番外側なら、送る SQL は ROLLBACK と COMMIT です。
          </p>
          <p>
            取り消しの SQL を送るのは、else の側を通ったときだけです。if の側で参加したブロックの中で <code>ActiveRecord::Rollback</code>{' '}
            を投げると、取り消しの SQL は送られず、例外だけが消えます。この違いは「入れ子のトランザクション」の節で実行して確かめます。
          </p>
          <p>
            上の分岐と例外の行き先を図にすると次のようになります。
          </p>
          <Figure
            title="transaction の分岐と例外の行き先"
            caption="Rails 8.1.4.1 の database_statements.rb と transaction.rb を読んでまとめた模式図。青の太い矢印は、参加したブロックで投げた ActiveRecord::Rollback が、取り消しの SQL を送らずに rescue で消える経路を表す。if の側で例外が出ずにブロックが終わる経路と、BEGIN・SAVEPOINT を送る時点（図 25-2）は省略した。"
          >
            <TransactionBranchFigure />
          </Figure>
          <p>
            接続ごとの <code>TransactionManager</code> は、開いているトランザクションを配列の末尾に追加し、終わると末尾から取り出します。この使い方をスタックと呼びます。
            最初の <code>begin_transaction</code> では <code>RealTransaction</code>、外側が開いていれば <code>SavepointTransaction</code> を追加します。<code>SAVEPOINT</code> はトランザクションの途中に戻れる位置を記録する SQL です。
          </p>
          <Code
            lang="ruby"
            title="activerecord/lib/active_record/connection_adapters/abstract/transaction.rb（527〜566行目、一部省略）"
            href={`${GH}/activerecord/lib/active_record/connection_adapters/abstract/transaction.rb#L527-L566`}
            code={`
      def begin_transaction(isolation: nil, joinable: true, _lazy: true)
        @connection.lock.synchronize do
          run_commit_callbacks = !current_transaction.joinable?
          transaction =
            if @stack.empty?
              RealTransaction.new(
                @connection,
                isolation: isolation,
                joinable: joinable,
                run_commit_callbacks: run_commit_callbacks
              )
            # （RestartParentTransaction の分岐は省略）
            else
              SavepointTransaction.new(
                @connection,
                "active_record_#{@stack.size}",
                current_transaction,
                isolation: isolation,
                joinable: joinable,
                run_commit_callbacks: run_commit_callbacks
              )
            end

          unless transaction.materialized?
            if @connection.supports_lazy_transactions? && lazy_transactions_enabled? && _lazy
              @has_unmaterialized_transactions = true
            else
              transaction.materialize!
            end
          end
          @stack.push(transaction)
          transaction
        end
      end
`}
          />
          <p>
            <code>@connection.lock.synchronize</code> は、1つの接続のスタックを複数のスレッドが同時に書き換えないよう、ブロックを1つずつ実行します。<code>@stack</code> は開いているトランザクションの配列で、空なら RealTransaction、そうでなければ SavepointTransaction を作ります。2番目の引数 <code>{'"active_record_#{@stack.size}"'}</code> は SAVEPOINT の名前で、1つ積まれていれば active_record_1 です。
            <code>materialize!</code> は BEGIN（SavepointTransaction では SAVEPOINT）を送るメソッドで、<code>materialized?</code> は送った後かを返します。mysql2 の接続では <code>unless</code> の if の側に進み、<code>@has_unmaterialized_transactions = true</code> で「まだ送っていない」と記録するだけで、何も送りません。最後に <code>@stack.push</code> で積みます。
          </p>
          <p>
            トランザクションを作ってもすぐには BEGIN を送らず、最初の SQL のときに BEGIN や SAVEPOINT
            を送ります
            <Ref n={2} />。デモで中身の無い <code>transaction {'{ }'}</code> を実行すると SQL は1つも送られず、<ChapterLink n={14} />で BEGIN が INSERT
            の直前に送られていたのもこのためです。
          </p>
          <p>
            DB を使わずに終わるブロックは <code>BEGIN</code> と <code>COMMIT</code> を省けます。Ruby だけの計算の間はトランザクションがまだ始まらず、ログで <code>BEGIN</code> を探すときは最初の SQL の直前を見ます。
          </p>
          <p>
            図 25-2 は、接続のスタックと、<code>requires_new</code> の有無による入れ子の違いを表しています。
          </p>
          <Figure n="25-2" title="トランザクションのスタック" caption="Rails 8.1.4.1 の transaction.rb・database_statements.rb を読んでまとめた模式図。">
            <StackFigure />
          </Figure>
        </>
      ),
    },
    {
      id: 'nested',
      title: '入れ子のトランザクション',
      body: (
        <>
          <p>次の実験では、外側で記事1、内側で記事2の閲覧数を変えた後、内側で <code>ActiveRecord::Rollback</code> を発生させます。2回目だけ <code>requires_new: true</code> を指定し、記事2の値と <code>ROLLBACK TO SAVEPOINT</code> の有無を比べます。</p>
          <Code
            lang="text"
            code={`
--- requires_new なし
ActiveRecord::Base.transaction do
  Article.find(1).update!(views_count: 111)
  ActiveRecord::Base.transaction { Article.find(2).update!(views_count: 222); raise ActiveRecord::Rollback }
end
  BEGIN
  SELECT ... WHERE id = 1 LIMIT 1
  UPDATE ... views_count = 111 ...
  SELECT ... WHERE id = 2 LIMIT 1
  UPDATE ... views_count = 222 ...
  COMMIT
結果: [[1, 111], [2, 222]]   # 内側も確定した

--- requires_new: true
  BEGIN
  SELECT ... WHERE id = 1 LIMIT 1
  UPDATE ... views_count = 333 ...
  SAVEPOINT active_record_1
  SELECT ... WHERE id = 2 LIMIT 1
  UPDATE ... views_count = 444 ...
  ROLLBACK TO SAVEPOINT active_record_1
  COMMIT
結果: [[1, 333], [2, 222]]   # 内側だけ取り消された
`}
          />
          <p>
            <code>requires_new</code> を付けない内側の transaction は外側に参加しているだけなので、内側の <code>ActiveRecord::Rollback</code>{' '}
            はそこで捕捉され、何も取り消されずに外側が COMMIT しました。内側だけを取り消すには <code>requires_new: true</code> で SAVEPOINT を使います。
            内側のブロックから <code>ActiveRecord::Rollback</code> 以外の例外が出て外側に伝わると、外側のトランザクション全体がロールバックされます
            <Ref n={1} />。
          </p>
        </>
      ),
    },
    {
      id: 'isolation',
      title: '分離レベルの指定',
      body: (
        <>
          <p>
            Rails では <code>transaction(isolation: :read_committed)</code> のように、トランザクションごとに分離レベルを指定できます。指定すると RealTransaction の <code>materialize!</code>{' '}
            が <code>begin_isolated_db_transaction</code> を呼び、BEGIN の前に <code>SET TRANSACTION ISOLATION LEVEL</code> を送ります
            <Ref n={2} />。この SQL は次に始めるトランザクションの分離レベルを決めます（<ChapterLink n={38} section="isolation" />
            ）。
          </p>
          <p>
            分離レベルは、入れ子のトランザクション（SAVEPOINT）や、すでに開いているトランザクションに参加するときには指定できません
            <Ref n={2} />。「トランザクションの開始と終了」の節で見た database_statements.rb は、参加時に今のトランザクションと違う分離レベルが指定されていると{' '}
            <code>TransactionIsolationError</code> を投げます。参加時は新しいトランザクションを始めないので SET TRANSACTION を送る時点がなく、SAVEPOINT
            も外側の途中に設ける位置なので、内側だけを別の分離レベルにはできません。MySQL でも SET TRANSACTION はトランザクションの途中では実行できません。
          </p>
        </>
      ),
    },
    {
      id: 'optimistic',
      title: '楽観的ロック',
      body: (
        <>
          <p>
            <Term en="optimistic locking">楽観的ロック</Term>を使うときは、テーブルに整数の <code>lock_version</code> 列を用意します。次のソースでは、保存する値を作る箇所と、更新した行がなければ例外を発生させる箇所を確認します。
          </p>
          <Code
            lang="ruby"
            title="activerecord/lib/active_record/locking/optimistic.rb（92〜122行目、一部省略）"
            href={`${GH}/activerecord/lib/active_record/locking/optimistic.rb#L92-L122`}
            code={`
        def _update_row(attribute_names, attempted_action = "update")
          return super unless locking_enabled?

          begin
            locking_column = self.class.locking_column
            lock_attribute_was = @attributes[locking_column]

            update_constraints = _query_constraints_hash

            attribute_names = attribute_names.dup if attribute_names.frozen?
            attribute_names << locking_column

            # （lock_version が nil の場合のエラーは省略）

            self[locking_column] += 1

            affected_rows = self.class._update_record(
              attributes_with_values(attribute_names),
              update_constraints
            )

            if affected_rows != 1
              raise ActiveRecord::StaleObjectError.new(self, attempted_action)
            end

            affected_rows
`}
          />
          <p>
            UPDATE の WHERE に読み込んだときの <code>lock_version</code> を入れ、値を1増やします。他の誰かが先に更新していれば WHERE に一致する行が無く、変更された行数が 0
            になるので <code>StaleObjectError</code> を投げます
            <Ref n={3} />。同じ記事を2つのオブジェクトに読み込んで、順に更新しました。
          </p>
          <Code
            lang="text"
            code={`
a1 = Article.find(4); a2 = Article.find(4)       # どちらも lock_version = 2
a1.update!(title: "A さんの変更")
  BEGIN
  UPDATE ... SET title = 'A さんの変更', ..., lock_version = 3 WHERE id = 4 AND lock_version = 2
  COMMIT
a2.update!(title: "B さんの変更")
  BEGIN
  UPDATE ... SET title = 'B さんの変更', ..., lock_version = 3 WHERE id = 4 AND lock_version = 2
  ROLLBACK
  => ActiveRecord::StaleObjectError: Attempted to update a stale object: Article.
`}
          />
          <p>
            フォームを開いてから保存するまでの間に他の人が更新した場合を検出できます。<code>lock_version</code> を隠し項目（画面に表示せずフォームと一緒に送る値）として送り返すと、画面を開いた時点の値で比べられます。
            <code>StaleObjectError</code> を rescue し、最新の内容を読み直すよう利用者に伝えるのが一般的です。
          </p>
        </>
      ),
    },
    {
      id: 'pessimistic',
      title: '悲観的ロック',
      body: (
        <>
          <p>
            <Term en="pessimistic locking">悲観的ロック</Term>は、読む時点で行をロックして他の更新を待たせます。<code>Article.lock.find(5)</code> は{' '}
            <code>SELECT ... FOR UPDATE</code> を実行します。MySQL のマニュアルによると、この行に UPDATE と同じロックを掛け、ロックは COMMIT
            かロールバックで解放されます
            <Ref n={4} />。
          </p>
          <p>
            lock と with_lock で送金の更新の消失を防ぐ例は <ChapterLink n={38} section="lost-update-fix" /> で確かめました。ここでは with_lock の実装と、ロックを待たない指定を見ます。レコードを読み込んだ後でロックするには{' '}
            <code>with_lock</code> を使います。
          </p>
          <Code
            lang="ruby"
            title="activerecord/lib/active_record/locking/pessimistic.rb（97〜104行目）"
            href={`${GH}/activerecord/lib/active_record/locking/pessimistic.rb#L97-L104`}
            code={`
      def with_lock(*args)
        transaction_opts = args.extract_options!
        lock = args.present? ? args.first : true
        transaction(**transaction_opts) do
          lock!(lock)
          yield
        end
      end
`}
          />
          <p>
            <code>with_lock</code> はトランザクションを開始し、<code>lock!</code> で <code>reload(lock: true)</code>、つまり FOR UPDATE 付きで読み直してからブロックを実行します（同じファイルの
            69〜88 行目）。読み直すのでブロックの中では最新の値を使えます。保存していない変更があるレコードで <code>lock!</code> を呼ぶと例外になります
            <Ref n={5} />。
          </p>
          <p>
            <code>lock</code> には SQL の文字列も渡せます。MySQL 8.4 の <code>FOR UPDATE NOWAIT</code> はロックを待たずにすぐ失敗し、<code>FOR UPDATE SKIP LOCKED</code>{' '}
            はロックされている行を結果から除きます
            <Ref n={4} />。T1 が id=6 をロックしている間に、T2 で試した結果は次のとおりです。
          </p>
          <Code
            lang="text"
            code={`
Article.lock("FOR UPDATE NOWAIT").find(6)
  => ActiveRecord::StatementInvalid: Mysql2::Error: Statement aborted because lock(s) could not be
     acquired immediately and NOWAIT is set
Article.where(id: 6..8).lock("FOR UPDATE SKIP LOCKED").pluck(:id)
  => [7, 8]
`}
          />
          <p>
            SKIP LOCKED は、複数のワーカー（処理待ちの仕事を取り出して実行するプロセスやスレッド）が処理待ちの行を重ならないように取り出す処理に使えます。
          </p>
        </>
      ),
    },
    {
      id: 'lock-index',
      title: 'ロックの範囲と索引',
      body: (
        <>
          <p>
            このデモの InnoDB では <code>FOR UPDATE</code> や <code>UPDATE</code> が、探す途中で読んだ索引の項目にロックを掛けます。索引が使えず表全体を調べると、条件に合わない行の更新まで待たされることがあります<Ref n={6} />。
            次の実験では、T1 が <code>FOR UPDATE</code> で確かめる間に T2 が別の記事を更新し、索引のない title と索引のある author_id で待ち時間を比べます。
          </p>
          <Code
            lang="text"
            code={`
--- 索引の無い列（title）で FOR UPDATE
 0.01s T1  Article.where(title: "記事100").lock.to_a   （1件）
 0.20s T2  別の行 id=9000 を UPDATE
 1.01s T1  COMMIT
 1.02s T2  UPDATE 完了                                  （T1 の COMMIT まで待った）
--- 索引のある列（author_id）で FOR UPDATE
 0.01s T1  Article.where(author_id: 13).lock.to_a      （475件）
 0.20s T2  別の著者の行 id=1 を UPDATE
 0.22s T2  UPDATE 完了                                  （待たなかった）
 1.01s T1  COMMIT
`}
          />
          <Figure n="25-3" title="ロックの範囲と索引" caption="上の実行結果を図にしたもの。ロックの種類（レコードロック、ギャップロック、ネクストキーロック）の区別は省略している。">
            <LockRangeFigure />
          </Figure>
          <p>
            一致したのは1件なのに、索引が無いために全行がロックされ、無関係な行の UPDATE が待たされました。悲観的ロックや条件付きの <code>update_all</code>・<code>delete_all</code>{' '}
            は、EXPLAIN で索引が使われることを確かめておきます（<ChapterLink n={37} section="explain-rails" />
            ）。
          </p>
        </>
      ),
    },
    {
      id: 'pool',
      title: '接続プール',
      body: (
        <>
          <p>
            ActiveRecord の<Term en="connection pool">接続プール</Term>が貸し出せる本数は、データベースへの接続設定を書く <code>config/database.yml</code> で決めます。Rails 8.1 の新規アプリケーションには次の行があります。
          </p>
          <Code
            lang="yaml"
            title="config/database.yml（rails new -d mysql で生成）"
            code={`
default: &default
  adapter: mysql2
  encoding: utf8mb4
  max_connections: <%= ENV.fetch("RAILS_MAX_THREADS") { 5 } %>
`}
          />
          <p>
            <code>max_connections</code> は1つのプールの接続上限です。空きが無ければ <code>checkout_timeout</code>（既定 5 秒）まで待ち、得られなければ{' '}
            <code>ActiveRecord::ConnectionTimeoutError</code> になります。使われていない接続は <code>idle_timeout</code>（既定 300 秒）で閉じられます
            <Ref n={7} />。デモでは <code>max_connections=2&amp;checkout_timeout=1</code> を DATABASE_URL に付け、3つのスレッドから同時に接続を借りて 2 秒の SELECT を実行しました。
          </p>
          <Code
            lang="text"
            code={`
 0.00s T1  接続を取得
 0.05s T2  接続を取得
pool.stat => {size: 2, connections: 2, busy: 2, dead: 0, idle: 0, waiting: 1, checkout_timeout: 1.0}
 1.10s T3  ActiveRecord::ConnectionTimeoutError: could not obtain a connection from the pool within
           1.000 seconds (waited 1.000 seconds); all pooled connections were in use
 2.02s T1  接続を返す
 2.06s T2  接続を返す
`}
          />
          <p>
            <code>pool.stat</code> では、開いた2本が使用中（<code>busy: 2</code>）で空きは 0、待っているスレッドが1つ（<code>waiting: 1</code>）です。
            待っていた T3 は開始から 1.10 秒で例外になりましたが、最初の返却は 2.02 秒でした。T3 は接続を借りられず、SELECT を MySQL に送れませんでした。
          </p>
          <Figure n="25-4" title="スレッドと接続プール" caption="上の実行結果を図にしたもの。">
            <PoolFigure />
          </Figure>
          <p>特定の処理の間だけ接続を使う場合は <code>with_connection</code> のブロックで範囲を決められます。複数のメソッドで同じ接続を保ちたい場合は <code>lease_connection</code> を使います。次のソースでは <code>checkout</code> で借り、<code>release_connection</code> で返す位置に注目します。</p>
          <Code
            lang="ruby"
            title="activerecord/lib/active_record/connection_adapters/abstract/connection_pool.rb（357〜362行目、452〜471行目）"
            href={`${GH}/activerecord/lib/active_record/connection_adapters/abstract/connection_pool.rb#L452-L471`}
            code={`
      def lease_connection
        lease = connection_lease
        lease.connection ||= checkout
        lease.sticky = true
        lease.connection
      end

      def with_connection(prevent_permanent_checkout: false)
        lease = connection_lease
        sticky_was = lease.sticky
        lease.sticky = false if prevent_permanent_checkout

        if lease.connection
          begin
            yield lease.connection
          ensure
            lease.sticky = sticky_was if prevent_permanent_checkout
          end
        else
          begin
            yield lease.connection = checkout
          ensure
            lease.sticky = sticky_was if prevent_permanent_checkout
            release_connection(lease) unless lease.sticky
          end
        end
      end
`}
          />
          <p>
            <code>lease.connection</code> には、実行中のスレッドやファイバーが借りた接続が入ります。<code>with_connection</code> の <code>if lease.connection</code> は、すでに借りている接続をそのまま渡す経路です。
            空なら <code>else</code> で新たに借り、通常はブロックを抜けるときに <code>release_connection</code> で返します。<code>ensure</code> にあるので、例外でも返却されます。
          </p>
          <p>
            <code>lease_connection</code> は <code>sticky</code> を真にして、ブロックをまたいで接続を保持します。通常のリクエストでトランザクションを終えていれば、借りたままの接続は<ChapterLink n={8} />の Executor が終了処理で返します。
            Rails 7.2 以降は <code>ActiveRecord::Base.connection</code> の代わりに、この2つのどちらかを使います。<Ref n={7} />
          </p>
          <p>
            次の図は、接続を持っている区間を借り方ごとに示しています。上から未借用時の <code>with_connection</code>、<code>lease_connection</code>、借用済みの{' '}
            <code>with_connection</code> で、3段目はブロックを抜けた後も続きます。
          </p>
          <Figure
            title="借り方ごとの接続を持つ区間"
            caption="上の引用と本文をもとにした模式図。緑の帯は接続を持っている区間、帯の上の線は with_connection のブロックの範囲を表す。prevent_permanent_checkout を指定したときの sticky の扱いは省略した。"
          >
            <LeaseFigure />
          </Figure>
          <p>
            プールの上限を決めるには、同じプロセスで同時に何本の接続が必要になるかを考えます。たとえば Puma の3スレッドが同じ DB を同時に使うなら、上限2本では上の T3 のように待つスレッドが出ます。
            ワーカーを増やすとワーカーごとにプールができます。各プールの上限と、MySQL サーバー全体が受け付ける上限（デモでは 151）を合わせて見積もる例は<ChapterLink n={23} section="sizing" />にあります。
          </p>
          <Callout kind="v72">
            <p>
              Rails 7.2.4 が生成する database.yml では、同じ設定を <code>pool:</code> と書きます。8.1 では <code>pool</code> が <code>max_connections</code> に改名され、
              <code>min_connections</code>・<code>keepalive</code>・<code>max_age</code> が追加されました
              <Ref n={8} />。8.1 でも <code>pool:</code> は読まれます（<code>hash_config.rb</code> の <code>max_connections</code> が <code>:pool</code> を代わりに読む）。
              <code>with_connection</code> と <code>lease_connection</code> は 7.2 にもあります。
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
          <li>アプリケーションは MySQL に接続してから SQL を送ります。MySQL は接続ごとに専用スレッドで処理し、接続の作成は SQL より時間がかかるので、Rails は接続を使い回します。</li>
          <li>トランザクションは接続ごとの TransactionManager がスタックで管理し、BEGIN や SAVEPOINT は最初の SQL を送るときまで遅らせます。requires_new なしの内側の transaction は外側に参加するだけで、内側の ActiveRecord::Rollback では何も取り消されません。</li>
          <li>分離レベルを指定すると BEGIN の前に SET TRANSACTION ISOLATION LEVEL を送りますが、入れ子や参加のときには指定できません。</li>
          <li>楽観的ロックは lock_version を WHERE に入れて衝突を StaleObjectError で検出し、悲観的ロックは FOR UPDATE で他のトランザクションを待たせます。with_lock は FOR UPDATE で読み直してからブロックを実行します。</li>
          <li>ロックは走査した索引のレコードに掛かるので、索引が無いと無関係な行の更新まで待たされます。接続プールに空きが無いスレッドは、SQL を送る前に checkout_timeout まで待ちます。各プロセスが同時に使う接続数と MySQL 側の上限を合わせて見積もります。</li>
          <li>BEGIN・COMMIT・ROLLBACK の動作、更新の消失、行のロックの待ち、分離レベルの違い、ロック待ちのタイムアウトとデッドロックは<ChapterLink n={38} />、列や索引の変更とデプロイの順序は<ChapterLink n={27} />で扱いました。</li>
        </ul>
      ),
    },
  ],
  sources: [
    { title: 'activerecord/lib/active_record/connection_adapters/abstract/database_statements.rb', publisher: 'rails/rails（GitHub）', url: `${GH}/activerecord/lib/active_record/connection_adapters/abstract/database_statements.rb`, accessed: '2026-11-11', version: 'Rails 8.1.4.1', note: 'transaction の requires_new と参加、ActiveRecord::Rollback を捕捉して呼び出し元に伝えない処理、分離レベルの指定の条件。' },
    { title: 'activerecord/lib/active_record/connection_adapters/abstract/transaction.rb', publisher: 'rails/rails（GitHub）', url: `${GH}/activerecord/lib/active_record/connection_adapters/abstract/transaction.rb`, accessed: '2026-11-11', version: 'Rails 8.1.4.1', note: 'TransactionManager の begin_transaction、RealTransaction と SavepointTransaction の materialize!、遅延した BEGIN。' },
    { title: 'activerecord/lib/active_record/locking/optimistic.rb', publisher: 'rails/rails（GitHub）', url: `${GH}/activerecord/lib/active_record/locking/optimistic.rb`, accessed: '2026-11-11', version: 'Rails 8.1.4.1', note: 'lock_version を WHERE に入れて1増やし、変更行数が1でなければ StaleObjectError にする _update_row。' },
    { title: 'Locking Reads', publisher: 'MySQL 8.4 Reference Manual', url: 'https://dev.mysql.com/doc/refman/8.4/en/innodb-locking-reads.html', accessed: '2026-11-11', version: 'MySQL 8.4', note: 'FOR UPDATE・FOR SHARE の動作、NOWAIT と SKIP LOCKED、ロックが COMMIT かロールバックで解放されること。' },
    { title: 'activerecord/lib/active_record/locking/pessimistic.rb', publisher: 'rails/rails（GitHub）', url: `${GH}/activerecord/lib/active_record/locking/pessimistic.rb`, accessed: '2026-11-11', version: 'Rails 8.1.4.1', note: 'lock! と with_lock の実装。' },
    { title: 'Locks Set by Different SQL Statements in InnoDB', publisher: 'MySQL 8.4 Reference Manual', url: 'https://dev.mysql.com/doc/refman/8.4/en/innodb-locks-set.html', accessed: '2026-11-11', version: 'MySQL 8.4', note: 'ロックが走査した索引のレコードに掛かり、適した索引が無いと表のすべての行がロックされること。' },
    { title: 'activerecord/lib/active_record/connection_adapters/abstract/connection_pool.rb', publisher: 'rails/rails（GitHub）', url: `${GH}/activerecord/lib/active_record/connection_adapters/abstract/connection_pool.rb`, accessed: '2026-11-11', version: 'Rails 8.1.4.1', note: 'max_connections・checkout_timeout・idle_timeout などの設定、lease_connection と with_connection、checkout。既定値は database_configurations/hash_config.rb。' },
    { title: 'activerecord/CHANGELOG.md', publisher: 'rails/rails（GitHub）', url: `${GH}/activerecord/CHANGELOG.md`, accessed: '2026-11-11', version: 'Rails 8.1.4.1', note: '8.1 で keepalive・max_age・min_connections が追加され、pool が max_connections に改名されたこと。' },
    { title: 'Connection Interfaces（Client Connection Thread Management）', publisher: 'MySQL 8.4 Reference Manual', url: 'https://dev.mysql.com/doc/refman/8.4/en/connection-interfaces.html', accessed: '2026-11-16', version: 'MySQL 8.4', note: '接続ごとに専用のスレッドを割り当て、そのスレッドが認証と要求の処理を行うこと。実行例は MySQL 8.4.13 で実測。' },
  ],
}

export default withExplanations(ch15, explanation15)
