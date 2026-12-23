import { useState } from 'react'
import {
  ArrowRight,
  Check,
  ChevronDown,
  Database,
  Laptop,
  LockKeyhole,
  ShieldCheck,
  Smartphone,
  UserRound,
} from 'lucide-react'
import { Hint, Reading, Sample } from '../../components/Lesson'
import { CodeBlock } from '../../components/code'
import { Rows, Workshop } from '../../components/Workshop'
import type { ChapterProps } from '../../desk'
import { revoke, signedOut, switchLogin, type Device } from '../../labs/membership'
import data from '../../../examples/member_records.json'

const deviceNames = { phone: 'スマートフォン', computer: 'パソコン' }
const browserStates = { none: '未ログイン', active: 'ログイン中', revoked: '再ログインが必要' }
const actions = [
  '最初の状態',
  'スマートフォンでログイン',
  'パソコンでもログイン',
  'スマートフォンでログアウト',
  'スマートフォンで再ログイン後にパスワードを再設定',
]

export function SignIn({ tab, desk }: ChapterProps) {
  const [devices, set] = useState(signedOut)
  const [note, explain] = useState('まずスマートフォンでログインし、パソコンの表示と比べてみましょう。')
  const count = Object.values(devices).filter((state) => state === 'active').length
  const change = (device: Device) => {
    const next = switchLogin(devices, device)
    set(next)
    explain(
      next[device] === 'active'
        ? deviceNames[device] + 'のログイン記録を1件作成しました。もう一方の端末の状態は変わりません。'
        : deviceNames[device] + 'のログイン記録を削除しました。もう一方の端末の状態は変わりません。',
    )
  }
  const person = desk.names[0] ?? '青木 葵'
  return (
    <>
      <section className="surface signin" aria-label="端末ごとのログイン状態を比べる">
        <div className="bar panel-head">
          <h2 className="panel-title">
            <UserRound />
            同じユーザーの2台の端末
          </h2>
          <span className="badge">シミュレーション</span>
        </div>
        <div className="devices">
          {(['phone', 'computer'] as const).map((device) => {
            const Icon = device === 'phone' ? Smartphone : Laptop
            const state = devices[device],
              active = state === 'active'
            const label = deviceNames[device]
            return (
              <div className={'device ' + state} key={device}>
                <div className="bar">
                  <h3>
                    <Icon size={20} />
                    {label}
                  </h3>
                  <span className="tag">{browserStates[state]}</span>
                </div>
                <div className="device-path">
                  <small>ブラウザが送るCookie</small>
                  <div>
                    <code>GET /me</code>
                    <ArrowRight size={16} />
                    <span>
                      {state === 'none'
                        ? 'ログイン記録のIDなし'
                        : active
                          ? '有効なIDあり'
                          : '無効になったIDあり'}
                    </span>
                  </div>
                </div>
                <div className="identity" aria-live="polite">
                  <small>次のリクエストのレスポンスと画面の例</small>
                  <div>
                    <code>HTTP {active ? 200 : 401}</code>
                    <span>{active ? '会員ID 101 · ' + person + ' さん' : 'ログインしてください'}</span>
                  </div>
                </div>
                <button
                  className={active ? '' : 'primary'}
                  aria-label={label + 'で' + (active ? 'ログアウト' : 'ログイン')}
                  onClick={() => change(device)}
                >
                  {active ? 'ログアウト' : 'ログイン'}
                  <ArrowRight size={16} />
                </button>
              </div>
            )
          })}
        </div>
        <div className="shared-status">
          <div>
            <h3>
              <Database size={17} />
              サーバーにある有効なログイン記録　{count}件
            </h3>
            <p role="status">{note}</p>
          </div>
          <button
            onClick={() => {
              set(revoke(devices))
              explain(
                '本人確認を済ませてパスワードを変更しました。どちらの端末も、次のリクエストではログインが必要です。',
              )
            }}
            disabled={!count}
          >
            <LockKeyhole size={16} />
            パスワードを再設定
          </button>
        </div>
      </section>
      <Reading id="12" tab={tab}>
        <>
          <h2>本人確認に名前と予約番号を使えない理由</h2>
          <p>
            電話で予約した青木さんから「自分の予約を確認したい」と連絡が来ました。第11章の名簿には名前と予約番号があります。この2つを正しく答えた人を、青木さん本人だと判断してよいでしょうか。
          </p>
          <p>
            受付で名簿を見た人も同じ名前と予約番号を答えられます。そこで、ユーザーごとにアカウントを用意します。この教材ではアカウントを登録したユーザーを会員、そのアカウントのIDを会員IDと呼びます。
          </p>
          <p>
            ここでは、主催者が青木さんの本人確認を済ませ、予約番号1の予約を会員ID 101のアカウントに関連付けたものとします。名前が一致しただけで、過去の予約を自動的に関連付けることはしません。
          </p>
          <Hint>
            前の章で予約を登録していれば、上の画面には最初に登録した人の名前を表示します。実行記録では青木さんです。この実習で実際のメールアドレスやパスワードを入力する必要はありません。
          </Hint>
          <h3>ログイン時の認証</h3>
          <p>
            リクエストを送った人がどのアカウントのユーザーかを確認することを認証と呼びます。このサービスではメールアドレスとパスワードで認証します。
          </p>
          <p>
            予約のテーブルには、どの会員の予約かを表す外部キーの <code>account_id</code>{' '}
            カラムを追加します。1人の会員が複数の予約を持つ関係は、第9章と同じように{' '}
            <code>has_many :reservations</code> と書けます。端末ごとにログインできるように、1つのアカウントに複数のログイン記録も関連付けます。ログイン記録はログインしたときに{' '}
            <code>logins</code> テーブルへ追加するレコードです。
          </p>
          <Sample
            path="member_service.rb"
            region="account"
            caption="Account モデルの抜粋です。logins はログイン記録、reservations は本人の予約、hosted_events は主催するイベントを表します。"
          />
          <p>
            <code>hosted_events</code> という名前からは、対応するモデルやカラムを推測できません。そこで{' '}
            <code>class_name</code> でモデルを、<code>foreign_key</code>{' '}
            で主催者の会員IDを保存しているカラムを指定します。
          </p>
          <p>
            パスワードをそのまま保存すると、テーブルを読める人に知られてしまいます。
            <code>has_secure_password</code> を使うと、パスワードをハッシュ化した値を{' '}
            <code>password_digest</code>{' '}
            カラムに保存できます。ハッシュ化は元の値を逆算できない値に変換する処理で、第8章のハッシュとは別の意味です。今回はbcryptというgemでハッシュ化しました。
          </p>
          <p>
            ログイン時の照合には <code>Account.authenticate_by</code>{' '}
            を使います。メールアドレスとパスワードが正しければアカウントが返り、間違っていれば <code>nil</code>{' '}
            が返ります。<code>nil</code>{' '}
            は値がないことを表すRubyのオブジェクトで、ここでは「該当するアカウントがなかった」という意味です。
          </p>
          <p>
            失敗したときは「メールアドレスかパスワードを確認してください」と表示します。どちらが間違っていたかを第三者に知らせず、本人には再入力やパスワード再設定の方法を案内できます。
          </p>
        </>
        <>
          <h2>次のリクエストでもログイン状態を保つ仕組み</h2>
          <p>
            ログイン後に予約ページを開くと、ブラウザは第3章で見たGETリクエストを送ります。HTTPのリクエストは1件ずつ独立しているので、パスを見ただけでは直前にログインした人のリクエストかどうかは分かりません。
          </p>
          <p>
            そこで、Cookieとセッションを使います。Cookieは、ブラウザが保存し、送信先などの条件が合うリクエストに付けて送る小さなデータです。セッションは複数のリクエストの間で情報を引き継ぐ仕組みです。この例ではRailsのCookieStoreを使い、セッションの内容を暗号化してCookieに保存します。
          </p>
          <Sample
            path="member_service.rb"
            region="sign_in"
            caption="LoginsController の create アクションです。ログインフォームから送信されたメールアドレスとパスワードを受け取ります。"
          />
          <p>
            <code>head</code>{' '}
            は、指定したステータスコードだけを返し、レスポンスボディを空にするメソッドです。401は認証が必要なことを、204は処理が成功し、返すレスポンスボディがないことを表します。
          </p>
          <p>
            認証に成功したら、まず <code>current_login&amp;.destroy!</code>{' '}
            で、この端末の前回のログイン記録を削除します。記録が残っていなければ何もしません。<code>current_login</code> の中身は次のコードで読みます。続けて{' '}
            <code>reset_session</code>{' '}
            でセッションを作り直し、ログイン前の情報を引き継がないようにします。最後に、この端末のログイン記録を1件作成し、そのIDをセッションに保存します。ログイン記録の有効期限は、ログインから2時間にしました。
          </p>
          <h3>Cookieからログイン中のアカウントを取得する</h3>
          <Sample
            path="member_service.rb"
            region="identify"
            caption="各コントローラーの親クラスにする MemberController のメソッドです。"
          />
          <p>
            <code>where("expires_at &gt; ?", Time.current)</code> は <code>?</code>{' '}
            の位置に現在時刻を当てはめ、有効期限が切れていない記録だけに絞ります。<code>find_by</code> は条件に合うレコードを1件取得し、見つからなければ <code>nil</code>{' '}
            を返します。<code>&amp;.</code> は左側が <code>nil</code> なら右側のメソッドを呼び出さずに{' '}
            <code>nil</code>{' '}
            を返す書き方です。ログイン記録がないときや有効期限が切れているときは、401を返してログインを求めます。
          </p>
          <p>
            上の実習で送っている <code>GET /me</code>{' '}
            はログイン中のユーザー自身の情報を取得するリクエストです。ログイン中なら、200と本人の会員IDが返ります。2台の端末のブラウザはCookieを共有していません。片方でログインしても、もう片方が送る{' '}
            <code>GET /me</code> にはログイン記録のIDが付かないので、401のままです。
          </p>
          <h3>ログイン後もCSRFトークンを検証する</h3>
          <p>
            Cookieは、条件が合えばブラウザが自動的に送信します。そのため、Cookieが届いただけでは、本人が予約を変更しようとしたかどうかまでは分かりません。第8章のCSRF対策として、フォームに入れたCSRFトークンもRailsで検証します。
          </p>
          <Hint>
            ログインした状態でCSRFトークンを付けずに名前の変更を送信すると、サンプルアプリは{data.csrf}
            を返しました。予約の名前も変わっていません。第10章で空欄の名前を送信したときと同じ422ですが、原因は違います。
          </Hint>
        </>
        <>
          <h2>ログアウトする端末の範囲</h2>
          <p>
            「共有のパソコンからログアウトしたい」ときと「パスワードを他人に知られたかもしれない」ときでは、ログアウトさせたい端末の範囲が違います。このサービスでは、ログアウトは操作中の端末だけ、パスワード再設定は本人のすべての端末を対象にします。
          </p>
          <Sample path="member_service.rb" region="sign_out" caption="LoginsController の destroy アクションです。" />
          <p>
            ログアウトではその端末のログイン記録を削除し、セッションを作り直します。パスワード再設定では本人のログイン記録をすべて削除します。ほかの端末に古いCookieが残っていても、次のリクエストでは該当するログイン記録が見つからないので、401になります。
          </p>
          <Sample
            path="member_service.rb"
            region="password_reset"
            caption="本人確認が済んだ後の処理です。transaction で更新と削除をまとめる理由は第15章で説明します。"
          />
          <p>
            再設定の申請を受け付けたときは、メールアドレスが登録済みかどうかにかかわらず同じメッセージを表示します。その人が会員かどうかを第三者に知られないようにするためです。再設定用のリンクには短い有効期限を設け、一度使ったら無効にするのが今回の方針です。上のボタンは、本人確認が済んだ後の処理だけを再現しています。
          </p>
          <h3>2つのブラウザを使った実行記録</h3>
          <p>
            スマートフォンとパソコンの代わりに2つのブラウザを用意し、操作のたびに両方から{' '}
            <code>GET /me</code>{' '}
            を送った記録です。ステータスコードが200ならログイン中、401なら未ログインと判定されています。
          </p>
          <Rows
            label="端末ごとの GET /me のステータスコード"
            columns={['直前の操作', 'スマートフォン', 'パソコン', '有効なログイン記録']}
            rows={data.devices.map((row, i) => [actions[i], String(row.a), String(row.b), row.active + '件'])}
          />
          <Sample
            path="member_spec.rb"
            region="devices"
            caption="a と b は別々のCookieを持つブラウザです。identity は GET /me のステータスコードを返します。"
          />
          <details>
            <summary>
              同じ delete_all で違うSQLが発行された理由
              <ChevronDown size={16} />
            </summary>
            <p>
              この教材のサンプルアプリを作っているときに、<code>owner.logins.delete_all</code>{' '}
              でデータベースのエラーが発生しました。<code>owner</code>{' '}
              は会員ID 101のアカウントです。失敗したSQLと、修正後に発行されたSQLを並べます。
            </p>
            <CodeBlock
              lang="sql"
              title="会員ID 101のログインを無効にするSQL"
              code={data.logout_sql.join(';\n')}
            />
            <p>
              第9章で使った <code>source_location</code> で、それぞれの <code>delete_all</code>{' '}
              が定義されているファイルと行番号を調べましょう。同じ名前のメソッドが2つあるので、実際に呼び出したオブジェクトごとに{' '}
              <code>method</code> で調べます。
            </p>
            <Sample
              path="member_spec.rb"
              region="locate_delete"
              caption="変数の owner は会員ID 101のアカウントです。method.owner は、そのメソッドを定義しているクラスやモジュールを返します。"
            />
            <CodeBlock
              lang="txt"
              title="Rails 8.1.2で delete_all が定義されている場所"
              code={data.logout_sources
                .map(([owner, file, line]) => owner + '\n  ' + file + ':' + line)
                .join('\n\n')}
            />
            <p>
              1つ目の <code>CollectionProxy</code> は、<code>has_many :logins</code>{' '}
              で関連付けたレコードの一覧を扱うクラスです。このモデルの設定で <code>delete_all</code>{' '}
              を呼び出すと、外部キーを <code>NULL</code> に更新して関連付けを解除しようとします。ところが{' '}
              <code>account_id</code> は <code>NULL</code> を保存できないカラムなので、最初のSQLは失敗します。
            </p>
            <p>
              2つ目の <code>Relation</code> は、<code>Login.where(account_id: id)</code>{' '}
              のように条件を指定した検索を扱うクラスです。ここで <code>delete_all</code>{' '}
              を呼び出すと、条件に合うログイン記録を直接削除します。テストでは、別の会員のログイン記録が残ることも確認しました。
            </p>
            <p>
              自分のアプリでも、同じ方法でメソッドが定義されている場所を調べられます。ファイルの場所や行番号はRailsのバージョンで変わるので、自分の環境で調べた結果を使ってください。直接削除すると、モデルに書いた削除時の処理は実行されません。そのような処理がある場合は、直接削除してよいかを先に確認します。
            </p>
          </details>
        </>
      </Reading>
    </>
  )
}

