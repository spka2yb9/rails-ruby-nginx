import type { Chapter } from '../content/types'
import { withExplanations } from '../explanations/shared'
import { explanation27 } from '../explanations/operations'
import { Callout, ChapterLink, Code, Figure, Ref, Term } from '../components/content'
import { Arrow, Box, Svg, T } from '../components/diagram'

/* ---------- 図 46-1 テーブルの構造 ---------- */
function TableFigure() {
  const cell = (x: number, y: number, w: number, h: number, text: string | string[], fill: 'box' | 'box4' | 'box5' | 'bg', mono?: boolean) => (
    <Box x={x} y={y} w={w} h={h} lines={text} fs={11} fill={fill} rx={0} mono={mono} subTone="muted" />
  )
  return (
    <Svg
      id="46-1"
      w={780}
      h={318}
      label="authors テーブルは id・name・email の列を持ち、id は主キー、name と email は NOT NULL、email には一意の索引 index_authors_on_email がある。1行が1人の著者を表す。articles テーブルの author_id には外部キー制約があり、authors テーブルに有る id だけを入れられる"
    >
      <T x={20} y={20} bold>
        authors テーブル
      </T>
      {cell(20, 34, 70, 44, ['id', 'bigint'], 'box')}
      {cell(90, 34, 120, 44, ['name', 'varchar(255)'], 'box')}
      {cell(210, 34, 180, 44, ['email', 'varchar(255)'], 'box')}
      {cell(20, 78, 70, 24, '主キー', 'box5')}
      {cell(90, 78, 120, 24, 'NOT NULL', 'box5')}
      {cell(210, 78, 180, 24, 'NOT NULL・UNIQUE', 'box5')}
      {cell(20, 102, 70, 26, '1', 'box4')}
      {cell(90, 102, 120, 26, '佐藤', 'box4')}
      {cell(210, 102, 180, 26, 'sato@example.com', 'box4', true)}
      {cell(20, 128, 70, 26, '2', 'box4')}
      {cell(90, 128, 120, 26, '鈴木', 'box4')}
      {cell(210, 128, 180, 26, 'suzuki@example.com', 'box4', true)}
      <T x={20} y={174} fs={11.5}>
        列：名前と型（入れられる値の種類）を持つ
      </T>
      <T x={20} y={194} fs={11.5}>
        行：1件のデータ。Author のオブジェクト1つに当たる
      </T>
      <Box x={110} y={212} w={280} h={46} lines={['索引 index_authors_on_email', 'email の値から行をすぐに探す']} fs={11} fill="bg" subTone="muted" />
      <Arrow x1={370} y1={212} x2={370} y2={156} />

      <T x={440} y={20} bold>
        articles テーブル
      </T>
      {cell(440, 34, 60, 44, ['id', 'bigint'], 'box')}
      {cell(500, 34, 150, 44, ['title', 'varchar(255)'], 'box')}
      {cell(650, 34, 110, 44, ['author_id', 'bigint'], 'box')}
      {cell(440, 78, 60, 24, '主キー', 'box5')}
      {cell(500, 78, 150, 24, '（制約なし）', 'bg')}
      {cell(650, 78, 110, 24, '外部キー', 'box5')}
      {cell(440, 102, 60, 26, '1', 'box4')}
      {cell(500, 102, 150, 26, 'Rails の起動', 'box4')}
      {cell(650, 102, 110, 26, '1', 'box4')}
      {cell(440, 128, 60, 26, '2', 'box4')}
      {cell(500, 128, 150, 26, 'ルーティング', 'box4')}
      {cell(650, 128, 110, 26, '2', 'box4')}
      <Arrow d="M705,156 L705,282 L8,282 L8,141 L18,141" dashed />
      <T x={420} y={300} fs={11} tone="muted">
        外部キー制約：author_id には authors に有る id だけを入れられる
      </T>
    </Svg>
  )
}

/* ---------- 図 46-2 db:migrate で変わるもの ---------- */
function MigrateFlowFigure() {
  return (
    <Svg
      id="46-2"
      w={780}
      h={262}
      label="bin/rails db:migrate は、db/migrate のマイグレーションのファイルのうち未適用のものを実行する。1. MySQL に ALTER TABLE を送って articles に display_title 列を追加し、2. schema_migrations テーブルに番号を記録し、3. DB の今の構造を db/schema.rb に書き出す。db:rollback は逆の操作を実行し、記録を消して schema.rb を書き直す"
    >
      <Box x={20} y={74} w={200} h={64} lines={['db/migrate/2026…_add_', 'display_title_to_articles.rb', 'add_column …']} fs={11} fill="box" mono subTone="muted" />
      <Arrow x1={220} y1={106} x2={268} y2={106} />
      <Box x={270} y={84} w={170} h={44} lines="bin/rails db:migrate" fs={12} mono bold fill="box5" />
      <Arrow x1={440} y1={100} x2={508} y2={44} />
      <Arrow x1={440} y1={106} x2={508} y2={114} />
      <Arrow x1={440} y1={112} x2={508} y2={184} />
      <T x={466} y={60} fs={11} tone="muted">
        1
      </T>
      <T x={466} y={100} fs={11} tone="muted">
        2
      </T>
      <T x={466} y={164} fs={11} tone="muted">
        3
      </T>
      <Box x={510} y={16} w={250} h={56} lines={['MySQL の articles テーブル', 'ALTER TABLE … ADD display_title']} fs={11.5} fill="box4" subTone="muted" />
      <Box x={510} y={86} w={250} h={56} lines={['schema_migrations テーブル', '番号 20261116070437 を記録']} fs={11.5} fill="box4" subTone="muted" />
      <Box x={510} y={156} w={250} h={56} lines={['db/schema.rb', 't.string "display_title" の行が増える']} fs={11.5} fill="box" subTone="muted" />
      <T x={20} y={236} fs={11} tone="muted">
        db:rollback は逆の操作（remove_column）を実行し、記録を消して schema.rb を書き直す
      </T>
    </Svg>
  )
}

/* ---------- 図 46-3 動いているアプリケーションとテーブルの変更 ---------- */
function LiveChangeFigure() {
  const x0 = 150
  const sec = 28 // 1秒あたりの幅
  const bar = (x1: number, x2: number, y: number, text: string, fill: 'box' | 'box4' | 'box5' | 'bg', opts: { dashed?: boolean; danger?: boolean } = {}) => (
    <g>
      <rect x={x1} y={y} width={x2 - x1} height={26} rx={4} fill={`var(--fig-${fill})`} stroke="var(--fig-line)" strokeDasharray={opts.dashed ? '5 4' : undefined} />
      <T x={x1 + 8} y={y + 13} fs={11} tone={opts.danger ? 'danger' : undefined}>
        {text}
      </T>
    </g>
  )
  return (
    <Svg
      id="46-3"
      w={780}
      h={350}
      label="上は列名を変えた場合。古いプロセスは改名の前は title で読み書きできたが、改名の後は title が無いので例外になった。改名の後に起動した新しいプロセスは display_title で読み書きできた。下は約79万行の articles で列の型を変えた場合。ALTER TABLE はテーブルを写すのに約21秒かかり、その途中の SELECT は0.57秒で返ったが、UPDATE は ALTER TABLE が終わるまで約18秒待った"
    >
      <T x={20} y={20} bold>
        列名を変えたとき（rename_column）
      </T>
      <T x={20} y={51} fs={11.5}>
        古いプロセス
      </T>
      {bar(x0, 440, 38, 'title で読み書きできる', 'box')}
      {bar(440, 760, 38, 'title が無いので例外になる', 'bg', { danger: true })}
      <T x={20} y={91} fs={11.5}>
        マイグレーション
      </T>
      <Box x={384} y={78} w={112} h={26} lines="rename_column" fs={11} mono fill="box5" />
      <T x={20} y={131} fs={11.5}>
        新しいプロセス
      </T>
      {bar(500, 760, 118, 'display_title で読み書きできる', 'box')}
      <line x1={440} y1={32} x2={440} y2={76} stroke="var(--fig-accent)" strokeDasharray="4 3" />
      <line x1={440} y1={106} x2={440} y2={150} stroke="var(--fig-accent)" strokeDasharray="4 3" />

      <T x={20} y={184} bold>
        列の型を変えたとき（change_column、約79万行）
      </T>
      <T x={20} y={215} fs={11.5}>
        ALTER TABLE
      </T>
      {bar(x0, x0 + 20.9 * sec, 202, 'テーブルを写す（約 21 秒）', 'box5')}
      <T x={20} y={255} fs={11.5}>
        SELECT
      </T>
      {bar(x0 + 2.5 * sec, x0 + 3.1 * sec, 242, '', 'box4')}
      <T x={x0 + 3.1 * sec + 8} y={255} fs={11}>
        0.57 秒で返る
      </T>
      <T x={20} y={295} fs={11.5}>
        UPDATE
      </T>
      {bar(x0 + 3.1 * sec, x0 + 20.7 * sec, 282, 'メタデータロックを待つ（約 18 秒）', 'bg', { dashed: true })}
      {bar(x0 + 20.7 * sec, x0 + 21.2 * sec, 282, '', 'box4')}
      <T x={20} y={334} fs={11} tone="muted">
        デモのコピー（MySQL 8.4）での実測をもとにした模式図。時間の軸は下の段だけが実際の秒数に比例する
      </T>
    </Svg>
  )
}

