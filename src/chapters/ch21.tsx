import type { Chapter } from '../content/types'
import { withExplanations } from '../explanations/shared'
import { explanation21 } from '../explanations/features'
import { Callout, ChapterLink, Code, Figure, Ref, Term } from '../components/content'
import { Arrow, Box, Svg, T } from '../components/diagram'
import { AuthorizationFigure } from '../visuals/rails-figures'
import { Stepper } from '../sims/Stepper'

const GH = 'https://github.com/rails/rails/blob/v8.1.4.1'

/* ---------- 図 33-1 要求の中の値はすべて送る側が決める ---------- */
function RequestPartsFigure() {
  const parts: [string, string][] = [
    ['URL・パス', 'POST /probe/echo/hello'],
    ['ヘッダー', 'User-Agent: my-script/1.0'],
    ['Cookie', 'Cookie: _demo_session=…'],
    ['フォームの値', 'article[title]=…&article[status]=published'],
  ]
  return (
    <Svg
      id="33-1"
      w={780}
      h={250}
      label="ブラウザーのフォームから送る場合も、curl やプログラムから送る場合も、要求の URL・ヘッダー・Cookie・フォームの値は、すべて送る側が自由に決められる。フォームに無い article[status] の欄も送れる。サーバーは届いた値をそのまま信用せず、受け取る値を決めて確かめる"
    >
      <Box x={20} y={40} w={170} h={50} lines={['ブラウザーのフォーム', '画面にある欄だけ']} fs={11.5} fill="bg" subTone="muted" />
      <Box x={20} y={120} w={170} h={50} lines={['curl・プログラム', '好きな値を付けられる']} fs={11.5} fill="box5" subTone="muted" accent />
      <Arrow x1={190} y1={65} x2={238} y2={95} />
      <Arrow x1={190} y1={145} x2={238} y2={115} />
      <rect x={240} y={20} width={390} height={190} rx={8} fill="var(--fig-bg)" stroke="var(--fig-line)" />
      <T x={256} y={40} bold fs={12}>
        HTTP の要求
      </T>
      {parts.map(([k, v], i) => (
        <g key={k}>
          <Box x={256} y={54 + i * 38} w={90} h={30} lines={k} fs={11} fill="box" />
          <T x={356} y={69 + i * 38} fs={10.5} mono>
            {v}
          </T>
        </g>
      ))}
      <Arrow x1={630} y1={105} x2={648} y2={105} />
      <Box x={650} y={70} w={110} h={70} lines={['Rails', '届いた値を', 'そのまま信用しない']} fs={11} fill="box" subTone="muted" />
      <T x={20} y={234} fs={11} tone="muted">
        画面に欄が無くても、送る側は article[status]=published のような値を足して送れる
      </T>
    </Svg>
  )
}

/* ---------- 図 33-2 Cookie によるログイン状態と、別のサイトからの要求 ---------- */
function CookieFlowFigure() {
  const msgs = [
    { y: 70, t: '① GET /probe/login（ログインの代わり）', back: false },
    { y: 106, t: '② set-cookie: _demo_session=…（暗号化した user_id 42）; httponly; samesite=lax', back: true },
    { y: 142, t: '③ GET /articles/1 と Cookie: _demo_session=…（自動で付ける）', back: false },
    { y: 178, t: '④ 応答（Rails は Cookie を復号して、user_id 42 の利用者からの要求だとわかる）', back: true },
  ]
  return (
    <Svg
      id="33-2"
      w={780}
      h={330}
      label="ログインすると、Rails は user_id を入れたセッションを暗号化し、set-cookie で _demo_session としてブラウザーに渡す。ブラウザーはその後の同じサイトへの要求に Cookie ヘッダーで自動で付け、Rails は復号して user_id 42 の利用者として処理する。別のサイトのページがこのサイトへ POST を送らせた場合、samesite=lax の Cookie は付かないが、同じドメインの別のサブドメインのページからなら付く。そのため Rails は CSRF のトークンでも確かめる"
    >
      <T x={60} y={20} anchor="middle" bold fs={12.5}>
        ブラウザー
      </T>
      <T x={720} y={20} anchor="middle" bold fs={12.5}>
        Rails
      </T>
      <line x1={60} y1={32} x2={60} y2={200} stroke="var(--fig-line)" strokeDasharray="3 4" />
      <line x1={720} y1={32} x2={720} y2={200} stroke="var(--fig-line)" strokeDasharray="3 4" />
      {msgs.map((m) => (
        <g key={m.t}>
          <Arrow x1={m.back ? 716 : 64} y1={m.y} x2={m.back ? 64 : 716} y2={m.y} dashed={m.back} />
          <T x={76} y={m.y - 10} fs={10.5}>
            {m.t}
          </T>
        </g>
      ))}
      <Box x={20} y={220} w={240} h={56} lines={['別のサイトのページ', 'このサイトへ POST を送らせる']} fs={11.5} fill="bg" subTone="danger" />
      <Arrow x1={260} y1={248} x2={318} y2={248} />
      <Box x={320} y={214} w={440} h={68} lines={['samesite=lax の Cookie は、別のサイトからの POST には付かない', '同じドメインの別のサブドメインのページからなら付く', '→ Rails は CSRF のトークンでも確かめる']} fs={11} fill="box" subTone="muted" />
      <T x={20} y={310} fs={11} tone="muted">
        Cookie は、受け取ったサイトへの要求に、ブラウザーが自動で付けて送る
      </T>
    </Svg>
  )
}

/* ---------- 図 33-4 入力が SQL や HTML として解釈される ---------- */
function InjectionFigure() {
  return (
    <Svg
      id="33-4"
      w={780}
      h={300}
      label="SQL の例では、WHERE (article_id = の後ろに入力を埋め込む。入力が 1 なら article_id = 1 で8件、入力が 1 OR 1=1 なら条件が常に真になり2975件が返る。値として渡すと article_id = 1 のままで8件。HTML の例では、入力の script タグを <%= %> で出すと &lt;script&gt; に変わって文字として表示され、raw で出すと script タグのまま出力されてブラウザーが実行する"
    >
      <T x={20} y={20} bold>
        SQL に埋め込む
      </T>
      <Box x={20} y={34} w={250} h={40} lines={'WHERE (article_id = 入力)'} mono fs={11} fill="box" />
      <Arrow x1={270} y1={54} x2={298} y2={54} />
      <Box x={300} y={30} w={300} h={22} lines={'入力 "1" → article_id = 1'} mono fs={10.5} fill="box4" />
      <T x={610} y={41} fs={11}>
        8 件
      </T>
      <Box x={300} y={56} w={300} h={22} lines={'入力 "1 OR 1=1" → 常に真'} mono fs={10.5} fill="bg" accent />
      <T x={610} y={67} fs={11} tone="danger">
        2975 件（全部）
      </T>
      <Box x={20} y={92} w={250} h={30} lines={'where(article_id: 入力)'} mono fs={11} fill="box5" />
      <Arrow x1={270} y1={107} x2={298} y2={107} />
      <Box x={300} y={96} w={300} h={22} lines={'"1 OR 1=1" → 整数の 1 に変換'} mono fs={10.5} fill="box4" />
      <T x={610} y={107} fs={11}>
        8 件
      </T>
      <T x={20} y={160} bold>
        HTML に出力する
      </T>
      <Box x={20} y={174} w={250} h={40} lines={'入力 <script>alert("XSS")</script>'} mono fs={10.5} fill="box" />
      <Arrow d="M270,186 L298,186" />
      <Arrow d="M270,204 L285,204 L285,242 L298,242" />
      <Box x={300} y={172} w={300} h={30} lines={'<%= %> → &lt;script&gt;…'} mono fs={10.5} fill="box5" />
      <T x={610} y={187} fs={11}>
        文字として表示
      </T>
      <Box x={300} y={228} w={300} h={30} lines={'<%= raw %> → <script>…'} mono fs={10.5} fill="bg" accent />
      <T x={610} y={243} fs={11} tone="danger">
        ブラウザーが実行
      </T>
      <T x={20} y={286} fs={11} tone="muted">
        入力の中の記号が SQL の命令や HTML のタグとして解釈されると、入力した人が SQL やページの動作を変えられる
      </T>
    </Svg>
  )
}

/* ---------- 図 33-6 CSRF トークンの発行と検証 ---------- */
function CsrfFigure() {
  return (
    <Svg
      id="33-6"
      w={780}
      h={330}
      label="ページを描画するとき、Rails はセッションに保存した32バイトのトークンを取り出す（無ければ作る）。毎回新しい32バイトのランダムなパッドを作り、トークンとの XOR を取ってパッドの後ろにつなぎ、Base64 にしてフォームの隠しフィールドと csrf-token のメタタグに入れる。POST を受けると、パラメーターの authenticity_token か X-CSRF-Token ヘッダーの値を Base64 で戻し、前半のパッドと後半の XOR を取ってトークンを復元し、セッションのトークンと比べる。Origin ヘッダーがあれば、要求の URL のオリジンと一致するかも確かめる。一致しなければ 422 になる。攻撃者のサイトはセッションのトークンを読めないので、正しい値を送れない"
    >
      <T x={20} y={20} bold>
        発行（GET でページを描画）
      </T>
      <Box x={20} y={34} w={200} h={46} lines={['セッション', '_csrf_token（32 バイト）']} fs={11.5} fill="box4" subTone="muted" />
      <Arrow x1={220} y1={57} x2={258} y2={57} />
      <Box x={260} y={34} w={250} h={46} lines={['パッド（毎回ランダム 32 バイト）', '+ パッド XOR トークン → Base64']} fs={11} fill="box" subTone="muted" />
      <Arrow x1={510} y1={57} x2={548} y2={57} />
      <Box x={550} y={26} w={210} h={62} lines={['<input name="authenticity_token">', '<meta name="csrf-token">', '（描画のたびに値が変わる）']} mono fs={10} fill="box5" subTone="muted" />
      <T x={20} y={130} bold>
        検証（POST などを受けたとき）
      </T>
      <Box x={20} y={146} w={220} h={46} lines={['authenticity_token パラメーター', 'または X-CSRF-Token ヘッダー']} fs={11} fill="box5" subTone="muted" />
      <Arrow x1={240} y1={169} x2={278} y2={169} />
      <Box x={280} y={146} w={230} h={46} lines={['Base64 を戻し、前半と後半の', 'XOR でトークンを復元']} fs={11} fill="box" subTone="muted" />
      <Arrow x1={510} y1={169} x2={548} y2={169} />
      <Box x={550} y={146} w={210} h={46} lines={['セッションのトークンと比較', '（一定時間の比較）']} fs={11} fill="box" subTone="muted" />
      <Box x={280} y={216} w={230} h={46} lines={['Origin ヘッダーがあれば', 'request.base_url と一致するか']} fs={11} fill="box" subTone="muted" />
      <Arrow x1={395} y1={192} x2={395} y2={214} />
      <Arrow x1={510} y1={239} x2={548} y2={239} />
      <Box x={550} y={216} w={210} h={46} lines={['不一致なら 422', 'InvalidAuthenticityToken']} fs={11} fill="bg" subTone="danger" />
      <T x={20} y={300} fs={11} tone="muted">
        攻撃者のサイトのページは、利用者のセッションのトークンも、このサイトの HTML も読めないので、正しい値を送れない
      </T>
    </Svg>
  )
}

