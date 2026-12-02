import type { Chapter } from '../content/types'
import { withExplanations } from '../explanations/shared'
import { explanation05 } from '../explanations/ruby'
import { Callout, ChapterLink, Code, Figure, Ref, Term } from '../components/content'
import { Arrow, Box, Svg, T } from '../components/diagram'

const GH = 'https://github.com/rails/rails/blob/v8.1.4.1'

/* ---------- 図 8-1 Article の宣言と Rails が作ったメソッドの置き場所 ---------- */
function GeneratedFigure() {
  const right: { y: number; lines: string[]; fill: 'box2' | 'box3' }[] = [
    { y: 30, lines: ['Article::GeneratedAssociationMethods', 'author / comments / comment_ids / tags …（37個）'], fill: 'box2' },
    { y: 88, lines: ['enum が作るモジュール（名前なし）', 'draft? / draft! / published? …（6個）'], fill: 'box2' },
    { y: 146, lines: ['#<Class:Article>（特異クラス）', 'recent / draft / published / statuses …'], fill: 'box3' },
    { y: 210, lines: ['Article::GeneratedAttributeMethods', 'title / title= / title_changed? …（287個）'], fill: 'box2' },
  ]
  return (
    <Svg
      id="8-1"
      w={780}
      h={320}
      label="デモの Article の宣言と、Rails が作ったメソッドの置き場所。belongs_to・has_many・has_one_attached からは、author、comments、comment_ids、tags などの37個のメソッドが Article::GeneratedAssociationMethods に作られる。enum :status からは draft? や draft! などの6個のメソッドが名前の無いモジュールに作られ、draft や published などのクラスメソッドも作られる。scope :recent からはクラスメソッド recent が Article の特異クラスに作られる。articles テーブルの列からは title、title=、title_changed? などの287個のメソッドが Article::GeneratedAttributeMethods に作られる。Article.ancestors では、Article の後ろに enum のモジュール、GeneratedAssociationMethods、GeneratedAttributeMethods の順に並ぶ"
    >
      <T x={20} y={18} fs={12} tone="muted">
        app/models/article.rb（デモ。一部を省略）
      </T>
      <Box
        x={20}
        y={30}
        w={330}
        h={160}
        lines={[
          'class Article < ApplicationRecord',
          '  belongs_to :author, optional: true',
          '  has_many :comments',
          '  has_many :taggings',
          '  has_many :tags, through: :taggings',
          '  enum :status, { draft: 0, … }',
          '  has_one_attached :cover …',
          '  scope :recent, -> { … }',
          'end',
        ]}
        mono
        fs={11}
        fill="bg"
        align="start"
      />
      <Box x={20} y={210} w={330} h={44} lines={['articles テーブルの列', 'id・title・body・status など13列']} fs={12} fill="box4" subTone="muted" />
      <T x={430} y={18} fs={12} tone="muted">
        Rails が作ったメソッドの置き場所
      </T>
      {right.map((r) => (
        <Box key={r.y} x={430} y={r.y} w={330} h={44} lines={r.lines} mono fs={11.5} fill={r.fill} bold subTone="muted" />
      ))}
      <Arrow x1={350} y1={79} x2={428} y2={52} />
      <Arrow x1={350} y1={125} x2={428} y2={110} />
      <Arrow x1={350} y1={156} x2={428} y2={168} />
      <Arrow x1={350} y1={232} x2={428} y2={232} />
      <T x={20} y={290} fs={11.5} tone="muted">
        Article.ancestors では、Article の後ろに enum のモジュール、GeneratedAssociationMethods、GeneratedAttributeMethods の順に並ぶ
      </T>
    </Svg>
  )
}

/* ---------- 図 8-2 DSL の宣言が登録するものと使われる時点 ---------- */
function DslRegisterFigure() {
  const rows = [
    ['resources :articles', 'ルートの一覧（URL とアクションの対応）', '要求が届いてアクションを選ぶとき'],
    ['before_action :set_article', 'process_action のコールバックの列', 'アクションを実行する前'],
    ['validates :body, presence: true', 'バリデーター（PresenceValidator）', 'valid? や save のとき'],
    ['has_many :comments', 'comments などのメソッドと関連の情報', 'comments を呼んだとき'],
  ]
  return (
    <Svg
      id="8-2"
      w={780}
      h={290}
      label="Rails の DSL の宣言は、ファイルやクラスを読み込むときに実行され、情報を登録する。resources :articles はルートの一覧に登録し、要求が届いてアクションを選ぶときに使われる。before_action :set_article は process_action のコールバックの列に登録し、アクションを実行する前に使われる。validates :body, presence: true はバリデーターを登録し、valid? や save のときに使われる。has_many :comments はメソッドと関連の情報を作り、comments を呼んだときに使われる"
    >
      <T x={20} y={18} fs={12} tone="muted">
        宣言（読み込むときに実行）
      </T>
      <T x={270} y={18} fs={12} tone="muted">
        登録されるもの
      </T>
      <T x={540} y={18} fs={12} tone="muted">
        使われる時点
      </T>
      {rows.map(([decl, reg, use], i) => {
        const y = 32 + i * 56
        return (
          <g key={decl}>
            <Box x={20} y={y} w={228} h={40} lines={decl} mono fs={11} fill="bg" />
            <Arrow x1={248} y1={y + 20} x2={268} y2={y + 20} />
            <Box x={270} y={y} w={252} h={40} lines={reg} fs={11.5} fill="box4" />
            <Arrow x1={522} y1={y + 20} x2={538} y2={y + 20} />
            <Box x={540} y={y} w={220} h={40} lines={use} fs={11.5} fill="box5" />
          </g>
        )
      })}
      <T x={20} y={270} fs={11.5} tone="muted">
        宣言は登録だけを行い、登録したものを Rails が後で使う
      </T>
    </Svg>
  )
}

/* ---------- 図 8-3 class_attribute の値の置き場所 ---------- */
function ClassAttributeFigure() {
  return (
    <Svg
      id="8-3"
      w={640}
      h={300}
      label="class_attribute :settings を Base に定義すると、Base の特異クラスに settings、settings=、private な __class_attr_settings（値 {timeout: 5} を返す）が定義される。Child.settings = ... を実行すると、Child の特異クラスに {timeout: 10} を返す __class_attr_settings が追加される。Other の特異クラスには定義がないので、Other.settings は superclass である Base の特異クラスの値を読む"
    >
      <Box
        x={160}
        y={16}
        w={320}
        h={100}
        lines={['#<Class:Base>', 'settings / settings=', '__class_attr_settings → {timeout: 5}', '__class_attr_settings=']}
        mono
        fs={12}
        fill="box3"
        bold
      />
      <Box
        x={20}
        y={176}
        w={290}
        h={70}
        lines={['#<Class:Child>', '__class_attr_settings → {timeout: 10}', '（Child.settings = … で追加）']}
        mono
        fs={11.5}
        fill="box3"
        bold
        accent
      />
      <Box x={330} y={176} w={290} h={70} lines={['#<Class:Other>', '（定義なし）']} mono fs={12} fill="box3" bold />
      <Arrow x1={165} y1={176} x2={260} y2={118} dashed />
      <Arrow x1={475} y1={176} x2={380} y2={118} dashed />
      <T x={196} y={140} fs={11} tone="muted" anchor="end" mono>
        superclass
      </T>
      <T x={444} y={140} fs={11} tone="muted" mono>
        superclass
      </T>
      <T x={20} y={270} fs={12} tone="muted">
        Child.settings → #&lt;Class:Child&gt; で見つかる（{'{timeout: 10}'}）
      </T>
      <T x={20} y={290} fs={12} tone="muted">
        Other.settings → #&lt;Class:Other&gt; に無いので #&lt;Class:Base&gt; で見つかる（{'{timeout: 5}'}）
      </T>
    </Svg>
  )
}

/* ---------- 図 8-4 Concern を include したときの処理順 ---------- */
function ConcernFigure() {
  const N = 90
  const C = 320
  const G = 545
  const lane = (x: number, name: string) => (
    <g key={name}>
      <Box x={x - 80} y={10} w={160} h={30} lines={name} mono fs={12.5} fill={name === 'Note' ? 'box' : 'box2'} />
      <line x1={x} y1={40} x2={x} y2={392} stroke="var(--fig-line)" strokeDasharray="3 4" />
    </g>
  )
  const self = (x: number, y: number, text: string) => <Box x={x - 105} y={y - 15} w={210} h={30} lines={text} fs={11.5} fill="box5" />
  return (
    <Svg
      id="8-4"
      w={680}
      h={430}
      label="Commentable（Taggable に依存する Concern）を Note に include したときの処理順。1. Note が Commentable.append_features(Note) を呼ぶ。2. Commentable は依存先の Taggable を先に Note に include する。3. Taggable は super で Note の ancestors に自分を挿入する。4. Taggable は Note.extend(ClassMethods) を行う。5. Taggable は自分の included ブロックを Note.class_eval で実行する。6. Commentable が super で Note の ancestors に自分を挿入する。7. Commentable の included ブロックを Note.class_eval で実行する"
    >
      {lane(N, 'Note')}
      {lane(C, 'Commentable')}
      {lane(G, 'Taggable')}

      <Arrow x1={N} y1={70} x2={C - 2} y2={70} />
      <T x={(N + C) / 2} y={58} fs={11.5} anchor="middle">
        ① include → append_features(Note)
      </T>
      <Arrow x1={C} y1={116} x2={G - 2} y2={116} />
      <T x={(C + G) / 2} y={104} fs={11.5} anchor="middle">
        ② 依存先を先に Note.include(Taggable)
      </T>
      {self(G, 162, '③ super：ancestors に挿入')}
      <Arrow x1={G} y1={208} x2={N + 2} y2={208} />
      {/* 文字の下を背景色で塗り、Commentable の縦の破線が文字に重ならないようにする */}
      <rect x={(N + G) / 2 - 140} y={187} width={280} height={18} fill="var(--fig-bg)" />
      <T x={(N + G) / 2} y={196} fs={11.5} anchor="middle">
        ④ Note.extend(Taggable::ClassMethods)
      </T>
      <Arrow x1={G} y1={254} x2={N + 2} y2={254} />
      <rect x={(N + G) / 2 - 160} y={233} width={320} height={18} fill="var(--fig-bg)" />
      <T x={(N + G) / 2} y={242} fs={11.5} anchor="middle">
        ⑤ Note.class_eval(Taggable の included ブロック)
      </T>
      {self(C, 300, '⑥ super：ancestors に挿入')}
      <Arrow x1={C} y1={346} x2={N + 2} y2={346} />
      <T x={(N + C) / 2} y={334} fs={11.5} anchor="middle">
        ⑦ class_eval(included ブロック)
      </T>
      <T x={20} y={414} fs={12} tone="muted" mono>
        結果：Note.ancestors → [Note, Commentable, Taggable, Object, …]
      </T>
    </Svg>
  )
}

/* ---------- 図 8-5 コールバックの定義順と実行の入れ子 ---------- */
function CallbackNestingFigure() {
  const defs = ['around1', 'before A', 'after A', 'around2', 'before B', 'after B']
  return (
    <Svg
      id="8-5"
      w={640}
      h={330}
      label="左は set_callback で定義した順序：around1、before A、after A、around2、before B、after B。右は実行時の入れ子：around1 の前半、before A、around2 の前半、before B、本体、after B、around2 の後半、after A、around1 の後半の順に実行される。around はそれより後に定義したコールバックと本体を包む"
    >
      <T x={20} y={18} fs={12} tone="muted">
        定義の順（set_callback）
      </T>
      {defs.map((d, i) => (
        <Box key={d} x={20} y={34 + i * 40} w={180} h={30} lines={d} mono fs={12.5} fill={d.startsWith('around') ? 'box2' : 'bg'} />
      ))}
      <T x={270} y={18} fs={12} tone="muted">
        実行の入れ子（上から順に実行）
      </T>
      <rect x={270} y={30} width={350} height={290} rx={8} fill="var(--fig-box2)" stroke="var(--fig-line)" />
      <T x={286} y={50} mono fs={12.5}>
        around1 前
      </T>
      <T x={300} y={78} mono fs={12.5}>
        before A
      </T>
      <rect x={290} y={96} width={310} height={160} rx={8} fill="var(--fig-bg)" stroke="var(--fig-line)" />
      <T x={306} y={116} mono fs={12.5}>
        around2 前
      </T>
      <T x={320} y={144} mono fs={12.5}>
        before B
      </T>
      <Box x={320} y={160} w={250} h={30} lines="本体（run_callbacks のブロック）" fs={12} fill="box5" accent />
      <T x={320} y={208} mono fs={12.5}>
        after B
      </T>
      <T x={306} y={236} mono fs={12.5}>
        around2 後
      </T>
      <T x={300} y={278} mono fs={12.5}>
        after A
      </T>
      <T x={286} y={304} mono fs={12.5}>
        around1 後
      </T>
    </Svg>
  )
}

