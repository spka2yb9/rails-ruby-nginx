import type { Chapter } from '../content/types'
import { withExplanations } from '../explanations/shared'
import { explanation13 } from '../explanations/database'
import { Callout, ChapterLink, Code, Figure, Ref, Term } from '../components/content'
import { Arrow, Box, Svg, T } from '../components/diagram'
import { AssociationFigure } from '../visuals/rails-figures'

const GH = 'https://github.com/rails/rails/blob/v8.1.4.1'

/* ---------- 図 23-1 外部キーでつないだ2つのテーブル ---------- */
function TablesFigure() {
  const cell = (x: number, y: number, w: number, text: string, head = false, fill: 'bg' | 'box' | 'box5' = 'box') => (
    <Box key={`${x}-${y}`} x={x} y={y} w={w} h={28} lines={text} mono={!/[ぁ-んァ-ン一-龥]/.test(text)} fs={12} rx={0} fill={head ? 'bg' : fill} bold={head} />
  )
  const articles = [
    ['5', '記事5'],
    ['6', '記事6'],
    ['7', '記事7'],
  ]
  const comments = [
    ['1', '5', 'コメント'],
    ['2', '5', 'コメント'],
    ['3', '5', 'コメント'],
    ['727', '6', 'コメント'],
  ]
  return (
    <Svg
      id="23-1"
      w={760}
      h={290}
      label="articles テーブルには記事5・記事6・記事7の行がある。comments テーブルの id 1・2・3 の行は article_id が 5 で記事5を、id 727 の行は article_id が 6 で記事6を指す。記事7を指すコメントは無い。comments の article_id が外部キーで、外部キー制約があるので、articles に無い id（999999）を指すコメントは保存できない"
    >
      <T x={20} y={24} bold>
        articles（記事）
      </T>
      {cell(20, 40, 60, 'id', true)}
      {cell(80, 40, 150, 'title', true)}
      {articles.map((r, i) => (
        <g key={r[0]}>
          {cell(20, 68 + i * 28, 60, r[0])}
          {cell(80, 68 + i * 28, 150, r[1])}
        </g>
      ))}
      <T x={430} y={24} bold>
        comments（コメント）
      </T>
      {cell(430, 40, 70, 'id', true)}
      {cell(500, 40, 110, 'article_id', true)}
      {cell(610, 40, 130, 'body', true)}
      {comments.map((r, i) => (
        <g key={r[0]}>
          {cell(430, 68 + i * 28, 70, r[0])}
          {cell(500, 68 + i * 28, 110, r[1], false, 'box5')}
          {cell(610, 68 + i * 28, 130, r[2])}
        </g>
      ))}
      <Box x={500} y={68} w={110} h={112} fill="none" accent rx={0} />
      {[0, 1, 2].map((i) => (
        <Arrow key={i} x1={428} y1={82 + i * 28} x2={233} y2={82} dashed />
      ))}
      <Arrow x1={428} y1={166} x2={233} y2={110} dashed />
      <T x={330} y={186} anchor="middle" fs={11} tone="muted">
        article_id の値が指す記事
      </T>
      <T x={20} y={174} fs={11.5} tone="muted">
        記事7 を指すコメントは無い（0件）
      </T>
      <T x={20} y={212} fs={12}>
        comments の article_id（外部キー）が、articles の id を指す。1件の記事に0件以上のコメント（1対多）
      </T>
      <T x={20} y={236} fs={12}>
        外部キーは「多」の側（comments）に置く
      </T>
      <Box x={20} y={250} w={720} h={30} lines="外部キー制約：articles に無い id（999999）を指すコメントの INSERT は ERROR 1452 で拒否される" fs={11.5} fill="bg" />
    </Svg>
  )
}

/* ---------- 図 23-2 外部キーと関連のメソッド ---------- */
function ForeignKeyFigure() {
  return (
    <Svg
      id="23-2"
      w={760}
      h={290}
      label="articles テーブルの author_id 列が、authors テーブルの id を指す。外部キーを持つ Article には belongs_to :author を、Author には has_many :articles を書く。article.author は authors から id が 23 の行を1件読み、author.articles は articles から author_id が 23 の行を読む"
    >
      <T x={20} y={22} bold>
        articles テーブル
      </T>
      <Box x={20} y={38} w={360} h={30} fill="bg" />
      <Box x={20} y={68} w={360} h={30} />
      <Box x={20} y={98} w={360} h={30} />
      <Box x={272} y={68} w={108} h={60} fill="box5" accent />
      <T x={36} y={53} mono fs={12} bold>
        id
      </T>
      <T x={116} y={53} mono fs={12} bold>
        title
      </T>
      <T x={284} y={53} mono fs={12} bold>
        author_id
      </T>
      <T x={36} y={83} mono fs={12}>
        10007
      </T>
      <T x={116} y={83} fs={12}>
        関連の例
      </T>
      <T x={284} y={83} mono fs={12}>
        23
      </T>
      <T x={36} y={113} mono fs={12}>
        10008
      </T>
      <T x={116} y={113} fs={12}>
        下書き
      </T>
      <T x={284} y={113} mono fs={12}>
        23
      </T>

      <T x={520} y={22} bold>
        authors テーブル
      </T>
      <Box x={520} y={38} w={220} h={30} fill="bg" />
      <Box x={520} y={68} w={220} h={30} fill="box5" accent />
      <T x={536} y={53} mono fs={12} bold>
        id
      </T>
      <T x={604} y={53} mono fs={12} bold>
        name
      </T>
      <T x={536} y={83} mono fs={12}>
        23
      </T>
      <T x={604} y={83} fs={12}>
        山田
      </T>
      <Arrow x1={382} y1={83} x2={518} y2={83} dashed />
      <Arrow x1={382} y1={113} x2={518} y2={90} dashed />
      <T x={450} y={140} fs={11.5} tone="muted" anchor="middle">
        外部キーが相手の id を指す
      </T>

      <Box x={20} y={162} w={360} h={64} lines={['class Article < ApplicationRecord', '  belongs_to :author', 'end']} mono fs={12} align="start" />
      <Box x={420} y={162} w={320} h={64} lines={['class Author < ApplicationRecord', '  has_many :articles', 'end']} mono fs={12} align="start" />
      <T x={20} y={248} mono fs={12}>
        article.author
      </T>
      <T x={20} y={270} mono fs={11} tone="muted">
        SELECT … FROM authors WHERE id = 23 LIMIT 1
      </T>
      <T x={420} y={248} mono fs={12}>
        author.articles
      </T>
      <T x={420} y={270} mono fs={11} tone="muted">
        SELECT … FROM articles WHERE author_id = 23
      </T>
    </Svg>
  )
}

/* ---------- 図 23-3 関連を作るオブジェクト ---------- */
function ObjectsFigure() {
  return (
    <Svg
      id="23-3"
      w={760}
      h={300}
      label="Article クラスは関連ごとにリフレクションを持つ。comments は HasManyReflection、author は BelongsToReflection、tags は ThroughReflection。Article のインスタンスの association(:comments) は、初めて呼ばれたときに HasManyAssociation を作り、@association_cache に保存する。Association は owner、reflection、読み込んだ target と、読み込み済みかどうかを持つ。a.comments が返すのは CollectionProxy で、Relation のサブクラスなので where などを続けられる。a.author は BelongsToAssociation の reader で、読み込んだ Author を返す"
    >
      <Box x={20} y={20} w={250} h={110} fill="bg" lines={[]} />
      <T x={32} y={40} bold fs={12.5}>
        Article クラス（リフレクション）
      </T>
      <T x={32} y={64} mono fs={11.5}>
        comments: HasManyReflection
      </T>
      <T x={32} y={86} mono fs={11.5}>
        author: BelongsToReflection
      </T>
      <T x={32} y={108} mono fs={11.5}>
        tags: ThroughReflection
      </T>

      <Box x={20} y={160} w={250} h={120} fill="bg" lines={[]} />
      <T x={32} y={180} bold fs={12.5}>
        Article のインスタンス
      </T>
      <T x={32} y={204} mono fs={11.5}>
        @association_cache
      </T>
      <T x={44} y={228} mono fs={11.5}>
        :comments → HasManyAssociation
      </T>
      <T x={44} y={252} mono fs={11.5}>
        :author → BelongsToAssociation
      </T>

      <Box x={340} y={150} w={200} h={140} fill="box" lines={[]} />
      <T x={352} y={170} bold fs={12} mono>
        HasManyAssociation
      </T>
      <T x={352} y={194} mono fs={11.5}>
        owner（記事）
      </T>
      <T x={352} y={216} mono fs={11.5}>
        reflection
      </T>
      <T x={352} y={238} mono fs={11.5}>
        target（読んだレコード）
      </T>
      <T x={352} y={260} mono fs={11.5}>
        loaded?
      </T>
      <Arrow x1={272} y1={228} x2={338} y2={228} dashed />
      <Arrow x1={440} y1={148} x2={200} y2={132} dashed />
      <T x={330} y={126} fs={11} tone="muted">
        reflection を参照
      </T>

      <Box x={580} y={150} w={160} h={70} lines={['a.comments', 'CollectionProxy', '（Relation のサブクラス）']} mono fs={11} fill="box5" subTone="muted" />
      <Arrow x1={542} y1={185} x2={578} y2={185} />
      <Box x={580} y={236} w={160} h={54} lines={['a.author', 'Author のレコード']} mono fs={11} fill="box4" subTone="muted" />
      <T x={580} y={140} fs={11} tone="muted">
        reader が返すもの
      </T>
    </Svg>
  )
}

/* ---------- 図 23-4 読み込み方式と SQL の回数 ---------- */
function StrategiesFigure() {
  const rows = [
    { name: '何もしない（N+1）', n: '6回', sql: ['SELECT articles … LIMIT 5', 'SELECT authors WHERE id = 15 LIMIT 1', '…（記事ごとに1回、計5回）'] },
    { name: 'preload', n: '2回', sql: ['SELECT articles … LIMIT 5', 'SELECT authors WHERE id IN (15, 14, 9, 6, 20)'] },
    { name: 'eager_load', n: '1回', sql: ['SELECT articles.id AS t0_r0, …, authors.id AS t1_r0, …', 'FROM articles LEFT OUTER JOIN authors …'] },
  ]
  return (
    <Svg
      id="23-4"
      w={760}
      h={300}
      label="公開済みの記事5件とその著者を表示する場合の比較。何もしないと、記事の SELECT が1回と、著者の SELECT が記事ごとに1回で、計6回になる。preload は、記事の SELECT と、著者を IN でまとめて取る SELECT の2回になる。eager_load は、記事と著者を LEFT OUTER JOIN でつないだ1回の SELECT になり、列には t0_r0 や t1_r0 のような別名が付く"
    >
      {rows.map((r, i) => {
        const y = 14 + i * 96
        return (
          <g key={r.name}>
            <Box x={20} y={y} w={170} h={80} lines={[r.name, `SQL ${r.n}`]} fs={12.5} bold fill={i === 0 ? 'bg' : 'box'} subTone={i === 0 ? 'danger' : 'acc'} />
            <Box x={200} y={y} w={540} h={80} fill="box4" lines={[]} />
            {r.sql.map((s, j) => (
              <T key={s} x={212} y={y + 22 + j * 20} mono fs={11.5} tone={s.startsWith('…') ? 'muted' : undefined}>
                {s}
              </T>
            ))}
          </g>
        )
      })}
    </Svg>
  )
}

/* ---------- 図 23-6 includes がどちらになるか ---------- */
function IncludesFigure() {
  return (
    <Svg
      id="23-6"
      w={760}
      h={290}
      label="includes を指定した Relation が eager_load になるかは eager_loading? で決まる。eager_load を指定していれば eager_load。includes の関連が joins にも指定されているか、references に、JOIN していないテーブルが含まれていれば eager_load。それ以外は preload になる。where(authors: ...) のようにハッシュで関連のテーブルの条件を書くと、references が自動で追加されるので eager_load になる。order に authors.name のような文字列を書いた場合も同じ"
    >
      <Box x={20} y={14} w={260} h={44} lines={['eager_load を指定した', '（eager_load_values がある）']} fs={12} subTone="muted" />
      <Arrow x1={280} y1={36} x2={518} y2={36} />
      <T x={300} y={26} fs={11.5}>
        はい
      </T>
      <Arrow x1={150} y1={58} x2={150} y2={88} />
      <T x={158} y={74} fs={11.5}>
        いいえ
      </T>
      <Box x={20} y={90} w={260} h={44} lines={['includes の関連が joins にもある', '（joined_includes_values）']} fs={12} subTone="muted" />
      <Arrow x1={280} y1={112} x2={518} y2={60} />
      <T x={290} y={128} fs={11.5}>
        はい
      </T>
      <Arrow x1={150} y1={134} x2={150} y2={164} />
      <T x={158} y={150} fs={11.5}>
        いいえ
      </T>
      <Box x={20} y={166} w={260} h={56} lines={['references に JOIN していない', 'テーブルがある', '（where(authors: …) で自動追加）']} fs={12} subTone="muted" />
      <Arrow x1={280} y1={194} x2={518} y2={62} />
      <T x={290} y={210} fs={11.5}>
        はい
      </T>
      <Arrow x1={150} y1={222} x2={150} y2={246} />
      <T x={158} y={236} fs={11.5}>
        いいえ
      </T>
      <Box x={20} y={248} w={260} h={34} lines="preload（別の SELECT で IN）" fs={12} fill="box5" />
      <Box x={520} y={14} w={220} h={56} lines={['eager_load', '（LEFT OUTER JOIN の1回）']} fs={12.5} fill="box5" subTone="muted" />

      <Box x={400} y={130} w={340} h={140} fill="bg" lines={[]} />
      <T x={412} y={150} fs={12} bold>
        デモでの eager_loading? の結果
      </T>
      <T x={412} y={174} mono fs={11}>
        includes(:author) → false
      </T>
      <T x={412} y={196} mono fs={11}>
        includes(:author).where(status: …) → false
      </T>
      <T x={412} y={218} mono fs={11}>
        includes(:author).where(authors: …) → true
      </T>
      <T x={412} y={240} mono fs={11}>
        includes(:author).references(:authors) → true
      </T>
      <T x={412} y={262} mono fs={11}>
        includes(:author).order("authors.name") → true
      </T>
    </Svg>
  )
}