/* ---------- 図 33-5 セキュリティ対策の適用箇所 ---------- */
function WhereFigure() {
  const rows = [
    { t: 'ミドルウェア', items: 'HostAuthorization（Host ヘッダー）、SSL（HTTPS への転送・HSTS・secure 属性）', fill: 'box' as const },
    { t: 'セッション・Cookie', items: '署名・暗号化（secret_key_base から鍵を作る）', fill: 'box' as const },
    { t: 'コントローラー', items: 'CSRF の検証（before_action）、Strong Parameters', fill: 'box2' as const },
    { t: 'モデル・Relation', items: 'プレースホルダーと値のクォート、order の列名の検査', fill: 'box' as const },
    { t: 'ビュー', items: '<%= %> の自動エスケープ、sanitize、to_json のエスケープ', fill: 'box' as const },
    { t: '応答ヘッダー', items: 'Content-Security-Policy（既定では未設定）', fill: 'bg' as const },
  ]
  return (
    <Svg
      id="33-5"
      w={780}
      h={rows.length * 48 + 30}
      label="要求が通る順に、セキュリティ対策の適用箇所を並べた。ミドルウェアでは HostAuthorization が Host ヘッダーを、SSL が HTTPS への転送と HSTS と Cookie の secure 属性を受け持つ。セッションと Cookie は secret_key_base から作った鍵で署名・暗号化される。コントローラーでは CSRF の検証と Strong Parameters、モデルではプレースホルダーと order の列名の検査、ビューでは自動エスケープ、応答ヘッダーでは Content-Security-Policy を使う。CSP は既定では設定されていない"
    >
      {rows.map((r, i) => {
        const y = 14 + i * 48
        return (
          <g key={r.t}>
            <Box x={20} y={y} w={170} h={38} lines={r.t} fs={12} bold fill={r.fill} />
            <T x={206} y={y + 19} fs={11.5}>
              {r.items}
            </T>
            {i < rows.length - 1 && <Arrow x1={105} y1={y + 38} x2={105} y2={y + 48} />}
          </g>
        )
      })}
    </Svg>
  )
}

/* ---------- 図 33-3 DB のセッションを使うログイン ---------- */
function AuthenticationSessionFigure() {
  return (
    <Svg
      id="33-3"
      w={740}
      h={194}
      label="Rails 8.1 の認証ジェネレーターの構成。ログイン時にパスワードの照合が成功すると、Rails が DB に Session の行を作り、その ID を署名付き Cookie としてブラウザーに返す。次の要求では Cookie の署名を検証し、ID で DB の Session を取得して Current.session を設定する"
    >
      <T x={14} y={51} bold>ログイン時</T>
      <Box x={128} y={20} w={172} h={62} lines={['パスワードを照合', 'SessionsController']} fill="box" subTone="muted" />
      <Arrow x1={300} y1={51} x2={332} y2={51} />
      <Box x={334} y={20} w={172} h={62} lines={['DB に Session を作成', 'セッション ID ができる']} fill="box4" subTone="muted" />
      <Arrow x1={506} y1={51} x2={538} y2={51} />
      <Box x={540} y={20} w={184} h={62} lines={['ブラウザーへ返す', 'ID を入れた署名付き Cookie']} fill="box5" subTone="muted" />

      <T x={14} y={137} bold>次の要求</T>
      <Box x={128} y={106} w={172} h={62} lines={['Cookie を受け取る', '署名を検証して ID を読む']} fill="box" subTone="muted" />
      <Arrow x1={300} y1={137} x2={332} y2={137} />
      <Box x={334} y={106} w={172} h={62} lines={['DB から Session を読む', 'ID で対象の行を探す']} fill="box4" subTone="muted" />
      <Arrow x1={506} y1={137} x2={538} y2={137} />
      <Box x={540} y={106} w={184} h={62} lines={['要求の認証状態を設定', 'Current.session を使う']} fill="box5" subTone="muted" />
    </Svg>
  )
}

/* ---------- CookieStore と DB のセッションで、サーバーが失効させられるもの（番号なし） ---------- */
function SessionRevokeFigure() {
  return (
    <Svg
      id="ch21-session-revoke"
      w={780}
      h={290}
      label="左は CookieStore。ブラウザーの Cookie に暗号化したセッションの中身（user_id 42 など）が入り、Rails は鍵で復号して読むだけで、サーバーには利用者ごとの行が無い。その利用者だけを止めるには別の仕組みが必要で、secret_key_base を変えると全員がログアウトする。右は認証ジェネレーターの DB のセッション。Cookie には署名付きの session_id だけが入り、Rails は Session.find_by で sessions テーブルの行を探す。行を削除すると、その利用者だけを失効させられ、次の要求では行が見つからずログインを求める"
    >
      <T x={20} y={18} bold fs={12.5}>
        CookieStore（Rails の既定）
      </T>
      <T x={410} y={18} bold fs={12.5}>
        DB のセッション（認証ジェネレーター）
      </T>

      <Box x={20} y={34} w={350} h={48} lines={['ブラウザーの Cookie（_demo_session）', '暗号化したセッションの中身（user_id 42 など）']} fs={11.5} fill="box4" subTone="muted" />
      <Arrow x1={195} y1={82} x2={195} y2={104} />
      <Box x={20} y={106} w={350} h={48} lines={['Rails', '鍵で復号して中身を読む']} fs={11.5} fill="box" subTone="muted" />
      <Box x={20} y={178} w={350} h={48} lines={['利用者ごとの行は無い', 'サーバーで消せるものが無い']} fs={11.5} fill="bg" dashed subTone="muted" />
      <T x={20} y={250} fs={11.5}>
        その利用者だけを止めるには、別の仕組みが必要
      </T>
      <T x={20} y={272} fs={11.5} tone="muted">
        secret_key_base を変えると全員がログアウトする
      </T>

      <Box x={410} y={34} w={350} h={48} lines={['ブラウザーの Cookie（session_id）', '署名付きの ID だけが入る']} fs={11.5} fill="box4" subTone="muted" />
      <Arrow x1={585} y1={82} x2={585} y2={104} />
      <Box x={410} y={106} w={350} h={48} lines={['Rails', 'Session.find_by(id: …) で行を探す']} fs={11.5} fill="box" subTone="muted" />
      <Arrow x1={585} y1={154} x2={585} y2={176} />
      <Box x={410} y={178} w={350} h={48} lines={['DB の sessions テーブル', 'ログインごとに1行。行を削除できる']} fs={11.5} fill="box4" subTone="muted" accent />
      <T x={410} y={250} fs={11.5} tone="acc">
        行を削除すると、その利用者だけを失効させられる
      </T>
      <T x={410} y={272} fs={11.5} tone="muted">
        次の要求では行が見つからず、ログインを求める
      </T>
    </Svg>
  )
}

/* ---------- 認可コード方式でログインするときの往復（段階送り。番号なし） ---------- */
function OidcCodeFlowFigure({ active }: { active: number }) {
  const B = 70
  const A = 390
  const S = 710
  const msgs: { y: number; from: number; to: number; t: string; sub?: string }[] = [
    { y: 60, from: B, to: A, t: '① 外部サービスでのログインを始める' },
    { y: 130, from: A, to: B, t: '② 認証サービスへ移動させる応答', sub: '戻り先 URI・state・nonce・code_challenge を付ける' },
    { y: 186, from: B, to: S, t: '③ 認証サービスへ移動する' },
    { y: 256, from: S, to: B, t: '④ 登録済みの戻り先 URI へ移動させる', sub: '短命のコードと state を付ける' },
    { y: 312, from: B, to: A, t: '⑤ コードと state をアプリに届ける' },
    { y: 382, from: A, to: S, t: '⑥ コードと code_verifier を送る', sub: 'アプリのサーバーから直接送る' },
    { y: 484, from: S, to: A, t: '⑦ ID トークンとアクセストークン' },
  ]
  const boxes: { step: number; x: number; y: number; w: number; h: number; lines: string | string[] }[] = [
    { step: 0, x: 255, y: 72, w: 270, h: 28, lines: 'state・nonce・code_verifier を作る' },
    { step: 2, x: 600, y: 198, w: 170, h: 28, lines: '利用者がログインして許可' },
    { step: 4, x: 255, y: 324, w: 270, h: 28, lines: 'state を開始時の値と比べる' },
    { step: 5, x: 560, y: 408, w: 210, h: 44, lines: ['code_verifier のハッシュが', '② の値と一致するか確かめる'] },
    { step: 6, x: 250, y: 496, w: 280, h: 44, lines: ['ID トークンを検証する', '発行者・署名・受信対象・期限・nonce'] },
  ]
  return (
    <Svg
      id={`ch21-oidc-flow-${active + 1}`}
      w={780}
      h={556}
      label={`認可コード方式でログインするときの往復の ${active + 1} 番目の段階。${msgs[active].t}${msgs[active].sub ? `（${msgs[active].sub}）` : ''}`}
    >
      {(
        [
          [B, 'ブラウザー'],
          [A, 'Rails アプリ'],
          [S, '認証サービス'],
        ] as const
      ).map(([x, name]) => (
        <g key={name}>
          <T x={x} y={18} anchor="middle" bold fs={12.5}>
            {name}
          </T>
          <line x1={x} y1={30} x2={x} y2={546} stroke="var(--fig-line)" strokeDasharray="3 4" />
        </g>
      ))}
      {msgs.map((m, i) => {
        const right = m.from < m.to
        const lx = Math.min(m.from, m.to) === B ? B + 14 : A + 14
        const on = i === active
        return (
          <g key={m.t}>
            <Arrow x1={m.from + (right ? 4 : -4)} y1={m.y} x2={m.to + (right ? -4 : 4)} y2={m.y} accent={on} />
            <T x={lx} y={m.y - 10} fs={11.5} bold={on} tone={on ? undefined : 'muted'}>
              {m.t}
            </T>
            {m.sub && (
              <T x={lx} y={m.y + 14} fs={11.5} tone="muted">
                {m.sub}
              </T>
            )}
          </g>
        )
      })}
      {boxes.map((b) => (
        <Box key={b.step} x={b.x} y={b.y} w={b.w} h={b.h} lines={b.lines} fs={11.5} fill={b.step === active ? 'box5' : 'box'} accent={b.step === active} subTone="muted" />
      ))}
    </Svg>
  )
}