/* ---------- 図 8-6 has_many :comments が行うこと ---------- */
function HasManyFigure() {
  const steps = [
    'create_reflection：HasManyReflection を作る',
    'define_accessors：関連メソッドを定義',
    'define_callbacks：dependent: 指定時の削除処理',
    'define_validations など（関連の種類ごと）',
  ]
  return (
    <Svg
      id="8-6"
      w={680}
      h={340}
      label="has_many :comments を実行すると、まず Builder::HasMany.build が呼ばれ、Reflection の作成、関連メソッドの定義、dependent オプションのコールバック登録、バリデーションなどの登録を行う。関連メソッドの comments、comments=、comment_ids、comment_ids= は、Article に include 済みの Article::GeneratedAssociationMethods モジュールに定義される。次に Reflection.add_reflection が、作った Reflection を class_attribute の _reflections に登録する"
    >
      <Box x={20} y={20} w={240} h={50} lines={['has_many :comments', 'Article のクラス本体で実行']} mono={false} bold fill="bg" subTone="muted" />
      <Box x={330} y={20} w={330} h={50} lines={['① Builder::HasMany.build', '(Article, :comments, scope, options)']} mono fs={12} />
      <Arrow x1={260} y1={45} x2={328} y2={45} />
      <line x1={345} y1={70} x2={345} y2={238} stroke="var(--fig-line)" strokeWidth={1.5} />
      {steps.map((s, i) => {
        const y = 86 + i * 42
        return (
          <g key={s}>
            <Arrow x1={345} y1={y + 15} x2={362} y2={y + 15} />
            <Box x={364} y={y} w={296} h={30} lines={s} fs={11.5} />
          </g>
        )
      })}
      <Box x={20} y={120} w={260} h={74} lines={['Article::GeneratedAssociationMethods', 'comments / comments=', 'comment_ids / comment_ids=']} mono fs={11.5} fill="box2" bold />
      <Arrow x1={362} y1={143} x2={282} y2={150} />
      <T x={20} y={210} fs={11.5} tone="muted">
        Article に include 済みのモジュール（図4-6 の1番目）
      </T>

      <Box x={20} y={262} w={260} h={44} lines="② Reflection.add_reflection" mono fs={12.5} />
      <Box x={350} y={262} w={310} h={44} lines={['Article._reflections', '= {comments: HasManyReflection}']} mono fs={11.5} fill="box4" />
      <Arrow x1={280} y1={284} x2={348} y2={284} />
      <Arrow d="M20,52 H10 V284 H18" />
      <T x={350} y={326} fs={11.5} tone="muted">
        class_attribute なので親クラスには影響しない
      </T>
    </Svg>
  )
}

/* ---------- 図（番号なし）クラスのインスタンス変数とクラス変数の保存場所 ---------- */
function ClassVariableFigure() {
  return (
    <Svg
      id="ch05-class-vars"
      w={780}
      h={250}
      label="左はクラスのインスタンス変数で書いた場合。Member で validates_presence_of :name, :email を呼ぶと、concat で Member の @presence に [:name, :email] が入る。Member を継承した Admin は何も呼んでいないので、Admin の @presence は無く、Admin.presence_attributes は nil を返す。右はクラス変数で書いた場合。MiniModel を継承した Member と Product がそれぞれ validates_presence_of を呼ぶと、どちらも MiniModel と子クラスで1つの @@presence に concat するので、Member と Product の presence_attributes はどちらも [:name, :email, :price] を返す"
    >
      <line x1={390} y1={8} x2={390} y2={242} stroke="var(--fig-line)" strokeDasharray="3 4" />
      <T x={20} y={18} fs={12} tone="muted">
        クラスのインスタンス変数（@presence）
      </T>
      <Box x={20} y={34} w={170} h={62} lines={['Member < MiniModel', 'validates_presence_of', ':name, :email']} mono fs={12} bold />
      <Box x={200} y={34} w={170} h={62} lines={['Admin < Member', '（何も呼んでいない）']} mono fs={12} bold />
      <Arrow x1={105} y1={96} x2={105} y2={136} />
      <T x={113} y={116} fs={11.5} tone="muted" mono>
        concat
      </T>
      <Box x={20} y={138} w={170} h={50} lines={['Member の @presence', '[:name, :email]']} mono fs={12} fill="box4" />
      <Box x={200} y={138} w={170} h={50} lines={['Admin の @presence', '（無い）']} mono fs={12} fill="bg" dashed />
      <T x={20} y={212} fs={11.5} mono>
        Member.presence_attributes → [:name, :email]
      </T>
      <T x={20} y={232} fs={11.5} mono>
        Admin.presence_attributes → nil
      </T>

      <T x={410} y={18} fs={12} tone="muted">
        クラス変数（@@presence）
      </T>
      <Box x={410} y={34} w={170} h={62} lines={['Member < MiniModel', 'validates_presence_of', ':name, :email']} mono fs={12} bold />
      <Box x={590} y={34} w={170} h={62} lines={['Product < MiniModel', 'validates_presence_of', ':price']} mono fs={12} bold />
      <Arrow x1={495} y1={96} x2={495} y2={136} />
      <T x={503} y={116} fs={11.5} tone="muted" mono>
        concat
      </T>
      <Arrow x1={675} y1={96} x2={675} y2={136} />
      <T x={683} y={116} fs={11.5} tone="muted" mono>
        concat
      </T>
      <Box x={410} y={138} w={350} h={50} lines={['@@presence（MiniModel と子クラスで1つ）', '[:name, :email, :price]']} mono fs={12} fill="box4" accent />
      <T x={410} y={212} fs={11.5}>
        Member と Product の presence_attributes
      </T>
      <T x={410} y={232} fs={11.5} mono>
        → どちらも [:name, :email, :price]
      </T>
    </Svg>
  )
}

/* ---------- 図（番号なし）before_action を読み込むときと要求が届いたときの処理 ---------- */
function BeforeActionFlowFigure() {
  const LX = 20
  const LW = 240
  const RX = 290
  const RW = 270
  return (
    <Svg
      id="ch05-before-action"
      w={780}
      h={450}
      label="before_action :set_article, only: %i[show edit] が、クラスを読み込むときと要求が届いたときに行う処理。読み込むときは、define_method で定義されたクラスメソッドの before_action が、_insert_callbacks で only: を if: の条件に変換し、set_callback(:process_action, :before, :set_article, if: [...]) を呼ぶ。set_callback は class_attribute の __callbacks[:process_action] のチェーンを複製してコールバックを追加する。show の要求が届いたときは、AbstractController::Callbacks#process_action が run_callbacks(:process_action) を呼び、このチェーンの before コールバックを順に実行する。:set_article は send で呼ばれる。1つ実行するごとに performed? を調べ、真なら中断して、次の before コールバック、show アクション、after コールバックを実行しない。すべて偽なら、ブロックの中の super で次の process_action（ActionController::Rendering）に進み、show アクションを実行してから after コールバックを実行する"
    >
      <T x={LX} y={18} fs={12} tone="muted">
        クラスを読み込むとき
      </T>
      <Box x={LX} y={32} w={LW} h={44} lines={['before_action :set_article,', '  only: %i[show edit]']} mono fs={11.5} fill="bg" align="start" />
      <Arrow x1={LX + LW / 2} y1={76} x2={LX + LW / 2} y2={94} />
      <Box x={LX} y={96} w={LW} h={44} lines={['before_action', 'define_method で定義したメソッド']} fs={12} bold />
      <Arrow x1={LX + LW / 2} y1={140} x2={LX + LW / 2} y2={158} />
      <Box x={LX} y={160} w={LW} h={44} lines={['_insert_callbacks', 'only: を if: の条件に変換']} fs={12} bold />
      <Arrow x1={LX + LW / 2} y1={204} x2={LX + LW / 2} y2={222} />
      <Box x={LX} y={224} w={LW} h={62} lines={['set_callback(', '  :process_action, :before,', '  :set_article, if: [...])']} mono fs={11.5} align="start" />
      <Arrow x1={LX + LW / 2} y1={286} x2={LX + LW / 2} y2={304} />
      <Box x={LX} y={306} w={LW} h={62} lines={['__callbacks[:process_action]', 'チェーンを複製して追加', '（class_attribute）']} mono fs={11.5} fill="box4" />

      <T x={RX} y={18} fs={12} tone="muted">
        要求が届いたとき（show の場合）
      </T>
      <Box x={RX} y={32} w={RW} h={44} lines={['AbstractController::Callbacks', '#process_action(...)']} mono fs={12} />
      <Arrow x1={RX + RW / 2} y1={76} x2={RX + RW / 2} y2={94} />
      <Box x={RX} y={96} w={RW} h={62} lines={['run_callbacks(:process_action) do', '  super', 'end']} mono fs={11.5} align="start" />
      <Arrow x1={RX + RW / 2} y1={158} x2={RX + RW / 2} y2={176} />
      <Box x={RX} y={178} w={RW} h={66} lines={['before コールバックを順に実行', ':set_article は send で呼ぶ', '1つごとに performed? を調べる']} fs={12} />
      <Arrow x1={RX + RW / 2} y1={244} x2={RX + RW / 2} y2={272} />
      <T x={RX + RW / 2 + 8} y={258} fs={11.5} tone="muted">
        すべて偽
      </T>
      <Box x={RX} y={274} w={RW} h={44} lines={['super で次の process_action へ', '（ActionController::Rendering）']} fs={12} />
      <Arrow x1={RX + RW / 2} y1={318} x2={RX + RW / 2} y2={336} />
      <Box x={RX} y={338} w={RW} h={36} lines="show アクション" fs={12.5} fill="box5" accent />
      <Arrow x1={RX + RW / 2} y1={374} x2={RX + RW / 2} y2={392} />
      <Box x={RX} y={394} w={RW} h={36} lines="after コールバック（after_action）" fs={12} />

      <Arrow x1={RX + RW} y1={211} x2={588} y2={211} />
      <T x={574} y={200} fs={12} anchor="middle">
        真
      </T>
      <Box x={590} y={163} w={170} h={96} lines={['中断する', '次の before コールバック、', 'show アクション、', 'after コールバックは', '実行しない']} fs={12} bold fill="bg" />

      <Arrow d={`M${RX},127 H275 V337 H${LX + LW + 2}`} dashed />
    </Svg>
  )
}