/* ---------- ROLLBACK で戻るデータの変更と、途中で失敗したマイグレーション（reversible の節） ---------- */
function DdlRollbackFigure() {
  const step = (x: number, y: number, code: string, note: string, opts: { fill?: 'box' | 'bg'; danger?: boolean } = {}) => (
    <g>
      <Box x={x} y={y} w={340} h={44} fill={opts.fill ?? 'box'} />
      <T x={x + 170} y={y + 14} anchor="middle" mono fs={12.5}>
        {code}
      </T>
      <T x={x + 170} y={y + 31} anchor="middle" fs={12} tone={opts.danger ? 'danger' : 'muted'}>
        {note}
      </T>
    </g>
  )
  return (
    <Svg
      id="ch27-ddl-rollback"
      w={780}
      h={306}
      label="左は transaction の中のデータの変更。注文の行の INSERT と在庫の行の UPDATE の後に ROLLBACK すると、両方が取り消される。右は MySQL でのマイグレーション。add_column の ALTER TABLE は実行した時点で確定し、次の execute が失敗して例外になる。その後、lab_articles には display_title が残り column_exists? は true になるが、schema_migrations には番号が記録されず status は down になる。同じファイルを実行し直すと、1行目が列がすでに存在するという理由で失敗する"
    >
      <T x={20} y={20} bold>
        データの変更（transaction の中）
      </T>
      {step(20, 38, 'INSERT', '注文の行を追加する')}
      <Arrow x1={190} y1={82} x2={190} y2={100} />
      {step(20, 102, 'UPDATE', '在庫の行を変える')}
      <Arrow x1={190} y1={146} x2={190} y2={164} />
      {step(20, 166, 'ROLLBACK', 'COMMIT せずに取り消す')}
      <Arrow x1={190} y1={210} x2={190} y2={228} />
      <Box x={20} y={230} w={340} h={44} lines={['INSERT と UPDATE の両方が取り消される', 'テーブルの行は実行前のまま']} fs={12.5} fill="box5" subTone="muted" />

      <T x={420} y={20} bold>
        構造の変更（マイグレーション・MySQL）
      </T>
      {step(420, 38, 'add_column', 'ALTER TABLE を実行した時点で確定する')}
      <Arrow x1={590} y1={82} x2={590} y2={100} />
      {step(420, 102, 'execute "INVALID SQL FOR LAB"', '失敗して例外になる', { fill: 'bg', danger: true })}
      <Arrow x1={560} y1={146} x2={510} y2={168} />
      <Arrow x1={620} y1={146} x2={670} y2={168} />
      <Box x={420} y={170} w={165} h={60} lines={['lab_articles', 'display_title が残る', 'column_exists? は true']} fs={12.5} fill="box4" subTone="muted" />
      <Box x={595} y={170} w={165} h={60} lines={['schema_migrations', '番号が記録されない', 'status は down']} fs={12.5} fill="box4" subTone="muted" />
      <Arrow x1={502} y1={230} x2={502} y2={248} />
      <Arrow x1={678} y1={230} x2={678} y2={248} />
      <Box x={420} y={250} w={340} h={44} lines={['同じファイルを実行し直すと', '1行目が「列がすでに存在する」で失敗する']} fs={12.5} fill="bg" subTone="danger" />
    </Svg>
  )
}

/* ---------- 更新の分け方とロックを持つ期間（backfill の節） ---------- */
function BackfillLockFigure() {
  const x0 = 190
  const step = 80 // まとまりの開始の間隔
  const len = 42 // 1回の UPDATE の長さ
  const commit = 580
  const batches = [0, 1, 2, 3, 4]
  const lockBar = (x1: number, x2: number, y: number, h: number) => (
    <rect x={x1} y={y} width={x2 - x1} height={h} rx={2} fill="var(--fig-box5)" stroke="var(--fig-line)" />
  )
  return (
    <Svg
      id="ch27-backfill-locks"
      w={780}
      h={284}
      label="100万行を更新するときにロックを持つ期間の模式図。1回の UPDATE では、100万行のロックを更新が終わるまで持ち続ける。in_batches で500件ずつ更新すると、UPDATE が終わるたびにその500件のロックが外れる。in_batches 全体を transaction で囲むと、更新した行のロックを COMMIT まで持ち続ける"
    >
      <T x={20} y={36} fs={12.5}>
        UPDATE を1回
      </T>
      <T x={20} y={54} fs={11.5} tone="muted">
        100万行
      </T>
      {lockBar(x0, 520, 31, 26)}
      <T x={x0 + 10} y={44} fs={11.5}>
        100万行のロックを持ったまま更新する
      </T>
      <T x={530} y={44} fs={11.5} tone="muted">
        終わるとすべて外れる
      </T>

      <T x={20} y={104} fs={12.5} mono>
        in_batches
      </T>
      <T x={20} y={122} fs={11.5} tone="muted">
        500件ずつ
      </T>
      {batches.map(k => (
        <g key={k}>{lockBar(x0 + k * step, x0 + k * step + len, 84 + k * 12, 9)}</g>
      ))}
      <T x={600} y={104} fs={11.5} tone="muted">
        UPDATE が終わるたびに
      </T>
      <T x={600} y={122} fs={11.5} tone="muted">
        その500件のロックが外れる
      </T>

      <T x={20} y={186} fs={12.5}>
        in_batches 全体を
      </T>
      <T x={20} y={204} fs={12.5}>
        transaction で囲む
      </T>
      {batches.map(k => (
        <g key={k}>{lockBar(x0 + k * step, commit, 170 + k * 12, 9)}</g>
      ))}
      <line x1={commit} y1={162} x2={commit} y2={236} stroke="var(--fig-accent)" strokeWidth={1.5} />
      <T x={commit} y={152} anchor="middle" mono fs={11.5} tone="acc">
        COMMIT
      </T>
      <T x={600} y={186} fs={11.5} tone="muted">
        更新した行のロックを
      </T>
      <T x={600} y={204} fs={11.5} tone="muted">
        COMMIT まで持ち続ける
      </T>

      <Arrow x1={x0} y1={256} x2={740} y2={256} />
      <T x={740} y={272} anchor="end" fs={11.5} tone="muted">
        時間
      </T>
    </Svg>
  )
}

function DeploymentFigure() {
  const rows = [
    ['① 新しい列を追加', '旧コードは title を使用', 'title / display_title（NULL可）'],
    ['② 両方に書くコードを配布', '全プロセスの切替完了を待つ', '旧列と新列を同じ更新で保存'],
    ['③ 過去の行を補完', '新規の更新は両方に書く', '未補完の行を更新し、両列の値のずれも照合'],
    ['④ 読み取りを新列へ', '差分確認後に切替', '戻す期間中は旧列にも書く'],
    ['⑤ 旧列の利用を終了', '旧列を無視するコードを配布', '全プロセスの切替後に旧列を削除'],
  ]
  return <Svg id="46-4" w={760} h={422} label="列名の変更を段階的に行う模式図。列の追加、両方に書くコードの配布、既存行の補完、読み取りの切替、旧列の利用終了と削除の順に進む。各段階でWebとジョブの全プロセスの切替を確認する。">
    {rows.map(([a, b, c], i) => <g key={a}>
      <Box x={20} y={12 + i * 82} w={230} h={60} lines={[a, b]} fs={12} bold subTone="muted" />
      <Arrow x1={252} y1={42 + i * 82} x2={286} y2={42 + i * 82} />
      <Box x={290} y={12 + i * 82} w={450} h={60} lines={c} fs={13} fill="box4" />
      {i < 4 && <Arrow x1={135} y1={72 + i * 82} x2={135} y2={92 + i * 82} />}
    </g>)}
  </Svg>
}