const oidcSteps: { label: string; text: string; guard?: string }[] = [
  {
    label: '① 開始',
    text: '「外部サービスでログイン」を押すと、アプリは3つのランダムな値を作り、セッションに保存します。state はログインの開始と戻る応答を結び付ける値、nonce は ID トークンに入れて返してもらう値、code_verifier（PKCE の検証値）はコード交換時にログインを始めたアプリであることを示す値です。どれも推測できない乱数にし、ログインのたびに作り直します。',
  },
  {
    label: '② 移動の応答',
    text: 'アプリはブラウザーを認証サービスへ移動させるリダイレクトの応答を返します。移動先の URL には戻り先 URI・state・nonce と、code_verifier から SHA-256 で計算したハッシュ（code_challenge）を付けます。code_verifier そのものは送りません。ハッシュからは元の値を計算できないので、この URL を見た人がいても、⑥ で code_verifier を示せません。',
  },
  {
    label: '③ ログイン',
    text: 'ブラウザーが認証サービスのページを開き、利用者はそこでログインして、アプリに情報を渡すことを許可します。パスワードを受け取るのは認証サービスで、アプリはパスワードを受け取りません。認証サービスは code_challenge と nonce を、これから発行するコードと結び付けて覚えます。',
  },
  {
    label: '④ 戻り先へ',
    text: '認証サービスは短命のコード（認可コード）と、② で受け取った state をそのまま付けて、ブラウザーを戻り先 URI へ移動させます。',
    guard: '戻り先 URI は、アプリが事前に登録したものと文字列が完全に一致する場合だけ受け付けます。一致を緩めると、攻撃者が用意した URI へコードが送られてしまいます。',
  },
  {
    label: '⑤ state の確認',
    text: 'ブラウザーがコードと state をアプリの戻り先に届けます。アプリは state を ① でセッションに保存した値と比べ、一致しなければ処理を止めます。',
    guard: 'state が防ぐのは、攻撃者が自分のアカウントで得たコードを利用者のブラウザーから送らせ、利用者を攻撃者のアカウントでログインさせる攻撃（CSRF）です。攻撃者は利用者のセッションにある state を知らないので、一致する値を付けられません。',
  },
  {
    label: '⑥ コードの交換',
    text: 'アプリのサーバーはコードと code_verifier を認証サービスへ直接送ります。この通信はブラウザーを通りません。認証サービスは code_verifier のハッシュを計算し、② の code_challenge と一致するときだけトークンを返します。',
    guard: 'PKCE が防ぐのは、盗まれたコードや、攻撃者が差し込んだコードの交換です。コードは ④ と ⑤ でブラウザーの URL に載るので、漏れることがあります。それでも code_verifier を知らない攻撃者は、コードをトークンに交換できません。',
  },
  {
    label: '⑦ ID トークンの検証',
    text: '認証サービスは ID トークンとアクセストークンを返します。アプリは ID トークンの発行者（iss）・署名・受信対象（aud。どのアプリ向けに発行されたか）・期限（exp）を検証し、nonce が ① で保存した値と一致するかも確かめます。',
    guard: 'nonce が防ぐのは、別のログインで発行された ID トークンを差し込んで使い回す攻撃です。',
  },
]

function OidcCodeFlowStepper() {
  return (
    <Stepper
      steps={oidcSteps.map((st, i) => ({
        label: st.label,
        detail: (
          <>
            <OidcCodeFlowFigure active={i} />
            <p>{st.text}</p>
            {st.guard && <p>{st.guard}</p>}
          </>
        ),
      }))}
    />
  )
}

/* ---------- secret_key_base の出どころと、そこから作られる鍵（番号なし） ---------- */
function SecretKeyBaseFigure() {
  const xs = [20, 275, 530]
  const sources = [
    ['1. 環境変数 SECRET_KEY_BASE', 'あれば最初に使う'],
    ['2. credentials の secret_key_base', 'config/credentials.yml.enc', '鍵は master.key か RAILS_MASTER_KEY'],
    ['3. tmp/local_secret.txt', '開発・テスト環境で1と2が無いとき'],
  ]
  const uses = [['署名・暗号化した Cookie', '"authenticated encrypted cookie" など'], ['署名付きの ID', 'Active Storage の URL']]
  return (
    <Svg
      id="ch21-secret-key-base"
      w={780}
      h={346}
      label="Rails は secret_key_base を、環境変数 SECRET_KEY_BASE、credentials の secret_key_base の順に探し、開発・テスト環境でどちらも無いときだけ tmp/local_secret.txt に作った値を使う。Rails はそれを使い、Cookie や Active Storage の署名付き ID の鍵を生成する。古い鍵を検証用に残さず secret_key_base を変えると、発行済みの Cookie や署名付き ID は使えなくなる"
    >
      {sources.map((lines, i) => (
        <Box key={lines[0]} x={xs[i]} y={20} w={230} h={62} lines={lines} fs={11.5} fill="box4" subTone="muted" />
      ))}
      <Arrow x1={135} y1={82} x2={340} y2={110} />
      <Arrow x1={390} y1={82} x2={390} y2={110} />
      <Arrow x1={645} y1={82} x2={440} y2={110} />
      <Box x={290} y={112} w={200} h={44} lines={['secret_key_base', '1つの秘密の値']} fs={12} bold fill="box5" subTone="muted" />
      <Arrow x1={390} y1={156} x2={390} y2={180} />
      <Box x={240} y={182} w={300} h={44} lines={['Rails.application.key_generator', 'PBKDF2 で用途ごとに鍵を作る']} fs={11.5} fill="box" subTone="muted" />
      <Arrow x1={330} y1={226} x2={270} y2={256} />
      <Arrow x1={450} y1={226} x2={510} y2={256} />
      {uses.map((lines, i) => (
        <Box key={lines[0]} x={155 + i * 240} y={258} w={230} h={46} lines={lines} fs={11.5} fill="box4" subTone="muted" />
      ))}
      <T x={20} y={328} fs={11.5} tone="muted">
        古い鍵を検証用に残さず secret_key_base を変えると、発行済みの Cookie や署名付き ID は使えなくなる
      </T>
    </Svg>
  )
}