/* ---------- 図 23-5 JOIN の結果の行とレコード ---------- */
function JoinRowsFigure() {
  return (
    <Svg
      id="23-5"
      w={760}
      h={250}
      label="eager_load で has_many の comments を読み込むと、記事1件にコメントが3件あれば、JOIN の結果は記事の列が同じ3行になる。JoinDependency は t0_r0（記事の id）が同じ行を1件の記事にまとめ、t1_ で始まる列からコメントのレコードを作って、記事の comments の target に入れる。行が増えるので、LIMIT を付けると Rails はまず DISTINCT で記事の id を LIMIT 件取り、その id で本体の SELECT を絞る"
    >
      <T x={20} y={20} fs={12} tone="muted">
        JOIN の結果（記事1にコメント3件）
      </T>
      <Box x={20} y={30} w={80} h={26} lines="t0_r0" mono fs={11} fill="box2" rx={0} />
      <Box x={100} y={30} w={100} h={26} lines="t0_r1" mono fs={11} fill="box2" rx={0} />
      <Box x={200} y={30} w={80} h={26} lines="t1_r0" mono fs={11} fill="box2" rx={0} />
      {[
        ['1', 'タイトル', '11'],
        ['1', 'タイトル', '12'],
        ['1', 'タイトル', '13'],
      ].map((r, i) => (
        <g key={i}>
          <Box x={20} y={56 + i * 26} w={80} h={26} lines={r[0]} mono fs={11} fill="box5" rx={0} />
          <Box x={100} y={56 + i * 26} w={100} h={26} lines={r[1]} mono fs={11} fill="box5" rx={0} />
          <Box x={200} y={56 + i * 26} w={80} h={26} lines={r[2]} mono fs={11} fill="box4" rx={0} />
        </g>
      ))}
      <Arrow x1={282} y1={95} x2={398} y2={95} />
      <T x={340} y={84} fs={11} anchor="middle" mono>
        JoinDependency
      </T>
      <Box x={400} y={40} w={150} h={50} lines={['Article id=1', '（1件にまとめる）']} mono fs={11.5} fill="box5" subTone="muted" />
      <Box x={580} y={30} w={160} h={30} lines="Comment id=11" mono fs={11.5} fill="box4" />
      <Box x={580} y={66} w={160} h={30} lines="Comment id=12" mono fs={11.5} fill="box4" />
      <Box x={580} y={102} w={160} h={30} lines="Comment id=13" mono fs={11.5} fill="box4" />
      <Arrow x1={550} y1={60} x2={578} y2={46} plain />
      <Arrow x1={550} y1={65} x2={578} y2={81} plain />
      <Arrow x1={550} y1={70} x2={578} y2={116} plain />
      <T x={400} y={112} fs={11} tone="muted">
        comments の target に入れる
      </T>
      <Box x={20} y={160} w={720} h={74} fill="bg" lines={[]} />
      <T x={32} y={180} fs={11.5}>
        LIMIT 3 を付けた場合（デモでの実測）
      </T>
      <T x={32} y={202} mono fs={11}>
        ① SELECT DISTINCT `articles`.`id` FROM `articles` LEFT OUTER JOIN `comments` … LIMIT 3
      </T>
      <T x={32} y={222} mono fs={11}>
        ② SELECT … FROM `articles` LEFT OUTER JOIN `comments` … AND `articles`.`id` IN (1, 2, 3)
      </T>
    </Svg>
  )
}

/* ---------- a.author を呼んでから著者を返すまで（関連を表すオブジェクトの節） ---------- */
function AuthorReaderFlowFigure() {
  const step = (y: number, code: string, note: string, fill: 'box' | 'box5' = 'box') => (
    <g>
      <Box x={20} y={y} w={380} h={44} fill={fill} />
      <T x={210} y={y + 14} anchor="middle" mono fs={12.5}>
        {code}
      </T>
      <T x={210} y={y + 31} anchor="middle" fs={12} tone="muted">
        {note}
      </T>
    </g>
  )
  return (
    <Svg
      id="ch13-author-reader"
      w={760}
      h={420}
      label="a.author を呼んだときの流れ。association(:author) は @association_cache に作成済みの Association があるかを調べ、無ければリフレクションを探して BelongsToAssociation を作り、@association_cache に保存する。次に reader が著者を読み込み済みかを調べる。読み込み済みなら target の著者を返し、SQL は実行しない。未読み込みなら reload から find_target へ進む。find_target は strict_loading の設定に違反していれば、SQL を実行する前に StrictLoadingViolationError を投げる。違反していなければ、記事の author_id を当てはめて SELECT を実行し、読み込んだ著者を target に保存して返す。次に a.author を呼ぶと、読み込み済みの経路を通る"
    >
      <Box x={80} y={12} w={260} h={34} lines="a.author" mono fs={12.5} fill="bg" />
      <Arrow x1={210} y1={46} x2={210} y2={66} />
      {step(68, 'association(:author)', '@association_cache に作成済みの Association があるか')}
      <Arrow x1={400} y1={90} x2={478} y2={90} />
      <T x={439} y={78} anchor="middle" fs={12} tone="muted">
        無い
      </T>
      <Box x={480} y={68} w={260} h={56} lines={['リフレクションを探し、', 'BelongsToAssociation を作って', '@association_cache に保存']} fs={11.5} />
      <Arrow d="M610,124 L610,134 L212,134" />
      <Arrow x1={210} y1={112} x2={210} y2={146} />
      <T x={200} y={126} anchor="end" fs={12} tone="muted">
        ある
      </T>

      {step(148, 'reader', '著者を読み込み済みか')}
      <Arrow x1={400} y1={170} x2={478} y2={170} />
      <T x={439} y={158} anchor="middle" fs={12} tone="muted">
        読み込み済み
      </T>
      <Box x={480} y={148} w={260} h={44} lines={['target の著者を返す', 'SQL を実行しない']} fs={12} fill="box5" subTone="muted" />
      <Arrow x1={210} y1={192} x2={210} y2={220} />
      <T x={220} y={206} fs={12} tone="muted">
        未読み込み（reload）
      </T>

      {step(222, 'find_target', 'strict_loading の設定に違反しているか')}
      <Arrow x1={400} y1={244} x2={478} y2={244} />
      <T x={439} y={232} anchor="middle" fs={12} tone="muted">
        違反
      </T>
      <Box x={480} y={222} w={260} h={44} fill="bg" />
      <T x={610} y={236} anchor="middle" mono fs={12} tone="danger">
        StrictLoadingViolationError
      </T>
      <T x={610} y={253} anchor="middle" fs={11.5} tone="muted">
        SQL を実行する前に例外を投げる
      </T>
      <Arrow x1={210} y1={266} x2={210} y2={294} />
      <T x={220} y={280} fs={12} tone="muted">
        違反していない
      </T>

      {step(296, 'sc.execute(binds, c, …)', '記事の author_id を当てはめて SELECT を実行')}
      <Arrow x1={210} y1={340} x2={210} y2={360} />
      <Box x={20} y={362} w={380} h={44} lines={['読み込んだ著者を target に保存して返す', '次に a.author を呼ぶと「読み込み済み」の経路を通る']} fs={12} fill="box5" subTone="muted" />
    </Svg>
  )
}

/* ---------- preload が著者を各記事に入れるまで（preload の節） ---------- */
function PreloadAssignFigure() {
  const ids = ['15', '14', '9', '6', '20']
  const stage = (x: number, w: number, head: string, code: string) => (
    <g>
      <Box x={x} y={14} w={w} h={50} />
      <T x={x + w / 2} y={31} anchor="middle" fs={12.5}>
        {head}
      </T>
      <T x={x + w / 2} y={50} anchor="middle" mono fs={11.5} tone="muted">
        {code}
      </T>
    </g>
  )
  return (
    <Svg
      id="ch13-preload-assign"
      w={760}
      h={342}
      label="preload(:author) で記事5件の著者を読み込む流れ。1. 記事5件を SELECT で読む。2. 記事の author_id の 15、14、9、6、20 を集める。3. 著者を WHERE id IN (15, 14, 9, 6, 20) の1回の SELECT で読む。4. 1件目の記事には id が 15 の著者、2件目には 14、3件目には 9、4件目には 6、5件目には 20 の著者を、author の target に入れる。各記事の author は読み込み済みになり、x.author は SQL を実行せずに target を返す"
    >
      {stage(20, 200, '① 記事を読む', 'SELECT articles … LIMIT 5')}
      <Arrow x1={220} y1={39} x2={258} y2={39} />
      {stage(260, 200, '② author_id を集める', '15, 14, 9, 6, 20')}
      <Arrow x1={460} y1={39} x2={508} y2={39} />
      {stage(510, 230, '③ 著者を1回の SELECT で読む', 'WHERE id IN (15, 14, 9, 6, 20)')}

      <T x={20} y={98} fs={12} tone="muted">
        ①で読んだ記事
      </T>
      <T x={510} y={98} fs={12} tone="muted">
        ③で読んだ著者
      </T>
      <Box x={20} y={112} w={120} h={28} lines="記事" fs={12} rx={0} fill="bg" bold />
      <Box x={140} y={112} w={100} h={28} lines="author_id" mono fs={12} rx={0} fill="bg" bold />
      {ids.map((id, i) => {
        const y = 140 + i * 28
        return (
          <g key={id}>
            <Box x={20} y={y} w={120} h={28} lines={`記事${i + 1}件目`} fs={12} rx={0} />
            <Box x={140} y={y} w={100} h={28} lines={id} mono fs={12} rx={0} fill="box5" />
            <Arrow x1={242} y1={y + 14} x2={508} y2={y + 14} dashed />
            <Box x={510} y={y + 2} w={230} h={24} lines={`Author id=${id}`} mono fs={12} fill="box4" />
          </g>
        )
      })}
      <T x={20} y={306} fs={12}>
        ④ 各記事の author の target に、author_id と同じ id の著者を入れる（読み込み済みになる）
      </T>
      <T x={20} y={328} fs={12} tone="muted">
        その後の x.author は SQL を実行せずに target の著者を返す
      </T>
    </Svg>
  )
}

