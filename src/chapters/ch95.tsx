import { figureNumber } from '../content/label'
import type { Chapter } from '../content/types'
import { Callout, ChapterLink, Code, Figure, Ref, Term } from '../components/content'
import { Arrow, Box, Svg, T } from '../components/diagram'

const GH = 'https://github.com/rails/rails/blob/v8.1.4.1'
const RD = 'https://docs.ruby-lang.org/en/4.0'

/* ---------- 図 1 変数とオブジェクト ---------- */
function VariableFigure() {
  return (
    <Svg id={figureNumber(95, 1)} w={780} h={220}
      label="左は copy = title と copy に文字列を追加した後の状態。変数 title と copy は同じ String のオブジェクト「Rails 入門（第2版）」を指している。右は続けて title = 42 を実行した後の状態。title は Integer の 42 を指し、copy は元の String を指したまま">
      <T x={20} y={20} bold fs={12}>{'① copy = title と copy << "（第2版）" の後'}</T>
      <Box x={20} y={50} w={100} h={36} lines="title" mono />
      <Box x={20} y={120} w={100} h={36} lines="copy" mono />
      <Box x={170} y={74} w={200} h={60} lines={['String のオブジェクト', '"Rails 入門（第2版）"']} fs={12} fill="box4" subTone="muted" />
      <Arrow x1={120} y1={68} x2={168} y2={94} />
      <Arrow x1={120} y1={138} x2={168} y2={114} />
      <line x1={390} y1={10} x2={390} y2={180} stroke="var(--fig-line)" strokeDasharray="4 4" />
      <T x={410} y={20} bold fs={12}>② 続けて title = 42 を実行した後</T>
      <Box x={410} y={50} w={100} h={36} lines="title" mono />
      <Box x={410} y={120} w={100} h={36} lines="copy" mono />
      <Box x={560} y={36} w={200} h={50} lines={['Integer のオブジェクト', '42']} fs={12} fill="box5" subTone="muted" accent />
      <Box x={560} y={110} w={200} h={60} lines={['String のオブジェクト', '"Rails 入門（第2版）"']} fs={12} fill="box4" subTone="muted" />
      <Arrow x1={510} y1={68} x2={558} y2={62} accent />
      <Arrow x1={510} y1={138} x2={558} y2={140} />
      <T x={20} y={202} fs={11} tone="muted">{'変数はオブジェクトを指す名前。代入は指す先を変え、<< は指しているオブジェクトそのものを書き換える'}</T>
    </Svg>
  )
}

/* ---------- 図 3 Float の 0.57 ---------- */
function FloatFigure() {
  return (
    <Svg id={figureNumber(95, 3)} w={780} h={270}
      label="十進の 0.57 は Float では表せないので、0.57 と書くと最も近い 0.56999999999999995115 が入る。直前の Float は 0.56999999999999984013、直後は 0.57000000000000006217。この値に 100 を掛けると 56.99999999999999289 になり、to_i で 56 になる。BigDecimal で 0.57 に 100 を掛けると十進の 57 になり、to_i で 57 になる">
      <T x={494} y={36} anchor="middle" fs={12} tone="acc">十進の 0.57（Float では表せない）</T>
      <line x1={80} y1={100} x2={700} y2={100} stroke="var(--fig-line)" />
      <line x1={494} y1={46} x2={494} y2={100} stroke="var(--fig-accent)" strokeDasharray="4 3" />
      <T x={120} y={74} anchor="middle" fs={12}>直前の Float</T>
      <T x={380} y={74} anchor="middle" fs={12} bold>0.57 と書くと入る値</T>
      <T x={640} y={74} anchor="middle" fs={12}>直後の Float</T>
      <circle cx={120} cy={100} r={5} fill="var(--fig-bg)" stroke="var(--fig-line)" />
      <circle cx={380} cy={100} r={6} fill="var(--fig-box5)" stroke="var(--fig-accent)" strokeWidth={2} />
      <circle cx={640} cy={100} r={5} fill="var(--fig-bg)" stroke="var(--fig-line)" />
      <T x={120} y={124} anchor="middle" fs={11} mono>0.56999999999999984013</T>
      <T x={380} y={124} anchor="middle" fs={11} mono>0.56999999999999995115</T>
      <T x={640} y={124} anchor="middle" fs={11} mono>0.57000000000000006217</T>
      <T x={20} y={152} fs={11} tone="muted">隣り合う Float の間隔はこの付近で約 1.1 × 10^-16。0.57 と書くと、十進の 0.57 に最も近い Float が選ばれる</T>
      <Box x={20} y={176} w={200} h={34} lines="0.57 * 100" mono fs={12} />
      <Arrow x1={220} y1={193} x2={256} y2={193} />
      <Box x={258} y={176} w={232} h={34} lines="56.99999999999999289" mono fs={12} />
      <Arrow x1={490} y1={193} x2={526} y2={193} />
      <Box x={528} y={176} w={232} h={34} lines="to_i で 56（1 小さい）" fs={12} fill="box5" accent />
      <Box x={20} y={222} w={200} h={34} lines={'BigDecimal("0.57") * 100'} mono fs={11} />
      <Arrow x1={220} y1={239} x2={256} y2={239} />
      <Box x={258} y={222} w={232} h={34} lines="0.57e2（十進の 57）" fs={12} />
      <Arrow x1={490} y1={239} x2={526} y2={239} />
      <Box x={528} y={222} w={232} h={34} lines="to_i で 57" fs={12} />
    </Svg>
  )
}

/* ---------- 図 5 文字列リテラルの状態 ---------- */
function StringStateFigure() {
  const col = (x: number, head: string, state: string[], result: string[], danger?: boolean, monoHead?: boolean) => (
    <g>
      <T x={x + 110} y={24} anchor="middle" bold fs={monoHead ? 11 : 12} mono={monoHead}>{head}</T>
      <Box x={x} y={40} w={220} h={40} lines={'s = "draft"'} mono fs={12} />
      <Arrow x1={x + 110} y1={80} x2={x + 110} y2={106} />
      <Box x={x} y={108} w={220} h={46} lines={state} fs={12} fill="box4" subTone="muted" />
      <Arrow x1={x + 110} y1={154} x2={x + 110} y2={188} />
      <T x={x + 118} y={171} fs={11} tone="muted">{'s << "!" を実行'}</T>
      <Box x={x} y={190} w={220} h={56} lines={result} fs={12} fill={danger ? 'box5' : 'box'} accent={danger} subTone="muted" />
    </g>
  )
  return (
    <Svg id={figureNumber(95, 5)} w={780} h={290}
      label="Ruby 4.0.9 で文字列リテラルを書き換えたときの3つの場合。マジックコメントがないファイルでは、リテラルは凍結されていないが凍結予定の状態で、書き換えられる。-W:deprecated を付けたときだけ警告が出る。frozen_string_literal: true のファイルではリテラルが凍結されていて FrozenError になる。+ や dup や String.new で作った複製は凍結されておらず、警告なしで書き換えられる">
      {col(20, 'マジックコメントなし（既定）', ['frozen? は false', '凍結予定の文字列'], ['書き換えられる', '-W:deprecated のときだけ警告'])}
      {col(280, '# frozen_string_literal: true', ['frozen? は true', '同じリテラルは同じオブジェクト'], ['FrozenError', "can't modify frozen String"], true, true)}
      {col(540, '+s・s.dup・String.new(s)', ['frozen? は false', '凍結されていない複製'], ['書き換えられる', '警告は出ない'], false, true)}
      <T x={20} y={272} fs={11} tone="muted">--enable=frozen-string-literal を付けて起動すると、マジックコメントのないファイルも中央の列と同じ動作になる</T>
    </Svg>
  )
}

/* ---------- 図 6 配列の共有と dup ---------- */
function SharedFigure() {
  return (
    <Svg id={figureNumber(95, 6)} w={780} h={305}
      label="変数 tags は Array を指す。article が指す Hash の tags の値も同じ Array を指す。article.dup で作った h2 は別の Hash だが、その tags の値も同じ Array を指している。そのため h2[:tags] に nginx を追加すると、tags と article[:tags] からも nginx が見える">
      <Box x={20} y={30} w={150} h={36} lines="tags" mono />
      <Box x={20} y={110} w={150} h={36} lines="article" mono />
      <Box x={20} y={200} w={150} h={36} lines="h2 = article.dup" mono fs={12} />
      <Box x={230} y={90} w={210} h={76} lines={['Hash（article）', 'id: 42', 'title: "Rails 入門"', 'tags: →']} fs={12} align="start" />
      <Box x={230} y={190} w={210} h={76} lines={['Hash（dup で作った複製）', 'id: 42', 'title: "Rails 入門"', 'tags: →']} fs={12} align="start" fill="box2" />
      <Box x={520} y={96} w={240} h={70} lines={['Array（1つだけ）', '["ruby", "rails", "http",', ' "sql", "nginx"]']} fs={12} align="start" fill="box4" accent />
      <Arrow x1={170} y1={48} x2={518} y2={108} />
      <Arrow x1={170} y1={128} x2={228} y2={128} />
      <Arrow x1={170} y1={218} x2={228} y2={226} />
      <Arrow x1={440} y1={153} x2={518} y2={142} accent />
      <Arrow x1={440} y1={253} x2={518} y2={160} accent />
      <T x={20} y={290} fs={11} tone="muted">{'h2[:tags] << "nginx" は Array を書き換えるので、tags・article[:tags]・h2[:tags] のどれから読んでも nginx が見える'}</T>
    </Svg>
  )
}