const ch21: Chapter = {
  number: 21,
  part: 4,
  title: 'セキュリティ',
  summary:
    'ログインできた利用者が、どの記事を編集してよいかは別に確認します。記事の編集を例に、本人の確認、操作の許可、フォームから受け取った値の扱いを、Rails のどの処理が受け持つかを調べます。',
  goals: [
    'ログイン状態を確認する処理と、対象の記事を更新してよいかを決める処理を区別できる',
    'フォームに付けるトークンの役割と、受け取った値を保存・表示・検索に使うときの扱いを説明できる',
    'セッションを失効させる方法と、ログやリポジトリに秘密の値を残さない方法を説明できる',
  ],
  prerequisites: [6, 10, 12, 16],
  sections: [
    {
      id: 'untrusted-input',
      title: '利用者が送る値は自由に作れる',
      body: (
        <>
          <p>
            Web アプリケーションへの攻撃とは、想定外の要求で他人のデータを読んだり書き換えたり、許されない操作をすることです。多くは、届いた値をそのまま信用して使うところから起きます。
          </p>
          <p>
            ブラウザーのフォームは欄の値だけを送りますが、curl やプログラムなら、フォームに無い欄や任意のヘッダーも送れます。送られた値をそのまま返すデモのアクションに、curl で要求を送りました。
          </p>
          <Code
            lang="text"
            title="curl で送った要求と応答、開発環境のログ（Rails 8.1.4.1）"
            code={`
$ curl -X POST 'http://127.0.0.1:3300/probe/echo/hello' \\
    -d 'article[title]=下書きの記事' -d 'article[status]=published' \\
    -H 'User-Agent: my-script/1.0' -H 'Referer: https://example.com/admin'
{"article":{"title":"下書きの記事","status":"published"},"controller":"probe","action":"echo","title":"hello"}

Started POST "/probe/echo/hello" for 172.29.0.1 at 2026-11-16 07:10:04 +0000
Processing by ProbeController#echo as */*
  Parameters: {"article" => {"title" => "下書きの記事", "status" => "published"}, "title" => "hello"}
`}
          />
          <p>
            フォームに status（公開の状態）の欄が無くても、<code>article[status]=published</code> を送れば届きます。User-Agent（ブラウザーの名前を伝えるヘッダー）や Referer（どのページから来たかを伝えるヘッダー）も送る側が決めます。URL・ヘッダー・Cookie・フォームの値は、どれも自由に作れます（図 33-1）。
          </p>
          <p>
            受け取った値をまとめてモデルに渡すことを一括代入と呼びます。デモの Article には status（draft・published・archived）の列があり、下書き用フォームに title の欄しか無くても、すべて渡すと公開状態の記事が作られます。rails runner で確かめました。
          </p>
          <Code
            lang="ruby"
            title="bin/rails runner で実行したコード"
            code={`
params = ActionController::Parameters.new(article: { title: "下書きの記事", status: "published" })
begin
  Article.new(params[:article])
rescue => e
  puts "そのまま渡す: #{e.class}"
end
a = Article.new(params[:article].permit!)
puts "permit! で全部を許可: status=#{a.status}"
b = Article.new(params.expect(article: [:title]))
puts "title だけを許可:     status=#{b.status}"
`}
          />
          <Code
            lang="text"
            title="出力"
            code={`
そのまま渡す: ActiveModel::ForbiddenAttributesError
permit! で全部を許可: status=published
title だけを許可:     status=draft
`}
          />
          <p>
            Rails は許可していない params をそのままモデルに渡すと ActiveModel::ForbiddenAttributesError にします
            <Ref n={11} />。<code>permit!</code> で全部を許可すると status も入り、公開の状態の記事になりました。<code>expect(article: [:title])</code> で受け取る属性を title
            だけにすると、status は既定値の draft のままでした。受け取る属性をコントローラーで決める仕組みを Strong Parameters と呼びます（<ChapterLink n={10} section="params" />
            ）。
          </p>
          <Figure n="33-1" title="要求の中の値はすべて送る側が決める" caption="デモで curl から送った要求と、そのときのログをもとにした模式図。">
            <RequestPartsFigure />
          </Figure>
        </>
      ),
    },
    {
      id: 'cookie-session',
      title: 'Cookie・セッション・ログイン状態',
      body: (
        <>
          <p>
            HTTP の要求は1回ごとに独立し、サーバーは前後が同じ利用者かを要求の中身だけでは判断できません。そこで Cookie を使います。Cookie は、サーバーが Set-Cookie で渡した名前と値をブラウザーが保存し、同じサイトへの次の要求に Cookie ヘッダーで付けて送り返す仕組みです<Ref n={6} />。
          </p>
          <p>デモには、セッションに <code>user_id = 42</code> を入れるだけのアクションがあります。ログインの代わりにこれを curl で要求しました。</p>
          <Code
            lang="text"
            title="curl -i http://127.0.0.1:3300/probe/login の応答（ヘッダーの一部と Cookie の値の一部を省略）"
            code={`
HTTP/1.1 200 OK
content-type: text/html
set-cookie: _demo_session=wsW1G2t12Srsb20sUHoWjIPduEuDQ5idtOCMpeNFoPBXwqNgUaWiDEE6L67%2F8e6m…--bhtZ7rrWUvZPYsGdQ6LeQA%3D%3D; path=/; httponly; samesite=lax
`}
          />
          <p>
            セッションは、Rails が Cookie を使って要求をまたいで値を覚える仕組みで、コントローラーでは <code>session[:user_id] = 42</code> と書きます。既定では中身全体を暗号化して _demo_session という Cookie に入れます（<ChapterLink n={10} section="cookies-session" />）。この値を Rails の鍵で復号しました。
          </p>
          <Code
            lang="text"
            title="bin/rails runner で Cookie の値を復号した結果"
            code={`
Cookie の値の長さ: 372 バイト
サーバーが復号した中身: {"session_id" => "7edf16ecb96eb9b6d02af63f8358e77b", "user_id" => 42, "flash" => {"discard" => [], "flashes" => {"notice" => "ログインしました"}}}
1文字を書き換えた値: nil
`}
          />
          <p>
            Cookie の値は開発者ツールで見えますが、暗号化されているので中身は読めません。1文字でも書き換えると復号できず、空のセッションとして扱います。user_id を書き換えてなりすますことはできません。この Cookie を付けて別のページを要求すると、curl も Cookie ヘッダーで送り返しました。
          </p>
          <Code
            lang="text"
            title="curl -v -b '_demo_session=…' http://127.0.0.1:3300/articles/1 で送った要求の先頭（値を省略）"
            code={`
> GET /articles/1 HTTP/1.1
> Host: 127.0.0.1:3300
> Cookie: _demo_session=wsW1G2t12Srsb20sUHoWjIPduEuDQ5idtOCMpeNFoPBXwqNgUaWiDEE6L67%2F8e6m…
`}
          />
          <p>
            ログイン後は、サーバーが Cookie の値から利用者を決めます（図 33-2）。Rails 8 の <code>bin/rails generate authentication</code> が作るコードも、ログインのたびに sessions テーブルへ行を作り、その id を署名付き Cookie に入れます<Ref n={10} />。
          </p>
          <Code
            lang="ruby"
            title="bin/rails generate authentication が作る app/controllers/concerns/authentication.rb（抜粋）"
            href={`${GH}/railties/lib/rails/generators/rails/authentication/templates/app/controllers/concerns/authentication.rb.tt`}
            code={`
    def find_session_by_cookie
      Session.find_by(id: cookies.signed[:session_id]) if cookies.signed[:session_id]
    end

    def start_new_session_for(user)
      user.sessions.create!(user_agent: request.user_agent, ip_address: request.remote_ip).tap do |session|
        Current.session = session
        cookies.signed.permanent[:session_id] = { value: session.id, httponly: true, same_site: :lax }
      end
    end
`}
          />
          <p>
            ブラウザーは Cookie をそのサイトへの要求に自動で付けます。ログインしたまま別のサイトを開き、そのページがこのサイトへ POST を送らせた場合も、条件によっては Cookie が付き、サーバーは本人の要求と区別できません。これを CSRF（クロスサイトリクエストフォージェリ）と呼びます。たとえば攻撃者のページに次の HTML があると、開いた利用者のブラウザーが、記事1へのコメントを自動で送信します。
          </p>
          <Code
            lang="html"
            title="攻撃者のサイト（https://evil.example）のページの例"
            code={`
<form action="http://localhost:3300/articles/1/comments" method="post">
  <input type="hidden" name="comment[body]" value="攻撃者が書かせたコメント">
</form>
<script>document.forms[0].submit()</script>
`}
          />
          <p>
            <code>samesite=lax</code> は、別のサイトからの POST に Cookie を付けないようブラウザーに指示する属性で、Rails は load_defaults 6.1 以降、既定で付けます<Ref n={7} /><Ref n={9} />。ただし「サイト」は example.com などのドメイン単位なので、同じドメインの別サブドメイン（blog.example.com と app.example.com など）からは Cookie が付きます<Ref n={8} />。そのため Rails はこの属性だけに頼らず、「CSRF の対策」の節のトークンでも確かめます。<code>httponly</code> は JavaScript から Cookie を読めなくする属性です<Ref n={7} />。
          </p>
          <Figure n="33-2" title="Cookie によるログイン状態と、別のサイトからの要求" caption="デモでの curl の実測（set-cookie、Cookie の復号）と、MDN の Set-Cookie の説明をもとにした模式図。">
            <CookieFlowFigure />
          </Figure>
        </>
      ),
    },
    {
      id: 'authentication',
      title: "ログインを実装するときの認証とセッション",
      body: (
        <>
          <p>
            認証では利用者を確認し、認可では操作を許可できるかを判断します。ログインの失敗やパスワード再設定では、応答から登録の有無を推測されないようにします。実装の基本は <ChapterLink n={102} /> を参照してください。<Ref n={12} />
          </p>
          <h3>パスワードの照合</h3>
          <p>
            <code>has_secure_password</code> を宣言したモデルは、平文の代わりに bcrypt で計算した <code>password_digest</code> を保存します。bcrypt は元に戻せないハッシュをわざと時間をかけて計算し、パスワードごとのランダムなソルトとコストを加えます。同じパスワードでも保存値は利用者ごとに変わるため、よく使われるパスワードのハッシュ表ではまとめて照合できません。
          </p>
          <p>
            <code>user.authenticate(password)</code> で照合でき、成功するとユーザー自身、失敗すると <code>false</code> が返ります。検索を伴うログインでは <code>User.authenticate_by(email_address: ..., password: ...)</code> を使うと、対象が無い場合も照合に近い処理を行い、応答時間の差を小さくできます。<Ref n={13} /><Ref n={14} />
          </p>
          <p>
            ログインとパスワード再設定には、アカウントごとと接続元ごとの両方に頻度制限を設けます。<code>rate_limit</code> や Rack::Attack で制限し、サーバーが複数台なら回数を Redis など全台で共有できるストアに置きます。Nginx などのプロキシ経由では、Rails が受け取る接続元 IP がプロキシのものになっていないか確かめます（取り方は <ChapterLink n={25} section="client-ip" />）。
          </p>
          <p>
            既知・未知のメールアドレスに「受付けました」のような同じ応答を返し、応答時間も揃えると登録の有無を推測されにくくなります。パスワード変更時は古いセッションを失効させ、再設定の URL やトークンをログに出しません。<Ref n={15} /><Ref n={16} /><Ref n={14} />
          </p>
          <h3>Rails 8 の認証ジェネレーター</h3>
          <p>
            <code>bin/rails generate authentication</code> は、モデル・ログイン画面・コントローラー・パスワード再設定メールなどの土台を生成します。Rails 8.1 系では認証成功時に <code>Session</code> の行を作り、<code>session_id</code> の署名付き Cookie を返します。署名付き Cookie は署名で改変を検出できますが、値は暗号化されません。
          </p>
          <p>
            次の要求では <code>Authentication</code> の Concern（コントローラーに取り込むモジュール）が Cookie を読み、<code>Session.find_by</code> で行を探して <code>Current.session</code> と <code>Current.user</code> を設定します。行を消せばサーバー側で失効させられます。生成コードを取り込む方式なので、ユーザー登録、ログイン保持期間、権限の規則は用途に応じて決めます。<Ref n={17} /><Ref n={18} />
          </p>
          <p>
            <code>Current</code> は、処理中のリクエストで利用者やセッションを参照する <code>CurrentAttributes</code> のクラスです。リクエストごとの値の管理は、<ChapterLink n={23} section="thread-safety">Executor とスレッド安全性</ChapterLink>で扱います。
          </p>
          <p>
            再設定では <code>password_reset_token</code> をメールで送り、<code>find_by_password_reset_token!</code> で期限と対象を確認します。既定の再設定トークンは15分で期限が切れ、パスワードを変更すると以前のトークンは使えません。<code>Authentication</code> は原則としてログインを要求し、公開するアクションには <code>allow_unauthenticated_access</code> を明示できます。<Ref n={13} /><Ref n={18} />
          </p>
          <Figure n="33-3" title="Cookie の ID と DB の Session の対応" caption="Rails 8.1 の認証ジェネレーターをもとにした模式図。上段で作った行を、下段の要求で ID を使って読みます。">
            <AuthenticationSessionFigure />
          </Figure>
          <h3>Devise を使う構成</h3>
          <p>
            Devise は複数の認証機能を組み合わせられる gem です。自己登録、メール確認、再設定、長期ログイン、ロックなどが必要なら、チームの運用と必要な機能で選びます。既存アプリではモデルの <code>devise</code> 宣言で有効な機能がわかります。<Ref n={19} />
          </p>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">モジュール</th>
                  <th scope="col">担当すること</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row"><code>database_authenticatable</code>、<code>validatable</code></th>
                  <td>パスワード照合、メール・パスワードの基本検証</td>
                </tr>
                <tr>
                  <th scope="row"><code>registerable</code>、<code>confirmable</code>、<code>recoverable</code></th>
                  <td>登録、確認メールと状態、再設定</td>
                </tr>
                <tr>
                  <th scope="row"><code>rememberable</code>、<code>timeoutable</code></th>
                  <td>ログイン再開用 Cookie、無操作時間の期限</td>
                </tr>
                <tr>
                  <th scope="row"><code>lockable</code>、<code>trackable</code>、<code>omniauthable</code></th>
                  <td>失敗ロック、ログイン記録、外部認証連携</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p>
            <code>authenticate_user!</code> でログインを要求し、<code>current_user</code> と <code>user_signed_in?</code> で状態を参照します。<code>rememberable</code> は長く残る認証用 Cookie を扱うため、共有端末や失効条件も設計に含めます。画面だけ変更する場合は Devise のビューを生成して編集し、ログイン後の遷移先などはフック（<code>after_sign_in_path_for</code> など）で変更できます。処理を上書きする場合は元の処理とテストも確認します。<Ref n={19} />
          </p>
          <p>confirmable では、登録時に確認用トークンをメールで送り、リンクの検証が済んだアカウントに confirmed_at を記録します。再送・期限切れ・確認済みの場合も画面から追います。登録項目を加えるときは、ビューだけでなく Devise のパラメータ許可にも追加し、利用者が選べる項目を限定します。</p>
        </>
      ),
    },
    {
      id: 'object-authorization',
      title: "所有者・ロールとレコードの認可",
      body: (
        <>
          <p>
            「全員が公開記事を読めるが、書き換えられるのは自分の記事だけ」という画面を考えます。ログインで分かるのは操作している人だけです。編集では、その記事が本人のものかも確かめます。対象の ID だけで行を選び、権限確認が抜ける問題を IDOR と呼びます。
          </p>
          <p>
            <code>Current.user.articles.find(params.expect(:id))</code> は、<code>Current.user.articles</code> で本人の記事に絞ってから <code>find</code> で1件を探す2段階です。新規作成では <code>Current.user.articles.build(article_params)</code> でログイン中の利用者が所有者になります。一覧やダウンロードなど別の経路にも、操作に合う規則を適用します。<Ref n={12} /><Ref n={20} />
          </p>
          <p>
            条件が増えたら、Pundit では <code>ArticlePolicy#update?</code> のように利用者と対象の組で判定し、<code>authorize @article</code> で使えます。<code>policy_scope(Article)</code> は一覧に含めてよい行を選びます。読める行にも編集できないものがあるので、更新には操作のポリシーも適用します。CanCanCan は <code>Ability</code> に許可の規則をまとめ、<code>authorize!</code> や <code>accessible_by</code> で参照できます。<Ref n={20} /><Ref n={21} />
          </p>
          <p>
            <code>Admin::BaseController</code> を用意すれば、管理画面の共通の親コントローラーに認証と管理者の条件を置けます。個々の操作には、所属や担当範囲など必要な条件を足します。ロールや所有者 ID のような権限の属性は、一般利用者の一括代入の許可リストから外し、変更操作を専用の認可と記録の対象にします。未認証、権限なし、許可済みの利用者で同じエンドポイントを検証すると、経路ごとの確認漏れを見つけられます。<Ref n={12} /><Ref n={20} />
          </p>
          <AuthorizationFigure />
          <p>利用者やプロセスに必要な権限だけを渡す考え方（最小権限の原則）は、この章で扱います。</p>
        </>
      ),
    },
    {
      id: 'session-protection',
      title: "セッションを守り、失効させる",
      body: (
        <>
          <p>
            ログイン前に知られていた識別子を使う攻撃をセッション固定と呼び、<ChapterLink n={10} section="cookie-session">ログイン時のセッションの切り替え</ChapterLink> はこのために行います。<code>HttpOnly</code> の Cookie も条件が合えば自動で付きます。Cookie 認証の API でも、要求元と CSRF を検証します。GET は取得に使い、状態を変える操作は別のメソッドで受け付けます。<Ref n={12} /><Ref n={27} />
          </p>
          <p>
            CookieStore のデータはクライアント側にあるため、その利用者のセッションだけを即座に止めるには別の仕組みが必要です。DB のセッションなら行の削除で失効できます。どの方式でも期限を設け、パスワード変更や不審なログイン時には関連セッションを確認し、重要な変更は再認証を要求します。失効の動作はテストします。<Ref n={12} /><Ref n={27} />
          </p>
          <p>次の図は、2方式でセッションの保存先と、サーバーが消せるものを比べます。</p>
          <Figure title="CookieStore と DB のセッションで、サーバーが失効させられるもの" caption="図 33-2 と図 33-3 をもとにした模式図。破線の箱は CookieStore には無いものを示します。secret_key_base を変えたときの動作は「secret_key_base と credentials」の節で扱います。">
            <SessionRevokeFigure />
          </Figure>
        </>
      ),
    },
    {
      id: 'mfa-and-federation',
      title: "多要素認証と外部サービスでのログイン",
      body: (
        <>
          <p>
            パスワードに加えて別の要素も確かめる認証を MFA（多要素認証）と呼びます。要素には、時刻から作る一時コードの TOTP（Time-based One-Time Password）やパスキーなどがあります。TOTP では登録時にサーバーと認証アプリが同じ秘密の値を共有し、両方がその値と現在時刻から、多くは30秒ごとに変わる6桁のコードを計算します。入力がサーバーの計算と一致すればログインを認めます。
          </p>
          <p>
            サーバー側では許容する時刻のずれを狭くし、使用済みコードの再利用と試行回数を制限します。QR コードの秘密の値と、端末をなくしたときの復旧用コードを保護し、本人確認の手順も決めます。SMS のコードは、電話番号の移管などの手続きを悪用されると他人の端末に届くことがあります。
          </p>
          <p>
            パスキーは端末に保存した鍵で本人を確認する方式で、WebAuthn という仕様で動きます。鍵は登録したサイトに結び付くため、偽のサイトに入力させるフィッシングに強くなります。<Ref n={32} /><Ref n={33} />
          </p>
          <p>
            カレンダーアプリに「自分の予定を読む」権限を渡す場面を考えます。このように外部アプリへ API の利用権限を渡す仕組みが OAuth 2.0 で、権限は API を呼ぶときに見せるアクセストークンで渡します。
          </p>
          <p>
            「ほかのサービスのアカウントでログインする」場面では、OAuth 2.0 に本人確認を加えた OpenID Connect（OIDC）を使います。ログインを担当する外部の認証サービスは、本人確認の結果を、誰がいつ認証されたかを署名して表した ID トークンとして返します。
          </p>
          <p>
            OIDC で多く使う認可コード方式では、ブラウザーが認証サービスから短命のコード（認可コード）をアプリに届け、アプリのサーバーがトークンに交換します。戻り先は事前に登録した URI です。この往復では、アプリが作る次の3つのランダムな値で割り込みを防ぎます。<Ref n={34} /><Ref n={35} /><Ref n={39} />
          </p>
          <ul>
            <li><code>state</code>：ログインの開始と、認証サービスから戻ってきた応答を結び付ける値です。</li>
            <li><code>nonce</code>：開始したログインと、受け取った ID トークンを結び付ける値です。</li>
            <li>PKCE（Proof Key for Code Exchange）の検証値 <code>code_verifier</code>：コードを交換するときに、ログインを始めたアプリであることを示す値です。</li>
          </ul>
          <p>
            次の図は、認可コード方式の要求と応答を7つの段階に分けています。段階を進めると、その段の矢印と処理が強調され、行うことと state・nonce・PKCE が防ぐ攻撃が表示されます。② で付けた値のうち、state は ⑤ でアプリが、PKCE は ⑥ で認証サービスが、nonce は ⑦ でアプリが確かめます。
          </p>
          <Figure title="認可コード方式でログインするときの往復（段階送り）" caption="OpenID Connect Core 1.0、RFC 7636、RFC 9700 をもとにした概念モデルです。灰色の箱はその時点の処理で、③ と ④ はブラウザーの移動のためアプリを通りません。RFC 9700 は PKCE や nonce も CSRF の対策になると説明しています。実際の値の作り方や確かめる順番は認証サービスと gem（OmniAuth など）で異なり、エラーの流れは省略しています。">
            <OidcCodeFlowStepper />
          </Figure>
          <p>
            Rails で OmniAuth を使う場合も、アクセストークンは API の利用に使い、本人の識別には検証済みの ID トークンなどプロバイダー指定の手順を使います。外部アカウントは発行元とサービス内の利用者 ID の組でひも付け、メールアドレスの一致だけで既存アカウントへ結合しません。登録や結合の開始は CSRF から保護し、接続解除時には保持しているトークンも扱います。<Ref n={36} /><Ref n={34} />
          </p>
          <h3>JWT を認証に使うとき</h3>
          <p>
            JWT（JSON Web Token）は、JSON の値に署名を付けて1つの文字列にしたものです。ヘッダー、ペイロード（本体のデータ）、署名からなり、ペイロードは誰でも読めます。署名で改変されていないことを調べ、許可する署名方式と鍵は受け手側で指定します。用途ごとに発行者 <code>iss</code>、受信者 <code>aud</code>、期限 <code>exp</code> などを検証します。ブラウザーでの保存先は、JavaScript から読めることや Cookie が自動送信されることを考えて決めます。<Ref n={37} />
          </p>
          <p>
            JWT が有効期限まで単独で使える構成では、個別失効に失効リストなどの状態が必要です。短命のアクセストークンと更新用トークンを使う場合は、更新時のローテーションと失効を設計します。1つの Rails アプリのブラウザーログインなら、サーバー側セッションで足りることもあります。<Ref n={37} /><Ref n={27} />
          </p>
          <p>
            既存の Rails アカウントに外部ログインを追加するときは、そのアカウントの本人が連携を承認する手順を設けます。多要素認証の復旧コードを発行する場合は、使ったコードを記録して1回限りにします。
          </p>
        </>
      ),
    },
    {
      id: 'injection',
      title: '入力が HTML や SQL として解釈される',
      body: (
        <>
          <p>
            アプリケーションは、利用者の入力を HTML の一部として画面に出したり、SQL の一部としてデータベースに送ったりします。入力中の記号がタグや命令として解釈されると、入力した人がページや SQL の動作を変えられます。
          </p>
          <p>
            まず HTML の例です。コメント本文に <code>{'<script>alert("XSS")</script>'}</code> と書かれた場合を、ERB の2通りで描画しました。
          </p>
          <Code
            lang="text"
            title="ApplicationController.render(inline: …) で描画した結果（bin/rails runner）"
            code={`
<%= body %>      → &lt;script&gt;alert(&quot;XSS&quot;)&lt;/script&gt;
<%= raw body %>  → <script>alert("XSS")</script>
`}
          />
          <p>
            <code>{'<%= %>'}</code> は、<code>{'<'}</code>・<code>{'>'}</code>・<code>"</code> を <code>&amp;lt;</code> などの文字参照（記号をそのまま文字として表示させる
            HTML の書き方）に変えて出力しました。これをエスケープと呼び、ブラウザーは入力を文字として表示します（<ChapterLink n={16} section="escape" />
            ）。<code>raw</code> を付けるとエスケープされず、ブラウザーが script タグとして JavaScript を実行します。コメントを読んだほかの利用者のブラウザーで攻撃者の JavaScript が動き、そのページの内容を読んだり、利用者のブラウザーから要求を送ったりできます。この攻撃を XSS（クロスサイトスクリプティング）と呼びます<Ref n={1} />。
          </p>
          <p>次は SQL の例です。記事 id でコメントを絞り込む SQL を、入力を埋め込んで作りました。</p>
          <Code
            lang="ruby"
            title="bin/rails runner で実行したコード"
            code={`
[ "1", "1 OR 1=1" ].each do |input|
  rel = Comment.where("article_id = #{input}")
  puts "入力 #{input.inspect}"
  puts "  SQL: #{rel.to_sql}"
  puts "  件数: #{rel.count}"
end
puts "コメントの総数: #{Comment.count}"
rel = Comment.where(article_id: "1 OR 1=1")
puts "値として渡す: #{rel.to_sql} 件数: #{rel.count}"
`}
          />
          <Code
            lang="text"
            title="出力"
            code={`
入力 "1"
  SQL: SELECT \`comments\`.* FROM \`comments\` WHERE (article_id = 1)
  件数: 8
入力 "1 OR 1=1"
  SQL: SELECT \`comments\`.* FROM \`comments\` WHERE (article_id = 1 OR 1=1)
  件数: 2975
コメントの総数: 2975
値として渡す: SELECT \`comments\`.* FROM \`comments\` WHERE \`comments\`.\`article_id\` = 1 件数: 8
`}
          />
          <p>
            入力が "1" なら記事1のコメント8件、"1 OR 1=1" なら条件が <code>article_id = 1 OR 1=1</code> になって常に真なので、すべての行が当てはまって、全部（2975件）が返りました。同じ条件で <code>delete_all</code> を呼べば、すべてのコメントが消えます。入力が SQL の命令として解釈されたためで、この攻撃を SQL インジェクションと呼びます<Ref n={1} />。<code>where(article_id: 入力)</code> のように値として渡すと Rails は値を article_id として扱い、整数の列なので 1 に変換され、条件の形は変わりませんでした（図 33-4）。
          </p>
          <p>
            一括代入、CSRF、XSS、SQL インジェクションのどれも、届いた値や要求を確かめずに使うことで起きます。Rails はそれぞれに対策を用意し、多くは既定で有効です。
          </p>
          <Figure n="33-4" title="入力が SQL や HTML として解釈される" caption="デモ（Rails 8.1.4.1、MySQL 8.4）での bin/rails runner の実測をもとにした模式図。">
            <InjectionFigure />
          </Figure>
        </>
      ),
    },
    {
      id: 'overview',
      title: 'セキュリティ対策の適用箇所',
      body: (
        <>
          <p>
            Rails の主な対策は要求処理の各段に分かれ、多くは既定で有効ですが、設定が必要なものや、書き方によって働かなくなるものもあります（図 33-5）。全体はセキュリティのガイド<Ref n={1} />にまとまっています。
          </p>
          <Figure n="33-5" title="セキュリティ対策の適用箇所" caption="Rails 8.1.4.1 の default_middleware_stack.rb・request_forgery_protection.rb などと Securing Rails Applications（ガイド）をもとにまとめた図。">
            <WhereFigure />
          </Figure>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>攻撃</th>
                  <th>Rails の対策</th>
                  <th>外れる書き方の例</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>CSRF</td>
                  <td>トークンと Origin の検証</td>
                  <td>GET で状態を変える、skip_forgery_protection</td>
                </tr>
                <tr>
                  <td>XSS</td>
                  <td>ビューの自動エスケープ</td>
                  <td>raw・html_safe、link_to の href に利用者の値</td>
                </tr>
                <tr>
                  <td>SQL インジェクション</td>
                  <td>プレースホルダーと Hash の条件</td>
                  <td>where や order への文字列の埋め込み、Arel.sql</td>
                </tr>
                <tr>
                  <td>一括代入</td>
                  <td>Strong Parameters</td>
                  <td>permit! や、admin のような列の permit</td>
                </tr>
                <tr>
                  <td>Host ヘッダーの偽装</td>
                  <td>HostAuthorization</td>
                  <td>本番環境で config.hosts を設定しない</td>
                </tr>
              </tbody>
            </table>
          </div>
        </>
      ),
    },
    {
      id: 'csrf',
      title: 'CSRF の対策',
      body: (
        <>
          <p>
            CSRF（<Term en="Cross-Site Request Forgery">クロスサイトリクエストフォージェリ</Term>）は、利用者がログインしたまま別のサイトを開いたとき、そのページから利用者のブラウザーに POST などを送らせる攻撃です。Cookie が自動で付くため、セッションだけでは本人の操作か区別できません。Rails はページに埋め込んだトークンを POST などで送り返させて確かめます。デモではコメントのフォームを2回表示し、POST を4通り送りました。
          </p>
          <Code
            lang="text"
            code={`
  meta(1回目)=VaBI7h8i7LnCviLIz-ivgAun…  form=xFLohoeW5vb0BxihuffndPyn…  meta(2回目)=POCIG47HuFj6TFde345ykewz…
  デコード後の長さ=64 バイト（パッド32 + 暗号化したトークン32）
  トークンなし         => 422
  フォームのトークン   => 302 http://localhost/articles/1
  X-CSRF-Token（2回目のmeta） => 302
  正しいトークン + Origin: https://evil.example => 422
  forgery_protection_origin_check=true per_form_csrf_tokens=true
    log: HTTP Origin header (https://evil.example) didn't match request.base_url (http://localhost)
`}
          />
          <p>
            トークンは表示のたびに値が変わりますが、どれも受け付けられました。セッションの1つのトークンを、毎回違うランダムなパッドで隠して出力しているからです。デモは <code>per_form_csrf_tokens=true</code> なので、フォームのトークンは送信先のアクションとメソッドごとに作られ、メタタグのトークンはどの送信先にも使えます。
          </p>
          <Code
            lang="ruby"
            title="actionpack/lib/action_controller/metal/request_forgery_protection.rb（470〜473行目、546〜551行目、635〜643行目）"
            href={`${GH}/actionpack/lib/action_controller/metal/request_forgery_protection.rb#L470-L473`}
            code={`
      def verified_request? # :doc:
        request.get? || request.head? || !protect_against_forgery? ||
          (valid_request_origin? && any_authenticity_token_valid?)
      end

      def mask_token(raw_token) # :doc:
        one_time_pad = SecureRandom.random_bytes(AUTHENTICITY_TOKEN_LENGTH)
        encrypted_csrf_token = xor_byte_strings(one_time_pad, raw_token)
        masked_token = one_time_pad + encrypted_csrf_token
        encode_csrf_token(masked_token)
      end

      def valid_request_origin? # :doc:
        if forgery_protection_origin_check
          # We accept blank origin headers because some user agents don't send it.
          raise InvalidAuthenticityToken, NULL_ORIGIN_MESSAGE if request.origin == "null"
          request.origin.nil? || request.origin == request.base_url
        else
          true
        end
      end
`}
          />
          <p>
            毎回値を変えるのは、HTTPS の圧縮から秘密の値を推測する攻撃（BREACH）への対策です（ソースのコメント）。GET と HEAD は検証されないため、GET で状態を変えると対策が効きません。
            <code>forgery_protection_origin_check</code> は <code>load_defaults 5.0</code> 以降で true になり、Origin ヘッダーがあれば要求の URL のオリジンとも一致するか確かめます<Ref n={2} />。同じオリジンへ JavaScript で状態を変更する要求を送る場合は、メタタグのトークンを X-CSRF-Token ヘッダーに入れます。
          </p>
          <p>
            検証に失敗すると、<code>load_defaults 5.2</code> 以降の既定（<code>default_protect_from_forgery</code> により ActionController::Base に <code>protect_from_forgery with: :exception</code> が付く）で InvalidAuthenticityToken になり、ShowExceptions が 422 にします（<ChapterLink n={10} section="exceptions" />）。ALB（AWS のロードバランサー）などで HTTPS を終端し、Rails が要求を http と判断すると、ブラウザーの Origin（https://…）と <code>request.base_url</code>（http://…）が一致せず、正しいトークンでも 422 になります。切り分けは<ChapterLink n={25} />で扱います。
          </p>
          <Figure n="33-6" title="CSRF トークンの発行と検証" caption="Rails 8.1.4.1 の request_forgery_protection.rb を読み、デモでの実測で確かめてまとめた模式図。">
            <CsrfFigure />
          </Figure>
          <Callout kind="note" title="開発中のバージョンでの Sec-Fetch-Site の検査">
            <p>
              開発中のブランチ（未リリース）の request_forgery_protection.rb には、ブラウザーが送る <code>Sec-Fetch-Site</code> ヘッダー（same-origin・same-site・cross-site など）で要求の出どころを確かめ、トークンを使わない検証方法が追加されています<Ref n={3} />。8.1.4.1 には無く、今後のバージョンで変わる可能性があります。
            </p>
          </Callout>
        </>
      ),
    },
    {
      id: 'xss',
      title: 'XSS の対策',
      body: (
        <>
          <p>
            <ChapterLink n={16} section="escape" />
            で見たとおり、<code>{'<%= %>'}</code> は html_safe? でない値をエスケープします。ただしこれは「HTML の本文に文字列を入れる」場面の対策で、それ以外には足りません。デモで確かめました。
          </p>
          <Code
            lang="text"
            code={`
  link_to("x", "javascript:alert(1)") => <a href="javascript:alert(1)">x</a>
  { s: "</script><script>" }.to_json => {"s":"\\u003c/script\\u003e\\u003cscript\\u003e"}
  CSP ヘッダー: nil
`}
          />
          <p>
            <code>link_to</code> は href の <code>"</code> などはエスケープしますが、<code>javascript:</code> で始まる URL はそのまま出力しました。利用者の URL をリンクにする場合は、<code>http</code> か <code>https</code> で始まることを確かめます。<code>to_json</code> は <code>{'<'}</code> と <code>{'>'}</code> を <code>\u003c</code> などに変えるので、<code>{'<script>'}</code> に JSON を埋め込んでもタグは閉じられません（ActiveSupport の <code>escape_html_entities_in_json</code>、既定で true）。
          </p>
          <p>
            CSP は、エスケープ漏れがあっても被害を抑えられます。新規アプリの <code>config/initializers/content_security_policy.rb</code> は全体がコメントで、デモでもヘッダーは出力されませんでした。設定するときは、importmap のインラインスクリプトのために nonce を使います<Ref n={1} />。
          </p>
        </>
      ),
    },
    {
      id: 'sqli',
      title: 'SQL インジェクションの対策',
      body: (
        <>
          <p>
            <ChapterLink n={12} section="arel" />
            で見たとおり、mysql2 のアダプターは値をクォートして SQL に入れます。値として渡せばクォートされますが、文字列に埋め込むとされません。
          </p>
          <Code
            lang="text"
            code={`
x = "' OR '1'='1"
  文字列に埋め込む : SELECT \`articles\`.* FROM \`articles\` WHERE (title = '' OR '1'='1')
  プレースホルダー : SELECT \`articles\`.* FROM \`articles\` WHERE (title = '\\' OR \\'1\\'=\\'1')
  Hash の条件      : SELECT \`articles\`.* FROM \`articles\` WHERE \`articles\`.\`title\` = '\\' OR \\'1\\'=\\'1'
  件数: 埋め込み=10004 プレースホルダー=0
  order に生の文字列 => ActiveRecord::UnknownAttributeReference: Dangerous query method (method whose arguments are used as raw SQL) called with non-attribute argument(s): "title; DROP TABLE articles".
  order(params の値を列名として) => ActiveRecord::UnknownAttributeReference
  sanitize_sql_like => 100\\%\\_off
`}
          />
          <p>
            埋め込むと条件が常に真になり、全件（10004件）が返りました。<code>order</code> や <code>pluck</code> は、列名として解釈できない文字列で例外を投げます。並び順を利用者に選ばせる場合は、許可する列名の一覧と照らし合わせます。<code>Arel.sql</code> で包むと検査を外せますが、利用者の値は入れません。LIKE では <code>sanitize_sql_like</code> で <code>%</code> と <code>_</code> をエスケープします<Ref n={1} />。
          </p>
          <p>
            一括代入は、<ChapterLink n={10} section="params" /> の Strong Parameters が対策です。<code>params.expect(comment: [:body])</code> のように受け取る属性を列挙し、管理者かどうかを表す列を利用者が変えられないようにします。
          </p>
        </>
      ),
    },
    {
      id: 'input-boundaries',
      title: "外部コマンド・ファイル・外向き通信を守る",
      body: (
        <>
          <p>
            利用者の値は、表示や DB の条件以外にも渡ります。どの処理が解釈するかを決め、境界で入力と出力を制限します。<Ref n={12} />
          </p>
          <ul>
            <li><strong>SQL の列や並び順</strong>を利用者が選ぶ場合は、受け取るキーと、アプリが用意した列・順序の対応表から選びます。値用のプレースホルダーは列名や並び順には使えないことがあります。<code>select</code>、<code>order</code>、<code>group</code>、<code>pluck</code> に断片を渡す箇所を見ます。<Ref n={22} /><Ref n={12} /></li>
            <li><strong>OS コマンド</strong>が必要なら、プログラムを固定し、<code>Open3.capture3(command, arg1, arg2)</code> などで引数を区別します。コマンドがオプションやファイル名をどう扱うかも検査し、<code>--</code> で終端を指定できるものではそれを使います（対応は各コマンドの仕様を確認）。ファイルを読む処理には <code>File.open</code> など用途が限定された API を選べます。<Ref n={23} /></li>
            <li><strong>ファイルの取得や描画</strong>では、URL にパスを持たせずレコードの ID を受け取り、認可済みのレコードから保管場所を解決します。入力からパスを組み立てるなら、正規化とシンボリックリンクの解決後に、許可ディレクトリの子であることを確かめます。接頭辞だけが同じ別ディレクトリに注意し、書き換え可能なディレクトリは参照しません。テンプレート名も既知の値から選びます。<Ref n={12} /><Ref n={24} /></li>
            <li><strong>外部 URL の取得</strong>に利用者の入力を使える場合、SSRF（サーバー自身から意図しない接続先へ要求させる問題）を防ぎます。対象が決まっていれば HTTPS の許可リストを使い、URL の構文、名前解決された接続先、リダイレクト先に同じ制約を適用します。内部ネットワークへ到達できない出口制御、タイムアウト、応答サイズの上限も合わせます。<Ref n={25} /></li>
          </ul>
          <p>
            リダイレクトの戻り先はルートヘルパーで決めるか、同一ホストを確かめる <code>url_from(params[:return_to])</code> と既定の移動先を組み合わせます。外部サイトへの移動を許す場合は対象を設定で管理します。アップロードはサイズ・許可形式・実データを検査し、公開するか認可付きで配信するかをアプリで決めます（<ChapterLink n={19} section="attachment-lifecycle">添付と配信権限</ChapterLink>）。<Ref n={26} /><Ref n={24} />
          </p>
        </>
      ),
    },
    {
      id: 'secrets',
      title: 'secret_key_base と credentials',
      body: (
        <>
          <p>
            <ChapterLink n={10} section="cookies-session" />
            の Cookie の鍵は、<code>secret_key_base</code> から <code>Rails.application.key_generator</code>（PBKDF2）で用途ごとに作られます。署名付き ID（ActiveStorage の URL、<ChapterLink n={19} section="serving" />）の検証鍵も同じ値から作られます。
          </p>
          <Code
            lang="text"
            code={`
  credentials のキー: [:secret_key_base]
  key_generator.generate_key("authenticated encrypted cookie", 32) => 7f09ac6111ab53e5…
`}
          />
          <p>
            Rails 8.1.4.1 は secret_key_base を、環境変数 <code>SECRET_KEY_BASE</code>、credentials の <code>secret_key_base</code> の順に探し、開発・テスト環境でどちらも無いときだけ tmp/local_secret.txt の値を使います（railties の configuration.rb）。<code>rails new</code> の credentials には secret_key_base が入るため、master.key がある開発環境ではその値が使われます。credentials は config/credentials.yml.enc に暗号化して保存し、復号の鍵は config/master.key か環境変数 <code>RAILS_MASTER_KEY</code> で渡します<Ref n={1} />。master.key はリポジトリーに入れません。
          </p>
          <p>
            secret_key_base を変えるとすべての鍵が変わり、既存のセッション Cookie は読めなくなって全員がログアウトし、配布済みの署名付き URL やストリーム名も無効になります。
          </p>
          <p>
            次の図は、secret_key_base の出どころ（開発・テストは左、本番は中央か右）と、そこから作られる鍵の使い道を並べています。
          </p>
          <Figure title="secret_key_base の出どころと、そこから作られる鍵" caption="デモ（開発環境）での bin/rails runner の実測と、Securing Rails Applications（ガイド）をもとにした模式図。下の段の鍵は用途ごとの文字列を変えて別々に作られます。">
            <SecretKeyBaseFigure />
          </Figure>
          <h3>秘密の値の保管と漏えいの検査</h3>
          <p>
            API キーやパスワードなどの機密設定は、暗号化された credentials か、配備先の秘密情報管理機能から渡します。利用者ごとの外部サービスのトークン（更新用トークンなど）は設定ではなく利用者のデータとして DB に保存し、必要なら Active Record Encryption の <code>encrypts :refresh_token</code> などで暗号化します。ログでは <code>filter_parameters</code> で値を [FILTERED] に置き換えます。漏えいしたときは値を失効させて再発行し、利用状況を調査します。履歴や出力から値を取り除くことと、値そのものを使えなくすることの両方が必要です。<Ref n={12} /><Ref n={28} />
          </p>
          <p>
            漏えいの検査には、変更履歴から秘密の値を探す <code>gitleaks</code> などを、リポジトリ全体と CI の差分の両方に使えます。<ChapterLink n={21} section="tools" /> の Brakeman と bundler-audit に加え、依存 gem の更新を通知してプルリクエストを作る Dependabot などで見直しを続けます。脆弱性が見つかったら、該当バージョンと、アプリがその機能を使う経路を確かめます。OWASP（Web アプリのセキュリティ情報を公開する団体）の ASVS は、安全性を確かめる項目の一覧で、認証やセッションの項目をコードレビューに使えます。<Ref n={29} /><Ref n={30} /><Ref n={31} />
          </p>
        </>
      ),
    },
    {
      id: 'host-ssl-csp',
      title: 'Host Authorization と force_ssl',
      body: (
        <>
          <p>HostAuthorization と SSL は、設定があるときだけミドルウェアのスタックに入ります。</p>
          <Code
            lang="ruby"
            title="railties/lib/rails/application/default_middleware_stack.rb（16〜27行目から抜粋）"
            href={`${GH}/railties/lib/rails/application/default_middleware_stack.rb#L16-L27`}
            code={`
          unless Array(config.hosts).empty?
            middleware.use ::ActionDispatch::HostAuthorization, config.hosts, **config.host_authorization
          end

          if config.assume_ssl
            middleware.use ::ActionDispatch::AssumeSSL
          end

          if config.force_ssl
            middleware.use ::ActionDispatch::SSL, **config.ssl_options,
`}
          />
          <p>
            開発環境の <code>config.hosts</code> は localhost などを許可する一覧で、それ以外の Host は 403 になりました。本番の既定値は空の配列で HostAuthorization は入りません。Host ヘッダーは <code>redirect_to</code> や <code>*_url</code> の URL 生成に使われるため、本番でも <code>config.hosts</code> を設定します。
          </p>
          <Code
            lang="text"
            code={`
  Host: evil.example => 403 Blocked hosts: evil.example

（ActionDispatch::SSL を直接呼ぶ）
  http  => 301 location=https://example.com/articles?x=1
  https => 200 strict-transport-security=max-age=31556952; includeSubDomains   ← hsts: { expires: 1.year } を渡したので1年 set-cookie=["_s=1; path=/; httponly; secure"]
  http + X-Forwarded-Proto: https => 200
`}
          />
          <p>
            <code>config.force_ssl = true</code> で入る ActionDispatch::SSL は、http を https へ 301 で転送し、https の応答に HSTS を付け、Cookie に secure 属性を付けます。HSTS の max-age の既定値は2年（63072000 秒、ssl.rb の <code>HSTS_EXPIRES_IN</code>）で、上の実測では1年を指定しました。X-Forwarded-Proto が https なら https の要求として扱います。ロードバランサーで HTTPS を終端する構成では、このヘッダーを誤るとリダイレクトが繰り返されます（<ChapterLink n={25} />）。新規アプリの本番設定には、<code>config.assume_ssl = true</code>（すべての要求を https とみなす）と <code>force_ssl</code> の両方が入っています。
          </p>
        </>
      ),
    },
    {
      id: 'tools',
      title: '検査ツール',
      body: (
        <>
          <p>
            Brakeman はソースを解析してセキュリティ上の問題を探すツールです<Ref n={5} />。デモでは警告はありませんでした。検査用に危険な書き方のコントローラーとビューを一時的に追加して実行しました（確認後に削除）。
          </p>
          <Code
            lang="ruby"
            title="一時的に追加したコード"
            code={`
class VulnController < ApplicationController
  def search
    @articles = Article.where("title = '#{params[:q]}'")
  end

  def go
    redirect_to params[:url], allow_other_host: true
  end
end
# app/views/vuln/search.html.erb
# <%= link_to "戻る", params[:back] %>
# <%= raw params[:q] %>
`}
          />
          <Code
            lang="text"
            code={`
Security Warnings: 4
Cross-Site Scripting: 2
Redirect: 1
SQL Injection: 1

Confidence: High   Check: LinkToHref          Message: Unsafe parameter value in \`link_to\` href
Confidence: High   Check: CrossSiteScripting  Message: Unescaped parameter value
Confidence: High   Check: SQL                 Message: Possible SQL injection
Confidence: Weak   Check: Redirect            Message: Possible unprotected redirect
`}
          />
          <p>
            Brakeman は追加した4か所をすべて検出しました。bundler-audit は Gemfile.lock のバージョンを既知の脆弱性と照らし合わせます。
          </p>
          <Callout kind="v72">
            <p>
              Rails 7.2 の rails new も Gemfile に brakeman を入れますが、bundler-audit と、まとめて実行する config/ci.rb は 8.1 で追加されました<Ref n={4} />。この章の CSRF・エスケープ・SQL・Host Authorization・SSL の仕組みは 7.2.4 でも同じです。
            </p>
          </Callout>
        </>
      ),
    },
    {
      id: 'redirects',
      title: 'リダイレクト先を制限する',
      body: (
        <>
          <p>入力された URL へ無条件にリダイレクトすると、利用者は自サイトのつもりで別のサイトへ移動することがあります。これがオープンリダイレクトです。遷移先が数種類なら、受け取った名前に対応するルートを選び、未登録の名前では既定のページに戻します。<Ref n={26} /></p>
          <Code lang="ruby" title="ログイン後の遷移先を登録済みのルートから選ぶ例" code={`
def redirect_after_sign_in
  destination = case params[:destination]
  when "profile" then profile_path
  when "articles" then articles_path
  else root_path
  end

  redirect_to destination, status: :see_other
end
`} />
          <p>やむを得ず URL を受け取る場合、<code>url_from</code> は内部向けと判定できた URL だけを返し、それ以外は nil を返します。TLS を使うことや、遷移先での操作の許可は別に確認します。<Ref n={26} /></p>
          <p><code>redirect_to</code> にも外部ホストへの移動を止める仕組みがあります。actionpack 8.1.4.1 の <code>action_on_open_redirect</code> の既定は <code>:log</code>（警告をログに出して移動）ですが、<code>config.load_defaults "7.0"</code> 以降のアプリでは <code>:raise</code>（例外）です。<code>rails new</code> の 8.1 アプリは <code>load_defaults "8.1"</code> なので、外部 URL をそのまま渡すと <code>ActionController::Redirecting::OpenRedirectError</code> が発生します。1ファイルの Rails アプリで、load_defaults を変えて同じ要求を送りました。<Ref n={38} /></p>
          <Code lang="text" title="外部の URL へのリダイレクト（Rails 8.1.4.1、Ruby 4.0.9。例外の場面のバックトレースは省略）" code={`
load_defaults 8.1: action_on_open_redirect=:raise
/go         to=https://evil.example/login => 500（OpenRedirectError: Unsafe redirect to "https://evil.example/login",
                                                  pass allow_other_host: true to redirect anyway.）
/go         to=/articles                  => 302 http://example.org/articles
/go_allowed to=https://evil.example/login => 302 https://evil.example/login
/go_from    to=https://evil.example/login => 302 http://example.org/
/go_from    to=http://example.org/articles => 302 http://example.org/articles

load_defaults 6.1: action_on_open_redirect=:log
/go         to=https://evil.example/login => 302 https://evil.example/login
            （ログ: Open redirect to "https://evil.example/login" detected）
`} />
          <p>各経路は、<code>/go</code> が <code>redirect_to(params[:to])</code>、<code>/go_allowed</code> が <code>allow_other_host: true</code> 付き、<code>/go_from</code> が <code>redirect_to(url_from(params[:to]) || "/")</code> です。load_defaults 8.1 で 500 になったのは外部 URL を渡した <code>/go</code> だけで、同じホストのパスは 302 のままです。<code>url_from</code> は外部 URL に nil を返すので既定ページへ移動し、<code>allow_other_host: true</code> なら設定にかかわらず外部へ移動します。load_defaults が古いアプリでは警告ログだけで外部へ移動するため、設定値を確かめます。</p>
          <p>この例外は最後の防御で、本来の対策ではありません。遷移先はルート名か <code>url_from</code> で決め、外部への移動はアプリが URL を決める呼び出しにだけ <code>allow_other_host: true</code> を付けます。</p>
        </>
      ),
    },
    {
      id: 'summary',
      title: 'まとめ',
      body: (
        <ul>
          <li>URL・ヘッダー・Cookie・フォームの値は送る側が自由に作れます。一括代入で意図しない列まで変わらないよう、Strong Parameters で受け取る属性を決めます。</li>
          <li>CookieStore はセッションを暗号化して Cookie に入れます。Rails 8 の認証ジェネレーターは DB のセッションを Cookie の ID で参照し、サーバー側で失効できます。</li>
          <li>認証で利用者を確認し、認可では対象のレコードを読めるか・変更できるかを確かめます。</li>
          <li>別のサイトから送らせた要求にも Cookie が付く場合があり、これを利用するのが CSRF です。</li>
          <li>入力の記号がタグや命令として解釈されると XSS や SQL インジェクションになります。&lt;%= %&gt; のエスケープと、SQL への値渡しで防ぎます。</li>
          <li>CSRF トークンはセッションの値を毎回違うパッドで隠して出力し、POST などで送り返された値と Origin ヘッダーを検証します。GET は検証されません。</li>
          <li>自動エスケープは HTML 本文の対策です。link_to の href の javascript: は防がないので URL は自分で確かめます。CSP は既定では未設定です。</li>
          <li>SQL には値をプレースホルダーか Hash で渡します。order などは列名でない文字列を拒否します。</li>
          <li>Cookie・署名付き ID・ストリーム名の鍵は secret_key_base から作られ、変えるとすべて無効になります。</li>
          <li>HostAuthorization と SSL は設定したときだけ入ります。本番でも config.hosts を設定します。</li>
          <li>Brakeman はソースから危険な書き方を検出し、bundler-audit は gem の既知の脆弱性を検出します。</li>
        </ul>
      ),
    },
  ],
  sources: [
    { title: 'Securing Rails Applications', publisher: 'Ruby on Rails Guides', url: 'https://guides.rubyonrails.org/security.html', accessed: '2026-11-11', version: 'Rails 8.1.4.1', note: 'CSRF・XSS・SQL インジェクション・一括代入・Host Authorization・CSP（nonce）・credentials。' },
    { title: 'actionpack/lib/action_controller/metal/request_forgery_protection.rb・railties/lib/rails/application/configuration.rb', publisher: 'rails/rails（GitHub）', url: `${GH}/actionpack/lib/action_controller/metal/request_forgery_protection.rb`, accessed: '2026-11-11', version: 'Rails 8.1.4.1', note: 'verified_request?・mask_token・valid_request_origin?、load_defaults 5.0 の forgery_protection_origin_check と per_form_csrf_tokens。' },
    { title: 'actionpack/lib/action_controller/metal/request_forgery_protection.rb（開発中のブランチ）', publisher: 'rails/rails（GitHub）', url: 'https://github.com/rails/rails/blob/fec707f56360ce14b1a3c24b4be5e8f3bc84e12f/actionpack/lib/action_controller/metal/request_forgery_protection.rb', accessed: '2026-11-11', version: '未リリース（main、コミット fec707f）', note: 'Sec-Fetch-Site ヘッダーによる検証（header_only・header_or_legacy_token）。' },
    { title: 'railties/lib/rails/generators/rails/app/templates/Gemfile.tt・config/ci.rb.tt', publisher: 'rails/rails（GitHub）', url: `${GH}/railties/lib/rails/generators/rails/app/templates/config/ci.rb.tt`, accessed: '2026-11-11', version: 'Rails 8.1.4.1（7.2.4 と比較）', note: '8.1 の rails new が bundler-audit と config/ci.rb（Brakeman・bundler-audit を実行）を生成すること。' },
    { title: 'Brakeman', publisher: 'Brakeman Project', url: 'https://brakemanscanner.org/', accessed: '2026-11-11', version: 'Brakeman 8.1.0', note: 'Rails のソースを静的に解析してセキュリティ上の問題を報告するツール（デモで実行）。' },
    { title: 'Using HTTP cookies', publisher: 'MDN Web Docs', url: 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Cookies', accessed: '2026-11-16', note: 'サーバーが Set-Cookie で渡した Cookie をブラウザーが保存し、その後の要求の Cookie ヘッダーで送り返すこと。デモで curl により確認。' },
    { title: 'Set-Cookie', publisher: 'MDN Web Docs', url: 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie', accessed: '2026-11-16', note: 'SameSite=Lax の Cookie は、別のサイトからの要求のうち、安全なメソッドのトップレベルの移動にだけ付き、POST には付かないこと。HttpOnly は JavaScript から Cookie を読めなくすること。' },
    { title: 'Site（用語集）', publisher: 'MDN Web Docs', url: 'https://developer.mozilla.org/en-US/docs/Glossary/Site', accessed: '2026-11-16', note: 'サイトは登録できるドメインの単位（と通信方式）で決まり、同じドメインのサブドメインは同じサイトになること。' },
    { title: 'Configuring Rails Applications（cookies_same_site_protection）', publisher: 'Ruby on Rails Guides', url: 'https://guides.rubyonrails.org/configuring.html', accessed: '2026-11-16', version: 'Rails 8.1', note: 'load_defaults 6.1 で config.action_dispatch.cookies_same_site_protection が :lax になること。デモの set-cookie にも samesite=lax が付いた。' },
    { title: 'railties/lib/rails/generators/rails/authentication/templates/app/controllers/concerns/authentication.rb.tt', publisher: 'rails/rails（GitHub）', url: `${GH}/railties/lib/rails/generators/rails/authentication/templates/app/controllers/concerns/authentication.rb.tt`, accessed: '2026-11-16', version: 'Rails 8.1.4.1', note: 'start_new_session_for が sessions テーブルに行を作り、その id を cookies.signed.permanent[:session_id] に入れること。' },
    { title: 'Action Controller Overview（Strong Parameters）', publisher: 'Ruby on Rails Guides', url: 'https://guides.rubyonrails.org/action_controller_overview.html', accessed: '2026-11-16', version: 'Rails 8.1', note: '許可せずに一括代入すると ActiveModel::ForbiddenAttributesError になること、expect と permit!。デモで実測。' },
    { title: "Securing Rails Applications", publisher: "Ruby on Rails Guides", url: "https://guides.rubyonrails.org/v8.1/security.html", accessed: "2026-11-20", version: "Rails 8.1", note: "認証、セッション、CSRF、入力、アップロードの安全性。" },
    { title: "ActiveModel::SecurePassword", publisher: "Rails API", url: "https://api.rubyonrails.org/v8.1.3/classes/ActiveModel/SecurePassword/ClassMethods.html", accessed: "2026-11-20", version: "Rails 8.1", note: "bcrypt と再設定用トークン、既定の有効期限。" },
    { title: "Authentication Cheat Sheet", publisher: "OWASP Cheat Sheet Series", url: "https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html", accessed: "2026-11-20", note: "レート制限、応答の統一、再認証。" },
    { title: "ActionController::RateLimiting", publisher: "Rails API", url: "https://api.rubyonrails.org/v8.1/classes/ActionController/RateLimiting/ClassMethods.html", accessed: "2026-11-20", version: "Rails 8.1", note: "rate_limit の適用範囲、キャッシュと IP。" },
    { title: "Rack::Attack", publisher: "rack/rack-attack", url: "https://github.com/rack/rack-attack", accessed: "2026-11-20", note: "ミドルウェアでの頻度制限とキャッシュストア。" },
    { title: "Getting Started with Rails", publisher: "Ruby on Rails Guides", url: "https://guides.rubyonrails.org/v8.1/getting_started.html", accessed: "2026-11-20", version: "Rails 8.1", note: "認証ジェネレーターと生成されるファイル。" },
    { title: "Rails Authentication generator", publisher: "rails/rails", url: "https://github.com/rails/rails/tree/v8.1.4.1/railties/lib/rails/generators/rails/authentication/templates", accessed: "2026-11-20", note: "生成される Session、Authentication Concern、パスワード再設定。" },
    { title: "Devise", publisher: "heartcombo/devise", url: "https://github.com/heartcombo/devise", accessed: "2026-11-20", note: "構成モジュール、設定、テストと画面のカスタマイズ。" },
    { title: "Pundit", publisher: "varvet/pundit", url: "https://github.com/varvet/pundit", accessed: "2026-11-20", note: "ポリシー、スコープ、認可の検査。" },
    { title: "CanCanCan", publisher: "coorasse/cancancan", url: "https://github.com/coorasse/cancancan", accessed: "2026-11-20", note: "Ability、authorize!、accessible_by。" },
    { title: "Active Record Querying", publisher: "Ruby on Rails Guides", url: "https://guides.rubyonrails.org/v8.1/active_record_querying.html", accessed: "2026-11-20", version: "Rails 8.1", note: "Relation、スコープ、バッチ、一覧と集計の問い合わせ。" },
    { title: "OS Command Injection Defense Cheat Sheet", publisher: "OWASP Cheat Sheet Series", url: "https://cheatsheetseries.owasp.org/cheatsheets/OS_Command_Injection_Defense_Cheat_Sheet.html", accessed: "2026-11-20", note: "コマンドを直接実行し、プログラムと引数を制限する。" },
    { title: "File Upload Cheat Sheet", publisher: "OWASP Cheat Sheet Series", url: "https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html", accessed: "2026-11-20", note: "ファイル形式・サイズと配信の認可。" },
    { title: "Server Side Request Forgery Prevention Cheat Sheet", publisher: "OWASP Cheat Sheet Series", url: "https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html", accessed: "2026-11-20", note: "宛先の許可リストとネットワーク制御。" },
    { title: "ActionController::Redirecting", publisher: "Rails API", url: "https://api.rubyonrails.org/v8.1.0/classes/ActionController/Redirecting.html", accessed: "2026-11-20", version: "Rails 8.1", note: "リダイレクトの HTTP ステータスと url_from。" },
    { title: "Session Management Cheat Sheet", publisher: "OWASP Cheat Sheet Series", url: "https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html", accessed: "2026-11-20", note: "セッションの生成、Cookie 属性と失効。" },
    { title: "Active Record Encryption", publisher: "Ruby on Rails Guides", url: "https://guides.rubyonrails.org/v8.1/active_record_encryption.html", accessed: "2026-11-20", version: "Rails 8.1", note: "モデルの属性に対する暗号化の宣言。" },
    { title: "Gitleaks", publisher: "gitleaks/gitleaks", url: "https://github.com/gitleaks/gitleaks", accessed: "2026-11-20", note: "機密値が変更履歴に含まれないかを検査する。" },
    { title: "Dependabot version updates", publisher: "GitHub Docs", url: "https://docs.github.com/en/code-security/concepts/supply-chain-security/dependabot-version-updates", accessed: "2026-11-20", note: "依存関係の更新を通知し、変更案を作る。" },
    { title: "OWASP Application Security Verification Standard", publisher: "OWASP", url: "https://asvs.owasp.org/", accessed: "2026-11-20", note: "アプリケーションのセキュリティを検証するための基準。" },
    { title: "Multifactor Authentication Cheat Sheet", publisher: "OWASP Cheat Sheet Series", url: "https://cheatsheetseries.owasp.org/cheatsheets/Multifactor_Authentication_Cheat_Sheet.html", accessed: "2026-11-20", note: "各認証要素の特性と復旧手段。" },
    { title: "RFC 6238: TOTP", publisher: "IETF", url: "https://www.rfc-editor.org/rfc/rfc6238.html", accessed: "2026-11-20", note: "時刻に基づくワンタイムパスワード。" },
    { title: "OpenID Connect Core 1.0", publisher: "OpenID Foundation", url: "https://openid.net/specs/openid-connect-core-1_0.html", accessed: "2026-11-20", note: "ID トークン、認可コード、nonce と各値の検証。" },
    { title: "RFC 9700: OAuth 2.0 Security Best Current Practice", publisher: "IETF", url: "https://www.rfc-editor.org/rfc/rfc9700.html", accessed: "2026-11-20", note: "コード交換時の保護、PKCE とリダイレクト URI の検証。" },
    { title: "OmniAuth", publisher: "omniauth/omniauth", url: "https://github.com/omniauth/omniauth", accessed: "2026-11-20", note: "外部認証の Rack ミドルウェア、要求フェーズの検証。" },
    { title: "RFC 8725: JSON Web Token Best Current Practices", publisher: "IETF", url: "https://www.rfc-editor.org/rfc/rfc8725.html", accessed: "2026-11-20", note: "アルゴリズム・発行元・受信者を検証する。" },
    { title: 'actionpack/lib/action_controller/metal/redirecting.rb・railties/lib/rails/application/configuration.rb', publisher: 'rails/rails（GitHub）', url: `${GH}/actionpack/lib/action_controller/metal/redirecting.rb`, accessed: '2026-11-27', version: 'Rails 8.1.4.1', note: 'action_on_open_redirect の既定 :log（30行）、_enforce_open_redirect_protection（277〜296行）、load_defaults 7.0 で :raise（configuration.rb 266行）。1ファイルの Rails アプリで load_defaults 8.1 と 6.1 を実測。' },
    { title: 'RFC 7636: Proof Key for Code Exchange by OAuth Public Clients', publisher: 'IETF', url: 'https://www.rfc-editor.org/rfc/rfc7636.html', accessed: '2026-11-28', version: 'RFC 7636（2015年9月）', note: 'code_verifier と code_challenge（S256）、トークンの要求時の検証' },
  ],
}

export default withExplanations(ch21, explanation21)