function LockFigure() {
  return <Svg id="46-5" w={720} h={274} label="メタデータロック待ちの模式図。接続Aの未完了トランザクションがテーブルの定義を保護する。接続BのALTER TABLEは定義変更用のロックを待ち、さらに接続CのSELECTも待つことがある。Aを終了するとBが進める。">
    <Box x={20} y={18} w={200} h={64} lines={['接続A：トランザクション', 'SELECT 後も未完了']} fs={12} subTone="muted" />
    <Box x={260} y={18} w={200} h={64} lines={['接続B：ALTER TABLE', '定義変更用のロック待ち']} fs={12} fill="box5" subTone="muted" />
    <Box x={500} y={18} w={200} h={64} lines={['接続C：後続の SELECT', '待たされることがある']} fs={12} subTone="muted" />
    <Arrow x1={220} y1={50} x2={258} y2={50} dashed />
    <Arrow x1={460} y1={50} x2={498} y2={50} dashed />
    <T x={30} y={122}>待ち時間の確認：SHOW FULL PROCESSLIST</T>
    <T x={30} y={154} mono fs={12}>Waiting for table metadata lock</T>
    <Box x={20} y={186} w={680} h={68} lines={['LOCK=NONE でも、定義を切り替えるロックは必要', '長いトランザクションと待ち時間を確認してから変更する']} fs={13} fill="bg" subTone="muted" />
  </Svg>
}

function RecoveryFigure() {
  return <Svg id="46-6" w={720} h={260} label="マイグレーションの途中失敗の模式図。列の追加は成功し、続くSQLは失敗した。MySQLでは列が残る場合がある。適用済み一覧だけでなく実際のテーブルを確認し、継続・修正・復元の手順を選ぶ。">
    <Box x={20} y={20} w={190} h={62} lines={['1. 列の追加', '成功して残る']} fs={13} fill="box4" subTone="muted" />
    <Arrow x1={212} y1={51} x2={258} y2={51} />
    <Box x={260} y={20} w={190} h={62} lines={['2. 次の SQL', '失敗']} fs={13} fill="bg" subTone="danger" />
    <Arrow x1={452} y1={51} x2={498} y2={51} />
    <Box x={500} y={20} w={200} h={62} lines={['3. 状態を調査', 'テーブルと適用履歴を照合']} fs={12} subTone="muted" />
    <Box x={20} y={122} w={680} h={110} lines={['アプリを戻す：旧コードが現在の DB で動くか', 'DB 定義を戻す：逆の変更を実行できるか', 'データを戻す：バックアップなどから復元できるか']} fs={13} fill="bg" />
  </Svg>
}