/* ---------- 図 7 真偽の判定と nil? ・ blank? ---------- */
function TruthFigure() {
  const values = ['nil', 'false', '0', '""', '"  "', '[]', '{}', '"false"']
  const rows: { label: string; hit: boolean[]; yes: string; no: string }[] = [
    { label: 'if・&&・|| での判定', hit: [true, true, false, false, false, false, false, false], yes: '偽', no: '真' },
    { label: 'x.nil?', hit: [true, false, false, false, false, false, false, false], yes: 'true', no: 'false' },
    { label: 'x.blank?', hit: [true, true, false, true, true, true, true, false], yes: 'true', no: 'false' },
  ]
  const x0 = 170
  const cw = 74
  return (
    <Svg id={figureNumber(95, 7)} w={780} h={200}
      label="8つの値を3つの方法で判定した結果。if では nil と false だけが偽で、0、空文字列、空白だけの文字列、空配列、空ハッシュ、文字列の false は真。nil? が true になるのは nil だけ。Active Support の blank? は nil、false、空文字列、空白だけの文字列、空配列、空ハッシュで true になり、0 と文字列の false では false になる">
      {values.map((v, i) => (
        <T key={v} x={x0 + i * cw + cw / 2} y={24} anchor="middle" mono fs={12}>{v}</T>
      ))}
      {rows.map((row, r) => (
        <g key={row.label}>
          <T x={16} y={60 + r * 40} fs={12} mono={r > 0}>{row.label}</T>
          {row.hit.map((hit, i) => (
            <g key={i}>
              <rect x={x0 + i * cw + 3} y={42 + r * 40} width={cw - 6} height={34} rx={4} fill={hit ? 'var(--fig-box5)' : 'var(--fig-bg)'} stroke={hit ? 'var(--fig-accent)' : 'var(--fig-line)'} />
              <T x={x0 + i * cw + cw / 2} y={59 + r * 40} anchor="middle" fs={12}>{hit ? row.yes : row.no}</T>
            </g>
          ))}
        </g>
      ))}
      <T x={16} y={176} fs={11} tone="muted">色の付いたセルが「偽」または true。if で偽になるのは nil と false だけ。blank? は Active Support が追加するメソッド</T>
    </Svg>
  )
}

/* ---------- 図 9 &. と ||= の評価の順 ---------- */
function NilFlowFigure() {
  return (
    <Svg id={figureNumber(95, 9)} w={780} h={268}
      label="左は article.author&.name の評価。article.author を評価し、結果が nil なら name を呼ばずに式の値を nil にする。nil でなければ、false であっても name を呼ぶ。右は @user ||= find_user の評価。@user を読み、nil か false なら find_user を呼んで結果を代入する。そうでなければ @user をそのまま返し、右辺は評価しない">
      <T x={20} y={20} bold mono fs={12}>article.author&amp;.name</T>
      <Box x={30} y={36} w={320} h={36} lines="article.author を評価する" fs={12} />
      <Arrow x1={190} y1={72} x2={190} y2={92} />
      <Box x={30} y={94} w={320} h={36} lines="結果は nil か" fs={12} fill="box2" />
      <Arrow x1={140} y1={130} x2={100} y2={168} />
      <Arrow x1={240} y1={130} x2={280} y2={168} />
      <T x={96} y={146} fs={11} tone="muted">はい</T>
      <T x={268} y={146} fs={11} tone="muted">いいえ</T>
      <Box x={20} y={170} w={160} h={50} lines={['name を呼ばない', '式の値は nil']} fs={12} fill="box5" subTone="muted" />
      <Box x={200} y={170} w={160} h={50} lines={['name を呼ぶ', 'false でも呼ぶ']} fs={12} subTone="muted" />
      <line x1={390} y1={10} x2={390} y2={230} stroke="var(--fig-line)" strokeDasharray="4 4" />
      <T x={410} y={20} bold mono fs={12}>@user ||= find_user</T>
      <Box x={420} y={36} w={330} h={36} lines="@user を読む" fs={12} />
      <Arrow x1={585} y1={72} x2={585} y2={92} />
      <Box x={420} y={94} w={330} h={36} lines="nil または false か" fs={12} fill="box2" />
      <Arrow x1={535} y1={130} x2={495} y2={168} />
      <Arrow x1={635} y1={130} x2={675} y2={168} />
      <T x={491} y={146} fs={11} tone="muted">はい</T>
      <T x={663} y={146} fs={11} tone="muted">いいえ</T>
      <Box x={410} y={170} w={170} h={50} lines={['find_user を呼び', '結果を @user に代入']} fs={12} fill="box5" subTone="muted" />
      <Box x={590} y={170} w={170} h={50} lines={['@user をそのまま返す', '右辺は評価しない']} fs={12} subTone="muted" />
      <T x={20} y={248} fs={11} tone="muted">a&amp;.b.c は a が nil のとき .c を nil に対して呼ぶ</T>
      <T x={410} y={248} fs={11} tone="muted">find_user が nil を返すと、次の呼び出しでも再び呼ぶ</T>
    </Svg>
  )
}

/* ---------- 図 10 params の値の型 ---------- */
function ParamsFigure() {
  return (
    <Svg id={figureNumber(95, 10)} w={780} h={275}
      label="GET /articles/42?page=2 の要求を Rails が解析し、params の id と page はどちらも文字列になる。page はアプリのコードで Integer(params[:page], 10) で整数の 2 にしてから範囲を確かめる。id は Article.find に渡すと列の型に合わせて 42 に変換され、WHERE id = 42 の SQL になる。変換できない値は、Integer では例外か nil、find では該当行がなければ RecordNotFound になる">
      <Box x={20} y={20} w={210} h={50} lines={['要求の URL', 'GET /articles/42?page=2']} fs={12} subTone="muted" />
      <Arrow x1={230} y1={45} x2={268} y2={45} />
      <Box x={270} y={20} w={230} h={50} lines={['ルーティングとクエリの解析', 'Rails が params を作る']} fs={12} subTone="muted" />
      <Arrow x1={500} y1={45} x2={538} y2={45} />
      <Box x={540} y={20} w={220} h={50} lines={['params（値はすべて文字列）', 'id: "42"、page: "2"']} fs={12} fill="box4" subTone="muted" accent />
      <Arrow x1={600} y1={70} x2={405} y2={118} />
      <Arrow x1={650} y1={70} x2={650} y2={118} />
      <Box x={290} y={120} w={230} h={56} lines={['Integer(params[:page], 10)', 'アプリのコードで変換 → 2']} fs={12} subTone="muted" />
      <Box x={540} y={120} w={220} h={56} lines={['Article.find(params[:id])', '列の型で変換 → 42']} fs={12} subTone="muted" />
      <Arrow x1={405} y1={176} x2={405} y2={208} />
      <Arrow x1={650} y1={176} x2={650} y2={208} />
      <Box x={290} y={210} w={230} h={50} lines={['page は Integer の 2', '1〜100 の範囲かを確かめる']} fs={12} fill="box5" subTone="muted" />
      <Box x={540} y={210} w={220} h={50} lines={['SQL: WHERE id = 42', 'LIMIT 1']} fs={12} mono fill="box5" subTone="muted" />
      <Box x={20} y={120} w={250} h={140} dashed align="start" fs={11} lines={['変換できない値のとき', 'Integer("abc", 10) は ArgumentError', '  exception: false なら nil', 'find は該当する行がなければ', '  RecordNotFound（既定で 404）']} />
    </Svg>
  )
}