const ch13: Chapter = {
  number: 13,
  part: 3,
  title: '関連と読み込み方式・N+1 問題',
  summary:
    '記事一覧で各記事のコメントを表示すると、記事を1件増やすだけで SQL がもう1回増えることがあります。記事とコメントを結ぶ列を確認し、同じ画面を少ない問い合わせで表示する方法を比べます。',
  goals: [
    'has_many と belongs_to の向きと、2つの表を結ぶ列を説明できる',
    '一覧を繰り返し表示するコードで N+1 が起きる箇所を SQL ログから見つけられる',
    '関連する行で記事を絞る場合と、表示に使うコメントを先に取得する場合でメソッドを選べる',
  ],
  prerequisites: [5, 12, 36],
  sections: [
    {
      id: 'foreign-key',
      title: '外部キーでテーブルをつなぐ',
      body: (
        <>
          <p>
            ブログの記事にはコメントが付きます。1件の記事に付くコメントは、0件のこともあれば何十件のこともあります。デモでは、コメントを comments テーブルに1件1行で保存し、各行に「どの記事のコメントか」を記録しています。テーブルを分けて、別のテーブルの行を外部キーで指す理由は{' '}
            <ChapterLink n={36} section="why-join" /> で、主キーと外部キーとは何かは <ChapterLink n={35} section="database" /> で扱いました。デモの MySQL で、記事3件と、それらに付いたコメントを読みました。
          </p>
          <Code
            lang="text"
            title="MySQL 8.4.13 での実行結果（デモの demo_development）"
            code={`
SELECT id, title FROM articles WHERE id IN (5, 6, 7);
+----+---------+
| id | title   |
+----+---------+
|  5 | 記事5   |
|  6 | 記事6   |
|  7 | 記事7   |
+----+---------+

SELECT id, article_id, body FROM comments WHERE article_id IN (5, 6, 7);
+-----+------------+--------------+
| id  | article_id | body         |
+-----+------------+--------------+
|   1 |          5 | コメント     |
|   2 |          5 | コメント     |
|   3 |          5 | コメント     |
| 727 |          6 | コメント     |
+-----+------------+--------------+
`}
          />
          <p>
            comments の id が 1・2・3 の行は article_id が 5 なので記事5のコメントで、id が 727 の行は記事6のコメントです。記事7を指す行は無いので、記事7のコメントは0件です。article_id
            が comments の外部キーです。1件の記事に複数のコメントが対応する1対多の関係では、外部キーを「多」の側（comments）に置きます（図 23-1）。
          </p>
          <p>
            外部キーの列は整数の列なので、そのままでは存在しない記事の id も入ってしまいます。それを防ぐのが<Term en="foreign key constraint">外部キー制約</Term>です。制約は、行を追加・変更・削除するときに MySQL が確かめる条件で、条件に合わない変更は拒否されます。デモの comments テーブルには「article_id は articles の id のどれかを指す」という制約があり、存在しない記事（id が 999999）を指すコメントの INSERT は拒否されました
            <Ref n={11} />。
          </p>
          <Code
            lang="text"
            title="SHOW CREATE TABLE comments の結果（一部）と、INSERT の結果"
            code={`
  \`article_id\` bigint NOT NULL,
  KEY \`index_comments_on_article_id\` (\`article_id\`),
  CONSTRAINT \`fk_rails_3bf61a60d3\` FOREIGN KEY (\`article_id\`) REFERENCES \`articles\` (\`id\`),

INSERT INTO comments (article_id, body, created_at, updated_at) VALUES (999999, 'x', NOW(), NOW());
ERROR 1452 (23000) at line 1: Cannot add or update a child row: a foreign key constraint fails
(\`demo_development\`.\`comments\`, CONSTRAINT \`fk_rails_3bf61a60d3\` FOREIGN KEY (\`article_id\`) REFERENCES \`articles\` (\`id\`))
`}
          />
          <p>
            CONSTRAINT の行が外部キー制約で、KEY の行は article_id の索引です。索引は、列の値から行をすばやく探すために MySQL が作るデータで、<code>WHERE article_id = 5</code>{' '}
            のように外部キーで探すときに使われます（<ChapterLink n={37} section="what-is-index" />
            ）。fk_rails_3bf61a60d3 や index_comments_on_article_id は、Rails のマイグレーション（テーブルの構造を変える Ruby のファイル）で制約と索引を作ったときに付いた名前です。
          </p>
          <Figure n="23-1" title="外部キーでつないだ2つのテーブル" caption="デモの MySQL で読んだ articles と comments の行をもとにした図。">
            <TablesFigure />
          </Figure>
        </>
      ),
    },
    {
      id: 'join',
      title: '関連の宣言と JOIN の条件',
      body: (
        <>
          <p>
            記事のタイトルとコメントの本文を並べて表示するには、2つのテーブルの値が必要です。SQL の <Term>JOIN</Term> を使うと、ON に書いた条件に合う行どうしを横につないだ結果を1回の SELECT
            で受け取れます
            <Ref n={12} />。INNER JOIN と LEFT OUTER JOIN の違いと、1対多の関係をつなぐと「1」の側の行が相手の数だけ増えることは、<ChapterLink n={36} section="join" /> で扱いました。
          </p>
          <p>
            JOIN の SQL を自分で書くと、ON に「comments の article_id が articles の id と等しい」という条件を毎回書くことになります。Rails では、2つのモデルがつながっていることを、モデルのクラスに一度だけ宣言しておけます。このモデルどうしのつながりを<Term en="association">関連</Term>と呼び、<code>has_many</code> や <code>belongs_to</code> などのメソッドで宣言します。
          </p>
          <p>
            デモの Article には <code>has_many :comments</code>（記事は複数のコメントを持つ）、Comment には <code>belongs_to :article</code>（コメントは1件の記事に属する）が書かれています。<code>joins</code> に関連の名前を渡すと、Rails はその関連の宣言から JOIN の SQL を作ります。<code>joins(:comments)</code> で記事とコメントをつなぎ、<code>pluck</code>（指定した列の値だけを配列で返すメソッド）で2つの id を取り出しました
            <Ref n={13} />。
          </p>
          <Code
            lang="ruby"
            title="デモのアプリケーションでの実行結果（SQL の末尾のコメントは省略）"
            code={`
Article.joins(:comments).where(id: [5, 6, 7]).pluck("articles.id", "comments.id")
# => [[5, 1], [5, 2], [5, 3], [6, 727]]
#   SELECT \`articles\`.\`id\`, \`comments\`.\`id\` FROM \`articles\`
#   INNER JOIN \`comments\` ON \`comments\`.\`article_id\` = \`articles\`.\`id\` WHERE \`articles\`.\`id\` IN (5, 6, 7)
`}
          />
          <p>
            コードには ON の条件を書いていませんが、SQL には <code>ON `comments`.`article_id` = `articles`.`id`</code> が入りました。外部キーの列名 article_id は、Rails
            が名前の規約から決めています。<code>has_many :comments</code> の場合は、宣言したモデルの名前 Article に _id を付けた article_id です。記事5はコメントの数だけ3回現れ、コメントの無い記事7は結果に出ません。相手の無い行も残す LEFT OUTER JOIN は <code>left_outer_joins(:comments)</code>{' '}
            で作り、ON の条件は同じです。
          </p>
          <p>
            結果の行が相手の数だけ増えることは、この章の後半でもう一度問題になります。「eager_load：JOIN の1回で読む」の節では Rails が結果の行から記事を組み立てるときに、「joins との違い」の節では記事の件数を数えるときに関わります。
          </p>
          <p>次の節では著者と記事を例に、関連の宣言の書き方と、関連を通して読む・作る・削除するメソッドを見ていきます。</p>
        </>
      ),
    },
    {
      id: 'basics',
      title: '関連の基本的な使い方',
      body: (
        <>
          <p>
            この節では著者と記事を例にします。著者と記事も、1人の著者が複数の記事を書く1対多の関係です。デモの articles テーブルでは、記事側の <code>author_id</code> が著者の id を保存する<Term en="foreign key">外部キー</Term>です。
            MySQL の外部キー制約も付け、存在しない著者の id を入れられないようにしています。
          </p>
          <p>
            <code>has_many</code> や <code>belongs_to</code> は、テーブルにすでにある列を Ruby から使うための宣言で、列や制約は作りません。author_id の列と外部キー制約は、マイグレーション（テーブルの構造を変える Ruby のファイル）で作ります。
            マイグレーションを実行すると、Rails はその時点のテーブルの構造を db/schema.rb に書き出します。
            次の抜粋では、<code>create_table</code> がテーブルと列を、<code>t.index</code> が索引を、<code>add_foreign_key</code> が外部キー制約を表します。
          </p>
          <Code
            lang="ruby"
            title="db/schema.rb（デモ、抜粋）"
            code={`
create_table "articles" do |t|
  t.string "title"
  t.bigint "author_id"
  # …（ほかの列は省略）
  t.index ["author_id"], name: "index_articles_on_author_id"
end

create_table "authors" do |t|
  t.string "name", null: false
  t.string "email", null: false
  # …
end

add_foreign_key "articles", "authors"
`}
          />
          <p>
            モデルには、外部キーを持つ側に <code>belongs_to</code> を、相手の側に <code>has_many</code> を書きます。<code>belongs_to :author</code> は「自分の <code>author_id</code>{' '}
            と同じ id を持つ authors の行」を、<code>has_many :articles</code> は「<code>author_id</code> が自分の id と同じ articles の行」を相手にします。外部キーの列名は関連の名前から決まり、
            <code>belongs_to :author</code> なら <code>author_id</code> です
            <Ref n={10} />。どちらの宣言も、関連の名前と同じ名前のメソッドを定義します。<code>has_many :articles</code> を書くと <code>author.articles</code> を、<code>belongs_to :author</code> を書くと <code>article.author</code> を呼べるようになります。
          </p>
          <Code
            lang="ruby"
            title="app/models/author.rb・article.rb（デモ、抜粋）"
            code={`
class Author < ApplicationRecord
  has_many :articles
end

class Article < ApplicationRecord
  belongs_to :author, optional: true
end
`}
          />
          <Figure n="23-2" title="外部キーと関連のメソッド" caption="模式図。下段の SQL は、この節の実行結果を短く書いたもの。">
            <ForeignKeyFigure />
          </Figure>
          <h3>関連を通して読む・作る</h3>
          <p>著者を1人作り、関連のメソッドで記事を作って読みました（デモのアプリケーションで実行）。</p>
          <Code
            lang="ruby"
            code={`
author = Author.create!(name: "山田", email: "yamada@example.com")   # id は 23
author.articles.to_a      # => []
#   SELECT \`articles\`.* FROM \`articles\` WHERE \`articles\`.\`author_id\` = 23

article = author.articles.create!(title: "関連の例")
#   BEGIN
#   INSERT INTO \`articles\` (\`title\`, …, \`author_id\`, …) VALUES ('関連の例', …, 23, …)
#   COMMIT
article.author_id         # => 23

x = Article.find(article.id)
#   SELECT \`articles\`.* FROM \`articles\` WHERE \`articles\`.\`id\` = 10007 LIMIT 1
x.author.name             # => "山田"
#   SELECT \`authors\`.* FROM \`authors\` WHERE \`authors\`.\`id\` = 23 LIMIT 1

author.articles.count     # => 1
#   SELECT COUNT(*) FROM \`articles\` WHERE \`articles\`.\`author_id\` = 23
author.articles.where(title: "関連の例").to_a.size   # => 1
#   SELECT \`articles\`.* FROM \`articles\` WHERE \`articles\`.\`author_id\` = 23 AND \`articles\`.\`title\` = '関連の例'
`}
          />
          <p>
            <code>author.articles.create!</code> は、<code>author_id</code> に著者の id を入れて INSERT しました。INSERT の前後の BEGIN と COMMIT は、複数の変更をまとめて確定するための SQL で、Rails は保存の SQL を送るときに一緒に送ります（<ChapterLink n={38} section="transaction" />）。<code>author.articles</code> には、<code>where</code>{' '}
            のように条件を続けられ、<code>count</code> は件数だけを数える SQL になります。逆向きの <code>x.author</code> は、<code>x</code> の <code>author_id</code> を使って authors
            から1件を読みます。
          </p>
          <Code
            lang="ruby"
            code={`
d = author.articles.build(title: "下書き")
d.author_id     # => 23
d.persisted?    # => false（まだ保存されていない）
d.save          # => true（ここで INSERT が実行される）

n = Article.new(title: "別の書き方", author: author)
n.author_id     # => 23
`}
          />
          <p>
            <code>build</code> は、<code>author_id</code> を入れたオブジェクトを作るだけで、保存はしません。<code>create!</code> と <code>build</code> の関係は、
            <ChapterLink n={11} section="crud" />で見た <code>create!</code> と <code>new</code> の関係と同じです。<code>belongs_to</code> の側からは、<code>author:</code>{' '}
            に相手のオブジェクトを渡すと <code>author_id</code> が設定されます。
          </p>
          <h3>belongs_to の存在の検証</h3>
          <p>
            <code>belongs_to</code> は、既定で相手のレコードが存在することを検証します
            <Ref n={10} />。検証（バリデーション）は、保存する前に Rails が値を確かめる処理で、条件に合わなければ保存しません（<ChapterLink n={14} section="validation-basics" />）。デモの Comment は <code>belongs_to :article</code> なので、記事を指定しないと保存できません。
            次のコードの <code>valid?</code> は、保存せずに検証だけを実行して結果を返すメソッドで、失敗の理由は <code>errors</code> に入ります。
          </p>
          <Code
            lang="ruby"
            code={`
c = Comment.new(body: "x")
c.valid?                 # => false
c.errors.full_messages   # => ["Article must exist"]
`}
          />
          <p>
            デモの Article は、著者のいない記事も保存できるように <code>optional: true</code> を付けて、この検証を外しています。この検証が SQL を実行する場合があることは
            <ChapterLink n={14} section="validations" />で扱います。
          </p>
          <h3>親を削除するときの dependent</h3>
          <p>上で作った <code>author</code> には、記事が2件（10007 と 10008）残っています。この著者を削除しようとしました。</p>
          <Code
            lang="ruby"
            code={`
author.destroy
#   BEGIN
#   DELETE FROM \`authors\` WHERE \`authors\`.\`id\` = 23
#   ROLLBACK
# ActiveRecord::InvalidForeignKey: Mysql2::Error: Cannot delete or update a parent row:
#   a foreign key constraint fails (\`demo_development\`.\`articles\`, CONSTRAINT \`fk_rails_e74ce85cbc\`
#   FOREIGN KEY (\`author_id\`) REFERENCES \`authors\` (\`id\`))
`}
          />
          <p>
            記事が author_id で著者を指しているので、MySQL の外部キー制約が DELETE を拒否し、ActiveRecord::InvalidForeignKey という例外になりました。ROLLBACK は BEGIN の後の変更をすべて取り消す SQL で、著者も記事も残っています。外部キー制約が無いデータベースでは、この DELETE
            は成功し、存在しない著者を指す記事が残ります。著者と一緒に記事も削除するなら、<code>has_many</code> に <code>dependent: :destroy</code> を指定します。
          </p>
          <Code
            lang="ruby"
            code={`
class Author < ApplicationRecord
  has_many :articles, dependent: :destroy
end

author.destroy
#   BEGIN
#   SELECT \`articles\`.* FROM \`articles\` WHERE \`articles\`.\`author_id\` = 23
#   DELETE FROM \`articles\` WHERE \`articles\`.\`id\` = 10007 AND …
#   DELETE FROM \`articles\` WHERE \`articles\`.\`id\` = 10008 AND …
#   DELETE FROM \`authors\` WHERE \`authors\`.\`id\` = 23
#   COMMIT
`}
          />
          <p>
            <code>dependent: :destroy</code> は、著者を削除する前に記事を読み込み、1件ずつ <code>destroy</code> します（記事ごとに ActiveStorage の添付を調べる SELECT もありましたが、省略しています。ActiveStorage は画像などのファイルをレコードに添付する Rails の機能です）。1件ずつ <code>destroy</code> するので、記事のコールバック（保存や削除の前後に Rails が呼ぶメソッド。<ChapterLink n={14} section="callback-basics" />）も実行されます。その代わり、記事の数だけ SQL
            が増えます。ほかに、コールバックを実行せずに1つの DELETE で消す <code>:delete_all</code>、外部キーを NULL にする <code>:nullify</code>、記事が残っていれば例外を投げて削除しない{' '}
            <code>:restrict_with_exception</code> などがあります
            <Ref n={10} />。子のレコードを親と一緒に消してよいか、残すべきかで選びます。
          </p>
          <p>
            記事とタグのような多対多のつながりは、中間のテーブル（taggings）を通す <code>has_many :through</code> で表します（
            <ChapterLink n={13} section="through">
              この章の後の節
            </ChapterLink>
            ）。次の節からは、<code>has_many</code> や <code>belongs_to</code> が定義したメソッドが、どのオブジェクトを使い、いつ SQL を実行しているかを見ていきます。
          </p>
        </>
      ),
    },
    {
      id: 'objects',
      title: '関連を表すオブジェクト',
      body: (
        <>
          <p>
            この節に出てくるクラス名は、アプリケーションのコードには書きませんが、調査のときに目に入ります。コンソールで <code>article.comments.class</code> を調べると CollectionProxy
            を含む名前が返り、関連の読み込み中に例外が起きると、バックトレース（例外が起きるまでに呼ばれたメソッドの一覧）に <code>associations/association.rb</code>{' '}
            の行が並びます。関連の定義を表すオブジェクトを<Term en="reflection">リフレクション</Term>、レコードごとの読み込みの状態を表すオブジェクトを Association と呼びます。この2つに、has_many の <code>a.comments</code> が返す CollectionProxy を加えた3種類が、関連に関わるオブジェクトです（表の a は記事のレコードです）。
          </p>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">オブジェクト</th>
                  <th scope="col">持っている情報</th>
                  <th scope="col">作られる数</th>
                  <th scope="col">取り出し方</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">リフレクション（HasManyReflection など）</th>
                  <td>関連の定義。関連の名前、相手のモデル、外部キーの列名</td>
                  <td>モデルのクラスに、関連1つにつき1つ</td>
                  <td>
                    <code>Article.reflect_on_association(:comments)</code>
                  </td>
                </tr>
                <tr>
                  <th scope="row">Association（HasManyAssociation など）</th>
                  <td>1件のレコードの関連の状態。持ち主のレコード、読み込んだ相手、読み込み済みかどうか</td>
                  <td>レコード1件に、関連1つにつき1つ。初めて使うときに作る</td>
                  <td>
                    <code>a.association(:comments)</code>
                  </td>
                </tr>
                <tr>
                  <th scope="row">CollectionProxy</th>
                  <td>has_many の <code>a.comments</code> が返すオブジェクト。<code>where</code> などを続けられ、相手の読み込みは Association に任せる</td>
                  <td>Association 1つにつき1つ</td>
                  <td>
                    <code>a.comments</code>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <p>
            <code>has_many :comments</code> は、クラスにリフレクションを登録し、<code>comments</code>{' '}
            などのメソッドを、Rails が Article 用に作ったモジュール Article::GeneratedAssociationMethods に定義します。このモジュールは Article に include
            されているので、<code>a.comments</code> のように呼べます（<ChapterLink n={5} section="generated-methods" />）。生成された <code>comments</code> は <code>association(:comments).reader</code>{' '}
            を呼びます。<code>association</code> は、関連の名前を受け取って Association のオブジェクトを返すメソッドです。次のソースで、Association がいつ作られ、どこに保存されるかを確かめます。
          </p>
          <Code
            lang="ruby"
            title="activerecord/lib/active_record/associations.rb（53〜65行目）"
            href={`${GH}/activerecord/lib/active_record/associations.rb#L53-L65`}
            code={`
    def association(name) # :nodoc:
      association = association_instance_get(name)

      if association.nil?
        unless reflection = self.class._reflect_on_association(name)
          raise AssociationNotFoundError.new(self, name)
        end
        association = reflection.association_class.new(self, reflection)
        association_instance_set(name, association)
      end

      association
    end
`}
          />
          <ul>
            <li>
              2行目の <code>association_instance_get(name)</code> は、レコードのインスタンス変数 <code>@association_cache</code>（関連の名前をキーにしたハッシュ）から、作成済みの Association
              を取り出します。まだ作っていなければ nil を返します。
            </li>
            <li>
              nil のときだけ <code>if</code> の中へ進みます。<code>self.class._reflect_on_association(name)</code> は、クラスに登録されたリフレクションを名前で探します。
              <code>unless reflection = …</code> は、探した結果を変数 reflection に代入し、結果が nil なら中の行を実行する書き方です。宣言していない関連の名前を渡すと、ここで AssociationNotFoundError になります。
            </li>
            <li>
              <code>reflection.association_class</code> は、関連の種類に対応するクラスを返します。has_many なら HasManyAssociation です。<code>.new(self, reflection)</code>{' '}
              で持ち主のレコード（self）とリフレクションを渡して Association を作り、<code>association_instance_set</code> で <code>@association_cache</code> に保存します。
            </li>
          </ul>
          <p>
            同じレコードで2回目に呼ぶと、2行目で保存済みのオブジェクトが返るので、<code>if</code> の中は実行されません。
          </p>
          <p>
            Association は、持ち主のレコード（owner）、リフレクション、読み込んだ相手（target）、読み込み済みかどうかを持ちます
            <Ref n={1} />。<code>@association_cache</code> はレコードのインスタンス変数なので、<code>Article.find(1)</code> を2回呼んで得た2つのオブジェクトは、同じ記事でも別々の Association
            を持ちます。片方で comments を読み込んでも、もう片方は未読み込みのままです。デモのアプリケーションで、3種類のオブジェクトのクラスを確かめました。
          </p>
          <Code
            lang="ruby"
            code={`
Article.reflect_on_association(:comments).class  # => ActiveRecord::Reflection::HasManyReflection
Article.reflect_on_association(:author).class    # => ActiveRecord::Reflection::BelongsToReflection
Article.reflect_on_association(:tags).class      # => ActiveRecord::Reflection::ThroughReflection
a = Article.find(1)
a.association(:comments).class   # => ActiveRecord::Associations::HasManyAssociation
a.comments.class                 # => Comment::ActiveRecord_Associations_CollectionProxy
a.comments.is_a?(ActiveRecord::Relation)  # => true
a.comments.to_sql  # => "SELECT \`comments\`.* FROM \`comments\` WHERE \`comments\`.\`article_id\` = 1"
`}
          />
          <p>
            1〜3行目の <code>reflect_on_association</code> は、クラスに登録されたリフレクションを返します。リフレクションのクラスは関連の種類ごとに違い、<code>through:</code> を付けた tags は
            ThroughReflection です。5行目の <code>a.association(:comments)</code> は、上で読んだメソッドが作った HasManyAssociation を返します。6行目の{' '}
            <code>Comment::ActiveRecord_Associations_CollectionProxy</code> は、Rails が Comment モデル用に作った CollectionProxy のサブクラスです。
          </p>
          <p>
            <code>a.comments</code> が返す CollectionProxy は Relation のサブクラスです（<code>collection_proxy.rb</code> の 31 行目）。そのため <code>a.comments.where(...)</code>{' '}
            のように条件を続けられ、この時点ではまだ SQL を実行しません。belongs_to の <code>a.author</code> は、未読み込みなら <code>reload</code> で読み込んでから相手のレコードを返します（
            <code>singular_association.rb</code> の 7〜15 行目）。
          </p>
          <Figure n="23-3" title="関連を表すオブジェクト" caption="上の実行結果と associations.rb・association.rb を読んでまとめた模式図。">
            <ObjectsFigure />
          </Figure>
          <p>
            図 23-3 の左上がクラスに登録されたリフレクション、左下がレコードの <code>@association_cache</code>、中央が Association、右が <code>a.comments</code> と <code>a.author</code>{' '}
            の返すものです。Association が持つ「読み込み済みかどうか」は、コードを書くときに次の違いとして現れます。
          </p>
          <ul>
            <li>
              <code>a.comments.each</code> を同じレコードで2回呼んでも、SELECT は1回です。1回目に読み込んだレコードを target に保存し、2回目はそれを使います。
            </li>
            <li>
              <code>a.comments.where(...)</code> や <code>a.comments.order(...)</code> は新しい Relation を作るので、target を使わず、呼ぶたびに SELECT を実行します。
            </li>
            <li>
              読み込み済みの <code>a.comments</code> は、その後に別の処理がコメントを追加しても、読み込んだ時点の内容のままです。読み直すときは <code>a.comments.reload</code> を呼びます。
            </li>
          </ul>
          <p>
            target が未読み込みのときに相手を読み込むメソッドが、Association の <code>find_target</code> です。次のソースで、SQL を実行する前に何を判定し、読み込んだレコードに何を設定するかを確かめます。
          </p>
          <Code
            lang="ruby"
            title="activerecord/lib/active_record/associations/association.rb（260〜286行目）"
            href={`${GH}/activerecord/lib/active_record/associations/association.rb#L260-L286`}
            code={`
        def find_target(async: false)
          if violates_strict_loading?
            Base.strict_loading_violation!(owner: owner.class, reflection: reflection)
          end

          scope = self.scope
          if skip_statement_cache?(scope)
            if async
              return scope.load_async.then(&:to_a)
            else
              return scope.to_a
            end
          end

          sc = reflection.association_scope_cache(klass, owner) do |params|
            as = AssociationScope.create { params.bind }
            target_scope.merge!(as.scope(self))
          end

          binds = AssociationScope.get_bind_values(owner, reflection.chain)
          klass.with_connection do |c|
            sc.execute(binds, c, async: async) do |record|
              set_inverse_instance(record)
              set_strict_loading(record)
            end
          end
        end
`}
          />
          <p>
            find_target は、読み込みを禁止する設定の確認、相手を読む SQL の準備、SQL の実行と読み込んだレコードへの設定、の順に進みます
            <Ref n={1} />。上から順に読むと次のとおりです。
          </p>
          <ul>
            <li>
              先頭の <code>violates_strict_loading?</code> は、遅延読み込み（<code>a.author</code> のように関連を参照した時点で相手を読み込むこと）を禁止する設定に違反していないかの判定です（
              <ChapterLink n={13} section="strict-loading">
                strict_loading の節
              </ChapterLink>
              ）。違反していれば、SQL を実行する前に例外を投げます。
            </li>
            <li>
              <code>scope</code> は、この関連の相手を読む Relation です。上の実行例の <code>a.comments.to_sql</code> が返した、<code>WHERE `comments`.`article_id` = 1</code> の付いた SELECT に当たります。
            </li>
            <li>
              <code>skip_statement_cache?(scope)</code> は、<code>has_many :comments, -&gt; {'{ order(:id) }'}</code> のように関連に条件や並び順を付けた場合などに真になります。このときは{' '}
              <code>scope.to_a</code> で、ふつうの Relation と同じ手順で SQL を作って実行します。<code>async</code> は <code>load_async</code>（SQL の結果を待たずに次の処理へ進むためのメソッド）から呼ぶときの引数で、通常は false です。
            </li>
            <li>
              それ以外の場合は、<code>reflection.association_scope_cache</code> が、値の部分を差し替えられる SQL の文（ステートメントキャッシュ）を関連ごとに1回だけ作って保存します。<code>find</code> が使うものと同じ仕組みです（<ChapterLink n={12} section="finders" />
              ）。<code>binds</code> は差し替える値で、comments なら持ち主の記事の id、author なら記事の author_id です。
            </li>
            <li>
              <code>sc.execute(binds, c, …) do |record| … end</code> は SQL を実行し、結果の行から作ったレコードを1件ずつブロックに渡します。<code>c</code> は <code>klass.with_connection</code>{' '}
              がブロックに渡す、データベースとの接続です。ブロックの中の <code>set_inverse_instance(record)</code> は、読み込んだコメントの article に持ち主の記事を入れます（
              <ChapterLink n={13} section="counter-inverse">
                inverse_of の節
              </ChapterLink>
              ）。<code>set_strict_loading(record)</code> は、持ち主の strict_loading の設定を、読み込んだレコードに引き継ぎます。
            </li>
          </ul>
          <p>
            次の図はこの節で読んだ <code>association</code>、<code>reader</code>、<code>find_target</code> を、<code>a.author</code> を呼んだときに動く順に並べたものです。左の列を上から下へたどり、判定の結果が分かれると右の箱へ進みます。
          </p>
          <Figure
            title="a.author を呼んでから著者を返すまで"
            caption="模式図。associations.rb と association.rb の引用と、singular_association.rb の reader を、belongs_to の a.author を例にまとめたものです。実線の矢印は処理の流れを表します。宣言していない関連の名前で起きる AssociationNotFoundError と、関連に条件を付けたときに scope.to_a で読む経路は省略しています。"
          >
            <AuthorReaderFlowFigure />
          </Figure>
          <p>
            関連の読み込みで例外が起きたとき、バックトレースに <code>find_target</code> の行があれば、先読みしていない関連をその場で読み込んだ所で起きたと分かります。
          </p>
        </>
      ),
    },
    {
      id: 'association-lifecycle',
      title: "一対一の関連と、親を消すときの方針",
      body: (
        <>
          <p>
            1人の著者がプロフィールを最大1つだけ持つ場合のように、一方の1行に相手の行が最大1行だけ対応する関係を一対一と呼びます。この場合は <code>Author</code> に <code>has_one :author_profile</code>、<code>AuthorProfile</code> に <code>belongs_to :author</code> を書きます。
            外部キー <code>author_profiles.author_id</code> は <code>belongs_to</code> を書く側のテーブルにあります。同じ著者のプロフィールが2件作られないように、author_id には一意索引（同じ値の行を2つ保存できない索引）を置きます。次は、この構成を書いた説明用の例です（デモのアプリケーションには無いモデルです）。
          </p>
          <Code
            lang="ruby"
            title="一対一の関連の宣言と、テーブルを作るマイグレーション（説明用の例）"
            code={`
class Author < ApplicationRecord
  has_one :author_profile
end

class AuthorProfile < ApplicationRecord
  belongs_to :author
end

# マイグレーションの中
create_table :author_profiles do |t|
  t.references :author, null: false, foreign_key: true, index: { unique: true }
  t.text :bio
  t.timestamps
end
`}
          />
          <p>
            <code>has_many</code> の <code>author.articles</code> が複数のレコードを返すのに対し、<code>has_one</code> の <code>author.author_profile</code> は1件のレコードか nil を返します。
            <code>has_one</code> と書いても、author_id が同じ行を2つ INSERT することは防げません。マイグレーションの <code>t.references :author</code> は author_id の列を作る書き方で、<code>foreign_key: true</code> で外部キー制約も作ります。<code>index: {'{ unique: true }'}</code>{' '}
            が author_id に一意索引を作るので、2件目の保存をデータベースが拒否します。
          </p>
          <p>
            多対多の関係（記事とタグのように、どちらの側からも相手が複数ある関係）は、記事とタグの組を1件1行で記録する中間のテーブルで表します（<ChapterLink n={13} section="through">has_many :through の節</ChapterLink>）。宣言の書き方は2つあります。<code>has_and_belongs_to_many</code> は、中間のテーブルを使うが、中間のテーブルに対応するモデルを用意しない宣言です。中間のテーブル自体はマイグレーションで作ります。中間の行に列やメソッドを足す必要がない場合に選べます。中間の行にタグを付けた日時などの列を持たせたり、検証やメソッドを書いたりする場合は、中間のモデルを用意する <code>has_many :through</code> を使います。<Ref n={10} />
          </p>
          <p>
            親を削除するときに子をどうするかは、「関連の基本的な使い方」の節で <code>dependent: :destroy</code> を例に見ました。選択肢ごとに、設計のときに確かめることを並べます。
          </p>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th scope="col"><code>has_many</code> の <code>dependent:</code></th>
                  <th scope="col">親の削除時</th>
                  <th scope="col">設計で確かめること</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row"><code>:destroy</code></th>
                  <td>子ごとに <code>destroy</code> を呼ぶ</td>
                  <td>子のコールバックや孫の削除も必要か</td>
                </tr>
                <tr>
                  <th scope="row"><code>:delete_all</code></th>
                  <td>子をまとめて削除する</td>
                  <td>子のコールバックを実行しなくてよいか。孫のテーブルの外部キー制約で失敗しないか</td>
                </tr>
                <tr>
                  <th scope="row"><code>:nullify</code></th>
                  <td>子を残し、外部キーを <code>NULL</code> にする</td>
                  <td>DB が <code>NULL</code> を許可するか</td>
                </tr>
                <tr>
                  <th scope="row"><code>:restrict_with_error</code></th>
                  <td>子があれば親にエラーを付けて削除を中止する</td>
                  <td>利用者に残っている理由を示せるか</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p>
            どれを選ぶかは、子が親なしで意味を持つかで決まります。記事とコメントのように、親を消したら子も不要になる関連では <code>:destroy</code> や <code>:delete_all</code> を選びます。記事と著者のように、著者を消しても記事は残したい関連では <code>:nullify</code> や <code>:restrict_with_error</code> を選びます。
            <code>dependent</code> は親を削除するときの子の扱いを決める指定なので、親の側（<code>has_many</code> や <code>has_one</code> を書く側）に書きます。
          </p>
          <p>
            <code>dependent: :destroy</code> は Rails のコールバックとして動くので、<code>author.destroy</code> を呼んだときだけ働きます。<code>Author.where(...).delete_all</code> や、MySQL に直接送った DELETE
            では働きません。これに対して、DB の <code>ON DELETE CASCADE</code> は外部キー制約に付ける指定で、親の行が削除されると、MySQL がその行を指す子の行も削除します。マイグレーションでは{' '}
            <code>add_foreign_key :articles, :authors, on_delete: :cascade</code> と書きます。
          </p>
          <ul>
            <li><code>ON DELETE CASCADE</code> は、SQL で直接削除した場合も含めて、どの経路で親を削除しても働きます。MySQL が子の行を消すので、子のモデルのコールバックは実行されません。</li>
            <li><code>dependent: :destroy</code> は、子のモデルのコールバックを実行できます。ただし、<code>author.destroy</code> のようにモデルを通して削除したときだけ働きます。</li>
          </ul>
          <p>
            子を消すときにコールバックで実行したい処理があるか、Rails を通さない削除でも子を残さないようにしたいかで使い分けます。<Ref n={10} /><Ref n={14} />
          </p>
        </>
      ),
    },
    {
      id: 'through',
      title: 'has_many :through',
      body: (
        <>
          <p>
            1件の記事には複数のタグが付き、1つのタグは複数の記事に付きます。1つの列には id を1つしか入れられないので、この多対多の関係は articles と tags のどちらに外部キーを置いても表せません。そこで中間のテーブル
            taggings を作り、「どの記事にどのタグが付いているか」を1件1行で保存します。taggings の行は、article_id と tag_id の2つの外部キーを持ちます。
          </p>
          <Code
            lang="ruby"
            title="中間のテーブルを通す関連の宣言（Article はデモの抜粋。Tagging と Tag はこの関連に必要な宣言を書いた例）"
            code={`
class Article < ApplicationRecord
  has_many :taggings
  has_many :tags, through: :taggings
end

class Tagging < ApplicationRecord
  belongs_to :article
  belongs_to :tag
end

class Tag < ApplicationRecord
  has_many :taggings
end
`}
          />
          <p>
            <code>has_many :tags, through: :taggings</code> は、「自分の taggings をたどり、それぞれの tag を集めたもの」を tags という関連にする宣言です。<code>through:</code> に書く名前は、同じモデルに宣言した関連の名前（ここでは{' '}
            <code>has_many :taggings</code>）です。
          </p>
          <p>
            <code>has_many :tags, through: :taggings</code> は、中間のテーブルを JOIN して相手を読み込みます。リフレクションは ThroughReflection です。「関連を表すオブジェクト」の節の <code>a</code>（<code>Article.find(1)</code>）で、タグを読み込みました。
          </p>
          <Code
            lang="text"
            code={`
a.tags.to_a
  [Tag Load] SELECT \`tags\`.* FROM \`tags\` INNER JOIN \`taggings\` ON \`tags\`.\`id\` = \`taggings\`.\`tag_id\`
             WHERE \`taggings\`.\`article_id\` = 1
`}
          />
          <p>
            SQL は1回です。FROM は相手の tags で、<code>INNER JOIN `taggings` ON `tags`.`id` = `taggings`.`tag_id`</code> が、タグと、そのタグを指す taggings の行をつなぎます。
            <code>WHERE `taggings`.`article_id` = 1</code> が、記事1の taggings だけに絞ります。SELECT するのは <code>`tags`.*</code> なので、返るのは Tag のレコードです。記事にタグを付ける{' '}
            <code>a.tags &lt;&lt; tag</code> は、taggings に行を1つ INSERT します。
          </p>
          <p>
            through の関連を preload すると（preload は関連をまとめて先に読み込む方法で、
            <ChapterLink n={13} section="preload">
              後の節
            </ChapterLink>
            で扱います）、まず中間の taggings を、次に tags を、それぞれ IN で読み込みます。
          </p>
          <p>
            デモの taggings テーブルには、<code>(article_id, tag_id)</code>{' '}
            の2列を組にした一意の複合索引があります。一意なので、同じ記事に同じタグを付ける行を2つ保存することはできません。この索引は article_id を先頭の列にしているので、<code>WHERE taggings.article_id = ?</code> の検索にも使えます（<ChapterLink n={37} section="composite-index" />）。
          </p>
        </>
      ),
    },
    {
      id: 'polymorphic-association',
      title: "複数種類のモデルを指す関連",
      body: (
        <>
          <p>
            記事にもコメントにも「いいね」のようなリアクションを付けたいとします。<code>belongs_to :article</code> と書くと、相手は記事に決まり、コメントを指せません。そこで reactions テーブルに、対象のモデルのクラス名を入れる <code>reactable_type</code> と、対象の行の id を入れる <code>reactable_id</code> の2つの列を置きます。
            このように、型を表す列と id の列の2つで、行ごとに違うモデルを指せる関連を<Term en="polymorphic association">ポリモーフィック関連</Term>と呼びます。Rails はこの2つの値を見て、どのモデルのどの行を読むかを決めます。<Ref n={10} />
          </p>
          <Code
            lang="text"
            title="reactions テーブルの行の例（説明用）"
            code={`
+----+-----------+----------------+--------------+
| id | author_id | reactable_type | reactable_id |
+----+-----------+----------------+--------------+
|  1 |         3 | Article        |            5 |
|  2 |         3 | Comment        |          727 |
+----+-----------+----------------+--------------+
`}
          />
          <p>
            reactable_type には、対象のモデルのクラス名が文字列で入ります。id が 1 の行は id が 5 の記事へのリアクション、id が 2 の行は id が 727 のコメントへのリアクションです。記事用とコメント用に2つのテーブルを作らず、1つの
            reactions テーブルで両方を扱えます。モデルの宣言は次のとおりです。
          </p>
          <Code
            lang="ruby"
            title={"一つの関連を記事とコメントで使う"}
            code={`
class Reaction < ApplicationRecord
  belongs_to :author
  belongs_to :reactable, polymorphic: true
end

class Article < ApplicationRecord
  has_many :reactions, as: :reactable, dependent: :destroy
end

class Comment < ApplicationRecord
  has_many :reactions, as: :reactable, dependent: :destroy
end
`}
          />
          <p>
            <code>belongs_to :reactable, polymorphic: true</code> は、相手のモデルを1つに決めず、reactable_type と reactable_id の2つの列で相手を決める宣言です。相手の側の{' '}
            <code>has_many :reactions, as: :reactable</code> の <code>as:</code> には、その <code>belongs_to</code> の名前を書きます。読むときの条件は次のようになります。
          </p>
          <ul>
            <li>
              <code>reaction.reactable</code> は、reactable_type が Article なら articles テーブルから、Comment なら comments テーブルから、id が reactable_id の行を読みます。
            </li>
            <li>
              <code>article.reactions</code> は、reactions テーブルを <code>reactable_type = 'Article' AND reactable_id = 5</code> のように、型と ID の両方の条件で読みます。型の条件が無いと、id が 5
              のコメントへのリアクションも混ざるためです。
            </li>
          </ul>
          <p>
<code>article.reactions</code> は型と ID の2つの条件で探すので、reactable_type と reactable_id の複合索引を置きます。マイグレーションで <code>t.references :reactable, polymorphic: true</code> と書くと、2つの列とこの複合索引が作られます。同じ著者が同じ対象へ1回だけ反応できる仕様なら、<code>[author_id, reactable_type, reactable_id]</code> に一意索引を置きます。
          </p>
          <p>
            ポリモーフィック関連には、通常の関連に無い制限があります。
          </p>
          <ul>
            <li>
              外部キー制約は「この列は articles の id を指す」のように相手のテーブルを1つに決めて書きます。reactable_id が指すテーブルは行ごとに違うので、外部キー制約を付けられず、存在しない記事の id を reactable_id に入れても MySQL は拒否しません。存在しない行を指す値を DB で確実に拒否したい場合は、記事用とコメント用に別の中間テーブルを作り、それぞれに外部キー制約を付ける方法を検討します。
            </li>
            <li>
              reactable_type にはクラス名が保存されているので、Article を別の名前に変えるときは、保存済みの行の値も新しい名前に更新する必要があります。
            </li>
            <li>
              一覧を読むときに関連の相手もまとめて読んでおく先読み（<ChapterLink n={13} section="n-plus-one">次の節</ChapterLink>で扱います）では、対象の型ごとに問い合わせが分かれます。たとえば reactions の一覧で <code>preload(:reactable)</code> を使うと、相手を読む SELECT は記事用とコメント用に分かれます。型の種類が多いと問い合わせも増えるので、ログで確かめます。<Ref n={10} /><Ref n={15} />
            </li>
          </ul>
          <p>
            次の図で関連の種類を選ぶと、一対一・多対多・ポリモーフィックのそれぞれで、どのテーブルのどの列が相手の主キーを指すかを比べられます。
          </p>
          <AssociationFigure />
        </>
      ),
    },
    {
      id: 'n-plus-one',
      title: 'N+1 問題',
      body: (
        <>
          <p>
            記事の一覧に著者名を表示する場面を考えます。記事の行には著者の id（author_id）しか無く、著者名は authors テーブルにあります。
            <code>belongs_to :author</code> の関連（<ChapterLink n={13} section="basics">「関連の基本的な使い方」の節</ChapterLink>）があれば、著者は <code>article.author</code> で読めます。
            このとき著者がまだ読み込まれていなければ、Rails はその時点で著者を読む SQL を実行します。
            このように、関連の相手を参照した時点で読み込むことを<Term en="lazy loading">遅延読み込み</Term>と呼びます。
          </p>
          <p>
            遅延読み込みなら、関連を参照しない画面で余分な SQL を送らずに済みます。一方、一覧のループの中で参照すると、記事ごとに SQL が実行されます。
            記事ごとに著者が異なり、ほかに再利用できる結果も無いなら、3件の記事で次のような問い合わせが起きます。
          </p>
          <Code lang="text" title="記事3件の著者を別々に取得する場合" code={`1回目: 一覧の記事3件を取得
2回目: 1件目の記事の著者を取得
3回目: 2件目の記事の著者を取得
4回目: 3件目の記事の著者を取得`} />
          <p>
            一覧を取得する1回に、記事の件数 N と同じ回数の問い合わせが加わり、合計 N+1 回になります。これを<Term en="N+1 queries">N+1 問題</Term>と呼びます。
            1件ずつ表示する Ruby のループが短くても、SQL の回数はデータの件数に合わせて増えます。
          </p>
          <p>
            SQL を1回実行するたびに、アプリケーションは MySQL に SQL を送り、結果が返るまで待ちます。このやり取りを往復と呼びます。
            1回の往復は短くても、記事が100件なら、著者を読む往復も100回になり、その分だけ応答時間が長くなります
            <Ref n={8} />。
          </p>
          <p>
            デモのアプリケーションで、公開済みの記事5件の著者名を表示するコードを実行しました。開発環境では、実行した SQL がログに1行ずつ出ます。下の実行例の <code>[Article Load]</code> は Article の、<code>[Author Load]</code> は Author のレコードを読み込んだ SQL という意味です。
          </p>
          <Code
            lang="text"
            code={`
Article.where(status: :published).limit(5).each { |x| x.author&.name }   # SQL 6回
  [Article Load] SELECT \`articles\`.* FROM \`articles\` WHERE \`articles\`.\`status\` = 1 LIMIT 5
  [Author Load]  SELECT \`authors\`.* FROM \`authors\` WHERE \`authors\`.\`id\` = 15 LIMIT 1
  [Author Load]  SELECT \`authors\`.* FROM \`authors\` WHERE \`authors\`.\`id\` = 14 LIMIT 1
  [Author Load]  SELECT \`authors\`.* FROM \`authors\` WHERE \`authors\`.\`id\` = 9 LIMIT 1
  [Author Load]  SELECT \`authors\`.* FROM \`authors\` WHERE \`authors\`.\`id\` = 6 LIMIT 1
  [Author Load]  SELECT \`authors\`.* FROM \`authors\` WHERE \`authors\`.\`id\` = 20 LIMIT 1
`}
          />
          <p>
            <code>x.author&amp;.name</code> の <code>&amp;.</code> は、author が nil のとき（著者のいない記事）に name を呼ばず nil を返す Ruby の書き方です。ログの1行目が記事5件の SELECT で、2〜6行目は{' '}
            <code>WHERE `authors`.`id` =</code> の後の値だけが違う同じ形の SELECT です。この5行は、<code>each</code> のブロックが <code>x.author</code> を呼ぶたびに1行ずつ出ました。
          </p>
          <p>
            このログでは N が5で、一覧の1回と著者の5回を合わせて SQL が6回です。対策は、一覧を読み込むときに、後で使う関連もまとめて読み込んでおくことです。これを<Term en="eager loading">先読み</Term>と呼びます。Rails
            には先読みの方法として preload、eager_load、includes の3つがあります。
          </p>
          <Figure n="23-4" title="読み込み方式と SQL の回数" caption="デモのアプリケーション（MySQL 8.4.13）で、公開済みの記事5件と著者を読み込んだときの SQL。">
            <StrategiesFigure />
          </Figure>
          <p>
            図 23-4 の上段は先読みをしない場合で、記事ごとに著者を取得しています。中段の preload は、必要な著者を1回の SELECT でまとめて取得します。下段の eager_load は、記事と著者を JOIN で同時に取得します。
            著者がすべて異なり、関連をまだ読み込んでいない場合、記事20件なら21回、100件なら101回になります。
            これは仕組みから求めた回数で、新たな実測値ではありません。クエリキャッシュ（同じリクエストの中で、同じ SELECT の結果を再利用する仕組み。<ChapterLink n={12} section="query-cache" />）や取得対象によって実際の回数は変わりますが、「一覧の件数に応じて追加の問い合わせが増える」点に注目します。
            <Ref n={8} />
          </p>
          <h3>一覧画面に必要な関連の指定</h3>
          <p>
            次のコードは、記事のタイトルと著者名を並べる画面の例です。ビューは HTML を作るテンプレートで、詳しい仕組みは<ChapterLink n={16} />で扱います。
            著者名を表示する行で SQL が実行されるため、コントローラーだけを見ると N+1 を見落とします。
          </p>
          <Code lang="ruby" title="修正前：コントローラーで記事だけを取得する" code={`
@articles = Article.where(status: :published).order(:id).limit(20)
`} />
          <Code lang="erb" title="一覧のビュー：各記事の著者名を表示する" code={`
<% @articles.each do |article| %>
  <p><%= article.title %> — <%= article.author&.name %></p>
<% end %>
`} />
          <Code lang="ruby" title="修正後：表示に必要な著者をまとめて読み込む" code={`
@articles = Article.where(status: :published)
                   .order(:id).limit(20).preload(:author)
`} />
          <p>
            ビューのコードは同じです。記事を読み込むときに著者も取得済みになるので、各行の author を参照するための追加 SQL が不要になります。
            この単純な belongs_to の例では、記事が1件以上あり著者も存在するとき、記事の取得と著者の取得の計2回です。
            preload の内部処理と、includes・eager_load との違いは次の各節で説明します。
          </p>
          <Callout kind="note">
            <p>
              SQL の回数だけを最小にすればよいわけではありません。不要な関連まで読み込むと、取得する行数とメモリー使用量が増えます。
              表示に必要な関連だけを指定し、一覧の件数にも上限を設けます。JOIN では結果の行が増えることもあるため、回数に加えて処理時間や取得量を確認します。
            </p>
          </Callout>
        </>
      ),
    },
    {
      id: 'preload',
      title: 'preload：別の SELECT でまとめて読む',
      body: (
        <>
          <p>
            Rails の中で preload の処理を始めるのは、Relation が記事のレコードを作った直後に呼ぶ <code>preload_associations</code> です（呼び出し元の <code>exec_queries</code> は{' '}
            <ChapterLink n={12} section="load" />）。次のソースでは、<code>preload</code> に渡した関連と、JOIN を使わないと判定された <code>includes</code> の関連が、どちらもここで読み込まれることを確かめます。
          </p>
          <Code
            lang="ruby"
            title="activerecord/lib/active_record/relation.rb（1349〜1356行目）"
            href={`${GH}/activerecord/lib/active_record/relation.rb#L1349-L1356`}
            code={`
    def preload_associations(records) # :nodoc:
      preload = preload_values
      preload += includes_values unless eager_loading?
      scope = strict_loading_value ? StrictLoadingScope : nil
      preload.each do |associations|
        ActiveRecord::Associations::Preloader.new(records: records, associations: associations, scope: scope).call
      end
    end
`}
          />
          <ul>
            <li>
              2行目の <code>preload_values</code> は、<code>preload(:author)</code> で指定した関連の一覧です。
            </li>
            <li>
              3行目は、<code>eager_loading?</code> が偽のとき、<code>includes</code> で指定した関連（<code>includes_values</code>）も加えます。<code>eager_loading?</code> は includes の関連を JOIN で読むかどうかの判定で、<ChapterLink n={13} section="includes">includes の判定の節</ChapterLink>で読みます。
            </li>
            <li>
              5〜7行目で、関連ごとに Preloader を作り、<code>call</code> で読み込みを実行します。Preloader に渡す4行目の <code>scope</code> は、Relation に strict_loading（<ChapterLink n={13} section="strict-loading">後の節</ChapterLink>）が指定されているときだけ StrictLoadingScope になり、それ以外は nil です。
            </li>
          </ul>
          <p>
            Preloader は、読み込んだ記事の <code>author_id</code> を集め、<code>scope.where(association_key_name =&gt; keys)</code> で相手をまとめて読み込みます（
            <code>associations/preloader/association.rb</code> の 41〜57 行目）。読み込んだ著者は、各記事の Association（記事ごとに関連の読み込み状態を持つオブジェクト。<ChapterLink n={13} section="objects">「関連を表すオブジェクト」の節</ChapterLink>）に、読み込んだ相手（target）として入れられ、読み込み済みになります
            <Ref n={2} />。読み込み済みの関連を参照しても SQL は実行されないので、ループの中で <code>x.author</code> を呼んでも SQL は増えません。
          </p>
          <Code
            lang="text"
            code={`
Article.where(status: :published).limit(5).preload(:author).each { |x| x.author&.name }   # SQL 2回
  [Article Load] SELECT \`articles\`.* FROM \`articles\` WHERE \`articles\`.\`status\` = 1 LIMIT 5
  [Author Load]  SELECT \`authors\`.* FROM \`authors\` WHERE \`authors\`.\`id\` IN (15, 14, 9, 6, 20)
`}
          />
          <p>
            次の図は記事を読んでから各記事の author が読み込み済みになるまでを、①から④の順に並べたものです。上の段に①から③の処理を、下の段に読み込んだ記事と著者を並べています。下の段の破線の矢印は④で記事と著者を対応付けた結果を表します。
          </p>
          <Figure
            title="preload が著者を各記事に入れるまで"
            caption="模式図。author_id と著者の id は、上の実行結果（SQL 2回）の値です。破線の矢印は記事の author の target が指す著者を表します。"
          >
            <PreloadAssignFigure />
          </Figure>
          <p>
            preload の SQL はテーブルごとに独立しているので、各 SQL は単純です。その代わり、記事を読む SQL には authors テーブルが入らないので、著者名のような関連のテーブルの条件で記事を絞り込むことはできません。
            IN に入る値の数は最大で記事の件数になります（重複は除かれます）。数万件の記事をまとめて読み込むと大きな IN
            になるので、その場合は <code>find_each</code>（レコードを一定の件数ずつ区切って読むメソッド）などで件数を区切ります。
          </p>
        </>
      ),
    },
    {
      id: 'eager-load',
      title: 'eager_load：JOIN の1回で読む',
      body: (
        <>
          <p>
            デモのアプリケーションで、<code>eager_load(:author)</code> に著者名の条件と LIMIT 3 を付けたときに生成された SQL は次のとおりです（列の一部を省略）。
          </p>
          <Code
            lang="sql"
            code={`
SELECT \`articles\`.\`id\` AS t0_r0, \`articles\`.\`title\` AS t0_r1, ...（articles の残りの列）,
       \`authors\`.\`id\` AS t1_r0, \`authors\`.\`name\` AS t1_r1, ...（authors の残りの列）
FROM \`articles\` LEFT OUTER JOIN \`authors\` ON \`authors\`.\`id\` = \`articles\`.\`author_id\`
WHERE \`authors\`.\`name\` = '著者3' LIMIT 3
`}
          />
          <p>
            どのテーブルのどの列かを区別するため、すべての列に <code>t0_r0</code>（0番目のテーブルの0番目の列）のような別名（SQL の AS で結果の列に付ける名前）が付きます。結果の行からレコードを組み立てるのは、Rails の JoinDependency
            というクラスです。JoinDependency は別名を手がかりに、1行の列を記事の分と著者の分に分けてそれぞれのレコードを作り、記事の author に著者を入れます。
          </p>
          <p>
            記事と著者が1つの SQL に入るので、上の <code>WHERE `authors`.`name` = '著者3'</code> のように、関連のテーブルの列を WHERE や ORDER BY に使えます。これが preload に無い eager_load の利点です。
          </p>
          <p>
            一方、has_many の関連を eager_load すると、記事1件に対してコメントの数だけ行ができます。JoinDependency は記事の id が同じ行を1件の記事にまとめます。SQL が1回で済んでも、転送する行の数と Ruby での組み立ての手間は、コメントの数に応じて増えます。
          </p>
          <p>
            行が増えることは LIMIT にも影響します。LIMIT は結果の行の数を制限します。仮に JOIN の SQL にそのまま <code>LIMIT 3</code> を付けると、記事1にコメントが3件ある場合、3行がすべて記事1の行になり、記事が1件しか取れないことがあります。デモのアプリケーションで <code>eager_load(:comments).limit(3)</code> を実行すると、Rails は SQL を2回に分けました。
          </p>
          <Code
            lang="text"
            code={`
Article.where(id: [1, 2, 3, 4, 5]).eager_load(:comments).limit(3).to_a
  [SQL] SELECT DISTINCT \`articles\`.\`id\` FROM \`articles\` LEFT OUTER JOIN \`comments\` ON ...
        WHERE \`articles\`.\`id\` IN (1, 2, 3, 4, 5) LIMIT 3
  [Article Eager Load] SELECT ...（列の別名）... FROM \`articles\` LEFT OUTER JOIN \`comments\` ON ...
        WHERE \`articles\`.\`id\` IN (1, 2, 3, 4, 5) AND \`articles\`.\`id\` IN (1, 2, 3)
`}
          />
          <p>まず DISTINCT（同じ値の行を1行にまとめる指定）で記事の id を3件決め、その id で本体の SELECT を絞っています。</p>
          <Figure n="23-5" title="JOIN の結果の行とレコード" caption="模式図。下段の SQL はデモのアプリケーションでの実測（列の別名は省略）。">
            <JoinRowsFigure />
          </Figure>
        </>
      ),
    },
    {
      id: 'includes',
      title: 'includes の判定',
      body: (
        <>
          <p>
            <code>includes(:author)</code> は、preload と eager_load のどちらで著者を読むかを、Relation に付いたほかの指定を見て Rails が選ぶメソッドです。おおまかには、authors テーブルを JOIN する必要がある指定が付いていれば eager_load、なければ preload になります。
            たとえば記事一覧に著者名も出すために <code>includes(:author)</code> を付けた場合、「公開記事だけ」に絞るなら preload、「著者名が『著者3』の記事だけ」に絞るなら eager_load になります。
            この選択をしているのが、Relation の <code>eager_loading?</code> です。次のソースで、どの条件のときに JOIN で読むかを確かめます。
          </p>
          <Code
            lang="ruby"
            title="activerecord/lib/active_record/relation.rb（1266〜1270行目）"
            href={`${GH}/activerecord/lib/active_record/relation.rb#L1266-L1270`}
            code={`
    def eager_loading?
      @should_eager_load ||=
        eager_load_values.any? ||
        includes_values.any? && (joined_includes_values.any? || references_eager_loaded_tables?)
    end
`}
          />
          <p>
            3行目は、<code>eager_load</code> を直接指定していれば真です。4行目は、<code>includes</code> を指定したうえで、次のどちらかに当てはまれば真です
            <Ref n={3} />。真なら eager_load、偽なら preload で読みます。
          </p>
          <ul>
            <li>includes の関連が <code>joins</code> にも指定されている（<code>joined_includes_values</code>）。</li>
            <li><code>references</code> に、まだ JOIN していないテーブルの名前が入っている（<code>references_eager_loaded_tables?</code>）。</li>
          </ul>
          <p>
            <code>references</code> は、そのテーブルを SQL の条件などで参照することを Rails に伝えるメソッドです。自分で書くこともできますが、<code>where(authors: {'{ name: "著者3" }'})</code> のように関連のテーブル名をキーにしたハッシュで条件を書くと自動で追加されます。デモのアプリケーションでの結果は次のとおりです。
          </p>
          <Code
            lang="ruby"
            code={`
Article.includes(:author).where(authors: { name: "著者3" }).references_values  # => ["authors"]
Article.includes(:author).where(authors: { name: "著者3" }).eager_loading?     # => true
Article.includes(:author).where(status: :published).eager_loading?            # => false
Article.includes(:author).references(:authors).eager_loading?                 # => true
Article.includes(:author).order("authors.name").eager_loading?                # => true
`}
          />
          <Figure n="23-6" title="includes がどちらになるか" caption="Rails 8.1.4.1 の relation.rb の eager_loading? と、デモでの実行結果をまとめた図。">
            <IncludesFigure />
          </Figure>
          <p>
            実行例の2行目では、記事を選ぶ時点で <code>authors.name</code> が必要です。結果の <code>true</code> は、authors テーブルを JOIN して読み込むという意味です。
            3行目の公開状態は <code>articles</code> だけで判定でき、結果は <code>false</code> です。この場合も著者は先読みされます。まず記事を取得し、そこに含まれる著者を別の SELECT でまとめて取得します。
            SQL の形を決めておきたい場合は、<code>preload</code> か <code>eager_load</code> を明示します。
          </p>
        </>
      ),
    },
    {
      id: 'joins',
      title: 'joins との違い',
      body: (
        <>
          <p>
            <code>joins</code> は INNER JOIN を付けるだけで、関連のレコードは読み込みません。関連のテーブルの条件で絞り込むためのものです。
          </p>
          <Code
            lang="text"
            code={`
Article.joins(:author).where(authors: { name: "著者3" }).limit(2).each { |x| x.author&.name }   # SQL 3回
  [Article Load] SELECT \`articles\`.* FROM \`articles\` INNER JOIN \`authors\` ON \`authors\`.\`id\` = \`articles\`.\`author_id\`
                 WHERE \`authors\`.\`name\` = '著者3' LIMIT 2
  [Author Load]  SELECT \`authors\`.* FROM \`authors\` WHERE \`authors\`.\`id\` = 3 LIMIT 1
  [Author Load]  SELECT \`authors\`.* FROM \`authors\` WHERE \`authors\`.\`id\` = 3 LIMIT 1
`}
          />
          <p>
            1つ目の SQL が SELECT するのは <code>`articles`.*</code> だけなので、JOIN した著者の列は結果に含まれず、記事の author も読み込み済みになりません。そのため <code>author</code> を読むと、記事ごとにもう一度 SELECT が実行されました。絞り込みと読み込みの両方が必要なら、
            <code>joins(:author).preload(:author)</code> や <code>eager_load(:author)</code> を使います。
          </p>
          <p>
            has_many を joins すると、相手の件数だけ行が増えます（<ChapterLink n={36} section="join" />
            ）。デモのアプリケーションでは、<code>Article.where(id: 1..5).joins(:comments).count</code> が 6、<code>.distinct.count</code> が 2 でした。件数を数えるときは{' '}
            <code>distinct</code> を付けるか、<code>where(id: Comment.select(:article_id))</code> のようなサブクエリにします（<ChapterLink n={36} section="subquery" />
            ）。
          </p>
        </>
      ),
    },
    {
      id: 'counter-inverse',
      title: 'counter_cache と inverse_of',
      body: (
        <>
          <p>
            記事の一覧に各記事のコメント数を表示するとき、記事ごとに COUNT の SQL を実行すると、記事の数だけ SQL が増えます。counter_cache は、子の件数を親の行の列に保存しておき、数えずに読めるようにする機能です。
            デモの Comment には <code>belongs_to :article, counter_cache: true</code> を指定しており、articles テーブルの <code>comments_count</code>{' '}
            列にコメントの数が保存されます。コメントがまだ読み込まれていなければ、<code>a.comments.size</code> は次の <code>count_records</code> で件数を求めます。
          </p>
          <Code
            lang="ruby"
            title="activerecord/lib/active_record/associations/has_many_association.rb（80〜85行目）"
            href={`${GH}/activerecord/lib/active_record/associations/has_many_association.rb#L80-L85`}
            code={`
        def count_records
          count = if reflection.has_active_cached_counter?
            owner.read_attribute(reflection.counter_cache_column).to_i
          else
            scope.count(:all)
          end
`}
          />
          <p>
            <code>has_active_cached_counter?</code> が真（counter_cache を指定していて、その列を使える）なら、owner（記事）の <code>comments_count</code> の値を返し、偽なら COUNT の SQL を実行します。
            実測では、<code>a.comments.size</code> は SQL を実行せず、<code>a.comments.count</code> は <code>SELECT COUNT(*) FROM `comments` WHERE `comments`.`article_id` = 1</code>{' '}
            を実行しました。<code>count</code> は常にデータベースに数えさせ、<code>size</code> は counter_cache や読み込み済みの target を使い、<code>length</code>{' '}
            は全件を読み込みます
            <Ref n={4} />。
          </p>
          <p>
            counter_cache の列は、コメントの作成・削除のときに Rails が UPDATE で増減します。<code>insert_all</code> や、<code>Comment.where(...).delete_all</code> のような Relation の <code>delete_all</code>{' '}
            ではコールバックが動かないので、列の値がずれます（<ChapterLink n={14} section="skip" />）。関連を通した <code>article.comments.delete_all</code> は列を更新します。
          </p>
          <p>
            <code>a.comments</code> で読み込んだコメントから <code>comment.article</code> で記事に戻るとき、持ち主の記事 a はすでに読み込んであります。実際に <code>a.comments.first.article</code> は、記事を読み込む SQL を実行しませんでした。has_many と belongs_to の名前が対応している場合、Rails は逆向きの関連を自動で見つけ（
            <code>Article.reflect_on_association(:comments).inverse_of.name</code> は <code>:article</code>）、読み込んだコメントの <code>article</code> に持ち主の記事を入れておきます。
            Rails ガイドによると、<code>:through</code> や <code>:foreign_key</code> を指定した関連や、相手側にスコープ（<code>-&gt; {'{ … }'}</code> で付けた条件）がある関連では自動で見つからないので、その場合は <code>inverse_of:</code> を明示します
            <Ref n={7} />。
          </p>
          <p>既存のデータに件数列を追加すると、列の初期値と実際の子の件数が異なります。<code>Article.reset_counters(article.id, :comments)</code> で対象記事の関連を数え直せます。大量の記事では小分けにし、並行更新とのずれがないことを確認してから一覧の表示に利用します。</p>
        </>
      ),
    },
    {
      id: 'n-plus-one-check',
      title: 'N+1 の見つけ方と先読みしても残る問い合わせ',
      body: (
        <>
          <p>N+1 の候補を自動で見つけて知らせる gem に Bullet があります。Bullet の設定とテストでの利用は、<ChapterLink n={28} section="bullet" />で説明します。この節では、SQL ログを読んで N+1 を見つける手順と、先読みしても残る問い合わせを扱います。</p>
          <h3>修正前後で同じ画面の SQL を比べる</h3>
          <p>
            SQL ログで、同じ形の SELECT が id などの値だけを変えて繰り返されていないか調べます。
            一覧の表示件数を増やしたとき、その SELECT も増えるなら、ループの中で取得している箇所を探します。
            ビューや、その中から呼ぶメソッドも確認対象です。各 SQL が短時間で終わる場合でも、合計の待ち時間は増えるため、遅い SQL だけを記録するログでは見逃すことがあります。
          </p>
          <ol>
            <li>著者が異なる記事など、追加の問い合わせが現れるデータで、同じ一覧を少ない件数と多い件数で表示する。</li>
            <li>繰り返す SELECT と、その取得結果を使っているコードを対応付ける。</li>
            <li>必要な関連をまとめて読み込むよう変更し、同じデータ・表示条件で再確認する。</li>
            <li>繰り返しが減ったことに加え、表示内容が変わっていないこと、不要なデータを大量に取得していないことを確認する。</li>
          </ol>
          <p>
            同じ著者ばかりのデータでは、<ChapterLink n={12} />のクエリキャッシュによって、問い合わせの結果が再利用されることがあります。
            ログの CACHE 表示を区別し、著者が異なる場合も確かめます。コンソールで同じ記事オブジェクトを使い回すと、その関連が読み込み済みになっている場合もあるので、比較ごとに記事の取得からやり直します。
            SQL の時間などを集める計測の仕組みは<ChapterLink n={22} section="notifications" />で説明します。
          </p>
          <h3>関連の先読み後の count</h3>
          <Code lang="ruby" title="コメントを先読みしても、記事ごとの COUNT が残る例" code={`
articles = Article.order(:id).limit(20).preload(:comments)
articles.each do |article|
  puts article.comments.count
end
`} />
          <p>
            引数やブロックのない count は、データベースに件数を問い合わせます。読み込み済みのコメントを数えたいなら size を使います。
            ただし件数しか表示しない画面で、全コメントを読み込んで数えるのは無駄です。<ChapterLink n={13} section="counter-inverse">counter_cache</ChapterLink> を使うか、次のように記事ごとの件数をまとめて集計します。
            <Ref n={4} /><Ref n={9} />
          </p>
          <Code lang="ruby" title="件数だけが必要な場合：表示する記事の分をまとめて集計する例" code={`
articles = Article.order(:id).limit(20).to_a
counts = Comment.where(article_id: articles.map(&:id))
                .group(:article_id).count
articles.each do |article|
  puts counts.fetch(article.id, 0)
end
`} />
          <p>
            group(:article_id).count は、記事の id をキー、コメント数を値とするハッシュを返します（GROUP BY の SQL は <ChapterLink n={36} section="group-by" />
            ）。コメントがない記事は集計結果に含まれないので、fetch の第2引数で 0 を使います。
            コメント本文のレコードを作らず、一覧全体の件数をまとめて取得できます。
          </p>
          <h3>先読みする関連と実際に使う関連の一致</h3>
          <Code lang="ruby" title="並び順を後から加えると、別の問い合わせになる例" code={`
Article.preload(:comments).limit(20).each do |article|
  article.comments.order(:created_at).each { |comment| puts comment.id }
end
`} />
          <p>
            preload(:comments) が読み込んだものと、order で新しく組み立てた Relation は別です。上のコードは、記事ごとに並べ替え用の SQL を実行します。
            この順序で繰り返し使うなら、順序を持つ関連を定義し、その関連を先読みして参照する方法があります。
          </p>
          <Code lang="ruby" title="並び順を関連に定義する例" code={`
class Article < ApplicationRecord
  has_many :chronological_comments,
           -> { order(:created_at, :id) },
           class_name: "Comment", foreign_key: :article_id
end

# 取得側と利用側で同じ関連名を使う
Article.preload(:chronological_comments).limit(20).each do |article|
  article.chronological_comments.each { |comment| puts comment.id }
end
`} />
          <p>
            joins だけでは関連のレコードは読み込み済みになりません。また、ある関連を先読みしても、その先の関連まで自動で読み込まれるわけではありません。
            N+1 を直すときは、一覧を取得するコードと各行で参照する関連を並べて、先読みした関連と実際に参照する関連が一致しているかを確かめます。
          </p>
        </>
      ),
    },
    {
      id: 'strict-loading',
      title: 'strict_loading で遅延読み込みを禁止する',
      body: (
        <>
          <p>
            N+1 問題を開発中に見つける方法の1つに、<Term en="strict loading">strict_loading</Term> があります。strict_loading を指定したレコードで、読み込まれていない関連を読もうとすると例外になります。先読みを忘れた箇所は遅延読み込みになるので、その場で例外として気づけます。
          </p>
          <Code
            lang="ruby"
            code={`
Article.strict_loading.first.author
# => ActiveRecord::StrictLoadingViolationError: \`Article\` is marked for strict_loading.
#    The Author association named \`:author\` cannot be lazily loaded.
`}
          />
          <p>
            strict_loading が検出するのは、関連の遅延読み込みです。ループの中で find を直接呼ぶ場合や、前の節の <code>article.comments.count</code> のような集計の SQL を、すべて検出する機能ではありません。
            strict_loading を有効にしても、SQL ログによる確認は必要です。<Ref n={8} />
          </p>
          <p>違反かどうかの判定は、Association の次のメソッドが行います。このメソッドは「関連を表すオブジェクト」の節で示した <code>find_target</code> の先頭で呼ばれます。次のソースで、どの場合に違反にしないかを確かめます。</p>
          <Code
            lang="ruby"
            title="activerecord/lib/active_record/associations/association.rb（235〜245行目）"
            href={`${GH}/activerecord/lib/active_record/associations/association.rb#L235-L245`}
            code={`
      def violates_strict_loading?
        return unless find_target?

        return if @skip_strict_loading

        return unless owner.validation_context.nil?

        return reflection.strict_loading? if reflection.options.key?(:strict_loading)

        owner.strict_loading? && !owner.strict_loading_n_plus_one_only?
      end
`}
          />
          <ul>
            <li>
              <code>find_target?</code> が偽の場合、つまり読み込み済みのときなど、SQL で相手を読む必要がない場合は違反にしません。
            </li>
            <li>
              <code>@skip_strict_loading</code> が真の場合（Rails の内部で判定を飛ばすよう指定されている場合）と、持ち主のレコードのバリデーションを実行している最中（<code>validation_context</code> が nil でない）も違反にしません。
            </li>
            <li>
              関連の定義に <code>strict_loading:</code> を書いていれば、その値に従います。
            </li>
            <li>
              それ以外は、持ち主のレコードに strict_loading が指定されていて、後で述べる <code>:n_plus_one_only</code> のモードでなければ違反です。
            </li>
          </ul>
          <p>strict_loading は、次の4か所で指定できます。</p>
          <ul>
            <li>1つの Relation で: <code>Article.strict_loading</code></li>
            <li>関連の定義で: <code>has_many :comments, strict_loading: true</code></li>
            <li>モデル全体で: <code>self.strict_loading_by_default = true</code></li>
            <li>アプリケーション全体で: <code>config.active_record.strict_loading_by_default</code></li>
          </ul>
          <p>
            <code>strict_loading!(mode: :n_plus_one_only)</code>{' '}
            は、そのレコード自身の関連の遅延読み込みは許し、関連から読み込んだレコードでさらに関連を遅延読み込みしたとき（N+1 になる読み込み）だけ例外にするモードです。違反したときの動作は{' '}
            <code>config.active_record.action_on_strict_loading_violation</code> で、既定の <code>:raise</code> のほかに、ログに出すだけの <code>:log</code> を選べます
            <Ref n={5} />。既存のアプリケーションでは、まず development で <code>:log</code> にして違反を洗い出す方法が取れます。
          </p>
          <Callout kind="v72">
            <p>
              ここで扱った関連の仕組み（Association と CollectionProxy、Preloader、eager_loading? の判定、strict_loading）は Rails 7.2.4 でも同じです。8.1 では、関連を非推奨にする{' '}
              <code>deprecated: true</code> のオプションが追加されています（<ChapterLink n={5} />）
              <Ref n={6} />。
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
          <li>comments の article_id のように、別のテーブルの行の id を保存する列が外部キーです。外部キー制約は、存在しない行を指す値の保存を拒否します。</li>
          <li>モデルどうしのつながりを has_many や belongs_to で宣言したものが関連です。joins と left_outer_joins は、関連の宣言から外部キーの列を決め、JOIN の ON の条件を作ります。</li>
          <li>
            1対多のつながりは、「多」の側のテーブルに外部キー（<code>author_id</code>）を置いて表します。外部キーを持つモデルに <code>belongs_to</code>、相手に <code>has_many</code>{' '}
            を書きます。<code>belongs_to</code> は既定で相手の存在を検証し、<code>optional: true</code> で外せます。
          </li>
          <li>
            親を削除するとき、外部キー制約があれば子が残っていると削除は失敗します。<code>dependent: :destroy</code> などで子をどう扱うかを指定します。
          </li>
          <li>関連の定義はリフレクションとしてクラスに、読み込みの状態は Association としてレコードごとに保存されます。has_many の reader は Relation のサブクラスの CollectionProxy を返します。</li>
          <li>一対一は外部キーと一意索引、多対多は中間テーブル、ポリモーフィック関連は対象の型と ID で表します。</li>
          <li>一覧を取得する1回に加え、各行で未読み込みの関連を遅延読み込みすると、件数に応じて SQL が増えます。これが N+1 問題です。必要な関連を取得側でまとめて先読みします。</li>
          <li>先読みしても count や追加の order で問い合わせが残る場合があります。実際に表示する処理の SQL ログを、修正前後で比較します。</li>
          <li>preload は別の SELECT で IN を使ってまとめて読み、eager_load は LEFT OUTER JOIN の1回で読みます。has_many の eager_load に LIMIT を付けると、DISTINCT の SQL が先に実行されます。</li>
          <li>includes は、joins や references（where のハッシュで自動追加）があれば eager_load、なければ preload になります。</li>
          <li>joins は絞り込みのためのもので、関連のレコードは読み込みません。has_many の joins は行が増えます。</li>
          <li>size は counter_cache や読み込み済みの target を使い、count は常に COUNT を実行します。名前の対応する関連は逆向きが自動で設定されます。</li>
          <li>strict_loading を使うと、読み込まれていない関連の遅延読み込みを例外やログで検出できます。</li>
        </ul>
      ),
    },
  ],
  sources: [
    { title: 'activerecord/lib/active_record/associations.rb・associations/association.rb', publisher: 'rails/rails（GitHub）', url: `${GH}/activerecord/lib/active_record/associations/association.rb`, accessed: '2026-11-11', version: 'Rails 8.1.4.1', note: 'association による Association の作成とキャッシュ、find_target（ステートメントキャッシュ、逆向きの関連、strict_loading）。' },
    { title: 'activerecord/lib/active_record/associations/preloader/association.rb', publisher: 'rails/rails（GitHub）', url: `${GH}/activerecord/lib/active_record/associations/preloader/association.rb`, accessed: '2026-11-11', version: 'Rails 8.1.4.1', note: 'Preloader が外部キーの値を集めて where(... => keys) で読み込む処理。呼び出し元は relation.rb の preload_associations。' },
    { title: 'activerecord/lib/active_record/relation.rb', publisher: 'rails/rails（GitHub）', url: `${GH}/activerecord/lib/active_record/relation.rb`, accessed: '2026-11-11', version: 'Rails 8.1.4.1', note: 'eager_loading? と references_eager_loaded_tables? による includes の判定。' },
    { title: 'activerecord/lib/active_record/associations/collection_association.rb・has_many_association.rb', publisher: 'rails/rails（GitHub）', url: `${GH}/activerecord/lib/active_record/associations/has_many_association.rb`, accessed: '2026-11-11', version: 'Rails 8.1.4.1', note: 'size の分岐と、counter_cache の列を使う count_records。' },
    { title: 'activerecord/lib/active_record.rb・core.rb', publisher: 'rails/rails（GitHub）', url: `${GH}/activerecord/lib/active_record/core.rb`, accessed: '2026-11-11', version: 'Rails 8.1.4.1', note: 'strict_loading! のモード（:all、:n_plus_one_only）と、action_on_strict_loading_violation の既定値 :raise（active_record.rb）。' },
    { title: 'activerecord/CHANGELOG.md', publisher: 'rails/rails（GitHub）', url: `${GH}/activerecord/CHANGELOG.md`, accessed: '2026-11-11', version: 'Rails 8.1.4.1', note: '8.1 で関連の deprecated オプションが追加されたこと。' },
    { title: 'Active Record Associations（Bi-directional Associations）', publisher: 'Ruby on Rails Guides', url: 'https://guides.rubyonrails.org/association_basics.html', accessed: '2026-11-11', version: 'Rails 8.1.4.1', note: '逆向きの関連の自動検出と、:through・:foreign_key・スコープがある場合に検出されないこと。' },
    { title: 'Active Record Query Interface — Eager Loading Associations', publisher: 'Ruby on Rails Guides', url: 'https://guides.rubyonrails.org/v8.1/active_record_querying.html#eager-loading-associations', accessed: '2026-11-12', version: 'Rails 8.1', note: 'N+1、includes・preload・eager_load、strict_loading、group による件数の集計。追加例は説明用であり、新たな実測結果ではない。' },
    { title: 'ActiveRecord::Associations::CollectionProxy', publisher: 'Ruby on Rails API', url: 'https://api.rubyonrails.org/v8.1.0/classes/ActiveRecord/Associations/CollectionProxy.html', accessed: '2026-11-12', version: 'Rails 8.1.0', note: 'count と size の違い。読み込み済みの関連の件数を size が利用すること。' },
    { title: 'Active Record Associations（belongs_to・has_many・dependent）', publisher: 'Ruby on Rails Guides', url: 'https://guides.rubyonrails.org/v8.1/association_basics.html', accessed: '2026-11-13', version: 'Rails 8.1', note: '外部キーを持つ側に belongs_to を書くこと、外部キーの列名、belongs_to が既定で相手の存在を検証し optional: true で外せること、dependent の :destroy・:delete_all・:nullify・:restrict_with_exception。' },
    { title: 'FOREIGN KEY Constraints', publisher: 'MySQL 8.4 Reference Manual', url: 'https://dev.mysql.com/doc/refman/8.4/en/create-table-foreign-keys.html', accessed: '2026-11-16', version: 'MySQL 8.4', note: '外部キーの親テーブルと子テーブル、親に無い値を子テーブルに入れる INSERT・UPDATE を拒否すること。実行例は MySQL 8.4.13 で実測。' },
    { title: 'JOIN Clause', publisher: 'MySQL 8.4 Reference Manual', url: 'https://dev.mysql.com/doc/refman/8.4/en/join.html', accessed: '2026-11-16', version: 'MySQL 8.4', note: 'INNER JOIN と LEFT JOIN の構文、LEFT JOIN で右側に一致する行が無いとき右側の列がすべて NULL の行が使われること。' },
    { title: 'Active Record Query Interface（Joining Tables・pluck）', publisher: 'Ruby on Rails Guides', url: 'https://guides.rubyonrails.org/v8.1/active_record_querying.html#joining-tables', accessed: '2026-11-16', version: 'Rails 8.1', note: 'joins が INNER JOIN、left_outer_joins が LEFT OUTER JOIN の SQL を作ること。pluck が指定した列の値を取り出すこと。実行例は Rails 8.1.4.1 で実測。' },
    { title: "Active Record Migrations", publisher: "Ruby on Rails Guides", url: "https://guides.rubyonrails.org/v8.1/active_record_migrations.html", accessed: "2026-11-20", version: "Rails 8.1", note: "DB 制約と変更・スキーマの管理。" },
    { title: "Active Record Querying", publisher: "Ruby on Rails Guides", url: "https://guides.rubyonrails.org/v8.1/active_record_querying.html", accessed: "2026-11-20", version: "Rails 8.1", note: "Relation、スコープ、バッチ、一覧と集計の問い合わせ。" },
  ],
}

export default withExplanations(ch13, explanation13)