const ch05: Chapter = {
  number: 5,
  part: 1,
  title: 'メタプログラミングと Rails の DSL',
  summary:
    'Rails では、記事のモデルに has_many :comments と1行書くと、記事に付いたコメントを読むメソッドが使えます。Rails がモデルを読み込むときに何を用意し、コメントを読むときに何をするかを、Ruby の短い例から順に追います。',
  goals: [
    'モデルに直接書かれていないメソッドの定義元を調べられる',
    'メソッドの名前を値として渡し、呼び出したり新しく定義したりする Ruby のコードを読める',
    'has_many や before_action がクラスに登録する情報と、その情報を使うタイミングを説明できる',
  ],
  prerequisites: [3, 4],
  sections: [
    {
      id: 'generated-methods',
      title: 'モデルに書いていないメソッド',
      body: (
        <>
          <p>
            <code>article.title</code> や <code>article.comments</code> の本体は、次の <code>Article</code> モデルの11行にはありません。どこに定義されているかを調べます。
          </p>
          <Code
            lang="ruby"
            title="app/models/article.rb（デモのアプリ）"
            code={`
class Article < ApplicationRecord
  belongs_to :author, optional: true
  has_many :comments
  has_many :taggings
  has_many :tags, through: :taggings
  enum :status, { draft: 0, published: 1, archived: 2 }
  has_one_attached :cover do |attachable|
    attachable.variant :thumb, resize_to_limit: [100, 100]
  end
  scope :recent, -> { order(published_at: :desc) }
end
`}
          />
          <p>def は1つもありませんが、Article のインスタンスでは title、comments、draft? を、Article クラスでは recent を呼べます。</p>
          <Code
            lang="ruby"
            title="bin/rails runner で実行（デモのアプリ）"
            code={`
article = Article.new(title: "メタプログラミング")
article.title          # => "メタプログラミング"
article.comments.class # => Comment::ActiveRecord_Associations_CollectionProxy
article.draft?         # => true
Article.recent.class   # => Article::ActiveRecord_Relation
`}
          />
          <p>
            title は articles テーブルの title 列、comments はこの記事のコメント一覧、draft? は status が draft（下書き）かどうか、recent は published_at
            の新しい順の条件を持つオブジェクトを返します。owner と source_location で定義元を調べました（
            <ChapterLink n={1} section="find-source" />
            ）。
          </p>
          <Code
            lang="ruby"
            title="bin/rails runner で実行（デモのアプリ。gem のパスの前半を省略）"
            code={`
Article.instance_method(:title).owner     # => Article::GeneratedAttributeMethods
Article.instance_method(:comments).owner  # => Article::GeneratedAssociationMethods
Article.instance_method(:comments).source_location
# => [".../activerecord-8.1.4.1/lib/active_record/associations/builder/association.rb", 104]
Article.instance_method(:draft?).source_location
# => [".../activerecord-8.1.4.1/lib/active_record/enum.rb", 307]

Article.const_get(:GeneratedAssociationMethods).instance_methods(false).size # => 37
Article.const_get(:GeneratedAttributeMethods).instance_methods(false).size   # => 287
Article.const_get(:GeneratedAttributeMethods).instance_methods(false).grep(/\\Atitle/).size # => 16
`}
          />
          <p>この実行例で使ったメソッドは次のとおりです。</p>
          <ul>
            <li>
              <code>instance_method(:title)</code> は title をメソッドのオブジェクトとして取り出します。<code>owner</code>{' '}
              は定義元のクラスかモジュール、<code>source_location</code> は定義のファイルと行番号を返します。
            </li>
            <li>
              <code>const_get(:GeneratedAssociationMethods)</code> は名前を指定して定数（ここではモジュール）を取り出します。この2つは <code>private_constant</code>{' '}
              で Article の外から参照できない定数です。<code>Article::GeneratedAssociationMethods</code> と書くと NameError になりますが、const_get なら取り出せます。
            </li>
            <li>
              <code>instance_methods(false)</code> は、そのモジュール自身に定義されたインスタンスメソッド名を配列で返します。false を渡さないと include
              したモジュールのメソッドも含みます。<code>size</code> で個数を数えています。
            </li>
            <li>
              <code>grep(/\Atitle/)</code> は、名前が title で始まるものだけを残します。
            </li>
          </ul>
          <p>
            title は Article::GeneratedAttributeMethods、comments は Article::GeneratedAssociationMethods に定義され、どちらも Rails が Article のために作って include
            したモジュールです（<ChapterLink n={3} section="module-include" />
            ）。comments と draft? の source_location はアプリではなく ActiveRecord の gem の association.rb と enum.rb を指しています。<code>def title</code> などが見つからないときは、owner と source_location
            で定義元を調べられます。
          </p>
          <p>
            2つのモジュールのメソッドを数えると、関連が37個、属性が287個ありました。title だけでも、title= や title_changed? など16個あります（図
            8-1）。has_many などの関連が作るメソッドは Rails のガイドに一覧があります
            <Ref n={10} />。
          </p>
          <p>
            図 8-1 は、左の宣言から矢印の先の右の置き場所にメソッドが作られる様子を示します。上から3つ目の{' '}
            <code>#&lt;Class:Article&gt;</code> は特異クラスで、<code>Article.recent</code> のようなクラスメソッドの置き場所です（
            <ChapterLink n={3} section="class-methods" />
            ）。<code>enum :status</code> は、draft? などのインスタンスメソッドを名前の無いモジュールに、draft などのクラスメソッドも作ります。
          </p>
          <Figure n="8-1" title="Article の宣言と、Rails が作ったメソッドの置き場所" caption="デモのアプリ（Rails 8.1.4.1）で owner・instance_methods・ancestors を調べた結果をまとめた図。">
            <GeneratedFigure />
          </Figure>
        </>
      ),
    },
    {
      id: 'runtime-define',
      title: '実行するとメソッドができる',
      body: (
        <>
          <p>
            前の節のメソッドはいつ作られるのでしょうか。Ruby はクラス本体を上から順に実行し、そこに書いたメソッド呼び出しもそのときに実行します。<code>attr_accessor</code> で確かめます。
          </p>
          <Code
            lang="ruby"
            title="class_body.rb"
            code={`
class Note
  puts "クラスの本体を実行中: self は #{self}"
  p instance_methods(false)
  attr_accessor :title
  p instance_methods(false)
end

note = Note.new
note.title = "メモ"
p note.title
`}
          />
          <Code
            lang="text"
            title="実行結果（Ruby 4.0.9）"
            code={`
クラスの本体を実行中: self は Note
[]
[:title, :title=]
"メモ"
`}
          />
          <p>
            クラス本体の puts が実行され、self は Note でした。<code>instance_methods(false)</code> は attr_accessor の前は空、後は title と title=
            が増えています。attr_accessor は指定した名前の読み書きメソッドを作ります
            <Ref n={2} />。
          </p>
          <p>
            has_many もクラス本体で実行されるクラスメソッドです（<ChapterLink n={3} section="class-method-intro" />
            ）。デモと同じ articles テーブルを使う Article05 を bin/rails runner 内で定義し、has_many と attribute の実行前後を比べました。
          </p>
          <Code
            lang="ruby"
            title="bin/rails runner で実行（デモのアプリ）"
            code={`
class Article05 < ApplicationRecord
  self.table_name = "articles"
end

p Article05.method_defined?(:comments)
Article05.has_many :comments, foreign_key: :article_id
p Article05.method_defined?(:comments)
p Article05.const_get(:GeneratedAssociationMethods).instance_methods(false).sort

p Article05.new.respond_to?(:memo)
Article05.attribute :memo, :string, default: "なし"
note = Article05.new
p note.respond_to?(:memo)
p note.memo
note.memo = "下書き"
p note.memo
`}
          />
          <Code
            lang="text"
            title="出力"
            code={`
false
true
[:comment_ids, :comment_ids=, :comments, :comments=]
false
true
"なし"
"下書き"
`}
          />
          <p>
            出力の1〜3行目は <code>has_many</code> の結果です。<code>method_defined?</code> で調べると、<code>comments</code> は宣言の前が <code>false</code>、後が <code>true</code> です。生成されたモジュールには、コメントを読み書きする <code>comments</code> と <code>comments=</code>、ID 用の <code>comment_ids</code> と <code>comment_ids=</code> が並びます。
          </p>
          <p>
            <code>comments</code> テーブルは <code>article_id</code> で記事を指しますが、クラス名が <code>Article05</code> なので Rails は既定で <code>article05_id</code> を探します。<code>foreign_key: :article_id</code> で列を指定しています。
          </p>
          <p>
            4〜7行目は <code>attribute</code> の結果です。<code>attribute :memo, :string</code> は文字列の属性を用意し、<code>respond_to?</code> は宣言の後 <code>true</code> になります。<code>memo</code> 列がなくても、初期値「なし」を読み、「下書き」を代入して読み直せました。<Ref n={11} />
          </p>
          <p>
            このように、実行中にメソッドを作ったり、名前を指定してメソッドを呼んだりする書き方を<Term en="metaprogramming">メタプログラミング</Term>
            と呼びます。attr_accessor や has_many を使う側は、メソッドを作るコードを書かず、作ってほしいメソッドの名前と設定だけを書きます。Rails のモデルやコントローラーの1行ずつの宣言の多くも、こうしたメソッド呼び出しです。
          </p>
        </>
      ),
    },
    {
      id: 'dsl-intro',
      title: '宣言の形で書く Rails の DSL',
      body: (
        <>
          <p>
            Rails のアプリケーションのファイルには、何を設定するかを1行ずつ宣言する書き方が多く出てきます。routes.rb の <code>resources :articles</code>、モデルの{' '}
            <code>has_many :comments</code> や <code>validates :body, presence: true</code>、コントローラーの <code>before_action :set_article</code> などです。ある用途の内容を短く書けるように作った書き方を
            <Term en="domain-specific language">DSL</Term>（ドメイン固有言語）と呼びます
            <Ref n={12} />。Rails のガイドも routes.rb をルーターの DSL、マイグレーション（テーブル構造を変える手順のファイル）を Ruby の DSL と呼んでいます
            <Ref n={13} />
            <Ref n={14} />。
          </p>
          <p>
            Rails の DSL は新しく作った言語ではなく Ruby のメソッド呼び出しです。括弧とレシーバを省略しているので宣言のように見えますが、<code>has_many :comments</code> は{' '}
            <code>self.has_many(:comments)</code> と同じです（<ChapterLink n={2} section="rails-syntax" />
            ）。こうした呼び出しは、前の節で見たとおり、クラス本体やファイルを読み込むときに実行されます。
          </p>
          <p>
            <code>validates :body, presence: true</code> は本文が空でないか検査する設定を、<code>before_action :set_article</code> はアクションの前に <code>set_article</code> を呼ぶことを登録します。<code>before_action</code> のように、決まった時点で呼ばれる処理をコールバックと呼びます。次の実行例で両方を表示します。
          </p>
          <Code
            lang="ruby"
            title="bin/rails runner で実行（デモのアプリ）"
            code={`
p Comment.validators.map { |v| [v.class.name.demodulize, v.attributes] }

ArticlesController._process_action_callbacks.each do |c|
  where = c.filter.is_a?(Proc) ? File.basename(c.filter.source_location.join(":")) : c.filter
  p [c.kind, where]
end
`}
          />
          <Code
            lang="text"
            title="出力"
            code={`
[["PresenceValidator", [:article]], ["PresenceValidator", [:body]]]
[:before, :verify_authenticity_token]
[:after, :verify_same_origin_request]
[:before, "engine.rb:39"]
[:before, "railtie.rb:51"]
…（一部を省略）
[:before, "allow_browser.rb:58"]
[:before, "articles_controller.rb:2"]
`}
          />
          <p>
            1行目の <code>Comment.validators</code> は、Comment に登録されたバリデーター（検査をするオブジェクト）の配列を返します。各要素のクラス名と属性（{' '}
            <code>v.attributes</code>）を表示しました。<code>demodulize</code> はクラス名の最後の <code>::</code>{' '}
            より後ろだけを取り出します。
          </p>
          <p>
            続く行からは ArticlesController のコールバックを1つずつ表示しています。<code>c.kind</code> は :before、:after、:around
            のどれかで実行時点を表し、<code>c.filter</code> は登録された処理です。メソッド名で登録した場合はシンボル、ブロックや lambda なら
            Proc（ブロックをオブジェクトにしたもの。
            <ChapterLink n={4} section="block-to-proc" />
            ）が入っています。Proc には名前が無いので、source_location でファイル名と行番号を表示しました。
          </p>
          <p>
            Comment モデルには <code>belongs_to :article</code> と <code>validates :body, presence: true</code> があり、validators の結果から body
            を検査する PresenceValidator が登録されていると分かります。belongs_to も記事の指定を検査する PresenceValidator を登録していました
            <Ref n={10} />。
          </p>
          <p>
            <code>_process_action_callbacks</code> は、アクションの前後に実行する処理の列を返す Rails の内部向けメソッドです。process_action は、コントローラーがアクションを実行するときに通るメソッドの名前です（
            <ChapterLink n={1} section="find-source" />
            ）。ArticlesController には7つが登録されていました。最後の articles_controller.rb の2行目は ArticlesController に書いた before_action のブロック、その1つ前の allow_browser.rb の58行目は ApplicationController
            の <code>allow_browser versions: :modern</code>（古いブラウザーからの要求を断る設定）が登録したものです。allow_browser の中身は before_action を呼ぶ1行です
            <Ref n={15} />。残りの5つは Rails や gem が登録しています。
          </p>
          <Code
            lang="ruby"
            title="actionpack/lib/action_controller/metal/allow_browser.rb（57〜59行）"
            href={`${GH}/actionpack/lib/action_controller/metal/allow_browser.rb#L57-L59`}
            code={`
      def allow_browser(versions:, block: -> { render file: Rails.root.join("public/406-unsupported-browser.html"), layout: false, status: :not_acceptable }, **options)
        before_action -> { allow_browser(versions: versions, block: block) }, **options
      end
`}
          />
          <p>
            1行目はすべてキーワード引数です。<code>versions:</code> は許可するブラウザーの指定、<code>block:</code> は断るときに実行する処理で、省略すると{' '}
            <code>-&gt; {'{ render … }'}</code> の lambda が使われます。この lambda は public/406-unsupported-browser.html を HTTP ステータス 406 で返します。<code>**options</code>{' '}
            は残りのキーワード引数をハッシュで受け取ります（
            <ChapterLink n={2} section="rails-syntax" />
            ）。
          </p>
          <p>
            2行目は lambda と options を before_action に渡します。<code>only: :show</code> のようなオプションは options を通って届きます。lambda
            の中の allow_browser は、コントローラーのインスタンスに定義された private の別メソッドで、要求元のブラウザーを調べ、許可していなければ block
            を実行します。出力の allow_browser.rb:58 はこの lambda を指しています。
          </p>
          <p>
            登録された検査は valid? や save のとき、before_action の処理はアクションの前に、Rails が呼び出します（図 8-2）。書いた覚えのない処理がアクションの前に動いているときは、この節のように{' '}
            <code>_process_action_callbacks</code> を表示すると、親のコントローラーや gem が登録したものも含めて一覧できます。
          </p>
          <Figure n="8-2" title="DSL の宣言が登録するものと、使われる時点" caption="この節と第6章の実行例をもとにまとめた表。">
            <DslRegisterFigure />
          </Figure>
          <p>
            <code>before_action :set_article</code> のように処理をシンボル（名前）で登録した場合、Rails は後でその名前のメソッドを呼びます。
          </p>
        </>
      ),
    },
    {
      id: 'send',
      title: 'send と public_send：名前を指定してメソッドを呼ぶ',
      body: (
        <>
          <p>
            <code>send</code> の第1引数には呼び出すメソッドの名前をシンボルか文字列で、以降の引数はそのメソッドへの引数として渡します。<code>obj.send(:name, 引数)</code> は <code>obj</code> の <code>name</code> に引数を渡します。次の例では、public の <code>balance</code> と private の <code>secret</code> を比べます。<Ref n={1} />
          </p>
          <Code
            lang="ruby"
            code={`
class Account
  def balance = 100
  private def secret = "秘密"
end

acc = Account.new
acc.send(:balance)        # => 100
acc.send(:secret)         # => "秘密"（private メソッドも呼べる）
acc.public_send(:secret)
# private method 'secret' called for an instance of Account (NoMethodError)
`}
          />
          <p>
            <code>def balance = 100</code> は本体が1つの式のメソッドを1行で書く書き方です。<code>private def secret …</code> と書くと secret だけが private になります。最後の2行は、public_send
            で secret を呼ぶと NoMethodError になることを示します。
          </p>
          <p>
            <code>send</code> はメソッドの公開範囲にかかわらず呼び出します。<code>public_send</code> が呼ぶのは <code>public</code> なメソッドだけです。クラスが独自の <code>send</code> を定義している場合でも、Ruby 本来の呼び出しは <code>__send__</code> で使えます。
          </p>
          <p>
            名前を外部から受け取って値を読む場合は、読んでよいメソッドの一覧をコード側で持ちます。次の例では一覧の名前だけを <code>public_send</code> に渡し、公開メソッドでもこの機能に必要のないものは含めません。
          </p>
          <Code
            lang="ruby"
            title="allowed_names.rb（Ruby 4.0.9 で実行）"
            code={`
class Memo
  attr_reader :title, :body
  def initialize(title, body)
    @title = title
    @body = body
  end
  def destroy = "削除した"
end

memo = Memo.new("題名", "本文")
name = "destroy"            # 画面から送られてきた値だとする
memo.public_send(name)      # => "削除した"（public なので呼べてしまう）

ALLOWED = %w[title body]
ALLOWED.include?(name) ? memo.public_send(name) : nil   # => nil
name = "title"
ALLOWED.include?(name) ? memo.public_send(name) : nil   # => "題名"
`}
          />
          <p>
            destroy は public なので public_send でも呼べました。ALLOWED に含まれるか先に調べると、destroy は呼ばれず title は呼ばれます。レビューで{' '}
            <code>send(params[:…])</code> や <code>public_send(params[:…])</code> のように要求のパラメーターをメソッド名にしているコードを見つけたら、渡せる名前を限定しているか確かめます。
          </p>
          <p>
            Rails はシンボルで指定された処理を <code>send</code> で呼びます。<code>before_action :set_article</code> の <code>:set_article</code>{' '}
            も、コールバック（決まった時点で Rails が呼ぶ処理）の実行時に <code>send</code> で呼ばれ、private でも呼べるのはこのためです。
          </p>
        </>
      ),
    },
    {
      id: 'define-method',
      title: 'define_method と文字列の class_eval：メソッドを作る',
      body: (
        <>
          <p>
            下書き・公開・保管済みの各状態に <code>draft?</code>、<code>published?</code>、<code>archived?</code> を用意します。どれも「現在の状態と、メソッドが調べる状態が等しいか」を返します。状態名を変数にして <code>define_method(名前) {'{ ブロック }'}</code> に渡せば、同じ本体を3つの名前で用意できます。<Ref n={2} />
          </p>
          <Code
            lang="ruby"
            code={`
class Product
  %w[draft published archived].each do |state|
    define_method("#{state}?") { @state == state }   # state はクロージャとして捕まえる
  end

  def initialize(state) = @state = state
end

pr = Product.new("published")
pr.published?                       # => true
pr.draft?                           # => false
Product.instance_methods(false).sort # => [:archived?, :draft?, :published?]
`}
          />
          <p>
            <code>%w[…]</code> は文字列の配列を作る書き方です（
            <ChapterLink n={2} section="rails-syntax" />
            ）。each のブロックは draft、published、archived の順に3回実行され、そのたびに define_method が draft?、published?、archived? という名前のメソッドを Product に定義します。
          </p>
          <p>
            define_method に渡したブロックは定義時には実行されず、<code>pr.published?</code> のように呼んだときに実行されます。self は pr なので、<code>@state</code>{' '}
            は pr のインスタンス変数です。
          </p>
          <p>
            ブロックはクロージャなので、ループ変数 <code>state</code> を参照できます（<ChapterLink n={4} section="closure" />）。published? の本体の state は
            "published" なので、<code>@state == state</code> は状態が published かどうかを返します。
          </p>
          <h3>Rails が文字列の class_eval を使う理由</h3>
          <p>
            Rails のソースでは、<code>define_method</code> よりも、文字列で組み立てた Ruby のコードを <code>class_eval</code> に渡す書き方がよく出てきます。<ChapterLink n={1} section="find-source" />で調べた <code>comments</code> もこの方法です。次は、関連を読むメソッドを定義する <code>define_readers</code>{' '}
            です。引数の <code>mixin</code> は関連メソッドを置くモジュール（Article なら
            Article::GeneratedAssociationMethods）、<code>name</code> は関連の名前です。
          </p>
          <Code
            lang="ruby"
            title="activerecord/lib/active_record/associations/builder/association.rb（102〜110行）"
            href={`${GH}/activerecord/lib/active_record/associations/builder/association.rb#L102-L110`}
            code={`
    def self.define_readers(mixin, name)
      mixin.class_eval <<-CODE, __FILE__, __LINE__ + 1
        def #{name}
          association = association(:#{name})
          deprecated_associations_api_guard(association, __method__)
          association.reader
        end
      CODE
    end
`}
          />
          <p>
            <code>&lt;&lt;-CODE</code> 〜 <code>CODE</code> はヒアドキュメント（複数行の文字列）で、<code>#{'{name}'}</code> に関連名が埋め込まれます。<code>name</code>{' '}
            が <code>:comments</code> なら <code>def comments ... end</code> という通常のメソッド定義の文字列になり、<code>class_eval</code> で評価されます
            <Ref n={2} />。開始行の <code>&lt;&lt;-CODE</code> の後ろには同じ行に残りの引数を続けて書け、文字列は次の行から <code>CODE</code> だけの行の前までです。
          </p>
          <Code
            lang="ruby"
            title="name が :comments のときに class_eval に渡る文字列"
            code={`
def comments
  association = association(:comments)
  deprecated_associations_api_guard(association, __method__)
  association.reader
end
`}
          />
          <p>
            <code>mixin.class_eval(文字列)</code> は文字列を mixin の本体のコードとして実行します。def が実行され、mixin に comments
            というインスタンスメソッドができます。self と定義先は、ブロックを渡す class_eval と同じです（
            <ChapterLink n={4} section="self-switch" />
            ）。
          </p>
          <p>
            できたメソッドの本体は3行です。1行目はこのレコードの comments の関連を扱うオブジェクト、2行目は Rails 8.1 で加わった
            <code>deprecated:</code> 付きの関連メソッドが使われたことの報告です。<code>__method__</code> は実行中のメソッド名です。3行目の{' '}
            <code>association.reader</code> が関連先を読み、その結果が comments の戻り値になります。
          </p>
          <p>この書き方には次の性質があります。</p>
          <ul>
            <li>
              できるメソッドは <code>def</code> で書いたものと同じ通常のメソッドで、ブロックではないので定義時のローカル変数を参照し続けることはありません。
            </li>
            <li>
              <code>__FILE__, __LINE__ + 1</code> は、評価する文字列を「どのファイルの何行目にあるものとして扱うか」の指定です。<code>__FILE__</code>{' '}
              はこのコードのファイルのパス、<code>__LINE__</code> はその行番号を返します。class_eval は association.rb の103行目、文字列の最初の def
              は次の行なので、1を足して104行目としています。第2章で <code>comments</code> の{' '}
              <code>source_location</code> が <code>builder/association.rb</code> の104行目を指していたのは、この指定によるものです。例外時のバックトレース（例外が起きるまでに通ったメソッドの場所の一覧）にも、この位置が表示されます。
            </li>
          </ul>
          <p>
            source_location やバックトレースが gem 内のヒアドキュメントの行を指すことがあります。その行を含む文字列が生成されたメソッドの本体です。<code>#{'{name}'}</code>{' '}
            を実際の名前に置き換えて読みます。
          </p>
          <p>
            一方で、文字列に外部からの入力を埋め込むと任意のコードを実行される危険があるため、埋め込むのはプログラム内で決まる名前（関連名や属性名）に限られます。
          </p>
        </>
      ),
    },
    {
      id: 'method-missing',
      title: 'method_missing と define_method の組み合わせ',
      body: (
        <>
          <p>
            <ChapterLink n={2} section="method-missing" />で説明した <code>method_missing</code> は、存在しないメソッドの呼び出しを受け取る仕組みでした。処理は呼び出しのたびにメソッド探索を最後まで行ってから実行されます。<code>respond_to_missing?</code>（method_missing で受け付ける名前を respond_to? に知らせるメソッド）を正しく定義しないと、<code>respond_to?</code>{' '}
            の結果と実際の動作が食い違います。
          </p>
          <p>
            このため Rails では、<code>method_missing</code> を使う場合でも、最初の呼び出しで通常のメソッドを定義し、2回目以降はメソッド探索で見つかるようにしています。第4章で見た{' '}
            <code>find_by_title</code>（title 列の値で1件を探すメソッド）がその例です。
            <ChapterLink n={2} section="method-missing" />
            の結果を再掲します。
          </p>
          <Code
            lang="ruby"
            title="bin/rails runner で実行"
            code={`
Article.singleton_class.method_defined?(:find_by_title) # => false
Article.respond_to?(:find_by_title)                     # => true（respond_to_missing? による）
Article.find_by_title("x")
Article.singleton_class.method_defined?(:find_by_title) # => true
`}
          />
          <p>
            1行目の時点では、Article の特異クラス（クラスメソッドの置き場所）に find_by_title はありません。2行目の respond_to? が true なのは、ActiveRecord が
            respond_to_missing? を定義しているからです。3行目で初めて呼ぶと method_missing が find_by_title を定義し、4行目では true
            に変わって、次からは method_missing を通りません。
          </p>
          <p>ここまでに見た、実行中にメソッドを用意する3つの方法を表にまとめます。</p>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>方法</th>
                  <th>メソッドができる時点</th>
                  <th>Rails での例</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>
                    <code>define_method</code>
                  </td>
                  <td>呼び出したとき（名前を変数で指定できる）</td>
                  <td>
                    <code>scope</code>、<code>before_action</code> などの定義
                  </td>
                </tr>
                <tr>
                  <td>文字列の <code>class_eval</code></td>
                  <td>呼び出したとき（通常の def と同じメソッドになる）</td>
                  <td>関連メソッド、<code>class_attribute</code> のアクセサ</td>
                </tr>
                <tr>
                  <td>
                    <code>method_missing</code>
                  </td>
                  <td>存在しない名前で呼ばれたとき（Rails では初回に define して以後は通常のメソッド）</td>
                  <td>
                    <code>find_by_〜</code>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </>
      ),
    },
    {
      id: 'class-macro',
      title: 'クラスマクロとクラスのインスタンス変数',
      body: (
        <>
          <p>
            クラス本体で呼び、設定やメソッドを追加するクラスメソッドを、<Term en="class macro">クラスマクロ</Term>と呼びます。<code>attr_accessor</code> や{' '}
            <code>has_many</code>、<code>validates</code>、<code>before_action</code> はすべてクラスマクロです。クラス本体の self はクラスなので（<ChapterLink n={2} section="self" />
            ）、レシーバなしで書けます。
          </p>
          <p>
            次の例では、会員の登録で必須にする項目名を <code>Member</code> に記録します。<code>validates_presence_of</code> をクラス本体で呼ぶと、渡した名前がそのクラスの <code>@presence</code> に入ります。
          </p>
          <Code
            lang="ruby"
            code={`
class MiniModel
  def self.validates_presence_of(*names)
    @presence ||= []        # self はクラスなので、クラスのインスタンス変数になる
    @presence.concat(names)
  end

  def self.presence_attributes = @presence
end

class Member < MiniModel
  validates_presence_of :name, :email
end

class Admin < Member; end

Member.presence_attributes # => [:name, :email]
Admin.presence_attributes  # => nil
`}
          />
          <p>
            <code>*names</code> は渡された引数を配列で受け取る書き方で（
            <ChapterLink n={2} section="rails-syntax" />
            ）、<code>validates_presence_of :name, :email</code> の names は [:name, :email] です。<code>@presence ||= []</code> は、@presence が無いときだけ空の配列を入れます。この行は Member
            のクラス本体で呼ばれるので self は Member で、@presence は Member のインスタンス変数になります。
          </p>
          <p>
            <code>Admin</code> は <code>Member</code> を継承しているのに、設定が引き継がれていません。クラスのインスタンス変数は「そのクラスというオブジェクト」だけのもので、子クラスは別のオブジェクトだからです。
          </p>
          <p>
            クラス変数（<code>@@presence</code>）は子クラスからも見えますが、子クラスで値を変えると親クラスや兄弟クラスの値も変わってしまいます。MiniModel
            をクラス変数で書き直して確かめます。
          </p>
          <Code
            lang="ruby"
            title="class_variable.rb（Ruby 4.0.9 で実行）"
            code={`
class MiniModel
  @@presence = []
  def self.validates_presence_of(*names) = @@presence.concat(names)
  def self.presence_attributes = @@presence
end

class Member < MiniModel
  validates_presence_of :name, :email
end

class Product < MiniModel
  validates_presence_of :price
end

Member.presence_attributes  # => [:name, :email, :price]
Product.presence_attributes # => [:name, :email, :price]
`}
          />
          <p>
            クラス変数は、親クラスとすべての子クラスで1つの変数を共有します。Product で足した :price が、Member の設定にも入りました。
          </p>
          <p>
            次の図は2つの書き方の保存場所を並べたものです。左がクラスのインスタンス変数、右がクラス変数で、上の段は validates_presence_of を呼んだクラス、下の段は値が入った変数です。
          </p>
          <Figure title="クラスのインスタンス変数とクラス変数の保存場所" caption="この節の2つの実行例をもとにした模式図。実線の矢印は validates_presence_of の中の concat が値を足す処理。破線の箱は、Admin にはインスタンス変数が無いことを表す。">
            <ClassVariableFigure />
          </Figure>
          <p>
            Rails のモデルでは「親の設定を引き継ぎつつ、子クラスで変更しても親には影響しない」動作が必要です。そのために作られたのが <code>class_attribute</code>{' '}
            です。自分でクラスマクロを書くときや、クラスメソッドで <code>@presence ||= …</code> のようにインスタンス変数へ保存するコードをレビューするときは、継承したクラスで値がどうなるかを確かめます。
          </p>
        </>
      ),
    },
    {
      id: 'class-attribute',
      title: 'class_attribute：親の値を引き継ぎ子で上書きできる設定',
      body: (
        <>
          <p>
            <code>class_attribute</code> は ActiveSupport のコア拡張（ActiveSupport が Ruby の標準のクラスに足したメソッド）で、親クラスの値を子クラスに引き継ぎ、子クラスで代入したときだけ子クラス専用の値になる属性を定義します
            <Ref n={3} />。
          </p>
          <Code
            lang="ruby"
            title="bundle exec ruby で実行（ActiveSupport 8.1.4.1）"
            code={`
class Base
  class_attribute :settings, default: { timeout: 5 }
end
class Child < Base; end
class Other < Base; end

Child.settings                 # => {timeout: 5}（親の値を引き継ぐ）
Child.settings = Child.settings.merge(timeout: 10)
Child.settings                 # => {timeout: 10}
Base.settings                  # => {timeout: 5}（親は変わらない）
`}
          />
          <p>
            <code>Child.settings = Child.settings.merge(timeout: 10)</code> は新しいハッシュを作って Child に代入するので、Child には Base とは別のハッシュが入ります。
          </p>
          <h3>実装：特異クラスにメソッドを定義し直す</h3>
          <p>
            class_attribute は、値をインスタンス変数に入れる代わりに、値を返すクラスメソッドを定義します。子クラスで代入されると、その特異クラスに同じ名前のメソッドを定義します。次の例はこの仕組みだけを ActiveSupport
            なしで書いたものです。Base、Child、Other は上の例とは別ファイルで定義し直しています。
          </p>
          <Code
            lang="ruby"
            title="singleton_value.rb（Ruby 4.0.9 で実行）"
            code={`
class Base
  def self.settings = { timeout: 5 }      # Base の特異クラスに定義される
end
class Child < Base; end
class Other < Base; end

Child.settings   # => {timeout: 5}（Child の特異クラスに無いので、Base の特異クラスで見つかる）

# Child の特異クラスに、同じ名前のメソッドを定義する
Child.singleton_class.define_method(:settings) { { timeout: 10 } }

Child.settings   # => {timeout: 10}
Other.settings   # => {timeout: 5}
Base.settings    # => {timeout: 5}
`}
          />
          <p>
            クラスメソッドは特異クラスに定義され、子クラスの特異クラスは親の特異クラスを継承します（
            <ChapterLink n={3} section="class-methods" />
            ）。Child の特異クラスにメソッドを足すと Child.settings だけが新しい値を返し、Base と Other は変わりません。class_attribute は代入のたびにこの定義を自動で行います。
          </p>
          <p>
            Rails 8.1 の <code>class_attribute</code> は、値をインスタンス変数ではなく、特異クラスに定義したメソッドの戻り値として保持します。中心となる <code>ActiveSupport::ClassAttribute.redefine</code>{' '}
            を引用します。値を作るメソッドの定義先と、子クラスで代入したときの動作の2点を確かめます。
          </p>
          <Code
            lang="ruby"
            title="activesupport/lib/active_support/class_attribute.rb（6〜24行）"
            href={`${GH}/activesupport/lib/active_support/class_attribute.rb#L6-L24`}
            code={`
      def redefine(owner, name, namespaced_name, value)
        if owner.singleton_class?
          if owner.attached_object.is_a?(Module)
            redefine_method(owner, namespaced_name, private: true) { value }
          else
            redefine_method(owner, name) { value }
          end
        end

        redefine_method(owner.singleton_class, namespaced_name, private: true) { value }

        redefine_method(owner.singleton_class, "#{namespaced_name}=", private: true) do |new_value|
          if owner.equal?(self)
            value = new_value
          else
            ::ActiveSupport::ClassAttribute.redefine(self, name, namespaced_name, new_value)
          end
        end
      end
`}
          />
          <p>引用の引数とメソッド：</p>
          <ul>
            <li>
              redefine の引数：<code>owner</code> は属性を定義するクラス、<code>name</code> は属性名（:settings）、<code>namespaced_name</code>{' '}
              は値を返す内部用メソッドの名前（:__class_attr_settings）、<code>value</code> は値です。class_attribute は <code>default:</code> の値を value として渡します。
            </li>
            <li>
              <code>redefine_method(定義先, 名前, private: true) {'{ 本体 }'}</code> は同じファイルの補助メソッドで、定義先に define_method を呼び、<code>private: true</code>{' '}
              なら private にします。
            </li>
            <li>
              <code>owner.singleton_class</code> は owner の特異クラスを返します。ここに定義したメソッドは、owner のクラスメソッドになります。
            </li>
            <li>
              <code>owner.singleton_class?</code> は owner 自身が特異クラスか、<code>owner.equal?(self)</code> は owner と self が同じオブジェクトかを返します。最初の if の{' '}
              <code>attached_object</code> は、特異クラスの持ち主を返します。
            </li>
            <li>
              先頭に <code>::</code> を付けた <code>::ActiveSupport::ClassAttribute</code> は、定数を最上位から探す書き方です。
            </li>
          </ul>
          <p>
            <code>class_attribute :settings</code> を <code>Base</code> で実行したときの動作を、上から順に読みます（<code>owner</code> は <code>Base</code>、<code>namespaced_name</code>{' '}
            は <code>:__class_attr_settings</code>）。
          </p>
          <ol>
            <li>
              <code>Base</code> は特異クラスではないので、最初の <code>if</code> は飛ばします。
            </li>
            <li>
              <code>Base</code> の特異クラスに private メソッド <code>__class_attr_settings</code> を定義します。本体の <code>{'{ value }'}</code> は引数{' '}
              <code>value</code>（既定値）をクロージャとして返し続けます。
            </li>
            <li>
              同じく <code>__class_attr_settings=</code> を定義します。<code>self</code> が <code>Base</code> ならクロージャの <code>value</code>{' '}
              を書き換え、子クラス（<code>Child</code> など）なら <code>redefine</code> をその子クラスに呼び直して、子の特異クラスに専用メソッドを定義します。
            </li>
          </ol>
          <p>
            公開用の <code>settings</code> と <code>settings=</code> は <code>class_attribute</code> 本体が文字列の <code>class_eval</code> で定義し、内部で{' '}
            <code>__class_attr_settings</code> を呼びます。読み取りは<ChapterLink n={3} section="class-methods" />の特異クラスのメソッド探索で行われ、<code>Child</code>{' '}
            の特異クラスに定義がなければ superclass の <code>Base</code> の特異クラスのメソッドが見つかって親の値が返ります。
          </p>
          <p>
            Base に <code>class_attribute :settings</code> を定義した例で <code>Child.settings = …</code> を実行したときは、次の順に処理されます。図 8-3 は、この代入の後の状態です。
          </p>
          <ol>
            <li>
              <code>settings=</code> は <code>self.__class_attr_settings = 値</code> を呼びます。Child の特異クラスには <code>__class_attr_settings=</code> が無いので、Base
              の特異クラスに定義されたものが実行されます。
            </li>
            <li>
              ブロックは作成時の owner（Base）を参照でき、self はレシーバの Child です。owner と self が違うので else に進みます。
            </li>
            <li>
              <code>redefine(Child, :settings, :__class_attr_settings, 新しい値)</code> が、Child の特異クラスに <code>__class_attr_settings</code> と{' '}
              <code>__class_attr_settings=</code> を定義します。このときの value は新しい値です。
            </li>
            <li>
              この後の Child.settings は、Child の特異クラスの <code>__class_attr_settings</code> を呼び、新しい値を返します。Base の特異クラスのメソッドと、そのメソッドが返す value
              は変わっていません。
            </li>
          </ol>
          <p>
            属性を定義した <code>Base</code> 自身に代入した場合は owner と self が同じなので、<code>value = new_value</code> が実行されます。値を返す{' '}
            <code>{'{ value }'}</code> と代入のブロックは同じ変数 value を参照しているため、次に読むと新しい値が返ります（
            <ChapterLink n={4} section="closure" />
            ）。
          </p>
          <Figure n="8-3" title="class_attribute の値の置き場所" caption="模式図。値は特異クラスに定義されたメソッドのクロージャに保持される。子クラスで代入すると、子クラスの特異クラスにメソッドが追加される。">
            <ClassAttributeFigure />
          </Figure>

          <Code
            lang="ruby"
            code={`
Base.singleton_class.private_method_defined?(:__class_attr_settings, false)  # => true
Child.singleton_class.private_method_defined?(:__class_attr_settings, false) # => true（代入したので追加された）
`}
          />
          <p>
            <code>private_method_defined?</code> の第2引数 false は、superclass をたどらず、その特異クラス自身のメソッドだけを調べる指定です。
          </p>
          <h3>注意：値そのものの変更が親クラスに与える影響</h3>
          <p>
            <code>Child</code> は新しいハッシュを代入しましたが、まだ代入していない <code>Other</code> は <code>Base</code> と同じハッシュを参照しています。次の例では <code>Other</code> を通じて中身を変更するので、<code>Base</code> から読んでも変更後の値が見えます。
          </p>
          <Code
            lang="ruby"
            code={`
Other.settings[:timeout] = 99   # 代入ではなく、共有しているハッシュの変更
Base.settings                   # => {timeout: 99}（親の値が変わってしまう）
`}
          />
          <p>
            <code>Other.settings[:timeout] = 99</code> は <code>settings=</code> を呼ばず、Other.settings で読んだハッシュに <code>[]=</code>{' '}
            を呼びます。Other は代入していないので、そのハッシュは Base が返すものと同じオブジェクトです。
          </p>
          <p>
            自分で class_attribute を使うときも同じです。配列やハッシュを値にした属性に子クラスで <code>&lt;&lt;</code> や <code>[]=</code> を使うと、親やほかの子クラスの値も変わります。
            <code>self.settings = settings.merge(timeout: 10)</code> のように新しいオブジェクトを作って代入します。
          </p>
          <p>
            Rails が親クラスの設定を保ったままモデルごとの情報を登録する箇所でも、新しい値を作って代入しています。<code>has_many</code> が関連を登録する{' '}
            <code>add_reflection</code> がその例です。引数の <code>ar</code> は関連を定義したモデルのクラス（Article など）、<code>_reflections</code> は関連名から Reflection
            を引く class_attribute のハッシュです。Reflection は関連の名前や相手のクラスを持つオブジェクトで、最後の節で確かめます。
          </p>
          <Code
            lang="ruby"
            title="activerecord/lib/active_record/reflection.rb（23〜27行）"
            href={`${GH}/activerecord/lib/active_record/reflection.rb#L23-L27`}
            code={`
      def add_reflection(ar, name, reflection)
        ar.clear_reflections_cache
        name = name.to_sym
        ar._reflections = ar._reflections.except(name).merge!(name => reflection)
      end
`}
          />
          <p>
            <code>except</code> が新しいハッシュを返すので、<code>merge!</code> はそれを変更します。親のハッシュは残り、関連を定義したモデルだけが新しいハッシュを持ちます。
          </p>
          <Callout title="インスタンスからの書き込み">
            <p>
              既定ではインスタンスにも <code>settings</code> と <code>settings=</code> が定義されます。<code>obj.settings = …</code>{' '}
              と代入するとそのインスタンスのインスタンス変数に保存され、クラスの値は変わりません。書き込みを禁止するには <code>instance_writer: false</code> を指定します。
            </p>
          </Callout>
        </>
      ),
    },
    {
      id: 'concern',
      title: 'ActiveSupport::Concern の実装',
      body: (
        <>
          <p>
            <ChapterLink n={3} section="hooks" />で、include するだけでクラスメソッドも追加する定番の書き方（<code>self.included</code> の中で <code>base.extend(ClassMethods)</code>）を見ました。これには、モジュール同士に依存関係があると問題があります。モジュール
            B が <code>included</code> の中で A のクラスメソッドを使う場合、B を include するクラスは先に A も include する必要があります
            <Ref n={4} />。Commentable が Taggable のクラスメソッドを使う例で確かめます。
          </p>
          <Code
            lang="ruby"
            title="included フックだけで書いた場合（Ruby 4.0.9 で実行）"
            code={`
module Taggable
  def self.included(base) = base.extend(ClassMethods)

  module ClassMethods
    def tag_column(name) = puts("#{self} のタグの列は #{name}")
  end
end

module Commentable
  def self.included(base)
    base.tag_column :comment_tags     # Taggable が足すクラスメソッドを使う
  end
end

class Note
  include Commentable
end
# undefined method 'tag_column' for class Note (NoMethodError)
`}
          />
          <p>
            Note は Taggable を include していないので tag_column を持たず、Commentable の included の中で NoMethodError になります。<code>include Taggable</code> を{' '}
            <code>include Commentable</code> より前に書けば動きますが、Commentable の依存をすべての利用クラスが書くことになります。
          </p>
          <p>
            Commentable の本体に <code>include Taggable</code> を書いても解決しません。Taggable.included に渡る base は Commentable で、ClassMethods は Commentable に extend
            されるだけです。Note には tag_column ができず同じ NoMethodError になります。
          </p>
          <p>
            <code>ActiveSupport::Concern</code> は、この依存関係の解決と、<code>ClassMethods</code> の extend、<code>included</code> ブロックの実行をまとめて行います。使う側は次のように書きます。
          </p>
          <Code
            lang="ruby"
            title="bundle exec ruby で実行（ActiveSupport 8.1.4.1）"
            code={`
module Taggable
  extend ActiveSupport::Concern

  included do
    puts "included ブロック: self=#{self}"
    attr_accessor :tags
  end

  class_methods do
    def tagged_with(tag) = "#{name}を#{tag}で検索"
  end

  def tag_list = Array(tags).join(", ")
end

module Commentable
  extend ActiveSupport::Concern
  include Taggable              # Concern の中で別の Concern を include する

  included do
    puts "Commentable の included: self=#{self}"
  end
end

class Note
  include Commentable           # Taggable を書かなくてよい
end
# included ブロック: self=Note
# Commentable の included: self=Note

Note.ancestors.take(3)      # => [Note, Commentable, Taggable]
Note.tagged_with("ruby")    # => "Noteをrubyで検索"
Commentable.instance_variable_get(:@_dependencies) # => [Taggable]
`}
          />
          <p>
            <code>Commentable</code> の定義中に <code>include Taggable</code> を呼ぶと、Concern は <code>Taggable</code> を依存先として <code>@_dependencies</code> に記録します。<code>Note</code> が <code>Commentable</code> を取り込む段階で <code>Taggable</code> も <code>Note</code> に取り込まれます。出力の <code>self=Note</code> は、<code>included</code> ブロックが <code>Note</code> に設定を足していることを示します。
          </p>
          <p>
            コードの末尾にある <code>#</code> で始まる2行は <code>include Commentable</code> を実行したときの出力、最後の3行は結果の確認です。ancestors には Note に書いていない Taggable
            も入っています。<code>tagged_with</code> は Taggable の class_methods に書いたメソッドで、Note のクラスメソッドとして呼べました（<code>name</code>{' '}
            はクラス名を返します）。<code>instance_variable_get</code> は名前を指定してインスタンス変数を読むメソッドで、Commentable の @_dependencies に Taggable
            が入っていると分かります。
          </p>
          <h3>append_features の上書き</h3>
          <p>
            これを実現しているのが、<code>append_features</code> の上書きです。<ChapterLink n={3} section="hooks" />で見たとおり、<code>include</code> は内部で{' '}
            <code>append_features</code> を呼びます。
          </p>
          <p>
            <code>extend ActiveSupport::Concern</code> を実行したモジュール（Taggable や Commentable）では、Concern の append_features、included、class_methods
            が自分のメソッドとして呼べます（
            <ChapterLink n={3} section="extend" />
            ）。そのため <code>include Taggable</code> が呼ぶ <code>Taggable.append_features</code> は、Ruby 標準のものに代わって次に引用するものになります。引用の self と{' '}
            <code>@_dependencies</code> は include されるモジュール（Taggable など）とそのインスタンス変数、<code>base</code> は include した側です。
          </p>
          <Code
            lang="ruby"
            title="activesupport/lib/active_support/concern.rb（125〜140行）"
            href={`${GH}/activesupport/lib/active_support/concern.rb#L125-L140`}
            code={`
    def self.extended(base) # :nodoc:
      base.instance_variable_set(:@_dependencies, [])
    end

    def append_features(base) # :nodoc:
      if base.instance_variable_defined?(:@_dependencies)
        base.instance_variable_get(:@_dependencies) << self
        false
      else
        return false if base < self
        @_dependencies.each { |dep| base.include(dep) }
        super
        base.extend const_get(:ClassMethods) if const_defined?(:ClassMethods)
        base.class_eval(&@_included_block) if instance_variable_defined?(:@_included_block)
      end
    end
`}
          />
          <ul>
            <li>
              <code>self.extended</code>：モジュールで <code>extend ActiveSupport::Concern</code> を実行すると呼ばれ、そのモジュールに空の <code>@_dependencies</code> を用意します。
            </li>
            <li>
              include した側（<code>base</code>）が <code>@_dependencies</code> を持っている場合、つまり base も Concern である場合は、自分を base の依存先として記録するだけで、
              <code>false</code> を返して実際の組み込みは行いません。
            </li>
            <li>
              base が通常のクラスなら、記録された依存先を base に include し（再帰的に同じ処理が起きます）、<code>super</code>（<code>Module#append_features</code>
              ）で自分を ancestors に挿入し、<code>ClassMethods</code> があれば base を extend し、最後に <code>included</code> ブロックを base の <code>class_eval</code>{' '}
              で実行します。
            </li>
          </ul>
          <p>引用の中の書き方を補います。</p>
          <ul>
            <li>
              if の側では <code>super</code> を呼びません。ancestors への挿入は <code>Module#append_features</code> がするので、super を呼ばなければ base の ancestors は変わりません。
            </li>
            <li>
              <code>base &lt; self</code> は base がすでに self を include しているとき true を返し、同じモジュールを2回組み込まないための行です。<code>const_defined?(:ClassMethods)</code> は self にその定数があるかを調べ、<code>const_get(:ClassMethods)</code> で取り出します。
            </li>
            <li>
              <code>base.class_eval(&amp;@_included_block)</code> の <code>&amp;</code> は保存した Proc をブロックとして渡す書き方で、class_eval は base を self にブロックを実行します（
              <ChapterLink n={4} section="block-to-proc" />
              、
              <ChapterLink n={4} section="self-switch" />
              ）。included ブロックの attr_accessor や scope は、base のクラス本体に書いたときと同じ結果になります。
            </li>
            <li>
              <code># :nodoc:</code> は API ドキュメントに載せない指定です。
            </li>
          </ul>
          <p>Taggable と Commentable の例を、この引用に当てはめます。丸数字は図 8-4 の番号です。</p>
          <ol>
            <li>
              Commentable 本体の <code>include Taggable</code> で <code>Taggable.append_features(Commentable)</code> が呼ばれます。Commentable は{' '}
              @_dependencies を持つので if の側に進み、そこに Taggable を足すだけで終わります。
            </li>
            <li>
              Note の <code>include Commentable</code> で、<code>Commentable.append_features(Note)</code> が呼ばれます（①）。Note は @_dependencies を持たないので、else の側に進みます。
            </li>
            <li>
              <code>@_dependencies.each</code> が <code>Note.include(Taggable)</code> を実行します（②）。<code>Taggable.append_features(Note)</code> も else に進み、super で
              Taggable を ancestors に入れ（③）、Taggable::ClassMethods を extend し（④）、included ブロックを Note で実行します（⑤）。ここで「included ブロック:
              self=Note」が表示されます。
            </li>
            <li>
              Commentable の処理に戻り、super で Note の ancestors に Commentable を入れ（⑥）、Commentable の included ブロックを Note で実行します（⑦）。Commentable には ClassMethods
              が無いので、extend はしません。
            </li>
          </ol>
          <Figure n="8-4" title="Concern を include したときの処理順" caption="Commentable（Taggable に依存）を Note に include した場合。紫の箱は、そのモジュールの append_features の中で行われる処理。">
            <ConcernFigure />
          </Figure>
          <p>
            依存先の Taggable が先、Commentable が後の順に挿入されるので、ancestors では Commentable が Note の近くに来ます（後から入れたものほど近い、という include
            の規則どおりです）。
          </p>
          <h3>included と class_methods</h3>
          <p>
            Concern 側の <code>included do ... end</code> は <code>Module#included</code> フックとは別で、ブロック付き・引数なしで呼ばれると{' '}
            <code>@_included_block</code> に保存するだけです。<code>class_methods do ... end</code> は <code>ClassMethods</code> というモジュールを作るか開いて、ブロックを{' '}
            <code>module_eval</code> します。
          </p>
          <Code
            lang="ruby"
            title="activesupport/lib/active_support/concern.rb（209〜215行）"
            href={`${GH}/activesupport/lib/active_support/concern.rb#L209-L215`}
            code={`
    def class_methods(&class_methods_module_definition)
      mod = const_defined?(:ClassMethods, false) ?
        const_get(:ClassMethods) :
        const_set(:ClassMethods, Module.new)

      mod.module_eval(&class_methods_module_definition)
    end
`}
          />
          <p>
            1行目の <code>&amp;class_methods_module_definition</code> は class_methods に渡されたブロックを受け取る引数です。2〜4行目は条件演算子（<code>条件 ? A : B</code>
            ）を3行に分けたものです。self（Taggable など）に ClassMethods 定数があればそれを取り出し、無ければ <code>Module.new</code> のモジュールに{' '}
            <code>const_set</code> で ClassMethods と名付けます。<code>const_defined?</code> の第2引数 false は、include したモジュールをたどらず self
            自身の定数だけを調べる指定です。
          </p>
          <p>
            最後の <code>mod.module_eval(&amp;…)</code> は、mod を self にしてブロックを実行します。ブロックの中の def は mod のインスタンスメソッドになります。
          </p>
          <p>
            つまり <code>class_methods do ... end</code> は <code>module ClassMethods ... end</code> を書くのと同じ結果で、Rails のソースには両方が混在しています。第2章で{' '}
            <code>has_many</code> の定義元が <code>ActiveRecord::Associations::ClassMethods</code> だったのは、<code>ActiveRecord::Associations</code> が Concern で、その{' '}
            <code>ClassMethods</code> が <code>ActiveRecord::Base</code> に extend されているからです。
          </p>
          <p>
            scope や has_many、validates を Concern に書くときは included のブロックの中に書きます。モジュール本体に直接書くと、定義時にモジュールを self
            として実行され、モジュールには scope が無いので <code>{`undefined method 'scope' for module Publishable`}</code> のような NoMethodError になります。
          </p>
        </>
      ),
    },
    {
      id: 'callbacks',
      title: 'ActiveSupport::Callbacks の仕組み',
      body: (
        <>
          <p>
            <code>before_action</code> はアクションの前、<code>before_save</code> はモデルを保存する前に呼ぶ処理を登録します。どちらの宣言も、処理の前後にコールバックを並べて実行する <code>ActiveSupport::Callbacks</code> を使います。次の例では Rails のモデルなしで、「保存する前に検査し、保存後に記録する」流れを再現します。<Ref n={5} />
          </p>
          <ul>
            <li>
              <code>define_callbacks :save</code>：<code>save</code> という名前のコールバックの列（チェーン）を用意します。
            </li>
            <li>
              <code>set_callback :save, :before, :check</code>：チェーンにコールバックを追加します。種類は <code>:before</code>、<code>:after</code>、<code>:around</code> の3つです。
            </li>
            <li>
              <code>run_callbacks(:save) {'{ 本体 }'}</code>：チェーンのコールバックと本体を、決められた順に実行します。
            </li>
          </ul>
          <Code
            lang="ruby"
            title="bundle exec ruby で実行（ActiveSupport 8.1.4.1）"
            code={`
class Document
  include ActiveSupport::Callbacks
  define_callbacks :save

  set_callback :save, :before, :check
  set_callback :save, :after,  -> { puts "  after(1)" }
  set_callback :save, :after,  -> { puts "  after(2)" }
  set_callback :save, :around, :timing

  def save
    run_callbacks(:save) { puts "  本体の保存"; :saved }
  end

  def check = puts("  before: check")

  def timing
    puts "  around: 前"
    yield               # ここで、この around より後に定義したものと本体が実行される
    puts "  around: 後"
  end
end

Document.new.save
#   before: check
#   around: 前
#   本体の保存
#   around: 後
#   after(2)
#   after(1)
# => :saved
`}
          />
          <p>
            Document は ActiveRecord を使わない普通のクラスです。set_callback の3つ目の引数にはメソッド名（:check、:timing）か lambda を渡せ、lambda は save を呼ばれたインスタンスを self として実行されます。出力は「before: check」、「around: 前」、「本体の保存」、「around: 後」、after(2)、after(1) の順です。after は登録と逆順に実行され、run_callbacks
            の戻り値はブロックの戻り値（:saved）で、save はそれをそのまま返します。
          </p>
          <h3>実行順の規則</h3>
          <p>
            Rails のドキュメントでは「before と around は定義した順に呼ばれ、after は定義と逆の順に呼ばれる」とされています
            <Ref n={5} />。around と before・after が混ざる場合は、「around は、それより後に定義したコールバックと本体を包む」と考えると実行順を説明できます。around
            を先頭に置いた例で確かめます。
          </p>
          <Code
            lang="ruby"
            code={`
set_callback :save, :around, ->(_, blk) { puts "around1 前"; blk.call; puts "around1 後" }
set_callback :save, :before, -> { puts "before A" }
set_callback :save, :after,  -> { puts "after A" }
set_callback :save, :around, ->(_, blk) { puts "around2 前"; blk.call; puts "around2 後" }
set_callback :save, :before, -> { puts "before B" }
set_callback :save, :after,  -> { puts "after B" }
# run_callbacks(:save) { puts "本体" } の出力:
# around1 前 / before A / around2 前 / before B / 本体 / after B / around2 後 / after A / around1 後
`}
          />
          <p>
            この6行は、<code>define_callbacks :save</code> を実行したクラスの本体に書いたものです。around の lambda は引数を2つ受け取り、1つ目は実行中のオブジェクト（使わないので{' '}
            <code>_</code>）、2つ目は残りのコールバックと本体を実行する処理です。<code>blk.call</code> がメソッドでの yield に当たります。出力は実行順に / で区切りました。
          </p>
          <p>
            図 8-5 の左は定義順、右は実行順です。外側の枠が around1、内側が around2 の範囲で、around1 より後に定義した5つのコールバックと本体は around1 の枠の中で実行されます。after A
            は around2 より前に定義したので around2 の枠に入らず、around2 の後に実行されます。
          </p>
          <Figure n="8-5" title="コールバックの定義順と実行の入れ子" caption="Rails 8.1.4.1 で実行した結果を図にしたもの。around は自分より後に定義したコールバックと本体を包み、after は包んでいる範囲の終わりに実行される。">
            <CallbackNestingFigure />
          </Figure>
          <h3>チェーンの保存場所</h3>
          <p>
            コールバックのチェーンは、<code>class_attribute</code> で定義された <code>__callbacks</code> にコールバック名をキーとして保存されます。
          </p>
          <Code
            lang="ruby"
            title="activesupport/lib/active_support/callbacks.rb（66〜71行）"
            href={`${GH}/activesupport/lib/active_support/callbacks.rb#L66-L71`}
            code={`
    extend Concern

    included do
      extend ActiveSupport::DescendantsTracker
      class_attribute :__callbacks, instance_writer: false, instance_predicate: false, default: {}
    end
`}
          />
          <p>
            1行目の <code>extend Concern</code> と3行目からの <code>included do … end</code> は前の節で読んだ書き方です。include
            したクラスで、ブロックの中の2行が実行されます。<code>extend ActiveSupport::DescendantsTracker</code> は、継承したクラスの一覧を <code>descendants</code>{' '}
            で取り出せるようにします。<code>class_attribute :__callbacks</code> の <code>instance_writer: false</code> はインスタンスからの代入用メソッドを、
            <code>instance_predicate: false</code> は <code>__callbacks?</code> を作らない指定です。既定値は空のハッシュです。
          </p>
          <p>
            <code>ActiveSupport::Callbacks</code> 自身も Concern で、include したクラスに <code>__callbacks</code> を用意します。<code>set_callback</code>{' '}
            はチェーンを複製してからコールバックを追加し、そのクラスと子孫クラスのそれぞれに設定し直します。<code>class_attribute</code>{' '}
            の性質により、子クラスで追加したコールバックは親クラスに影響しません。<code>define_callbacks :save</code> は、<code>_run_save_callbacks</code>{' '}
            などのメソッドを文字列の <code>module_eval</code> で定義します。
          </p>
          <p>
            define_callbacks は、チェーンを取り出すクラスメソッドも同じ module_eval で定義します。:save なら <code>_save_callbacks</code> で、「宣言の形で書く Rails の
            DSL」の節の <code>_process_action_callbacks</code> はこうして定義され、<code>__callbacks[:process_action]</code> を返します。
          </p>
          <h3>中断</h3>
          <p>
            before コールバックで <code>throw :abort</code> を実行すると、チェーンが中断され、本体は実行されません。<code>run_callbacks</code> は <code>false</code> を返します。中断の判定方法は{' '}
            <code>define_callbacks</code> の <code>terminator</code> オプションで変えられます
            <Ref n={5} />。
          </p>
          <p>
            <code>throw</code> は <code>catch(:abort) {'{ … }'}</code> のブロックをその場で抜ける Ruby のメソッドで、throw
            より後ろの処理は実行されません。ActiveSupport::Callbacks は before コールバックを <code>catch(:abort)</code> の中で実行し、throw :abort で抜けてきたときにチェーンを中断します。
          </p>
          <Code
            lang="ruby"
            code={`
class HaltDoc < Document
  set_callback :save, :before, -> { throw :abort }, prepend: true   # チェーンの先頭に追加
end

HaltDoc.new.save
#   after(2)
#   after(1)
# => false
`}
          />
          <p>
            HaltDoc は Document を継承しているので、Document のチェーン（check、2つの after、timing）を引き継ぎます。<code>prepend: true</code> で、その先頭に throw :abort を実行する lambda
            を足しました。先頭で中断するので、その後ろの check も実行されていません。
          </p>
          <p>
            本体も around も実行されていませんが、after コールバックは実行されています。既定では、中断しても after コールバックは実行されます。この動作は{' '}
            <code>define_callbacks</code> の <code>skip_after_callbacks_if_terminated: true</code> で変えられ、コントローラーの <code>process_action</code>{' '}
            のチェーンはこの指定をしています（次の節）。
          </p>
          <p>
            モデルの before_save などでも、before コールバックが throw :abort を実行すると保存は中断され、save は false を返します。バリデーションのエラーが無いのに save が false
            を返すときは、コールバックの中で throw :abort が実行されていないかを調べます（
            <ChapterLink n={14} section="halting" />
            ）。
          </p>
        </>
      ),
    },
    {
      id: 'rails-dsl',
      title: 'before_action と has_many が行っていること',
      body: (
        <>
          <p>
            この章の2つの宣言の中身を追います。<code>before_action</code> はアクションの前に呼ぶ処理を登録します。<code>has_many</code> はコメントを読むメソッドを作り、関連先を調べるための情報を登録します。それぞれ、設定を作る行と使う行を確かめます。
          </p>
          <h3>before_action</h3>
          <p>
            <code>AbstractController::Callbacks</code> は Concern で、include されたクラスに <code>process_action</code> という名前のチェーンを定義します。
          </p>
          <Code
            lang="ruby"
            title="actionpack/lib/abstract_controller/callbacks.rb（34〜39行）"
            href={`${GH}/actionpack/lib/abstract_controller/callbacks.rb#L34-L39`}
            code={`
    included do
      define_callbacks :process_action,
                       terminator: ->(controller, result_lambda) { result_lambda.call; controller.performed? },
                       skip_after_callbacks_if_terminated: true
      mattr_accessor :raise_on_missing_callback_actions, default: false
    end
`}
          />
          <p>
            <code>terminator</code> は「before コールバックを実行した後、<code>performed?</code>（レスポンスがすでに作られたか）が真なら中断する」という判定です。<code>before_action</code> の中で <code>redirect_to</code> や <code>render</code> を呼ぶとアクションが実行されないのはこの判定によるものです。<code>skip_after_callbacks_if_terminated: true</code>{' '}
            により、中断したときは after_action も実行されません。
          </p>
          <p>
            terminator の lambda には、コントローラーのインスタンス（controller）と、before コールバックを1つ実行する処理（result_lambda）が渡されます。<code>result_lambda.call</code>{' '}
            でコールバックを実行し、後の <code>controller.performed?</code> が真なら中断します。中断すると、後ろに登録した before_action も実行されません。判定に使うのは
            performed? だけなので、before_action のメソッドが false を返しても、レスポンスを作っていなければアクションは実行されます。
          </p>
          <p>
            <code>before_action</code> 自体は、<code>ClassMethods</code> の中で <code>define_method</code> を使って定義されています。
          </p>
          <Code
            lang="ruby"
            title="actionpack/lib/abstract_controller/callbacks.rb（232〜237行）"
            href={`${GH}/actionpack/lib/abstract_controller/callbacks.rb#L232-L237`}
            code={`
      [:before, :after, :around].each do |callback|
        define_method "#{callback}_action" do |*names, &blk|
          _insert_callbacks(names, blk) do |name, options|
            set_callback(:process_action, callback, name, options)
          end
        end
`}
          />
          <p>
            引用は ClassMethods の本体の一部で、each を閉じる end より前で切っています。:before、:after、:around のそれぞれに define_method を実行するので、before_action、after_action、around_action
            が同じ形で定義されます。ClassMethods のメソッドなので、コントローラーのクラスメソッドになります（前の節の Concern の仕組み）。
          </p>
          <p>
            <code>do |*names, &amp;blk|</code> は定義するメソッドの引数です。<code>before_action :set_article, only: %i[show edit]</code> では names が{' '}
            <code>[:set_article, {'{only: [:show, :edit]}'}]</code> になります。ブロック付きで呼ぶと blk に入ります。<code>_insert_callbacks</code> は names
            の最後のハッシュをオプションとして取り出し、残った名前とブロックの1つずつについて <code>do |name, options|</code> を実行します。この中の callback
            は、each のブロック変数（:before など）をクロージャとして参照しています。
          </p>
          <p>
            <code>before_action :set_article, only: %i[show edit]</code> は、<code>_insert_callbacks</code> で <code>only:</code> を <code>if:</code>{' '}
            の条件（アクション名を照合するオブジェクト）に変換したうえで、<code>set_callback(:process_action, :before, :set_article, if: [...])</code> を呼びます。そして第2章の図2-6 で5番目にあった{' '}
            <code>AbstractController::Callbacks#process_action</code> が、このチェーンを実行します。
          </p>
          <Code
            lang="ruby"
            title="actionpack/lib/abstract_controller/callbacks.rb（265〜269行）"
            href={`${GH}/actionpack/lib/abstract_controller/callbacks.rb#L265-L269`}
            code={`
      def process_action(...)
        run_callbacks(:process_action) do
          super
        end
      end
`}
          />
          <p>
            引数の <code>(...)</code> は受け取った引数をすべてそのまま super に渡す書き方です。
            <code>run_callbacks</code> のブロックの <code>super</code> が ancestors で次の <code>ActionController::Rendering#process_action</code>{' '}
            を経てアクションを呼びます。before_action は「アクションを本体とするコールバックチェーン」の before コールバックです。
          </p>
          <p>
            次の図は、before_action のコードを、クラスを読み込むとき（左）と show の要求が届いたとき（右）に分けて並べたものです。右の run_callbacks
            が実行するのは、左の最後で __callbacks に入れたチェーンです。
          </p>
          <Figure
            title="before_action を読み込むときと、要求が届いたときの処理"
            caption="この節の引用と「ActiveSupport::Callbacks の仕組み」の節をもとにした模式図。実線の矢印は処理の順、破線の矢印は、左の列で登録したチェーンを run_callbacks が読むことを表す。performed? はレスポンスがすでに作られたかを返す。around コールバックは省略した。"
          >
            <BeforeActionFlowFigure />
          </Figure>
          <h3>has_many</h3>
          <p>
            <code>has_many</code> は、第2章の最後に引用したとおり、<code>Builder::HasMany.build</code> と <code>Reflection.add_reflection</code> の2つを呼ぶだけです。Reflection は関連の名前や相手のクラス、外部キーの列名などを持つオブジェクトです。<code>build</code>{' '}
            の中身は次のとおりです。
          </p>
          <Code
            lang="ruby"
            title="activerecord/lib/active_record/associations/builder/association.rb（25〜38行）"
            href={`${GH}/activerecord/lib/active_record/associations/builder/association.rb#L25-L38`}
            code={`
    def self.build(model, name, scope, options, &block)
      if model.dangerous_attribute_method?(name)
        raise ArgumentError, "You tried to define an association named #{name} on the model #{model.name}, but " \\
                             "this will conflict with a method #{name} already defined by Active Record. " \\
                             "Please choose a different association name."
      end

      reflection = create_reflection(model, name, scope, options, &block)
      define_accessors(model, reflection)
      define_callbacks(model, reflection)
      define_validations(model, reflection)
      define_change_tracking_methods(model, reflection)
      reflection
    end
`}
          />
          <p>
            引数の <code>model</code> は has_many を書いたクラス（Article）、<code>name</code> は関連の名前（:comments）です。上から順に次のことをしています。
          </p>
          <ol>
            <li>
              最初の if は、関連の名前が Active Record 自身のメソッド（save など）と同じときに ArgumentError を出します。
            </li>
            <li>
              <code>create_reflection</code> が Reflection を作ります。
            </li>
            <li>
              <code>define_accessors</code> が comments と comments= を定義し、「define_method と文字列の class_eval」の節で引用した define_readers
              を呼びます。
            </li>
            <li>
              <code>define_callbacks</code> は <code>dependent:</code> を指定したときに、レコード削除前に関連先を処理するコールバックを登録します。
            </li>
            <li>
              <code>define_validations</code> と <code>define_change_tracking_methods</code> は Builder::Association では何もせず、関連の種類ごとのクラスが必要に応じて上書きします。
            </li>

          </ol>
          <p>
            <code>define_accessors</code> は、関連メソッドを <code>model.generated_association_methods</code> が返すモジュールに定義します。このモジュールは、初めて必要になったときに作られ、モデルに
            include されます。
          </p>
          <Code
            lang="ruby"
            title="activerecord/lib/active_record/core.rb（337〜344行）"
            href={`${GH}/activerecord/lib/active_record/core.rb#L337-L344`}
            code={`
      def generated_association_methods # :nodoc:
        @generated_association_methods ||= begin
          mod = const_set(:GeneratedAssociationMethods, Module.new)
          private_constant :GeneratedAssociationMethods
          include mod

          mod
        end
      end
`}
          />
          <p>
            モデルのクラスメソッドなので self は Article です。<code>@generated_association_methods ||= begin … end</code> は初回だけ begin から end
            を実行して最後の式（mod）をクラスのインスタンス変数に保存し、2回目からはそれを返します。
          </p>
          <p>
            begin の中では <code>Module.new</code> で無名のモジュールを作り、<code>const_set</code> で Article::GeneratedAssociationMethods と名付けます。{' '}
            <code>private_constant</code> で Article の外から参照できないようにし、<code>include mod</code> で Article に組み込みます。最初の節で const_get
            を使って取り出したのは、private_constant が指定されているからです。
          </p>
          <p>
            図 8-6 は、ここまでの流れをまとめたものです。①の build の中で Reflection と関連メソッドが作られ、②の add_reflection が Reflection を _reflections に登録します。
          </p>
          <Figure n="8-6" title="has_many :comments が行うこと" caption="Rails 8.1.4.1 の has_many と Builder::Association.build を読んでまとめた図。">
            <HasManyFigure />
          </Figure>
          <p>
            「実行するとメソッドができる」の節で has_many :comments だけを実行した Article05 のモジュールを調べると、<code>comments</code> と <code>comments=</code>{' '}
            のほかに、コレクションの関連で追加される <code>comment_ids</code> と <code>comment_ids=</code> があります。
          </p>
          <Code
            lang="ruby"
            title="bin/rails runner で実行（「実行するとメソッドができる」の節の Article05）"
            code={`
Article05.const_get(:GeneratedAssociationMethods).instance_methods(false).sort
# => [:comment_ids, :comment_ids=, :comments, :comments=]
`}
          />
          <p>
            関連メソッドはクラス自身ではなく include されたモジュールに定義されるので、モデルで同じ名前のメソッドを定義して <code>super</code>{' '}
            で元の処理を呼べます（<ChapterLink n={3} section="include" />）。作られた Reflection は <code>class_attribute</code> の <code>_reflections</code>{' '}
            に新しいハッシュとして登録されるので、親クラスや別のモデルには影響しません。SQL になる流れは<ChapterLink n={13} />で説明します。
          </p>
          <Code
            lang="ruby"
            title="生成されたメソッドと同じ名前のメソッドを定義し、super で呼ぶ例"
            code={`
class Article < ApplicationRecord
  has_many :comments

  def comments
    Rails.logger.debug("comments を読む")
    super          # Article::GeneratedAssociationMethods の comments を呼ぶ
  end
end
`}
          />
          <p>
            Article 自身の comments は ancestors で後ろの GeneratedAssociationMethods の comments より先に見つかり、その中の super が生成された comments を呼びます（
            <ChapterLink n={3} section="super" />
            ）。
          </p>
          <Callout kind="v72">
            <p>
              <code>define_readers</code>・<code>define_writers</code> が生成するメソッドの中の <code>deprecated_associations_api_guard</code> と、関連の <code>deprecated:</code> オプションは Rails 8.1 で追加されたもので、Rails 7.2
              の関連メソッドにはこの呼び出しはありません
              <Ref n={7} />。関連メソッドを生成済みモジュールに定義する構造そのものは 7.2 でも同じです。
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
          <li>
            Article の <code>title</code> や <code>comments</code> は、Rails が作って Article に組み込んだモジュールに定義されています。実行中にメソッドを用意したり、名前を渡して呼んだりする書き方がメタプログラミングです。
          </li>
          <li>
            Rails の DSL は読み込み時に実行される Ruby のメソッド呼び出しで、validates はバリデーターを、before_action はコールバックを登録し、Rails が後で使います。
          </li>
          <li>
            <code>send</code> は private メソッドも呼べ、<code>public_send</code> は public メソッドだけを呼びます。シンボルで指定したコールバックは <code>send</code> で呼ばれます。
          </li>
          <li>
            Rails は文字列の <code>class_eval</code> で通常のメソッドを生成し、<code>__FILE__, __LINE__</code> で位置を記録します。
          </li>
          <li>
            クラスのインスタンス変数は子クラスに引き継がれません。<code>class_attribute</code>{' '}
            は特異クラスのメソッドとクロージャで値を持ち、子クラスで代入したときだけ子クラス専用の値になります。中身の変更は親にも影響するので、新しいオブジェクトを代入します。
          </li>
          <li>
            <code>ActiveSupport::Concern</code> は <code>append_features</code> を上書きし、依存先の include、<code>ClassMethods</code> の extend、<code>included</code>{' '}
            ブロックの実行をまとめて行います。
          </li>
          <li>
            <code>ActiveSupport::Callbacks</code> では、before と around は定義順に始まり、after は逆順に実行されます。around は後に定義したコールバックと本体を包みます。既定の中断条件は before が <code>throw :abort</code> することです。
          </li>
          <li>
            <code>before_action</code> は <code>process_action</code> チェーンへの <code>set_callback</code> です。<code>has_many</code> は Reflection を作り、関連メソッドを生成済みモジュールに定義し、
            <code>_reflections</code> に登録します。
          </li>
        </ul>
      ),
    },
  ],
  sources: [
    { title: 'class Object（send、public_send）', publisher: 'Ruby 4.0 Documentation', url: 'https://docs.ruby-lang.org/en/4.0/Object.html', accessed: '2026-11-11', version: 'Ruby 4.0', note: 'send と public_send の違い、__send__。' },
    { title: 'class Module（define_method、class_eval）', publisher: 'Ruby 4.0 Documentation', url: 'https://docs.ruby-lang.org/en/4.0/Module.html', accessed: '2026-11-11', version: 'Ruby 4.0', note: 'define_method、文字列を受け取る class_eval とファイル名・行番号の引数。' },
    { title: 'Active Support Core Extensions（Class Attributes）', publisher: 'Ruby on Rails Guides', url: 'https://guides.rubyonrails.org/active_support_core_extensions.html#class-attributes', accessed: '2026-11-11', version: 'Rails 8.1', note: 'class_attribute の継承と上書き、instance_writer などのオプション。' },
    { title: 'ActiveSupport::Concern', publisher: 'Ruby on Rails API', url: 'https://api.rubyonrails.org/v8.1.4.1/classes/ActiveSupport/Concern.html', accessed: '2026-11-11', version: 'Rails 8.1.4.1', note: 'Concern が解決する依存関係の問題、included と class_methods。' },
    { title: 'ActiveSupport::Callbacks', publisher: 'Ruby on Rails API', url: 'https://api.rubyonrails.org/v8.1.4.1/classes/ActiveSupport/Callbacks.html', accessed: '2026-11-11', version: 'Rails 8.1.4.1', note: 'define_callbacks・set_callback・run_callbacks、before/around と after の実行順、terminator、skip_after_callbacks_if_terminated。' },
    { title: 'activesupport/lib/active_support/class_attribute.rb', publisher: 'rails/rails（GitHub）', url: `${GH}/activesupport/lib/active_support/class_attribute.rb`, accessed: '2026-11-11', version: 'Rails 8.1.4.1', note: 'class_attribute の値を特異クラスのメソッドとして保持する実装。' },
    { title: 'Ruby on Rails 8.1 Release Notes', publisher: 'Ruby on Rails Guides', url: 'https://guides.rubyonrails.org/8_1_release_notes.html', accessed: '2026-11-11', version: 'Rails 8.1', note: '関連の deprecated オプションなど 8.1 の変更点。' },
    { title: 'activesupport/lib/active_support/concern.rb', publisher: 'rails/rails（GitHub）', url: `${GH}/activesupport/lib/active_support/concern.rb`, accessed: '2026-11-11', version: 'Rails 8.1.4.1', note: 'append_features・included・class_methods の実装。' },
    { title: 'actionpack/lib/abstract_controller/callbacks.rb', publisher: 'rails/rails（GitHub）', url: `${GH}/actionpack/lib/abstract_controller/callbacks.rb`, accessed: '2026-11-11', version: 'Rails 8.1.4.1', note: 'process_action チェーンの定義、before_action の定義、process_action の上書き。' },
    { title: 'Active Record Associations', publisher: 'Ruby on Rails Guides', url: 'https://guides.rubyonrails.org/association_basics.html', accessed: '2026-11-16', version: 'Rails 8.1', note: 'belongs_to・has_many などを宣言するとクラスにメソッドが加わること、belongs_to が既定で関連先の存在を検査すること。メソッドの数はデモのアプリで実測。' },
    { title: 'ActiveRecord::Attributes::ClassMethods（attribute）', publisher: 'Ruby on Rails API', url: 'https://api.rubyonrails.org/v8.1.4.1/classes/ActiveRecord/Attributes/ClassMethods.html', accessed: '2026-11-16', version: 'Rails 8.1.4.1', note: 'attribute が型を指定して属性を定義すること。' },
    { title: 'DomainSpecificLanguage', publisher: 'martinfowler.com', url: 'https://martinfowler.com/bliki/DomainSpecificLanguage.html', accessed: '2026-11-16', note: 'DSL は特定の種類の問題に向けたコンピューター言語であること。' },
    { title: 'Rails Routing from the Outside In', publisher: 'Ruby on Rails Guides', url: 'https://guides.rubyonrails.org/routing.html', accessed: '2026-11-16', version: 'Rails 8.1', note: 'routes.draw のブロックをルーターの DSL と呼んでいること。' },
    { title: 'Active Record Migrations', publisher: 'Ruby on Rails Guides', url: 'https://guides.rubyonrails.org/active_record_migrations.html', accessed: '2026-11-16', version: 'Rails 8.1', note: 'マイグレーションがテーブルの変更を Ruby の DSL で書くものであること。' },
    { title: 'actionpack/lib/action_controller/metal/allow_browser.rb', publisher: 'rails/rails（GitHub）', url: `${GH}/actionpack/lib/action_controller/metal/allow_browser.rb#L57-L59`, accessed: '2026-11-16', version: 'Rails 8.1.4.1', note: 'allow_browser が before_action を呼んで処理を登録する実装。登録されたコールバックの一覧はデモのアプリで実測。' },
  ],
}

export default withExplanations(ch05, explanation05)