const chapter: Chapter = {
  number: 95,
  part: 1,
  title: 'Ruby の基本文法とデータ型',
  summary: '記事の題名や価格、公開状態を表す小さなプログラムを Ruby 4.0.9 で実行し、値の種類、変数、条件式、メソッドの書き方を確かめます。Rails のコードでよく見る params[:id]、&.、||= も、何を返すかを実行して読みます。',
  goals: [
    '値を表す主なクラス（Integer・Float・BigDecimal・String・Symbol・Array・Hash・Range・nil・true・false）を使い分ける',
    '金額の計算で Float を避ける理由を、実行結果から説明できる',
    'nil と false だけが偽になる規則をもとに、条件式と &.、||= の動きを読める',
    '位置引数とキーワード引数を持つメソッドを定義し、引数の誤りで出る例外を読める',
    'params から受け取った文字列を、使う直前に必要な型へ変換できる',
  ],
  prerequisites: [],
  sections: [
    { id: 'values', title: '値と変数', body: <>
      <p>Ruby のプログラムはファイルに書き、<code>ruby ファイル名</code> で実行します。1行ずつ対話的に実行する irb も使えます。この章の出力は Docker の <code>ruby:4.0</code> イメージ（Ruby 4.0.9）で実行したものです<Ref n={1} />。</p>
      <Code lang="bash" title="この章の例の実行方法" code={`
$ docker run --rm -v "$PWD":/work -w /work ruby:4.0 ruby values.rb
`} />
      <p>Ruby ではほかの言語の関数にあたるものを<Term en="method">メソッド</Term>と呼びます。値の表示には <code>p</code>（文字列を引用符付きで表示）と <code>puts</code>（文字列として表示）を使います。nil（ほかの言語の null）は <code>p</code> では <code>nil</code>、<code>puts</code> では空行になります。</p>
      <p>Ruby のコードでは <code>#</code> から行末までがコメントです。コード中の <code>{'# =>'}</code> の後ろは、その式を <code>p</code> で表示した結果です。</p>
      <Code lang="ruby" title="values.rb" code={`
title = "Rails 入門"
copy = title
p title.class
p copy.equal?(title)
copy << "（第2版）"
p title
title = 42
p title.class
p copy
p 7 / 2
p 7.0 / 2
p 7.fdiv(2)
p 7 % 3
p -7 / 2
p 2 ** 100
p (2 ** 100).class
`} />
      <Code lang="text" title="実行結果（Ruby 4.0.9）" code={`
String
true
"Rails 入門（第2版）"
Integer
"Rails 入門（第2版）"
3
3.5
3.5
1
-4
1267650600228229401496703205376
Integer
`} />
      <p><code>title = "Rails 入門"</code> は変数 <code>title</code> に文字列を代入します。Ruby に宣言キーワードや型指定はなく、最初の代入で変数ができます<Ref n={3} />。<code>title</code> のような小文字で始まる名前はローカル変数です。<code>p title.class</code> は値の種類を表示し、結果は String でした。Ruby では値の種類をクラスと呼びます。</p>
      <p>Ruby では文字列や数値などの値を<Term en="object">オブジェクト</Term>と呼びます。変数はオブジェクトそのものではなく、指す名前です。<code>copy = title</code> は複製せず、同じオブジェクトを指します。<code>equal?</code> は同じオブジェクトかを調べ、結果は true でした。</p>
      <p><code>copy &lt;&lt; "（第2版）"</code> はオブジェクト自体を書き換えるので、<code>title</code> からも「（第2版）」が付きます。一方 <code>title = 42</code> は指す先を Integer に変えるだけで、<code>copy</code> は元の文字列のままです（図 {figureNumber(95, 1)}）。この違いを誤ると、別の変数から見える値まで変えてしまいます（「配列・ハッシュ・範囲」の節）。</p>
      <Figure n={figureNumber(95, 1)} title="変数はオブジェクトを指す名前" caption="values.rb の前半を図にした模式図。標準の Ruby の実装（CRuby）は、小さな整数をオブジェクトとして別の場所に置かず、変数に値を直接持たせる（即値）。ただし Integer は書き換えられないので、Ruby のコードからは図のとおり他のオブジェクトと同じように扱える。">
        <VariableFigure />
      </Figure>
      <p>変数の型は実行するまで決まらず、Ruby 本体に事前の型検査はありません。題名を受け取るメソッドに整数や nil を渡しても呼び出し時は止まらず、持っていないメソッドを呼んだ行で初めてエラーになります。型と nil の扱いをメソッドごとに決め、テストで確かめます。</p>
      <p>整数同士の <code>7 / 2</code> は <code>3</code>、<code>7.0 / 2</code> と <code>fdiv</code> は <code>3.5</code>、<code>7 % 3</code> は <code>1</code> です。<code>-7 / 2</code> は小さいほうへ丸めて <code>-4</code> になり、0 方向へ切り捨てる C や Java（<code>-3</code>）と異なります<Ref n={12} />。<code>2 ** 100</code> も必要な桁を自動で確保し、Integer のままです。</p>
      <p><code>"Rails 入門"</code> や <code>42</code> のようにコードに直接書いた値が<Term en="literal">リテラル</Term>です。主な値の種類は次の表のとおりです（図 {figureNumber(95, 2)}）。</p>
      <Figure n={figureNumber(95, 2)} title="この章で扱う値と Ruby のクラス" caption="コードに直接書いた値をリテラルと呼ぶ。BigDecimal はリテラルの書き方がなく、BigDecimal(&quot;0.57&quot;) のようにメソッドで作る。"><div className="table-wrap"><table><thead><tr><th>例</th><th>クラス</th><th>用途</th></tr></thead><tbody>
        <tr><td><code>42</code></td><td>Integer</td><td>件数、識別子、通貨の最小単位で数えた金額</td></tr>
        <tr><td><code>0.25</code></td><td>Float</td><td>割合や計測値など、近似値でよい小数</td></tr>
        <tr><td><code>BigDecimal("0.57")</code></td><td>BigDecimal</td><td>十進の小数を正確に扱いたい金額や数量</td></tr>
        <tr><td><code>"Rails"</code></td><td>String</td><td>表示する文字列、外部から受け取った文字列</td></tr>
        <tr><td><code>:published</code></td><td>Symbol</td><td>状態やキーなど、プログラム内で使う名前</td></tr>
        <tr><td><code>["ruby", "rails"]</code></td><td>Array</td><td>順序がある値の並び</td></tr>
        <tr><td><code>{'{ id: 42 }'}</code></td><td>Hash</td><td>キーと値の対応</td></tr>
        <tr><td><code>1..10</code></td><td>Range</td><td>値の範囲</td></tr>
        <tr><td><code>true</code> / <code>false</code></td><td>TrueClass / FalseClass</td><td>真偽</td></tr>
        <tr><td><code>nil</code></td><td>NilClass</td><td>値がない状態</td></tr>
      </tbody></table></div></Figure>
    </> },
    { id: 'objects', title: 'すべての値はオブジェクトで、式は値を返す', body: <>
      <p>オブジェクトはデータと、そのデータへの操作（メソッド）をまとめたものです。メソッドは <code>オブジェクト.メソッド名</code> で呼び、<code>"Rails".length</code> は 5 を返します。種類を<Term en="class">クラス</Term>と呼び、呼べるメソッドはクラスで決まります。</p>
      <p>Ruby では整数も nil も true も、それぞれクラスを持つオブジェクトで、どの値にもメソッドを呼べます。<code>42.class</code> の <code>class</code> はメソッド呼び出しです（定義のキーワードとは別）。objects.rb でクラスと戻り値を確かめます。</p>
      <Code lang="ruby" title="objects.rb" code={`
p nil.class
p nil.to_a
p nil.to_s
p true.class
p 3.class.ancestors
x = if 3 > 2 then "大きい" else "小さい" end
p x
r = def hello = "hi"
p r
p(puts("出力"))
p (y = 5)
p 3.times.to_a
p Integer.class
begin
  nil.upcase
rescue NoMethodError => e
  puts e.message
end
`} />
      <Code lang="text" title="実行結果（Ruby 4.0.9）" code={`
NilClass
[]
""
TrueClass
[Integer, Numeric, Comparable, Object, Kernel, BasicObject]
"大きい"
:hello
出力
nil
5
[0, 1, 2]
Class
undefined method 'upcase' for nil
`} />
      <p>nil は NilClass のオブジェクトで、<code>to_a</code> は <code>[]</code>、<code>to_s</code> は <code>""</code> を返します<Ref n={19} />。<code>3.class.ancestors</code> はメソッド探索の順で、<code>Comparable</code> は大小比較をまとめたモジュールです。探索順は <ChapterLink n={2} section="method-lookup" />で扱います。<code>Integer.class</code> は <code>Class</code> を返し、クラスもオブジェクトです。</p>
      <p>Ruby ではほとんどの構文が値を返す式です。<code>if</code> は選ばれた分岐の最後の式を返すので代入できます。<code>def</code> は定義したメソッド名を <code>:hello</code> というシンボルで返します。シンボルは名前を表す値です（「文字列とシンボル」の節）。代入式は値を返しますが、<code>puts</code> の戻り値は nil です（<ChapterLink n={95} section="methods" />）。</p>
      <p><code>begin</code> と <code>rescue</code> の間で例外が起きると、<code>rescue</code> の処理に移ります。Ruby は処理を続けられない誤りで<Term en="exception">例外</Term>を発生させ、何もしなければプログラムは止まります。<code>rescue NoMethodError =&gt; e</code> は例外を <code>e</code> に入れ、<code>e.message</code> で読めます。例外の扱いは <ChapterLink n={96} section="exceptions" />で学びます。</p>
      <p><code>undefined method 'upcase' for nil</code> は、nil に <code>upcase</code> を呼んだときのメッセージです。NoMethodError の原因はメソッド名ではなく、レシーバ（<code>.</code> の前）が nil だったことです。データベースから条件に合う行を1件探す <code>find_by</code> が見つけられず nil を返した、キーがなかった、著者が未設定だった、といった場合に起こります。nil があり得る場面の書き方は「nil を扱う書き方」の節で扱います。</p>
      <p>クラスの定義、インスタンス、インスタンス変数は <ChapterLink n={2} section="class-instance" />で学びます。この章では標準クラスに絞ります。</p>
    </> },
    { id: 'numbers', title: '数値：Integer・Float・BigDecimal', body: <>
      <p>Ruby の数値には Integer、Float、十進の BigDecimal があります。Integer は桁数に上限がなく、件数、ID、円単位の金額を正確に扱えます。</p>
      <p>Float は IEEE 754 の倍精度（64 ビット）です<Ref n={10} />。十進の 0.1 や 0.57 は2進数で終わらないため、64 ビットに丸めた値は正確には表せません。</p>
      <p>money.rb で Float の誤差を確かめます。<code>require</code> は bigdecimal と bigdecimal/util を読み込みます。</p>
      <Code lang="ruby" title="money.rb" code={`
require "bigdecimal"
require "bigdecimal/util"
p 0.1 + 0.2
p 0.1 + 0.2 == 0.3
p format("%.20f", 0.1)
p 0.57 * 100
p (0.57 * 100).to_i
prices = [0.1] * 10
p prices.sum
p prices.reduce(:+)
a = BigDecimal("0.57")
p a * 100
p (a * 100).to_i
p BigDecimal("0.1") + BigDecimal("0.2") == BigDecimal("0.3")
p "0.57".to_d
p BigDecimal("1") / 3
p (BigDecimal("1") / 3 * 3).to_s("F")
p BigDecimal("2178.5").round.to_i
p BigDecimal("2178.5").round(0, :half_even).to_i
`} />
      <Code lang="text" title="実行結果（Ruby 4.0.9、bigdecimal 4.1.3）" code={`
0.30000000000000004
false
"0.10000000000000000555"
56.99999999999999
56
1.0
0.9999999999999999
0.57e2
57
true
0.57e0
0.33333333333333333333333333333333e0
"0.99999999999999999999999999999999"
2179
2178
`} />
      <p><code>0.1 + 0.2</code> は <code>0.30000000000000004</code> で <code>0.3</code> と等しくありません。<code>format("%.20f", 0.1)</code> で小数点以下20桁まで表示すると <code>0.10000000000000000555</code> で、十進の 0.1 に最も近い2進数の値が入ります。</p>
      <p><code>0.57 * 100</code> は <code>56.99999999999999</code> になり、<code>to_i</code> は小数部を捨てて <code>56</code> です。57セントが56セントになるため（図 {figureNumber(95, 3)}）、金額に Float は使えません。<code>round</code> で直せても、途中の丸めが増えるとずれを追えなくなります。</p>
      <Figure n={figureNumber(95, 3)} title="Float の 0.57 が実際に持つ値" caption="数直線は値の並びを示す模式図で、間隔は実際の比率ではない。各値は format(&quot;%.20f&quot;, x) と prev_float・next_float で求めた。下の2行は money.rb の実行結果。">
        <FloatFigure />
      </Figure>
      <p><code>[0.1] * 10</code> の <code>sum</code> は誤差を補正する Kahan-Babuska 加算で <code>1.0</code>、<code>reduce(:+)</code> は <code>0.9999999999999999</code> でした<Ref n={20} />。足し方で変わる値は、1円単位で一致させる請求額には使えません。</p>
      <p><code>BigDecimal("0.57") * 100</code> は十進の <code>0.57e2</code>、<code>to_i</code> は 57 です<Ref n={11} />。<code>0.57e2</code> は <code>p</code> の表示で、<code>to_s("F")</code> なら <code>"57.0"</code> です。</p>
      <p>BigDecimal は文字列から作ります。<code>0.57</code> と書くと Float になり誤差を含むためです。<code>"0.57".to_d</code> も使えますが、Float から変換しても既存の誤差は消えません。</p>
      <p>BigDecimal でも割り切れない割り算は有限の桁で丸め、<code>BigDecimal("1") / 3 * 3</code> は <code>0.999…</code> です。<code>round</code> の既定は四捨五入で 2178.5 は 2179、<code>:half_even</code>（銀行丸め）なら 2178 です。端数処理は仕様として決めます。</p>
      <p>bigdecimal は Ruby 3.4 から bundled gem（Ruby と一緒に配られるが、Gemfile に書いて使う gem）です<Ref n={8} />。Rails では Active Support が依存するため Gemfile.lock に入り、decimal 列の値は Active Model の型変換で BigDecimal になります<Ref n={18} />。列の型は <ChapterLink n={11} section="types" />、値オブジェクトは <ChapterLink n={33} section="value-objects" />で扱います。</p>
      <p>円のように小数部がない通貨では整数でも持てます。1980円の10%は198、1999円の8%は159.92ですが整数除算で159です。<code>div</code> は <code>/</code> と同じく小さいほうへ丸めます。</p>
      <Code lang="ruby" title="円単位の整数で計算する（結果は # => の後ろ）" code={`
price = 1980
tax = (price * 10).div(100)     # => 198
price + tax                     # => 2178
1999 * 8 / 100                  # => 159（159.92 の小数部を捨てた）
(1999 * 8).fdiv(100)            # => 159.92
`} />
      <p>整数でも割り算では端数が捨てられるため、端数処理は仕様で決めます。通貨ごとに最小単位が違う点にも注意します（米ドルは1セント = 0.01ドル）。</p>
      <Figure n={figureNumber(95, 4)} title="金額の表し方の比較" caption="どれを選んでも、端数を丸める位置と方法は仕様として決める必要がある。"><div className="table-wrap"><table><thead><tr><th>表し方</th><th>計算の正確さ</th><th>注意すること</th><th>Rails の列の型の例</th></tr></thead><tbody>
        <tr><td>Integer（最小単位で数える）</td><td>足し算・掛け算は正確</td><td>割り算で小数部が捨てられる。通貨ごとに最小単位が違う</td><td><code>integer</code>・<code>bigint</code></td></tr>
        <tr><td>BigDecimal</td><td>十進の小数を正確に保持する</td><td>割り切れない割り算は有限の桁で丸める。Float から作ると Float の誤差が入る</td><td><code>decimal</code>（precision と scale を指定）</td></tr>
        <tr><td>Float</td><td>十進の多くの小数を近似する</td><td>足し方や丸めの位置で結果が変わる。等しいかの比較が成り立たないことがある</td><td><code>float</code>（金額には使わない）</td></tr>
      </tbody></table></div></Figure>
    </> },
    { id: 'strings', title: '文字列とシンボル', body: <>
      <p>文字列はダブルクォートかシングルクォートで囲みます。ダブルクォートでは <code>{'#{式}'}</code> が式の値に置き換わり（式展開）、<code>\n</code> などのエスケープも解釈されます。シングルクォートではどちらもそのままです<Ref n={2} />。</p>
      <Code lang="ruby" title="strings.rb" code={`
name = "佐藤"
p "こんにちは、#{name}さん"
p 'こんにちは、#{name}さん'
p 'Rails 入門'.length
p 'Rails 入門'.bytesize
p "Rails 入門".encoding
a = "Ruby"
b = a + " 4.0"
p [a, b]
c = a.dup
c << " 4.0"
p [a, c]
p :draft.equal?(:draft)
p "draft".equal?("draft")
p "draft".to_sym
p :draft.to_s
`} />
      <Code lang="text" title="実行結果（Ruby 4.0.9）" code={`
"こんにちは、佐藤さん"
"こんにちは、\\#{name}さん"
8
12
#<Encoding:UTF-8>
["Ruby", "Ruby 4.0"]
["Ruby", "Ruby 4.0"]
true
false
:draft
"draft"
`} />
      <p>シングルクォートは <code>{'#{name}'}</code> を展開せず、<code>p</code> は <code>\</code> を付けて表示します。<code>length</code> は文字数、<code>bytesize</code> はバイト数です。</p>
      <p>文字のバイト表現の規則をエンコーディング（文字コード）と呼び、ソースの文字列は UTF-8 です。「Rails 入門」は8文字12バイトになります。MySQL の <code>VARCHAR(255)</code> の 255 は文字数ですが、HTTP ヘッダーや外部 API の上限がバイト数なら <code>bytesize</code> で数えます。</p>
      <p><code>a + " 4.0"</code> は新しい文字列を返すので <code>a</code> は変わりません。<code>&lt;&lt;</code> はレシーバ自体を書き換えるため、例では <code>dup</code> してから追加しています。</p>
      <h3>文字列リテラルの凍結（Ruby 4.0 の動作）</h3>
      <p>オブジェクトを凍結（freeze）すると書き換えられなくなり、書き換えると FrozenError になります。文字列リテラルを最初から凍結する設定では、同じ内容のリテラルが1つのオブジェクトになり、誤った書き換えも例外で止まります。</p>
      <p>Ruby 3.4 から、マジックコメント（ファイル先頭で解釈を指定するコメント）のないファイルでリテラルを書き換えると、非推奨の警告を出せます<Ref n={8} />。Ruby 4.0.9 の chilled.rb を3通りで実行し、frozen.rb と比べました。</p>
      <Code lang="ruby" title="chilled.rb（マジックコメントなし）" code={`
$stdout.sync = true   # 警告（標準エラー出力）と p の出力の順をそろえる
s = "draft"
p s.frozen?
s << "!"
p s
p "draft".equal?("draft")
`} />
      <Code lang="ruby" title="frozen.rb（マジックコメントあり）" code={`
# frozen_string_literal: true
$stdout.sync = true
s = "draft"
p s.frozen?
p "draft".equal?("draft")
p (+s).frozen?
p s.dup.frozen?
p "id=#{42}".frozen?
s << "!"
`} />
      <Code lang="text" title="実行結果（Ruby 4.0.9。標準エラー出力も含む）" code={`
$ ruby chilled.rb
false
"draft!"
false
$ ruby -W:deprecated chilled.rb
false
chilled.rb:4: warning: literal string will be frozen in the future (run with --debug-frozen-string-literal for more information)
"draft!"
false
$ ruby --enable=frozen-string-literal chilled.rb
true
chilled.rb:4:in '<main>': can't modify frozen String: "draft" (FrozenError)
$ ruby frozen.rb
true
true
false
false
false
frozen.rb:9:in '<main>': can't modify frozen String: "draft" (FrozenError)
`} />
      <p>Ruby 4.0.9 では、マジックコメントなしのリテラルは凍結されず、<code>frozen?</code> は false で <code>&lt;&lt;</code> も通ります。<code>-W:deprecated</code>（または <code>-w</code>）のときだけ将来凍結される警告が出ます。この状態を chilled と呼びます<Ref n={9} />。<code>--enable=frozen-string-literal</code> では同じファイルも FrozenError になりました。</p>
      <p>ファイル先頭に <code># frozen_string_literal: true</code> を書くとリテラルは凍結され、同じ内容は同じオブジェクトになります（<code>equal?</code> が true）<Ref n={7} />。書き換えたいときは <code>+s</code>、<code>dup</code>、<code>String.new</code> で凍結されていない複製を作ります。式展開を含むリテラルは凍結されません（図 {figureNumber(95, 5)}）。</p>
      <Figure n={figureNumber(95, 5)} title="文字列リテラルを書き換えたときの結果（Ruby 4.0.9）" caption="chilled.rb と frozen.rb の実行結果をまとめた図。マジックコメントはそれを書いたファイルにだけ効く。">
        <StringStateFigure />
      </Figure>
      <p>リテラルを書き換えず <code>+</code> や式展開で新しい文字列を作れば、既定が変わっても動きます。既存コードは <code>RUBYOPT=-W:deprecated</code> を付けてテストし、警告の行を探します。RUBYOPT は ruby に渡すオプションの環境変数です。</p>
      <h3>シンボル</h3>
      <p><code>:draft</code> はシンボル（Symbol）で、名前を表します。同じ名前は実行中ずっと同じオブジェクトで、文字列 <code>"draft"</code> はマジックコメントがなければ書くたびに別になります（結果の true と false）。<code>to_s</code> と <code>to_sym</code> で相互変換でき、Rails では状態名、ハッシュのキー、列名、メソッド名に使います。<code>%i[show edit]</code> は <ChapterLink n={2} section="rails-syntax" />で扱います。</p>
    </> },
    { id: 'collections', title: '配列・ハッシュ・範囲', body: <>
      <p><Term>配列</Term>（Array）は順序がある値の集まりで、<code>tags[0]</code> が最初の要素です。<Term>ハッシュ</Term>（Hash）はキーと値の対応で、<code>article[:title]</code> のように項目名で取り出せます。設定値や API の応答でも使います<Ref n={13} />。</p>
      <Code lang="ruby" title="collections.rb" code={`
tags = ["ruby", "rails", "http"]
p tags[0]
p tags[-1]
p tags[10]
p tags.first(2)
tags << "sql"
p tags
article = { id: 42, title: "Rails 入門", tags: tags }
p article[:author]
begin
  article.fetch(:author)
rescue KeyError => e
  puts "#{e.class}: #{e.message}"
end
p article.fetch(:author, "未設定")
p article.key?(:author)
counts = Hash.new(0)
%w[ruby rails ruby].each { |t| counts[t] += 1 }
p counts
p({ "title" => "x" }[:title])
h2 = article.dup
h2[:tags] << "nginx"
p article[:tags]
`} />
      <Code lang="text" title="実行結果（Ruby 4.0.9）" code={`
"ruby"
"http"
nil
["ruby", "rails"]
["ruby", "rails", "http", "sql"]
nil
KeyError: key not found: :author
"未設定"
false
{"ruby" => 2, "rails" => 1}
nil
["ruby", "rails", "http", "sql", "nginx"]
`} />
      <p><code>tags[-1]</code> は末尾、範囲外の <code>tags[10]</code> は例外ではなく nil、<code>first(2)</code> は先頭2件の新しい配列です。</p>
      <p><code>article[:author]</code> はキーがなければ nil で、値が nil の場合と区別できません。区別には <code>key?</code> を使います。必須キーは <code>fetch</code> で取り、なければ KeyError になります。例外の扱いは <ChapterLink n={96} section="exceptions">例外処理</ChapterLink>で学びます。</p>
      <p><code>Hash.new(0)</code> はキーがないときに 0 を返し、件数管理に使えます。<code>%w[ruby rails ruby]</code> は文字列の配列です。<code>counts[t] += 1</code> は <code>counts[t] = counts[t] + 1</code> の省略形で、初出時は既定値 0 に1を足します。each は後の節で扱います。</p>
      <p><code>:title</code> は Symbol、<code>"title"</code> は String で、Hash では別のキーです。<code>{'{ "title" => "x" }'}</code> で作ったハッシュを <code>[:title]</code> で引くと nil でした。<code>JSON.parse</code> のキーは既定で String です（<code>symbolize_names: true</code> でシンボル）。<code>params</code> のように両方で引ける入れ物もあるため、呼び出し元の型を確認してアクセス方法を決めます。</p>
      <p><code>article[:tags]</code> と <code>tags</code> は同じ配列です。<code>dup</code> は外側のハッシュだけを複製し、値の配列は共有するため、<code>h2[:tags] &lt;&lt; "nginx"</code> は <code>tags</code> と <code>article[:tags]</code> にも見えます（図 {figureNumber(95, 6)}）。メソッド引数でも同じことが起こるので、期待しない変更を避けるには書き換える前に複製し、入れ子も独立させたいなら要素も複製します。</p>
      <Figure n={figureNumber(95, 6)} title="dup で複製したハッシュと、共有されたままの配列" caption="collections.rb の後半を図にした模式図。dup が複製するのはレシーバのオブジェクトだけで、中に入っているオブジェクトは同じものを指す（浅い複製）。">
        <SharedFigure />
      </Figure>
      <h3>範囲（Range）</h3>
      <p><code>1..5</code> は点が2つで両端を含み、<code>1...5</code> は3つで終わりを含みません。<code>1..</code> は上限なしです<Ref n={14} />。</p>
      <Code lang="ruby" title="範囲の例（# => の後ろは p で表示した値）" code={`
(1..5).to_a           # => [1, 2, 3, 4, 5]
(1...5).to_a          # => [1, 2, 3, 4]
(1...5).include?(5)   # => false
(1..).first(3)        # => [1, 2, 3]
(1..10).step(3).to_a  # => [1, 4, 7, 10]
("a".."e").to_a       # => ["a", "b", "c", "d", "e"]
(10..1).to_a          # => []（始まりが終わりより大きいと空）
`} />
      <p><code>where</code> に範囲を渡すと SQL の比較になります。MySQL 8.4.13 の articles テーブルで、<code>Article.where(views: 10..)</code> は <code>WHERE `articles`.`views` &gt;= 10</code>、<code>Article.where(views: 1...10)</code> は <code>WHERE `articles`.`views` &gt;= 1 AND `articles`.`views` &lt; 10</code> です。日付の「月末まで」は点の数を確認します。検索条件は <ChapterLink n={12} section="where-order-limit" />で扱います。</p>
    </> },
    { id: 'conditions', title: '真と偽を判定する', body: <>
      <p>条件式で偽になるのは <code>false</code> と <code>nil</code> だけです<Ref n={4} />。数値の <code>0</code>、空文字列、空配列も真です。JavaScript の <code>0</code> や <code>""</code>、Python の空リストと異なるため注意します。</p>
      <p>truthy.rb は9つの値を <code>v</code> に入れ、三項演算子 <code>v ? "真" : "偽"</code> で判定します。</p>
      <Code lang="ruby" title="truthy.rb" code={`
[nil, false, true, 0, "", [], {}, "false", 0.0].each do |v|
  puts format("%-8s %s", v.inspect, v ? "真" : "偽")
end
`} />
      <Code lang="text" title="実行結果（Ruby 4.0.9）" code={`
nil      偽
false    偽
true     真
0        真
""       真
[]       真
{}       真
"false"  真
0.0      真
`} />
      <p><code>if title</code> では空文字列も真になるため、空でないかは <code>empty?</code> で調べます。<code>blank?</code> と <code>present?</code> は Rails の部品である Active Support が追加し<Ref n={17} />、<code>blank?</code> は nil、false、空文字列、空白だけの文字列、空の配列とハッシュで true、<code>present?</code> はその逆です（図 {figureNumber(95, 7)}）。</p>
      <p><code>"".presence</code> は nil、<code>"Ruby".presence</code> は <code>"Ruby"</code> です。そのため <code>params[:q].presence || "すべて"</code> で既定値を使えます（<code>||</code> は左辺が nil か false なら右辺）。nil（未送信）と空文字列（空欄）を区別するかは仕様で決めます。</p>
      <Figure n={figureNumber(95, 7)} title="if・nil?・blank? の判定の違い" caption="truthy.rb と、Active Support 8.1.4.1 を読み込んで blank? を呼んだ結果をまとめた。">
        <TruthFigure />
      </Figure>
      <h3>if・unless・case</h3>
      <p>条件分岐には <code>if</code> のほかに <code>unless</code> と <code>case</code> があります。cases.rb は <code>views</code> に応じたラベルを <code>case</code> で返し、<code>map</code> で5つの値に適用します。後半は三項演算子と <code>unless</code> です。</p>
      <Code lang="ruby" title="cases.rb" code={`
def views_label(views)
  case views
  when nil     then "未集計"
  when 0       then "なし"
  when 1..99   then "少ない"
  when Integer then "多い"
  else              "不明"
  end
end
p [nil, 0, 42, 1200, "12"].map { |v| views_label(v) }
p (1..99) === 42
p Integer === "12"

published = false
p(published ? "公開中" : "下書き")
puts "下書きです" unless published
`} />
      <Code lang="text" title="実行結果（Ruby 4.0.9）" code={`
["未集計", "なし", "少ない", "多い", "不明"]
true
false
"下書き"
下書きです
`} />
      <p><code>case</code> は <code>when</code> の値の <code>===</code> に対象を渡し、最初に真の分岐を実行します。<code>===</code> は Range なら包含、クラスならそのインスタンスか、値なら等しいかです。<code>when 1..99</code> や <code>when Integer</code> と書け、<code>"12"</code> はどれにも当てはまらず「不明」になります。<code>else</code> がなければ <code>case</code> の値は nil です。</p>
      <p><code>if</code> と <code>case</code> は値を返すので代入や戻り値に使えます。<code>unless</code> は条件が偽のときに実行し、文末の修飾子としても使います。三項演算子は <code>条件 ? 真の値 : 偽の値</code> です。</p>
      <p><code>&amp;&amp;</code> は左辺が偽、<code>||</code> は左辺が真なら右辺を評価しません。<code>count &amp;&amp; count.positive?</code> は <code>count</code> が nil なら <code>positive?</code> を呼びません。両者は true/false ではなく最後に評価した値を返すため、<code>value || default</code> は既定値の指定に使えます。false を有効な設定値にするなら <code>nil?</code> やキーの有無で判断します。</p>
      <h3>同じ操作を繰り返す</h3>
      <p><code>while</code> は条件が真の間くり返し、終了条件と値の更新を自分で書きます。配列は <code>each</code> を使えば、添字を自分で増やさずに処理できます。</p>
      <Code lang="ruby" title="繰り返しの例" code={`
remaining = 3
while remaining.positive?
  puts remaining
  remaining -= 1
end

["Ruby", "Rails"].each do |title|
  puts title
end

3.times { |i| print i, " " }
puts
[3, 0, 5, -1, 8].each do |n|
  next if n.zero?
  break if n.negative?
  print n, " "
end
puts
p [1, 2].each { |n| n * 10 }
`} />
      <Code lang="text" title="実行結果（Ruby 4.0.9）" code={`
3
2
1
Ruby
Rails
0 1 2
3 5
[1, 2]
`} />
      <p><code>while</code> は 3、2、1 を表示して終了します。<code>each</code> は <code>do</code> と <code>end</code>（または <code>{'{ |i| ... }'}</code>）に要素を渡します。この処理を<Term>ブロック</Term>と呼びます。<code>times</code> は 0 から回数-1 までを渡し、<code>print</code> は改行しません。</p>
      <p><code>next</code> はその回を飛ばし、<code>break</code> は全体を終えるので、表示は 3 と 5 です。<code>each</code> はブロックの戻り値を集めずレシーバを返します。<code>map</code> との違いは <ChapterLink n={96} section="each">Enumerable</ChapterLink>、ブロックは <ChapterLink n={4} section="block-basics" />で扱います。</p>
    </> },
    { id: 'methods', title: 'メソッドの引数と戻り値', body: <>
      <p>メソッドは処理に名前を付けて再利用するもので、<code>def</code> と <code>end</code> の間に書きます。引数は呼び出し元から受け取る値です。</p>
      <p><code>article_label</code> は題名と公開状態を受け取り、ラベルを返します。<code>title:</code> のような引数は<Term>キーワード引数</Term>で、呼び出し側にも名前を書くため意味が分かります。既定値を書いた引数は省略でき、既定値のないものは必須です<Ref n={5} />。</p>
      <Code lang="ruby" title="article_label.rb（# => の後ろは p で表示した値）" code={`
def article_label(title:, published: false)
  return "題名なし" if title.empty?

  status = published ? "公開中" : "下書き"
  "[#{status}] #{title}"
end

p article_label(title: "Rails 入門")                   # => "[下書き] Rails 入門"
p article_label(title: "Rails 入門", published: true)   # => "[公開中] Rails 入門"
`} />
      <p><code>published:</code> を省略すると既定値 false で「下書き」になります。<code>return</code> はその時点でメソッドを抜け、通らなければ最後に評価した式が戻り値です。</p>
      <Figure n={figureNumber(95, 8)} title="題名を表示するメソッドの分岐" caption="早い段階で返したときは、後続の式は評価しない。"><div className="table-wrap"><table><thead><tr><th>引数の状態</th><th>メソッドが評価する式</th><th>戻り値</th></tr></thead><tbody>
        <tr><td>題名が空</td><td>先頭の <code>return</code></td><td>題名なし</td></tr>
        <tr><td>題名あり、非公開</td><td>状態を下書きとして末尾の式を評価</td><td>[下書き] と題名</td></tr>
        <tr><td>題名あり、公開済み</td><td>状態を公開中として末尾の式を評価</td><td>[公開中] と題名</td></tr>
      </tbody></table></div></Figure>
      <p>引数にはもう1種類、名前を付けずに渡す位置引数があります。位置引数は書いた順に値が入り、<code>currency = "円"</code> のように既定値を持てます。位置引数とキーワード引数を組み合わせ、誤った呼び出しを確かめます。</p>
      <Code lang="ruby" title="methods.rb" code={`
def price_label(amount, currency = "円", tax_included: true, note:)
  label = "#{amount}#{currency}"
  label += "（税込）" if tax_included
  "#{label} #{note}"
end

p price_label(1980, note: "送料別")
p price_label(10, "ドル", tax_included: false, note: "")
[
  -> { price_label(note: "x") },
  -> { price_label(1980) },
  -> { price_label(1980, note: "x", color: "red") },
  -> { price_label(1, "円", "x", note: "y") },
].each do |call|
  call.call
rescue ArgumentError => e
  puts "ArgumentError: #{e.message}"
end

def empty_title?(title) = title.strip.empty?
p empty_title?("  ")
def log_title(title)
  puts title
end
p log_title("Ruby")
`} />
      <Code lang="text" title="実行結果（Ruby 4.0.9）" code={`
"1980円（税込） 送料別"
"10ドル "
ArgumentError: wrong number of arguments (given 0, expected 1..2; required keyword: note)
ArgumentError: missing keyword: :note
ArgumentError: unknown keyword: :color
ArgumentError: wrong number of arguments (given 3, expected 1..2; required keyword: note)
true
Ruby
nil
`} />
      <p><code>{'-> { ... }'}</code> はあとで呼べる lambda を作ります。4通りの誤った呼び出しを <code>call</code> で実行し、<code>rescue</code> で ArgumentError を受け止めます。</p>
      <p><code>expected 1..2</code> は位置引数1〜2個、<code>given 0</code> や <code>given 3</code> は実際の個数です。<code>missing keyword: :note</code> は必須キーワードの欠落、<code>unknown keyword: :color</code> は未定義の名前です。どれも本体が動く前に ArgumentError になります。</p>
      <p>Ruby が調べるのは個数と名前だけで、値の型は検査しません。<code>published:</code> に文字列 <code>"false"</code> を渡すと真と判定され「公開中」になります。フォームは <code>"1"</code> や <code>"false"</code>、JSON は true/false で届くため、呼ぶ前に真偽値へ変換します。</p>
      <p><code>def empty_title?(title) = title.strip.empty?</code> は1行のメソッド定義です（Ruby 3.0 以降）。<code>?</code> は真偽を返すメソッド、<code>!</code> はレシーバを書き換えるか失敗を例外で知らせる同名メソッドに付けます。<code>save</code> と <code>save!</code> が例です。</p>
      <p><code>log_title</code> の戻り値は末尾の <code>puts</code> が返す nil でした。文字列を返すつもりで <code>puts</code> を書くと、呼び出し元は値を受け取れません。ラベル作成と表示を分けると、テストでは戻り値だけを比べられます。</p>
      <p><code>name: 値</code> の <code>{'{}'}</code> 省略や <code>*args</code>/<code>**options</code> は <ChapterLink n={2} section="rails-syntax" />、メソッド探索は <ChapterLink n={2} section="class-instance">クラスとインスタンス</ChapterLink>、ブロックは <ChapterLink n={4} section="block-basics">ブロック</ChapterLink>で扱います。</p>
    </> },
    { id: 'nil-safety', title: 'nil を扱う書き方：&. と ||=', body: <>
      <p>Rails では値がないことを nil で表します。<code>find_by</code> は見つからなければ nil、任意の著者を返す <code>article.author</code> も nil になり得ます。nil にメソッドを呼ぶと NoMethodError になるため、短い書き方があります。</p>
      <p>nilsafe.rb は記事と著者を、決まった属性を持つ小さなクラスを作る <code>Struct</code> で表します。<code>a1</code> は著者佐藤、<code>a2</code> は著者 nil です。行末の <code>rescue</code> はその行の例外を捕まえ、<code>$!</code> は発生した例外です。</p>
      <Code lang="ruby" title="nilsafe.rb" code={`
Author = Struct.new(:name)
Article = Struct.new(:title, :author)
a1 = Article.new("Ruby", Author.new("佐藤"))
a2 = Article.new("Rails", nil)
p a1.author&.name
p a2.author&.name
begin
  a2.author.name
rescue NoMethodError => e
  puts "NoMethodError: #{e.message}"
end
p a2.author&.name&.upcase
p a2.author&.name.upcase rescue puts "&. の後ろの .upcase: #{$!.message}"
p false&.to_s

x = nil
x ||= "既定値"
p x
flag = false
flag ||= true
p flag

h = { user: { profile: { name: "佐藤" } } }
p h.dig(:user, :profile, :name)
p h.dig(:user, :address, :city)
`} />
      <Code lang="text" title="実行結果（Ruby 4.0.9）" code={`
"佐藤"
nil
NoMethodError: undefined method 'name' for nil
nil
&. の後ろの .upcase: undefined method 'upcase' for nil
"false"
"既定値"
true
"佐藤"
nil
`} />
      <p><code>&amp;.</code> は safe navigation 演算子で、レシーバが nil なら呼び出さず nil を返し、引数も評価しません<Ref n={6} />。<code>a2.author&amp;.name</code> は nil、<code>a2.author.name</code> は NoMethodError です。</p>
      <p>注意点が2つあります。1つ目は、<code>&amp;.</code> が飛ばすのはその1回の呼び出しだけです。<code>a2.author&amp;.name.upcase</code> は nil に <code>.upcase</code> を呼んで NoMethodError になります。Ruby では続く呼び出しにも <code>&amp;.</code> を付けます。2つ目は、<code>&amp;.</code> は nil だけを見るので、<code>false&amp;.to_s</code> は <code>"false"</code> を返します（図 {figureNumber(95, 9)} の左）。</p>
      <p><code>x ||= 値</code> は x が nil か false なら代入し、真なら右辺を評価しません<Ref n={3} />。<code>flag ||= true</code> は false を true にします。</p>
      <p>Rails では <code>||=</code> を、一度調べた値をインスタンス変数に保存し、2回目からは保存した値を返すメモ化に使います。<code>current_user</code> のようなメソッドは1つの要求で何度も呼ばれるため、1回目の結果を保存してデータベース検索を避けます（<ChapterLink n={2} section="class-instance" />）。</p>
      <p>memo.rb は <code>||=</code> と <code>defined?</code> で <code>find_user</code> の呼び出し回数を比べます。<code>@calls</code> は回数で、<code>attr_reader :calls</code> により <code>c.calls</code> で読めます。<code>find_user</code> は未ログインを想定して nil を返し、それぞれ3回呼びます。</p>
      <Code lang="ruby" title="memo.rb" code={`
class Controller
  attr_reader :calls
  def initialize = @calls = 0
  def find_user
    @calls += 1
    nil   # ログインしていない利用者
  end
  def current_user_or
    @current_user ||= find_user
  end
  def current_user_defined
    return @current_user2 if defined?(@current_user2)
    @current_user2 = find_user
  end
end
c = Controller.new
3.times { c.current_user_or }
p c.calls
c2 = Controller.new
3.times { c2.current_user_defined }
p c2.calls
`} />
      <Code lang="text" title="実行結果（Ruby 4.0.9）" code={`
3
1
`} />
      <p><code>||=</code> では nil を保存しても次の呼び出しで再び代入するため、<code>find_user</code> は3回呼ばれました（図 {figureNumber(95, 9)} の右）。DB 検索なら同じ SQL を繰り返します。nil や false も保存したい場合は <code>defined?(@current_user2)</code> を使い、代入済みなら値を返します。この方法では1回でした。</p>
      <Figure n={figureNumber(95, 9)} title="&. と ||= を評価する順" caption="nilsafe.rb と memo.rb の結果をもとにした流れ図。">
        <NilFlowFigure />
      </Figure>
      <p>入れ子のハッシュは <code>dig</code> を使うと、途中が nil なら nil を返します。<code>h[:user][:address][:city]</code> は <code>h[:user][:address]</code> が nil のため、次の <code>[:city]</code> で NoMethodError になります。</p>
      <p><code>&amp;.</code> は nil を例外にしないため、nil があってはならない場所で使うと誤りを隠します。著者が必ずいる記事に <code>article.author&amp;.name</code> を使うと、不整合でも空欄になるだけです。nil があり得る場所だけ <code>&amp;.</code> を使い、必ずある値は <code>fetch</code> や <code>find</code>（見つからなければ例外）で取り出します。</p>
    </> },
    { id: 'practice', title: 'Rails に届いた入力を扱う', body: <>
      <p>コントローラーの <code>params</code> は URL やフォームの値を読む <code>ActionController::Parameters</code> で、Hash ではありません<Ref n={16} />。Rails を起動せず、actionpack 8.1.4.1 だけで <code>/articles/42?page=2</code> に近い params を作りました。</p>
      <Code lang="ruby" title="params.rb" code={`
require "action_controller"
params = ActionController::Parameters.new(
  "id" => "42", "page" => "2",
  "article" => { "title" => "Rails 入門", "admin" => "1" }
)
p params[:id]
p params["id"]
p params[:id].class
p params[:article].class
p params[:missing]
p params.fetch(:page, "1")
begin
  params.require(:comment)
rescue ActionController::ParameterMissing => e
  puts "#{e.class}: #{e.message}"
end
permitted = params.require(:article).permit(:title)
p permitted.to_h
p params.dig(:article, :title)

id = 42
title = "Rails 入門"
p({ id:, title: })
p({ :id => 42 } == { id: 42 })
`} />
      <Code lang="text" title="実行結果（Ruby 4.0.9、actionpack 8.1.4.1）" code={`
"42"
"42"
String
ActionController::Parameters
nil
"2"
ActionController::ParameterMissing: param is missing or the value is empty or invalid: comment
{"title" => "Rails 入門"}
"Rails 入門"
{id: 42, title: "Rails 入門"}
true
`} />
      <p><code>params[:id]</code> と <code>params["id"]</code> はどちらも <code>"42"</code> で、クラスは String です。Parameters はキーを文字列で保持し、シンボルでも引けます。URL やフォームの値は数字に見えても文字列で、入れ子も Parameters なので <code>dig</code> と <code>fetch</code> が使えます。</p>
      <p><code>require</code> はキーがなければ <code>ActionController::ParameterMissing</code> を発生させます。<code>permit</code> は許可した属性だけを残すため、送られた <code>admin</code> は消えます。params と許可属性は <ChapterLink n={10} section="params" />で扱います。</p>
      <p><code>{'{ id: 42 }'}</code> は <code>{'{ :id => 42 }'}</code> と同じシンボルキーのハッシュです。Ruby 3.1 からは変数があれば <code>{'{ id:, title: }'}</code> と省略できます<Ref n={15} />。<code>{'render json: { id:, title: }'}</code> はその値を持つハッシュを JSON にし、<code>redirect_to @article, notice: "保存しました"</code> のように最後の <code>{'{}'}</code> も省略できます。</p>
      <p>文字列は数値を期待する処理の直前に変換し、範囲を決めます。<code>to_i</code> は <code>"abc"</code> を 0 にしてエラーにしません。<code>Integer("abc", 10)</code> は ArgumentError、<code>exception: false</code> なら nil です。第2引数の 10 は十進指定で、省略すると <code>"0x1A"</code> のような16進も受け付けます。<code>page_number</code> はこれを使ってページ番号を返します。</p>
      <Code lang="ruby" title="page_number.rb（# => の後ろは p で表示した値）" code={`
def page_number(raw)
  return nil unless raw.is_a?(String)

  number = Integer(raw, 10, exception: false)
  number if number && number.between?(1, 100)
end

p page_number("2")       # => 2
p page_number("abc")     # => nil
p page_number("101")     # => nil
`} />
      <p><code>page_number</code> は文字列だけを対象に、1〜100 の整数なら返し、それ以外は nil です。<code>number if …</code> は条件が真なら number、偽なら nil を返します。</p>
      <p><code>Integer</code> が受け付ける書き方は入力規則と一致しないため、半角数字だけなら変換前に書式も確かめます。page がない場合と不正な場合が同じ nil なので、区別が必要なら戻り値を分けます。</p>
      <p><code>Article.find(params[:id])</code> は文字列のままで動きます。Rails で DB の表を扱う Active Record が列の型に合わせて変換し、<code>Article.find("42")</code> の SQL は <code>WHERE `articles`.`id` = 42 LIMIT 1</code> になるためです。integer 型の <code>views</code> に <code>"15"</code> を代入しても Integer の 15 になります（図 {figureNumber(95, 10)}）。計算に使う値は自分で変換し、Active Record には列の型変換を任せます。</p>
      <Figure n={figureNumber(95, 10)} title="URL から届いた値の型が変わる場所" caption="params.rb と MySQL 8.4.13 での Article.find(&quot;42&quot;) の実行結果をもとにした流れ図。ルーティングと params の作られ方は簡略化している。">
        <ParamsFigure />
      </Figure>
      <p><code>"2" == 2</code> は偽、変換後の <code>2 == 2</code> は真です。<code>=</code> は代入、<code>==</code> は比較です。値の一致を調べる処理では、変数の型をコードとテストで確かめます。</p>
      <p>JSON ではページ番号が数値で届くこともあります。受け取り方が変わっても、内部の型と範囲をそろえれば表示や問い合わせは入力元に依存しません。属性を更新する処理では、値の型、保存できる条件、変更してよい属性を別々に検査します。</p>
    </> },
    { id: 'tradeoffs', title: '判断基準とトレードオフ', body: <>
      <p>この章で見た書き方には、同じ目的に複数の選択肢があります。どれを選ぶかの判断の材料をまとめます。表の「判断の目安」は本書の推奨で、チームの規約がある場合はそちらを優先します。</p>
      <Figure n={figureNumber(95, 11)} title="選択肢と判断の目安" caption="判断の目安は設計上の意見。事実として確かめた動作は各節の実行結果を参照。"><div className="table-wrap"><table><thead><tr><th>場面</th><th>選択肢</th><th>判断の目安</th></tr></thead><tbody>
        <tr><td>金額を計算する</td><td>Integer（最小単位）、BigDecimal、Float</td><td>Float は使わない。単一通貨で小数部のない金額なら Integer、税率や単価に小数があるなら BigDecimal。どちらでも端数処理を仕様で決める</td></tr>
        <tr><td>ハッシュから値を取る</td><td><code>h[:key]</code>、<code>h.fetch(:key)</code>、<code>h.fetch(:key, 既定値)</code></td><td>必ずあるはずのキーは <code>fetch</code> で取り、欠けたら例外にする。任意のキーは既定値付きの <code>fetch</code> で既定値を明示する</td></tr>
        <tr><td>ハッシュのキー</td><td>Symbol、String</td><td>コードの中で作るハッシュは Symbol。外部から来た JSON は String のまま扱うか、受け取った直後に一度だけ変換する</td></tr>
        <tr><td>nil かもしれない値</td><td><code>&amp;.</code>、<code>if</code> で分岐、例外にする</td><td>仕様で nil があり得る場所だけ <code>&amp;.</code>。あってはならない nil は例外にして早く見つける</td></tr>
        <tr><td>一度だけ計算する</td><td><code>||=</code>、<code>defined?</code></td><td>結果が nil や false になり得るなら <code>defined?</code> を使う</td></tr>
        <tr><td>文字列を数値にする</td><td><code>to_i</code>、<code>Integer(s, 10)</code></td><td>入力の検査では <code>Integer</code>。<code>to_i</code> は "abc" を 0 にするので、誤った入力を 0 と区別できない</td></tr>
        <tr><td>文字列リテラル</td><td>マジックコメントを書く、書かない</td><td>新しく書くファイルではリテラルを書き換えないコードにする。マジックコメントを書くかはチームで統一する</td></tr>
      </tbody></table></div></Figure>
      <p>共通するのは、想定外の値でその場で例外にするか、既定値で続けるかの選択です。既定値は画面を保てますが誤りが後まで運ばれ、例外は要求を失敗させますがログに原因の行が残ります。欠けたときに続けてよいかで決めます。例外後の扱いは <ChapterLink n={96} section="boundaries" />で考えます。</p>
      <Callout kind="note" title="型の検査を補う方法">
        <p>Ruby 本体は事前に型を検査しませんが、RBS と Steep などの道具があります。本書では扱いません。外から値を受け取る場所で変換と範囲確認を行い、RSpec（Ruby のテスト用ライブラリ）で入力の種類ごとの結果をテストする方法でも、多くの型誤りを見つけられます。</p>
      </Callout>
      <h3>関連する章</h3>
      <ul>
        <li>クラスの定義、インスタンス変数、メソッド探索：<ChapterLink n={2} section="class-instance" />、<ChapterLink n={2} section="method-lookup" /></li>
        <li>Rails の省略記法（<code>%i[...]</code>、括弧の省略、<code>*args</code> と <code>**options</code>）：<ChapterLink n={2} section="rails-syntax" /></li>
        <li>ブロックと yield：<ChapterLink n={4} section="block-basics" /></li>
        <li>配列・ハッシュの加工と例外処理：<ChapterLink n={96} /></li>
        <li>params と許可する属性：<ChapterLink n={10} section="params" /></li>
        <li>列の型と型変換（decimal と BigDecimal）：<ChapterLink n={11} section="types" /></li>
        <li>金額の値オブジェクト：<ChapterLink n={33} section="value-objects" /></li>
      </ul>
    </> },
  ],
  sources: [
    { title: 'Ruby Syntax', publisher: 'Ruby Documentation', url: `${RD}/syntax_rdoc.html`, accessed: '2026-11-27', version: 'Ruby 4.0', note: 'リテラル、代入、条件式、メソッドの構文の一覧。実行例は Ruby 4.0.9 で実測。' },
    { title: 'Literals', publisher: 'Ruby Documentation', url: `${RD}/syntax/literals_rdoc.html`, accessed: '2026-11-27', version: 'Ruby 4.0', note: '文字列リテラルの引用符と式展開、シンボル、範囲、ハッシュのリテラル。' },
    { title: 'Assignment', publisher: 'Ruby Documentation', url: `${RD}/syntax/assignment_rdoc.html`, accessed: '2026-11-27', version: 'Ruby 4.0', note: 'ローカル変数が代入で作られること、||= などの省略形の代入。' },
    { title: 'Control Expressions', publisher: 'Ruby Documentation', url: `${RD}/syntax/control_expressions_rdoc.html`, accessed: '2026-11-27', version: 'Ruby 4.0', note: 'if・unless・case・while と、nil と false だけが偽であること。' },
    { title: 'Methods', publisher: 'Ruby Documentation', url: `${RD}/syntax/methods_rdoc.html`, accessed: '2026-11-27', version: 'Ruby 4.0', note: '位置引数、既定値、キーワード引数、戻り値、1行のメソッド定義。' },
    { title: 'Calling Methods', publisher: 'Ruby Documentation', url: `${RD}/syntax/calling_methods_rdoc.html`, accessed: '2026-11-27', version: 'Ruby 4.0', note: 'safe navigation 演算子 &. がレシーバが nil のとき呼び出しと引数の評価を飛ばすこと。' },
    { title: 'Code Comments（Magic Comments）', publisher: 'Ruby Documentation', url: `${RD}/syntax/comments_rdoc.html`, accessed: '2026-11-27', version: 'Ruby 4.0', note: 'frozen_string_literal の指定、既定値、--enable=frozen-string-literal、式展開を含むリテラルは凍結しないこと。' },
    { title: 'NEWS for Ruby 3.4.0', publisher: 'Ruby Documentation', url: `${RD}/NEWS/NEWS-3_4_0_md.html`, accessed: '2026-11-27', version: 'Ruby 3.4.0', note: 'マジックコメントのないファイルの文字列リテラルを書き換えると非推奨の警告を出せること（-W:deprecated）。bigdecimal が bundled gem になったこと。' },
    { title: 'class String', publisher: 'Ruby Documentation', url: `${RD}/String.html`, accessed: '2026-11-27', version: 'Ruby 4.0', note: '+string が凍結済みや chilled の文字列の複製を返すこと、length と bytesize。' },
    { title: 'class Float', publisher: 'Ruby Documentation', url: `${RD}/Float.html`, accessed: '2026-11-27', version: 'Ruby 4.0', note: 'Float が倍精度の浮動小数点数で、十進の小数を近似すること。prev_float・next_float。' },
    { title: 'class BigDecimal', publisher: 'Ruby Documentation', url: `${RD}/BigDecimal.html`, accessed: '2026-11-27', version: 'Ruby 4.0（bigdecimal 4.1.3 で実測）', note: '十進の任意精度の数値、文字列からの生成、round の丸め方法。' },
    { title: 'class Integer', publisher: 'Ruby Documentation', url: `${RD}/Integer.html`, accessed: '2026-11-27', version: 'Ruby 4.0', note: '整数除算の結果、fdiv、div、桁数の上限がないこと。' },
    { title: 'class Hash', publisher: 'Ruby Documentation', url: `${RD}/Hash.html`, accessed: '2026-11-27', version: 'Ruby 4.0', note: '[] と fetch と key?、既定値、dig、dup。' },
    { title: 'class Range', publisher: 'Ruby Documentation', url: `${RD}/Range.html`, accessed: '2026-11-27', version: 'Ruby 4.0', note: '.. と ... の違い、終わりのない範囲、step。' },
    { title: 'NEWS for Ruby 3.1.0', publisher: 'Ruby Documentation', url: `${RD}/NEWS/NEWS-3_1_0_md.html`, accessed: '2026-11-27', version: 'Ruby 3.1.0', note: 'ハッシュリテラルとキーワード引数で値を省略できるようになったこと。' },
    { title: 'ActionController::Parameters', publisher: 'Ruby on Rails API', url: 'https://api.rubyonrails.org/v8.1/classes/ActionController/Parameters.html', accessed: '2026-11-27', version: 'Rails 8.1.4.1', note: '文字列とシンボルのどちらのキーでも引けること、require・permit・fetch・dig。' },
    { title: 'Active Support Core Extensions（blank? and present?）', publisher: 'Ruby on Rails Guides', url: 'https://guides.rubyonrails.org/v8.1/active_support_core_extensions.html#blank-questionmark-and-present-questionmark', accessed: '2026-11-27', version: 'Rails 8.1', note: 'blank? が true になる値と presence。' },
    { title: 'activemodel/lib/active_model/type/decimal.rb', publisher: 'rails/rails（GitHub）', url: `${GH}/activemodel/lib/active_model/type/decimal.rb`, accessed: '2026-11-27', version: 'Rails 8.1.4.1', note: 'decimal 型の値を BigDecimal に変換すること（65行目付近の BigDecimal(value, precision ...)）。' },
    { title: 'class NilClass', publisher: 'Ruby Documentation', url: `${RD}/NilClass.html`, accessed: '2026-11-27', version: 'Ruby 4.0', note: 'nil が NilClass のオブジェクトで、to_a・to_s などを持つこと。' },
    { title: 'class Array（sum）', publisher: 'Ruby Documentation', url: `${RD}/Array.html`, accessed: '2026-11-27', version: 'Ruby 4.0', note: 'Array#sum の実装（ドキュメントに表示される C のソース）が Float の加算に Kahan-Babuska の補正つき加算を使うこと。' },
  ],
}

export default chapter