const ch27: Chapter = {
  number: 27,
  part: 5,
  title: '安全なDBマイグレーション',
  summary:
    '毎日更新されている記事のタイトル列を、そのまま改名すると、古いコードは記事を読めなくなります。列を追加し、値とコードを順に移してから旧列を外す手順を、MySQL での結果と照らし合わせます。',
  goals: [
    'マイグレーションの適用履歴と、実際に DB にある列・索引・制約を確かめられる',
    '旧コードが動いている間も記事を読み書きできるように、変更とデータの補完を分けられる',
    '変更中のロックや途中で失敗した操作を調べ、コードを戻す場合とデータを復元する場合を区別できる',
  ],
  prerequisites: [11, 14, 15, 23],
  sections: [
    {
      id: 'table-structure',
      title: 'テーブルの列・型・索引・制約',
      body: (
        <>
          <p>
            Rails のアプリケーションは記事や著者を MySQL などのデータベース（DB）のテーブルに保存します（テーブル・行・列は <ChapterLink n={35} section="database" />
            ）。デモでは著者を authors、記事を articles に保存し、ActiveRecord
            のモデルのクラスが1つのテーブル、Author のオブジェクト1つが1行に対応します（<ChapterLink n={11} />）。
          </p>
          <p>
            テーブルの作りは MySQL の <code>SHOW CREATE TABLE</code> で確かめられます<Ref n={12} />。この章の実験はデモをコピーした別の DB（demo_ch27）で行い、その authors テーブルを表示しました。
          </p>
          <Code
            lang="sql"
            title="SHOW CREATE TABLE authors の出力（MySQL 8.4。枠の行を省略）"
            code={`
CREATE TABLE \`authors\` (
  \`id\` bigint NOT NULL AUTO_INCREMENT,
  \`name\` varchar(255) NOT NULL,
  \`email\` varchar(255) NOT NULL,
  \`created_at\` datetime(6) NOT NULL,
  \`updated_at\` datetime(6) NOT NULL,
  PRIMARY KEY (\`id\`),
  UNIQUE KEY \`index_authors_on_email\` (\`email\`)
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
`}
          />
          <p>
            たとえば <code>name</code> の行の <code>varchar(255)</code> は、名前が255文字までの文字列であることを表します。このように、列に入れられる値の種類を<Term en="data type">型</Term>と呼びます。<code>bigint</code> は整数、<code>datetime(6)</code> は秒を小数点以下6桁まで持てる日時です。<Ref n={13} />
          </p>
          <p>
            <code>NOT NULL</code> は、その列に値が必要という決まりです。末尾の <code>PRIMARY KEY</code> は <code>id</code> で行を一意に識別する指定です。<code>UNIQUE KEY</code> は、同じメールアドレスを持つ行が2件できないようにします。
          </p>
          <p>
            メールアドレスで著者を探すとき、MySQL は値から行を探せる<Term>索引</Term>（インデックス）を使えます。索引がなければ行を順に調べます。どの索引を使うかは <code>EXPLAIN</code> で確認できます（<ChapterLink n={37} section="what-is-index" />）。<Ref n={10} />
          </p>
          <p>
            NOT NULL や UNIQUE のように、列に入れてよい値を DB が確かめる決まりを<Term en="constraint">制約</Term>と呼びます。articles の author_id には<Term en="foreign key">外部キー</Term>
            制約があり、authors に有る id だけを入れられます<Ref n={11} />。制約に反する行を保存しようとすると MySQL がエラーを返し、ActiveRecord は例外に変えます。
          </p>
          <Code
            lang="ruby"
            title="script/ch27_constraints.rb（bin/rails runner で実行）"
            code={`
def try(label)
  yield
  puts "#{label}: 保存できた"
rescue => e
  puts "#{label}: #{e.class}"
  puts "  #{e.message.lines.first.strip}"
end

try("name なし") { Author.create!(name: nil, email: "x@example.com") }
try("同じ email") { Author.create!(name: "高橋", email: "sato@example.com") }
try("存在しない著者") { Article.create!(title: "x", author_id: 999) }
`}
          />
          <Code
            lang="text"
            title="実行結果（Rails 8.1.4.1・MySQL 8.4）"
            code={`
name なし: ActiveRecord::NotNullViolation
  Mysql2::Error: Column 'name' cannot be null
同じ email: ActiveRecord::RecordNotUnique
  Mysql2::Error: Duplicate entry 'sato@example.com' for key 'authors.index_authors_on_email'
存在しない著者: ActiveRecord::InvalidForeignKey
  Mysql2::Error: Cannot add or update a child row: a foreign key constraint fails (\`demo_ch27\`.\`articles\`, CONSTRAINT \`fk_rails_e74ce85cbc\` FOREIGN KEY (\`author_id\`) REFERENCES \`authors\` (\`id\`))
`}
          />
          <p>
            3つとも MySQL が保存を断り、行は増えませんでした。コードに誤りがあっても、制約があれば矛盾したデータは DB に入りません。列・型・索引・制約をまとめてテーブルの構造と呼びます（図
            46-1）。マイグレーションはこの構造を変えるコードです。
          </p>
          <Figure n="46-1" title="テーブルの構造" caption="デモのコピーの authors と articles テーブル（列の一部）。">
            <TableFigure />
          </Figure>
        </>
      ),
    },
    {
      id: 'relational-design',
      title: "一つの事実をどのテーブルで持つか",
      body: (
        <>
          <p>
            同じ著者が10本の記事を書いたとき、どの記事にも著者名を保存すると改名で10行を書き換え、1行でも漏れると表示が食い違います。著者名を <code>authors</code> に持たせ、記事には <code>articles.author_id</code> を入れれば直すのは1か所です。記事とタグの組は別の <code>taggings</code> テーブルに置けます。
          </p>
          <p>
            重複や更新漏れを減らすため役割ごとにテーブルを分けることを<Term>正規化</Term>と呼びます。毎回数えると遅いリアクション数を記事に保存する場合は、どの記録を元に数え、どの操作で集計値を更新するかを決めます（<ChapterLink n={13} section="counter-inverse">カウンターキャッシュ</ChapterLink>）。
          </p>
          <p>
            <code>t.references :author, null: false, foreign_key: true</code> は必須の <code>author_id</code> を追加し、存在する著者だけを許します。<code>taggings</code> には記事とタグの ID を置き、同じ記事に同じタグを2回付けないなら2列の組に複合一意索引（2列の組み合わせで一意にする索引）を作ります。著者の削除後も記事を残すかなどに合わせ、空欄や削除の規則を決めます（<ChapterLink n={13} section="association-lifecycle">関連と削除</ChapterLink>）。<Ref n={1} />
          </p>
          <p>
            アプリの検証は入力を直すメッセージを返せます。DB の <code>NOT NULL</code>、一意索引、外部キー、<code>CHECK</code> は一括更新などモデルを経由しない経路にも効きます。注文数の下限は <code>add_check_constraint :order_items, "quantity &gt; 0", name: "positive_order_item_quantity"</code> で表せます。制約を追加する前に既存行が満たすか検査します。<Ref n={1} /><Ref n={14} />
          </p>
        </>
      ),
    },
    {
      id: 'model-data-design',
      title: "状態・タイプ・日時・金額の列を選ぶ",
      body: (
        <>
          <p>
            記事が下書き、公開済み、アーカイブ済みの状態を取る例です。整数列を <code>enum :status, &#123; draft: 0, published: 1, archived: 2 &#125;, default: :draft, validate: true</code> と指定すると、DB の <code>1</code> を Ruby では <code>published</code> として扱えます。配列で候補を指定すると、途中に足したとき既存の番号の意味が変わるため、番号を明示して元の番号を保ちます。
          </p>
          <p>
            <code>validate: true</code> は候補にない値を検証エラーにします。「下書きは編集者が公開できる」のような状態遷移の規則は、アプリの操作や制約として定めます。<Ref n={15} />
          </p>
          <p>
            通常版と特集版で多くの列を共有し Ruby の処理を分けたい場合は、<Term>STI（単一テーブル継承）</Term>が使えます。親子クラスが同じテーブルを使い、Active Record は行の <code>type</code> でどのクラスを作るか決めます。種類ごとに列や制約が大きく違うなら、空欄が増えるためテーブル分割も検討します。STI とポリモーフィック関連は保存済みのクラス名を持つため、クラス改名時に既存データも確認します。<Ref n={16} />
          </p>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">値</th>
                  <th scope="col">DB の表現と扱い</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">ある時点</th>
                  <td>UTC で扱う日時を保存し、表示・入力の境界で利用者のタイムゾーンへ変換する。Rails の設定を反映する時刻・日付には <code>Time.current</code> や <code>Date.current</code> を使う</td>
                </tr>
                <tr>
                  <th scope="row">日付だけ</th>
                  <td>誕生日など、時刻が意味を持たない場合は <code>date</code> を使う</td>
                </tr>
                <tr>
                  <th scope="row">金額</th>
                  <td>通貨を識別し、円やセントなど最小単位の整数で扱う。端数が必要な値は <code>decimal</code> と精度・丸め規則を決める</td>
                </tr>
                <tr>
                  <th scope="row">削除の記録</th>
                  <td>履歴や復旧が必要なら <code>deleted_at</code> や無効化の日時を持つ。検索、外部キー、一意制約、復旧後の衝突も考える</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p>
            論理削除の画面を <code>kept</code> などの明示的なスコープにすると、管理画面やデータ補正で無効化済みの行を含める判断が見えます。注文の状態も、配送と返金のように独立して進むものは別の列やレコードに分けられます。<Ref n={17} />
          </p>
        </>
      ),
    },
    {
      id: 'migrate-run',
      title: 'マイグレーションを書いて適用する',
      body: (
        <>
          <p>
            テーブルの構造を変えるには ALTER TABLE などの SQL を送ります。Rails ではこの変更を<Term en="migration">マイグレーション</Term>という Ruby のクラスに書き、
            <code>bin/rails db:migrate</code> で実行します。ファイルはジェネレーターで作れます。デモのコピーで articles に文字列の display_title を追加するマイグレーションを作りました<Ref n={1} />。
          </p>
          <Code
            lang="text"
            title="マイグレーションのファイルを作る"
            code={`
$ bin/rails generate migration AddDisplayTitleToArticles display_title:string
      invoke  active_record
      create    db/migrate/20261116070437_add_display_title_to_articles.rb
`}
          />
          <Code
            lang="ruby"
            title="db/migrate/20261116070437_add_display_title_to_articles.rb（作られたまま）"
            code={`
class AddDisplayTitleToArticles < ActiveRecord::Migration[8.1]
  def change
    add_column :articles, :display_title, :string
  end
end
`}
          />
          <p>
            ファイル名先頭の 20261116070437 は作成日時（UTC の 2026年11月16日 07:04:37）で、これがマイグレーション番号（バージョン）になります。<code>add_column</code>{' '}
            はテーブル名・列名・型を渡して列を追加し、<code>:string</code> は MySQL では varchar(255) です。<code>Migration[8.1]</code> の 8.1 は Rails 8.1
            の動作で実行する指定で、MySQL のバージョンとは関係ありません。
          </p>
          <p>
            ファイルを作った段階では、変更はまだ DB に適用されていません。<code>bin/rails db:migrate:status</code> の <code>down</code> は未適用、<code>up</code> は適用済みです。
          </p>
          <Code
            lang="text"
            title="適用の前後の状態と db:migrate の出力（一部を省略）"
            code={`
$ bin/rails db:migrate:status
database: demo_ch27

 Status   Migration ID    Migration Name
--------------------------------------------------
   up     20261111035924  Create articles
（中略）
  down    20261116070437  Add display title to articles

$ bin/rails db:migrate
== 20261116070437 AddDisplayTitleToArticles: migrating ========================
-- add_column(:articles, :display_title, :string)
   -> 0.0465s
== 20261116070437 AddDisplayTitleToArticles: migrated (0.0465s) ===============

$ bin/rails db:migrate:status
（中略）
   up     20261116070437  Add display title to articles
`}
          />
          <p>
            db:migrate は未適用のマイグレーションを番号順に実行し、呼んだメソッドとかかった時間を表示します。Rails が MySQL に送った SQL は log/development.log に残ります。
          </p>
          <Code
            lang="text"
            title="log/development.log（該当する2行。色の指定と行末のコメントを除いた）"
            code={`
   (45.4ms)  ALTER TABLE \`articles\` ADD \`display_title\` varchar(255)
  ActiveRecord::SchemaMigration Create (8.6ms)  INSERT INTO \`schema_migrations\` (\`version\`) VALUES ('20261116070437')
`}
          />
          <p>
            1行目が列を追加する SQL、2行目が適用した番号を schema_migrations に記録する SQL で、db:migrate:status の up と down はこの記録で決まります。db:migrate
            は最後に現在の構造を db/schema.rb に Ruby の形で書き出します。前後で schema.rb を比べました。
          </p>
          <Code
            lang="text"
            title="db/schema.rb の差分（一部を省略）"
            code={`
-ActiveRecord::Schema[8.1].define(version: 2026_11_11_101414) do
+ActiveRecord::Schema[8.1].define(version: 2026_11_16_070437) do
（中略）
     t.integer "lock_version", default: 0, null: false
+    t.string "display_title"
     t.index ["author_id"], name: "index_articles_on_author_id"
`}
          />
          <p>
            version が今回の番号に変わり、articles に display_title が増えました。schema.rb はバージョン管理に含めます。新しい環境では古いマイグレーションを全部実行せず、
            <code>bin/rails db:schema:load</code> で schema.rb から構造を作ります<Ref n={1} />。
          </p>
          <p>
            適用を取り消すには <code>bin/rails db:rollback</code> を実行します。最後の change が逆向きに実行され、add_column の逆の remove_column
            で列が消え、schema_migrations の記録も消えて schema.rb も書き直されます（図 46-2）。
          </p>
          <Code
            lang="text"
            title="db:rollback の出力"
            code={`
$ bin/rails db:rollback
== 20261116070437 AddDisplayTitleToArticles: reverting ========================
-- remove_column(:articles, :display_title, :string)
   -> 0.0724s
== 20261116070437 AddDisplayTitleToArticles: reverted (0.0759s) ===============
`}
          />
          <Figure n="46-2" title="db:migrate で変わるもの" caption="デモのコピーでの実行とログをもとにした図。">
            <MigrateFlowFigure />
          </Figure>
        </>
      ),
    },
    {
      id: 'live-change',
      title: '動いているアプリケーションのテーブルを変える',
      body: (
        <>
          <p>
            開発環境では自分だけが実行し、失敗してもやり直せます。本番では、利用者の要求を処理するアプリケーションが変更中も同じテーブルを使い続けます。デプロイは通常、マイグレーションの実行とプロセスの入れ替えを含み、1つずつ入れ替えると古いコードと新しいコードが同時に動きます（
            <ChapterLink n={23} section="puma-commands" />）。
          </p>
          <p>
            これをデモのコピーで確かめました。古いコードのプロセスで記事を読み、別のプロセスで articles の title を display_title
            に改名し、その後で古いプロセスに同じ処理を続けさせました。
          </p>
          <Code
            lang="ruby"
            title="db/migrate/20261116080000_rename_title_to_display_title.rb"
            code={`
class RenameTitleToDisplayTitle < ActiveRecord::Migration[8.1]
  def change
    rename_column :articles, :title, :display_title
  end
end
`}
          />
          <Code
            lang="ruby"
            title="script/ch27_old.rb と script/ch27_new.rb"
            code={`
# ch27_old.rb　古いコード：起動したときに読んだ列の一覧（title がある）を使い続けるプロセス
require_relative "../config/environment"

puts "旧: #{Article.first.title}"
sleep 0.2 until File.exist?("tmp/ch27_migrated") # 別のプロセスがマイグレーションを終えるまで待つ
puts "旧: マイグレーションの後"
begin
  puts "旧: #{Article.first.title}"
rescue => e
  puts "旧: #{e.class}: #{e.message}"
end
begin
  Article.create!(title: "新しい記事")
rescue => e
  puts "旧: #{e.class}"
  puts "    #{e.message.lines.first.strip}"
end

# ch27_new.rb　新しいコード：マイグレーションの後に起動したプロセス
require_relative "../config/environment"

puts "新: #{Article.first.display_title}"
Article.create!(display_title: "新しい記事")
puts "新: 保存できた（#{Article.count} 件）"
`}
          />
          <Code
            lang="text"
            title="実行結果"
            code={`
$ ruby script/ch27_old.rb      # 起動したまま、別のプロセスで bin/rails db:migrate を実行する
旧: Rails の起動
旧: マイグレーションの後
旧: ActiveModel::MissingAttributeError: missing attribute 'title' for Article
旧: ActiveRecord::StatementInvalid
    Mysql2::Error: Unknown column 'title' in 'field list'

$ ruby script/ch27_new.rb      # マイグレーションの後に起動する
新: Rails の起動
新: 保存できた（4 件）
`}
          />
          <p>
            ActiveRecord のモデルは最初にテーブルを使うときに列一覧を DB から読み、その後もその一覧を使います（<ChapterLink n={11} section="schema" />
            ）。古いプロセスの一覧には title が残るため、改名後に読んだ行から title を取り出せず MissingAttributeError になり、保存では無くなった title への INSERT を MySQL
            が断りました。改名後に起動したプロセスは新しい一覧を読むので display_title で読み書きできます。本番なら、入れ替えが終わるまで古いプロセスが受けた要求がこの例外で失敗します。
          </p>
          <p>
            もう1つは変更中の待ちです。DB は処理が使っているデータをほかが同時に変えないよう<Term en="lock">ロック</Term>
            をかけ、使っている処理が終わるまで待たせます。構造を変える SQL も、終わるまでそのテーブルへの一部の操作を待たせます。デモの articles に
            786,432 行を入れ、views_count の型を int から bigint（より大きな整数）に変える途中で、別プロセスから同じテーブルを読み書きしました。
          </p>
          <Code
            lang="ruby"
            title="db/migrate/20261116090000_change_views_count_to_bigint.rb と script/ch27_during.rb"
            code={`
class ChangeViewsCountToBigint < ActiveRecord::Migration[8.1]
  def up
    change_column :articles, :views_count, :bigint, null: false, default: 0
  end

  def down
    change_column :articles, :views_count, :integer, null: false, default: 0
  end
end

# script/ch27_during.rb　マイグレーションの途中に、同じテーブルを読み書きする
require_relative "../config/environment"

def measure(label)
  start = Time.now
  yield
  puts format("%-6s %5.2f 秒かかった（%s に開始）", label, Time.now - start, start.strftime("%T.%L"))
end

measure("SELECT") { Article.where(id: 1).pick(:title) }
measure("UPDATE") { Article.where(id: 1).update_all(views_count: 10) }
`}
          />
          <Code
            lang="text"
            title="実行結果（SHOW PROCESSLIST は demo_ch27 の行と一部の列だけを抜き出した）"
            code={`
$ bin/rails db:migrate
== 20261116090000 ChangeViewsCountToBigint: migrating =========================
-- change_column(:articles, :views_count, :bigint, {null: false, default: 0})
   -> 20.8694s
== 20261116090000 ChangeViewsCountToBigint: migrated (20.8696s) ===============

$ ruby script/ch27_during.rb   # db:migrate の途中で実行する
SELECT  0.57 秒かかった（07:08:33.348 に開始）
UPDATE 17.62 秒かかった（07:08:33.920 に開始）

mysql> SHOW PROCESSLIST;       # UPDATE が待っている間
Time  State                            Info
4     copy to tmp table                ALTER TABLE \`articles\` CHANGE \`views_count\` \`views_count\` bigint DEFAULT 0 NOT NULL …
1     Waiting for table metadata lock  UPDATE \`articles\` SET \`articles\`.\`views_count\` = 10, …
`}
          />
          <p>
            この型変更では MySQL が新しい定義のテーブルに全行をコピーし、<code>SHOW PROCESSLIST</code> の <code>copy to tmp table</code> がその状態です。この間、同じテーブルへの書き込みは待たされます。<Ref n={3} />
          </p>
          <p>
            約21秒の変更中、<code>SELECT</code> は 0.57 秒で返りましたが、<code>UPDATE</code> は <code>Waiting for table metadata lock</code> になり、<code>ALTER TABLE</code> の終了まで約18秒待ちました（図 46-3）。本番で記事を保存する要求も、同じ場所で待つ可能性があります。
          </p>
          <p>
            同じ 786,432 行でも、この実験の <code>add_column</code> は 0.0939 秒で終わりました。MySQL 8.4 はこの列追加を <code>INSTANT</code> 方式で行い、行をコピーしませんでした。<Ref n={3} />
          </p>
          <p>
            本番のマイグレーションでは、変更内容に加えて、変更中に動くコードと、かかる時間・ロックを考えます。
          </p>
          <Figure n="46-3" title="動いているアプリケーションとテーブルの変更" caption="デモのコピー（Rails 8.1.4.1・MySQL 8.4）での実測をもとにした模式図。">
            <LiveChangeFigure />
          </Figure>
          <p>この章では、古いコードと新しいコードが同時に動いても壊れないように変更する考え方を、後方互換性の原則として扱います。</p>
        </>
      ),
    },
    { id: 'basics', title: 'マイグレーションはDBの構造を変更するコード', body: <>
      <p>テーブル、列、型、索引、制約などのDBの構造を<Term en="schema">スキーマ</Term>と呼びます。マイグレーションはこの構造を変更するSQLを対象の環境で実行します。本章では「何を変更するか」に加え「いつ、どのコードと組み合わせるか」を扱います。</p>
      <p><code>schema_migrations</code> は適用した変更を番号で覚え、番号は通常ファイル名先頭の日時です。<code>db/schema.rb</code> は適用後の構造を Ruby で記録しますが、書き込まれたデータは復元できず、バックアップが必要です。DB 固有の構造も記録するなら SQL 形式の <code>structure.sql</code> を選べます。<Ref n={1} /></p>
      <Code lang="bash" title="開発用DBで適用状況と構造の変更を確認する" code={`
bin/rails generate migration AddDisplayTitleToArticles display_title:string
bin/rails db:migrate:status
bin/rails db:migrate
# 新規の変更が意図した列・型になっているか、db/schema.rb の差分も確認する
`} />
      <p>すでに共有環境で適用したファイルを編集しても、その番号が適用済みならRailsは再実行しません。変更履歴を作り直すのではなく、必要な修正を新しいマイグレーションとして追加します。ローカルで作ったばかりの変更を試す場合と、すでに利用者のデータが入った環境の変更は分けて考えます。</p>
      <Callout title="この章の実例の範囲"><p>実測は、業務アプリと接続しない検証用DBで行いました。Ruby 4.0.9、ActiveRecord 8.1.4.1、MySQL 8.4.13です。実測と明記していないコードは説明用です。小さなテーブルで成功したことは、本番と同じ時間や負荷で終わることを保証しません。</p></Callout>
    </> },
    { id: 'reversible', title: 'change・up/down と戻せるものの範囲', body: <>
      <p>change の逆を Rails が判断できる場合、ロールバックでは逆の操作が実行されます（add_column の逆は remove_column）。up と down を使えば適用時と戻すときを別々に書けますが、逆操作が分かることと元のデータが戻ることは別です。<Ref n={1} /></p>
      <Code lang="ruby" title="列を追加するマイグレーションの例" code={`
class AddDisplayTitleToArticles < ActiveRecord::Migration[8.1]
  def change
    add_column :articles, :display_title, :string
  end
end
`} />
      <p>検証用の lab_articles では、適用後に display_title が存在し、逆方向の実行後に消えることを確認しました。追加した列の値も削除され、remove_column に型を添えて列を作り直しても値は戻りません。</p>
      <p><code>ALTER TABLE</code> のように、データベースの構造を変える SQL を<Term en="Data Definition Language">DDL</Term>と呼びます。MySQL では多くの DDL が、先に進行中のトランザクションを確定します。そのため、マイグレーションで列を追加した直後に次の操作が失敗しても、追加済みの列が残ることがあります（<ChapterLink n={15} section="transaction" />）。MySQL の atomic DDL が一まとまりとして成功・失敗を扱う単位は、対応する DDL 文1つです。<Ref n={2} /><Ref n={7} /></p>
      <Code lang="text" title="隔離したDBでの実測：列の追加に続けて不正なSQLを実行" code={`
add_column :lab_articles, :display_title, :string  # 成功
execute "INVALID SQL FOR LAB"                     # 失敗
# 例外を捕捉した後の column_exists? => true
`} />
      <p>
        <code>column_exists?</code> が true なのは、2行目の例外より前に1行目の列追加が MySQL で確定したためです。Rails が番号を適用済みとして記録するのは最後まで成功したときだけです。
      </p>
      <p>
        そのため <code>db:migrate:status</code> が down でも列は存在することがあります。実際の DB で <code>SHOW CREATE TABLE</code> の列定義も見てください。同じファイルを再実行すると、今度は「列がすでに存在する」で失敗します。
      </p>
      <Figure title="ROLLBACK で戻るデータの変更と、途中で失敗したマイグレーション" caption="模式図。左は説明用の例、右は隔離したDB（MySQL 8.4）での実測をもとにしています。実線の矢印は実行の順を表します。"><DdlRollbackFigure /></Figure>
    </> },
    { id: 'deploy-order', title: '列名を変えるときは複数回の変更に分ける', body: <>
      <p>Web プロセスを順番に入れ替える間は旧コードと新コードが同時に動きます。Sidekiq のワーカー（<ChapterLink n={18} section="sidekiq" />）や定期処理も古いコードで動くことがあり、title をいきなり display_title に改名すると旧コードが失敗します。</p>
      <p>そこで、先に使える構造を増やし、コードとデータを移してから不要な構造を減らします。この進め方を expand/contract と呼びます。図46-4 の各段階は一度のデプロイに詰め込まずに進めます。<Ref n={6} /></p>
      <Figure n="46-4" title="列とコードを段階的に切り替える" caption="模式図。両方の列へ書く処理は、すべての書き込み経路で必要です。"><DeploymentFigure /></Figure>
      <p>新しい列は、まずNULLを許す状態で追加します。その後、両方の列に同じ値を書くコードを配布します。古い書き込み処理が残っていると、新しい列に値がある行でも旧列だけが変更されて不一致になります。Web・ジョブ・バッチの切替完了を確認してから、過去の行を補完します。</p>
      <Code lang="ruby" title="同じ更新で両方の列を保存する例" code={`
article.update!(title: new_title, display_title: new_title)
`} />
      <p>
        例として、新旧のコードが混在する間に、ある記事の両方の列に「春号」と書いたとします。その後、旧コードから「春号・訂正版」に変更すると、<code>title</code> だけが更新され、<code>display_title</code> は「春号」のままです。新列に値が入っているため、NULL の行だけを探してもこの差は見つかりません。
      </p>
      <p>
        この段階で正しいのは、すべての書き込み元が使ってきた旧列 <code>title</code> です。両方へ書く版に切り替わったことを確かめ、未補完の行と値の違う行を合わせてから新列を読む版へ進みます。旧コードへ戻す余地を残す間は、旧列への書き込みも続けます。
      </p>
    </> },
    { id: 'backfill', title: '既存のデータは分割して補完する', body: <>
      <p>構造を変える処理と既存データを更新する処理を分ければ、更新の途中で DB の負荷を見て止めたり、後で再開したりできます。次の例は500件ずつ処理します。処理対象を選んだ後にも <code>UPDATE</code> の条件で <code>NULL</code> を確認するので、他の処理がその間に入れた値を上書きしません。<Ref n={1} /></p>
      <Code lang="ruby" title="説明用：新列がNULLの行だけを、まとまりごとに補完する" code={`
# 通常の Article の検証やコールバックを持たない、作業専用のモデル
class BackfillArticle < ActiveRecord::Base
  self.table_name = "articles"
end

BackfillArticle.where(display_title: nil).in_batches(of: 500) do |batch|
  # 対象IDの取得後に別処理が書いた値も、UPDATE時の条件で保護する
  changed = batch.where(display_title: nil).update_all("display_title = title")
  puts "updated=#{changed}"
  sleep 0.1
end
`} />
      <p>500件と0.1秒は設定例です。1回の時間、DBの負荷を見て調整します。更新を複製する別のDB（レプリカ）がある構成では、そちらへの反映の遅れも確認します。全体を1つの transaction で囲むと、分割しても長いトランザクションになってしまいます。進捗は処理件数やIDの範囲で記録し、記事の内容などをログに出す必要はありません。</p>
      <Figure title="更新の分け方とロックを持つ期間" caption="模式図。横は時間で、長さは実測ではありません。棒はロックを持っている期間で、細い棒1本が500件のまとまり1つです（まとまりの数は省略）。ロックを持っている間、同じ行を更新するほかの処理は待たされます。"><BackfillLockFigure /></Figure>
      <p>この例は「両列へ書くコードが全プロセスに行き渡っている」「NULLは未処理を意味する」という前提です。値を意図的にNULLにする仕様なら、別の進捗管理が必要です。隔離したDBでは、未補完の2行がコピーされ、再実行しても新列に書かれた編集済みの値が上書きされないことを確認しました。</p>
      <p>update_all は検証とコールバックを呼びません（<ChapterLink n={14} />）。それが適切な更新かを判断し、必要な日時や関連データの更新は別途設計します。アプリの現在のモデルに依存したデータ更新を古いマイグレーションに埋め込むと、将来そのモデルが変わったときに再実行できなくなる点にも注意します。分割処理自体にも同時更新の競合があるため、条件と完了後の照合が必要です。<Ref n={8} /></p>
    </> },
    { id: 'ddl-locks', title: 'MySQLの変更方式とメタデータロック', body: <>
      <p>DDL の実行時間は Rails のコード量では決まらず、MySQL の変更方式、テーブルの大きさ、他の接続の状態で変わります。ALGORITHM は変更方式の指定です。<Ref n={3} /></p>
      <div className="table-wrap"><table><thead><tr><th>方式</th><th>意味</th><th>注意点</th></tr></thead><tbody>
        <tr><td>INSTANT</td><td>対応する変更を、主に定義情報の更新で行う</td><td>すべての列変更に使えるわけではない。ロック待ちは起こり得る</td></tr>
        <tr><td>INPLACE</td><td>従来のテーブルコピー方式を避けて変更する</td><td>操作によっては内部でテーブルを再構築し、多くの時間や領域を使う</td></tr>
        <tr><td>COPY</td><td>変更後のテーブルへデータをコピーする</td><td>書き込みへの影響と作業領域を考慮する</td></tr>
      </tbody></table></div>
      <p>MySQL のオンラインDDLは構造変更を通常の読み書きと並行して進めますが、列などの定義を守る<Term en="metadata lock">メタデータロック</Term>は必要です。行を更新しない SELECT でも、トランザクションが終わるまでロックを保持する場合があり、待っている DDL が後続の処理を待たせます（図46-5）。<Ref n={4} /></p>
      <Figure n="46-5" title="オンラインDDLでも起こるロック待ち" caption="模式図。破線は、一方の処理が他方を待たせる関係を表します。"><LockFigure /></Figure>
      <Code lang="sql" title="隔離したDBで確認した、待ち時間を制限する例" code={`
-- 接続A（SELECT後、まだトランザクションを終えない）
START TRANSACTION;
SELECT * FROM lab_articles;

-- 接続B
SET SESSION lock_wait_timeout = 1;
ALTER TABLE lab_articles ADD COLUMN extra_note VARCHAR(255), ALGORITHM=INSTANT;
-- 接続Aが保持するロックを待ち、エラー1205になった

-- 接続A：検証後に終了する
ROLLBACK;
`} />
      <p>この実測では1秒で打ち切りました。lock_wait_timeout はメタデータロックの待ち時間で、行ロック用の innodb_lock_wait_timeout とは別であり、DDL 全体の作業時間の上限でもありません。接続に設定する値なので、接続をプール（<ChapterLink n={15} section="pool" />）へ戻す運用では元の値に戻す扱いも必要です。<Ref n={9} /></p>
    </> },
    { id: 'indexes-constraints', title: '索引・NOT NULL・一意制約を追加する', body: <>
      <p>索引を追加すると検索が速くなる場合がありますが、作成時には既存データを読みます。主キー以外の索引（セカンダリー索引）は、MySQL で INPLACE と LOCK=NONE を明示できる場合があります。対応できない変更ならエラーになり、より強いロックへ意図せず切り替わるのを防げます。DB のバージョンと操作の組み合わせを確認します。<Ref n={3} /></p>
      <Code lang="sql" title="隔離した検証用テーブルで実行した例" code={`
ALTER TABLE lab_articles
  ADD INDEX idx_lab_title (title),
  ALGORITHM=INPLACE, LOCK=NONE;
`} />
      <p>LOCK=NONE は処理中の読み書きを許す指定で、メタデータロックが不要になるわけではありません。Rails で execute を使うなら逆の SQL を down に用意するか、戻せない理由を明示します。PostgreSQL の algorithm: :concurrently は MySQL にそのまま使えません。</p>
      <p>NOT NULL は、既存行の補完と NULL を書かないコードの配布が済んでから付けます。NULL が0件だった一時点の確認だけでは、直後の書き込みを防げません。MySQL の NOT NULL 変更は INPLACE でも再構築を伴う場合があります。</p>
      <p>一意制約も同様です。<ChapterLink n={14} section="uniqueness" />で見たとおり、アプリの uniqueness 検証だけでは同時登録を防げません。どの組み合わせを一意にするかを決め、既存の重複を解消し、新しい重複を防ぐ書き込み制御をしてから索引を作ります。失敗したら重複の再発や照合順序も調べます。大文字小文字を区別しない設定では、見た目が違う文字列も同じ値になります。</p>
      <Code lang="sql" title="会社内でコードを一意にする場合の、重複の調査例" code={`
SELECT company_id, external_code, COUNT(*) AS total
FROM articles
WHERE external_code IS NOT NULL
GROUP BY company_id, external_code
HAVING COUNT(*) > 1;
`} />
      <p>上の列は説明用です。NULL を許すことと一意なことは別なので、NULL も禁止するなら NOT NULL を検討します。外部キーも参照先のない行を先に確認し、制約を付ける前の調査と、DB が実際に受け入れたことの確認を両方行います。</p>
    </> },
    { id: 'remove-columns', title: '列を削除する前にコードから参照をなくす', body: <>
      <p>参照をなくしても、長く動くプロセスは列情報をキャッシュしています（『動いているアプリケーションのテーブルを変える』の節）。Rails の ignored_columns で対象列をモデルから外せます。先に削除せず、無視するコードを配布して全プロセスの切替を確認してから削除します。<Ref n={5} /></p>
      <Code lang="ruby" title="旧列の利用を終えた段階でArticleモデルに指定する" code={`
class Article < ApplicationRecord
  self.ignored_columns += ["title"]
end
`} />
      <p>フォーム、ビュー、検索条件、並び順、直接書いた SQL、シリアライズ（値を文字列などにして列に保存すること）、バッチの参照も先に除きます。ignored_columns は SQL 文字列中の title を直すものではなく、旧コードへ戻す予定がある間は削除できません。</p>
      <p>strong_migrations は危険な変更を見つける補助 gem です。MySQL 向けの確認項目もありますが、アプリ独自の書き込み経路や本番のデータ量までは保証しません。本章では補助として紹介し、導入や実行検証はしていません。<Ref n={6} /></p>
    </> },
    {
      id: 'schema-and-data-repair',
      title: "スキーマのダンプと既存データの変更",
      body: (
        <>
          <p>
            DB 固有の関数、トリガー、ビューも再現するなら、<code>config.active_record.schema_format = :sql</code> で <code>structure.sql</code> を保存できます。トリガーは表への変更をきっかけに DB 側で処理を実行する仕組みです。ビューは問い合わせに名前を付けたものです。採用するほうをコミットし、別の環境で同じ構造を作れるか確かめます。<code>db:prepare</code> は未準備の DB を初期化し、必要なマイグレーションも適用します。<Ref n={1} />
          </p>
          <p>
            既存データの補完を長期に再実行するなら、スキーマ変更とは別のバッチやタスクにします。対象件数を先に確認し、少量ずつ更新して進捗を記録し、更新済みの行は条件で外して再実行に備えます。現在のモデルを呼ぶマイグレーションは後から動作が変わるため、依存する列と条件を固定します（<ChapterLink n={27} section="backfill">既存データの補完</ChapterLink>）。<Ref n={1} />
          </p>
          <p>
            本書の主な DB は MySQL です。PostgreSQL では大きなテーブルの索引追加に <code>algorithm: :concurrently</code> を使い、トランザクション外で実行するため <code>disable_ddl_transaction!</code> と組み合わせます。MySQL のオンライン DDL は別方式なので、DB・索引の種類・変更内容ごとに待機時間と再実行時の扱いを調べます。<Ref n={1} /><Ref n={18} />
          </p>
          <p>不可逆なデータ変換の down では <code>raise ActiveRecord::IrreversibleMigration</code> と書き、元の値を復元できないことを示します。大量の補正はスキーマ適用とは別の再実行可能なタスクにし、maintenance_tasks など進捗を保存する仕組みでも、対象の選び方、処理済みの識別、再開位置、修正前後の件数を決めます。</p>
        </>
      ),
    },
    { id: 'recovery', title: '失敗したら定義・データ・コードを分けて確認する', body: <>
      <p>列を追加した後に止まった場合は、再実行の前に状態を調べます。<code>db:migrate:status</code> で履歴を見て実行ログの最後の成功 SQL を探し、<code>SHOW CREATE TABLE</code> で残った列・索引・制約と、動いているコードが必要とするものを照合します。<code>schema.rb</code> は書き出した時点の記録です。</p>
      <Figure n="46-6" title="途中失敗から復旧方法を選ぶ" caption="模式図。列が残る現象は、本章のMySQL検証でも確認しました。"><RecoveryFigure /></Figure>
      <p>問題が新コードだけで DB が旧コードと互換なら、コードだけ戻せます。一方、列を削除した後は旧コードへ戻しても動きません。DB の逆操作も、さらにデータを失わないか、必要な時間とロックを確認します。</p>
      <p>削除・変換で失った値はバックアップや更新履歴から復元します。取得時点以降の更新の扱いまで含めて復旧方法を決めます。適用履歴を手で書き換えたりエラーを無視したりすると、環境ごとの状態の違いが残ります。</p>
      <p>事前検証では本番に近い定義とデータ量で旧コード・新コードの組み合わせを確かめ、所要時間だけでなく待ち時間、追加領域、更新中の読み書き、失敗後の状態も観察します。中止条件と復旧担当を決めておくと、待ち続ける DDL を前に判断が遅れません。</p>
      <Callout kind="v72"><p>段階的なデプロイ、MySQLのDDL、ロック、データ復元という考え方はRails 7.2でも必要です。マイグレーションの継承元に書く [7.2] や [8.1] は、そのバージョンの互換動作を選ぶ指定です。既存ファイルの番号を一括で書き換えて新しいバージョンに合わせるものではありません。<Ref n={1} /></p></Callout>
    </> },
    {
      id: 'backup-restore',
      title: "バックアップから復元できることを確かめる",
      body: (
        <>
          <p>
            削除した列を作り直しても値は戻りません。必要ならスナップショットやダンプから復元し、取得後の時点まで戻すなら更新ログや復旧サービスを使います。添付ファイルがあるなら、DB のファイル名などに加えてオブジェクトストレージの本体と、暗号化している場合の鍵も確認します。<Ref n={19} /><Ref n={20} />
          </p>
          <p>
            定期的に別の DB へ復元し、スキーマ、代表的な件数、アプリからの読み出しを確認します。「最大どれだけ失ってよいか」と「何分・何時間で戻すか」から頻度と手順を決めます。破壊的な変更を避ければ、切り戻しに DB 復元が必要になる場面を減らせます（<ChapterLink n={27} section="deploy-order">互換性を保った変更</ChapterLink>）。<Ref n={19} />
          </p>
        </>
      ),
    },
    { id: 'summary', title: 'まとめ', body: <ul>
      <li>テーブルの構造は列・型・索引・制約からなり、制約に反する行は DB が断ります。db:migrate は SQL を実行し、番号を schema_migrations に記録し、構造を schema.rb に書き出します。</li>
      <li>古いプロセスは読み込んだ列一覧で動き続けます。列名を一度に変えると旧プロセスが失敗し、行を写す変更の間は書き込みが待たされます。</li>
      <li>スキーマ変更、データ補完、コード切替を分け、旧コードが動く期間を考慮します。</li>
      <li>change で逆操作ができても削除データは戻らず、MySQL では DDL の途中失敗後にも変更が残り得ます。</li>
      <li>バックフィルは分割し、同時更新を上書きしない条件と、再開・完了確認の方法を用意します。</li>
      <li>INPLACE や LOCK=NONE でも負荷とメタデータロック待ちは起こるため、DB のバージョンと変更内容で検証します。</li>
      <li>制約の前に既存データと書き込み経路を整え、列を消す前に全プロセスから参照をなくします。</li>
    </ul> },
  ],
  sources: [
    { title: 'Active Record Migrations', publisher: 'Ruby on Rails Guides', url: 'https://guides.rubyonrails.org/v8.1/active_record_migrations.html', accessed: '2026-11-12', version: 'Rails 8.1', note: '適用履歴、changeとup/down、スキーマの記録、データ更新を分離する考え方。' },
    { title: 'Statements That Cause an Implicit Commit', publisher: 'MySQL Reference Manual', url: 'https://dev.mysql.com/doc/refman/8.4/en/implicit-commit.html', accessed: '2026-11-12', version: 'MySQL 8.4', note: 'ALTER TABLEなどの暗黙コミット。' },
    { title: 'Online DDL Operations', publisher: 'MySQL Reference Manual', url: 'https://dev.mysql.com/doc/refman/8.4/en/innodb-online-ddl-operations.html', accessed: '2026-11-12', version: 'MySQL 8.4', note: '索引追加、列変更、NOT NULLの方式と制約。' },
    { title: 'Online DDL Performance and Concurrency', publisher: 'MySQL Reference Manual', url: 'https://dev.mysql.com/doc/refman/8.4/en/innodb-online-ddl-performance.html', accessed: '2026-11-12', version: 'MySQL 8.4', note: 'LOCK指定とメタデータロックによる待ち。' },
    { title: 'ActiveRecord::ModelSchema — ignored_columns=', publisher: 'rails/rails（GitHub）', url: 'https://github.com/rails/rails/blob/v8.1.4.1/activerecord/lib/active_record/model_schema.rb', accessed: '2026-11-12', version: 'Rails 8.1.4.1', note: 'ローカルの同版gemのソースで、列を無視してから削除する説明を確認。' },
    { title: 'strong_migrations README', publisher: 'ankane/strong_migrations（GitHub）', url: 'https://github.com/ankane/strong_migrations', accessed: '2026-11-12', note: '列の削除・変更・改名を段階化する方法、MySQLの検査項目。gemの実行検証は未実施。' },
    { title: 'Atomic Data Definition Statement Support', publisher: 'MySQL Reference Manual', url: 'https://dev.mysql.com/doc/refman/8.4/en/atomic-ddl.html', accessed: '2026-11-12', version: 'MySQL 8.4', note: 'atomic DDLとユーザーのトランザクションの区別。' },
    { title: 'ActiveRecord::Batches', publisher: 'Ruby on Rails API', url: 'https://api.rubyonrails.org/v8.1.0/classes/ActiveRecord/Batches.html', accessed: '2026-11-12', version: 'Rails 8.1.0', note: 'in_batchesによる分割と、同時更新による競合への注意。' },
    { title: 'Server System Variables — lock_wait_timeout', publisher: 'MySQL Reference Manual', url: 'https://dev.mysql.com/doc/refman/8.4/en/server-system-variables.html#sysvar_lock_wait_timeout', accessed: '2026-11-12', version: 'MySQL 8.4', note: 'メタデータロックの待ち時間。' },
    { title: 'How MySQL Uses Indexes', publisher: 'MySQL Reference Manual', url: 'https://dev.mysql.com/doc/refman/8.4/en/mysql-indexes.html', accessed: '2026-11-16', version: 'MySQL 8.4', note: '索引が特定の値の行をすぐに見つけるためのものであること、索引が無ければ先頭から表全体を読むこと。EXPLAIN の出力はデモのコピーで実測。' },
    { title: 'FOREIGN KEY Constraints', publisher: 'MySQL Reference Manual', url: 'https://dev.mysql.com/doc/refman/8.4/en/create-table-foreign-keys.html', accessed: '2026-11-16', version: 'MySQL 8.4', note: '外部キー制約が、親テーブルに無い値を子テーブルに入れることを拒むこと。制約に反したときの例外は Rails 8.1.4.1 で実測。' },
    { title: 'SHOW CREATE TABLE Statement', publisher: 'MySQL Reference Manual', url: 'https://dev.mysql.com/doc/refman/8.4/en/show-create-table.html', accessed: '2026-11-16', version: 'MySQL 8.4', note: 'テーブルを作る CREATE TABLE 文を表示すること。' },
    { title: 'Data Types', publisher: 'MySQL Reference Manual', url: 'https://dev.mysql.com/doc/refman/8.4/en/data-types.html', accessed: '2026-11-16', version: 'MySQL 8.4', note: 'BIGINT・VARCHAR・DATETIME の値の範囲と、DATETIME の小数秒の桁数（fsp）。' },
    { title: "CHECK Constraints", publisher: "MySQL Reference Manual", url: "https://dev.mysql.com/doc/refman/8.4/en/create-table-check-constraints.html", accessed: "2026-11-20", version: "MySQL 8.4", note: "DB が列の条件を検証する CHECK 制約。" },
    { title: "ActiveRecord::Enum", publisher: "Rails API", url: "https://api.rubyonrails.org/v8.1/classes/ActiveRecord/Enum.html", accessed: "2026-11-20", version: "Rails 8.1", note: "enum と保存値の対応、既定値、検証。" },
    { title: "Active Record Associations", publisher: "Ruby on Rails Guides", url: "https://guides.rubyonrails.org/v8.1/association_basics.html", accessed: "2026-11-20", version: "Rails 8.1", note: "関連の種類と削除時の動作。" },
    { title: "Active Record Querying", publisher: "Ruby on Rails Guides", url: "https://guides.rubyonrails.org/v8.1/active_record_querying.html", accessed: "2026-11-20", version: "Rails 8.1", note: "Relation、スコープ、バッチ、一覧と集計の問い合わせ。" },
    { title: "CREATE INDEX", publisher: "PostgreSQL Documentation", url: "https://www.postgresql.org/docs/current/sql-createindex.html", accessed: "2026-11-20", note: "CONCURRENTLY とトランザクションの制約。" },
    { title: "Backup and Recovery", publisher: "MySQL Reference Manual", url: "https://dev.mysql.com/doc/refman/8.4/en/backup-and-recovery.html", accessed: "2026-11-20", version: "MySQL 8.4", note: "バックアップ方式と復元、一時点への復旧。" },
    { title: "Active Storage Overview", publisher: "Ruby on Rails Guides", url: "https://guides.rubyonrails.org/v8.1/active_storage_overview.html", accessed: "2026-11-20", version: "Rails 8.1", note: "添付ファイル、配信、サービス設定、直接アップロード。" },
  ],
}
export default withExplanations(ch27, explanation27)