const roles = [
  '青木さん（本人）',
  '伊藤さん（参加者）',
  '天体観測会の主催者',
  '写真教室の主催者',
  '未ログイン',
]
const operations = ['予約の詳細', '天体観測会の名簿', '名前の変更']
const endpoints = ['GET /reservations/1', 'GET /events/7/roster', 'PATCH /reservations/1']
export function Access({ tab }: ChapterProps) {
  const [selected, select] = useState({ row: 1, col: 0 })
  const { row, col } = selected
  const role = data.access[row]
  const status = role.status[col]
  const allowed = status < 300
  const text = allowed
    ? [
        '予約番号1の名前を返します。',
        '天体観測会の名簿として、予約番号と名前だけを返します。',
        '名前を更新し、変更履歴を1件追加しました。',
      ][col]
    : status === 401
      ? 'ログインしていないので、アカウントを特定できません。先にログインが必要です。'
      : col === 1
        ? 'このユーザーが主催するイベントの中に、天体観測会はありません。'
        : 'このユーザーの予約の中に、予約番号1はありません。'
  return (
    <>
      <Workshop
        record
        label="ユーザーと操作ごとにレスポンスを比べる"
        left={
          <>
            <p className="matrix-intro">
              表の数字はRailsが返したステータスコードです。数字を選ぶと、送ったリクエストとレスポンスの内容を表示します。対象は、青木さんの予約（予約番号1）と天体観測会の名簿です。
            </p>
            <div className="scroll access-grid">
              <table aria-label="ユーザーごとのステータスコード">
                <thead>
                  <tr>
                    <th>ユーザー</th>
                    {['詳細', '名簿', '変更'].map((op) => (
                      <th key={op}>{op}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.access.map(({ role, status }, i) => (
                    <tr key={role}>
                      <th scope="row">{roles[i]}</th>
                      {status.map((s, j) => (
                        <td key={j}>
                          <button
                            aria-label={roles[i] + ' ' + operations[j] + ' ' + s}
                            aria-pressed={row === i && col === j}
                            onClick={() => select({ row: i, col: j })}
                            className={s < 300 ? 'allow' : ''}
                          >
                            {s}
                          </button>
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="small">緑は許可、灰色は拒否です。名前の変更は、締め切り前に送信した結果です。</p>
          </>
        }
        right={
          <div className="decision" aria-live="polite">
            <h3>
              <ShieldCheck size={19} />
              {roles[row]}
            </h3>
            <small>このユーザーの画面に表示する操作の例</small>
            <div className="access-links">
              {role.status.every((s) => s >= 300)
                ? '表示する操作はありません'
                : operations.map(
                    (op, i) =>
                      role.status[i] < 300 && (
                        <span key={op}>
                          <Check size={15} />
                          {op}
                        </span>
                      ),
                  )}
            </div>
            <small>画面を使わずに直接リクエストを送った記録</small>
            <pre className="dark">{endpoints[col]}</pre>
            <div className="bar">
              <code className={'http-result ' + (allowed ? 'good' : '')}>HTTP {status}</code>
              <span className="tag">{allowed ? '許可' : '拒否'}</span>
            </div>
            <p>{text}</p>
            <div className="outcome">
              {col === 2
                ? '追加された変更履歴　' + role.writes + '件'
                : allowed
                  ? '許可した項目だけを返す'
                  : 'レスポンスボディは空'}
            </div>
          </div>
        }
      />
      <Reading id="13" tab={tab}>
        <>
          <h2>認証の後に必要な認可</h2>
          <p>
            伊藤さんも青木さんも天体観測会の参加者です。伊藤さんがログインできたからといって、青木さんの予約を開いてよいわけではありません。誰がどの対象に何をしてよいかを決めておき、操作のたびに許可するかどうかを判断することを認可と呼びます。
          </p>
          <p>
            主催者と相談し、予約の詳細の閲覧と名前の変更は、本人だけができることにしました。主催者は、自分が担当するイベントの名簿を閲覧できます。当日の受付では予約番号と名前の2つだけを使うので、主催者に予約の詳細画面を開く権限は付けません。
          </p>
          <h3>担当するイベントによる違い</h3>
          <p>
            上の表で「天体観測会の主催者」の行を見てください。名簿は200ですが、予約の詳細と名前の変更は404です。次に「写真教室の主催者」の行を見ましょう。同じ主催者でも担当するイベントが違うので、天体観測会の名簿は開けません。
          </p>
          <Hint>
            この権限は今回のサービスのために主催者と決めたものです。実際には、主催者が自分のイベントに参加することもあるでしょう。その場合も本人の予約か、担当するイベントかを操作ごとに判断できます。
          </Hint>
        </>
        <>
          <h2>ログイン中のアカウントのデータだけを検索する</h2>
          <p>
            第7章ではURLのイベントIDだけでイベントを検索しました。予約でも同じように{' '}
            <code>Reservation.find(params[:id])</code>{' '}
            と書くと、全員の予約が検索対象になります。そこで、第12章で認証したアカウントの予約だけを検索対象にします。
          </p>
          <Sample
            path="member_service.rb"
            region="access"
            caption="ReservationsController の抜粋です。show は予約の詳細、roster は名簿を返します。"
          />
          <p>
            <code>@account</code> はログイン中のアカウントで、<code>@account.reservations</code>{' '}
            は本人の予約だけを検索します。ここから予約番号1を検索すると、青木さんなら見つかり、伊藤さんなら見つかりません。
          </p>
          <p>
            <code>roster</code>{' '}
            は、第11章の名簿を、イベントの主催者だけが取得できるように作り直したアクションです。まず{' '}
            <code>hosted_events</code>{' '}
            で、ログイン中のユーザーが主催するイベントだけを検索します。次に、予約のモデルに定義した検索条件の{' '}
            <code>confirmed</code> で予約中のレコードに絞り、<code>order(:id)</code>{' '}
            で予約番号順に並べます。最後の <code>pluck(:id, :name)</code>{' '}
            は予約番号と名前の値だけを取得するメソッドです。<code>render json:</code>{' '}
            は、取得した値をJSONというデータ形式で返します。
          </p>
          <p>
            どのアクションでも、先に <code>before_action :require_account</code>{' '}
            でログインしているかを確認し、未ログインなら401を返します。ログインしていても対象が検索範囲にない場合は、第7章と同じように <code>find</code>{' '}
            が例外を発生させるので、404を返します。その予約番号が実在するかどうかを相手に知らせないように、存在しない予約番号のときと同じレスポンスにしています。
          </p>
          <h3>変更できる項目も制限する</h3>
          <Sample path="member_service.rb" region="update" caption="名前の変更を受け付ける update アクションです。" />
          <p>
            上の表で「変更」の列の数字を選ぶと、<code>PATCH /reservations/1</code>{' '}
            というリクエストが表示されます。<code>PATCH</code> は保存済みのデータの一部を変更するときに使うHTTPメソッドです。
            <code>params.expect</code>{' '}
            で受け取るのは名前だけです。変更した人の会員IDはフォームから受け取らず、ログイン中のアカウントから取得します。<code>change!</code>{' '}
            は名前の更新と変更履歴の追加をまとめて行うメソッドで、中身は第15章で読みます。成功したときは、第12章のログインと同じ204を返します。
          </p>
        </>
        <>
          <h2>画面を使わずに送られるリクエスト</h2>
          <p>
            変更ボタンを本人の画面にだけ表示すれば、操作の間違いを減らせます。ただし、ボタンが表示されていなくても、同じURLに直接リクエストを送ることはできます。そのため、サーバー側でも権限を確認します。
          </p>
          <Sample
            path="member_spec.rb"
            region="denial"
            caption="client はブラウザの代わりにリクエストを送るオブジェクト、visitor は伊藤さんのアカウントです。"
          />
          <p>
            伊藤さんの予約番号は2です。このテストでは予約番号1を指定すると404になってレスポンスボディが空であることと、予約番号2なら200で閲覧できることの両方を確認しています。拒否されることだけをテストすると、どの予約も開けない不具合を見落とします。
          </p>
          <Hint>
            上の表で「伊藤さん」の行の「変更」を選んでください。テストではステータスコードに加えて、保存した名前と変更履歴の件数が変わらないことも確認しました。次の章では本人でも変更を受け付けない条件を決めます。
          </Hint>
        </>
      </Reading>
    </>
  )
}
