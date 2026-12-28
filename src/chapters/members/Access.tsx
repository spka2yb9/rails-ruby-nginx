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
import { Hint, Reading } from '../../components/Lesson'
import { CodeBlock, extractRegion } from '../../components/code'
import { Decision, Rows, Workshop } from '../../components/Workshop'
import { Panel, usePanel } from '../../components/Lab'
import type { ChapterProps } from '../../desk'
import { revoke, signedOut, switchLogin, type Device } from '../../labs/membership'
import {
  authData,
  checkCode,
  generatedFiles,
  linkCode,
  loginCode,
  updateCode,
  processes,
  type LinkState,
  type Step,
} from '../../labs/members/auth'
import { columnRows, policyData, rosterLink, scopeSql, type Writing } from '../../labs/members/policy'
import { exchange, lookup, silent, type Guard, type Request } from '../../labs/members/clubSite'
import { AuthLab, LeakedLab, ResetLinkLab, SettingLab } from './AuthLab'
import { PermissionLab, PunditLab, type PunditView } from './PolicyLab'
import data from '../../../examples/member_records.json'
import service from '../../../examples/member_service.rb?raw'
import tables from '../../../examples/member_tables/db/migrate/20270410000000_create_accounts_and_logins.rb?raw'
import spec from '../../../examples/member_spec.rb?raw'
import clubController from '../../../examples/existing_auth/club/devise/app/controllers/reservations_controller.rb?raw'
import clubUser from '../../../examples/existing_auth/club/devise/app/models/user.rb?raw'
import fixedUser from '../../../examples/existing_auth/club/fixed/app/models/user.rb?raw'
import leakedUser from '../../../examples/club_site/club/user.rb?raw'
import leakedSessions from '../../../examples/club_site/club/sessions_controller.rb?raw'
import clubApplication from '../../../examples/club_site/club/application_controller.rb?raw'
import clubRoutes from '../../../examples/club_site/config/routes.rb?raw'
import policySetup from '../../../examples/roster_policy/setup.rb?raw'
import scatteredController from '../../../examples/roster_policy/scattered/reservations_controller.rb?raw'
import plainController from '../../../examples/roster_policy/plain/reservations_controller.rb?raw'
import punditMember from '../../../examples/roster_policy/with_pundit/a_member_controller.rb?raw'
import punditController from '../../../examples/roster_policy/with_pundit/reservations_controller.rb?raw'
import chosenController from '../../../examples/roster_policy/chosen/reservations_controller.rb?raw'
import reservationPolicy from '../../../examples/roster_policy/policies/reservation_policy.rb?raw'
import eventPolicy from '../../../examples/roster_policy/policies/event_policy.rb?raw'
import policySpec from '../../../examples/roster_policy/policy_spec.rb?raw'

const { devise } = authData.apps
const rememberDays = devise.remember.cookies.find((c) => c.name === 'remember_user_token')!.days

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
  const { panel, show } = usePanel()
  const [step, setStep] = useState<Step>('guest')
  const [link, setLink] = useState<LinkState>('fresh')
  const [guard, setGuard] = useState<Guard>('now')
  const [request, setRequest] = useState<Request>('timeout')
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
      <Panel ref={panel} shared={tab < 3}>
        {tab === 3 || tab === 4 ? (
          <AuthLab step={step} select={setStep} />
        ) : tab === 5 ? (
          <ResetLinkLab state={link} select={setLink} />
        ) : tab === 6 ? (
          <LeakedLab guard={guard} select={setGuard} />
        ) : tab === 7 ? (
          <SettingLab request={request} select={setRequest} />
        ) : (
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
        )}
      </Panel>
      <Reading id="13" tab={tab}>
        <>
          <h2>本人確認に名前と予約番号を使えない理由</h2>
          <p>
            第12章の画面を公開する前に、ログインの機能を作ります。ログインは主催者だけでなく、参加者にも必要です。電話で予約した青木さんから「自分の予約を確認したい」と連絡が来ました。第11章の名簿には名前と予約番号があります。この2つを正しく答えた人を、青木さん本人だと判断してよいでしょうか。
          </p>
          <p>
            受付で名簿を見た人も同じ名前と予約番号を答えられます。そこで、ユーザーごとにアカウントを用意します。この教材ではアカウントを登録したユーザーを会員、そのアカウントのIDを会員IDと呼びます。
          </p>
          <p>
            ここでは、主催者が青木さんの本人確認を済ませ、予約番号1の予約を会員ID 101のアカウントに関連付けたものとします。名前が一致しただけで、過去の予約を自動的に関連付けることはしません。
          </p>
          <Hint>
            第9章で予約を登録していれば、実習の画面には最初に登録した人の名前を表示します。実行記録では青木さんです。この実習で実際のメールアドレスやパスワードを入力する必要はありません。
          </Hint>
          <h3>アカウントとログイン記録のテーブル</h3>
          <p>
            リクエストを送った人がどのアカウントのユーザーかを確認することを認証と呼びます。このサービスではメールアドレスとパスワードで認証します。アカウントのテーブルと、ログインしたときに1行ずつ追加するログイン記録のテーブルを作ります。
          </p>
          <CodeBlock lang="rb" title="db/migrate/20270410000000_create_accounts_and_logins.rb" code={tables.trim()} />
          <p>
            <code>{'index: {unique: true}'}</code>{' '}
            は同じ値を2つ保存できないようにするユニークインデックスです。1つのメールアドレスで2つのアカウントを作れないので、ログインするアカウントが1つに決まります。
            <code>expires_at</code>{' '}
            はログインの有効期限です。ログイン記録をアカウントとは別のテーブルにしたので、1人の会員が複数の端末でログインできます。
          </p>
          <p>
            <code>t.timestamps</code> は、行を作成した日時の <code>created_at</code> と、更新した日時の <code>updated_at</code> を追加します。どちらの値もRailsが自動で保存します。
          </p>
          <p>
            <code>add_reference</code> は今あるテーブルに外部キーのカラムを追加するメソッドです。
            <code>reservations</code> にはどの会員の予約かを表す <code>account_id</code> が加わります。<code>events</code>{' '}
            の <code>organizer_id</code> には主催者の会員IDを保存します。<code>organizers</code>{' '}
            というテーブルはないので、<code>to_table</code> で参照先を <code>accounts</code> に指定しました。
          </p>
          <p>
            この2つのカラムに <code>null: false</code>{' '}
            を付けていないのは、登録済みの予約とイベントに、まだ会員IDがないからです。すべての行に会員IDを入れた後で、空欄を禁止するマイグレーションを追加します。
          </p>
          <p>
            モデルには関連付けを書きます。1人の会員が複数の予約を持つ関係は、第9章と同じように{' '}
            <code>has_many :reservations</code> と書けます。
          </p>
          <CodeBlock
            lang="rb"
            title="app/models/account.rb"
            code={extractRegion(service, 'account')}
            caption="logins はログイン記録、reservations は本人の予約、hosted_events は主催するイベントを表します。"
          />
          <p>
            <code>hosted_events</code> という名前からは、対応するモデルやカラムを推測できません。そこで{' '}
            <code>class_name</code> でモデルを、<code>foreign_key</code>{' '}
            で主催者の会員IDを保存しているカラムを指定します。
          </p>
          <p>
            反対の側には、<code>Event</code> に <code>{'belongs_to :organizer, class_name: "Account"'}</code>、
            <code>Reservation</code> に <code>belongs_to :account</code> と書きます。<code>event.organizer</code>{' '}
            で主催者のアカウントを取得できます。Railsのデフォルトでは、<code>belongs_to</code>{' '}
            の関連先がない行はバリデーションに失敗します。会員IDのない行が残っている間は、どちらにも{' '}
            <code>optional: true</code> を付け、名前の訂正などを保存できるようにします。
          </p>
          <h3>パスワードをハッシュ化して保存する</h3>
          <p>
            パスワードをそのまま保存すると、テーブルを読める人に知られてしまいます。
            <code>has_secure_password</code> を使うと、パスワードをハッシュ化した値を{' '}
            <code>password_digest</code>{' '}
            カラムに保存できます。ハッシュ化は元の値を逆算できない値に変換する処理で、第8章のハッシュとは別の意味です。ハッシュ化した値をダイジェストと呼びます。
          </p>
          <p>
            逆算できなくても、よく使われるパスワードを1つずつハッシュ化し、保存された値と同じになるかを調べることはできます。
            <code>has_secure_password</code>{' '}
            が使うbcryptというgemは、1回の計算にあえて時間をかけ、大量に試すのを難しくします。さらに、パスワードごとに違うランダムな値を加えてから計算します。この値をソルトと呼びます。2つのアカウントに同じパスワードを設定しても、保存されたダイジェストは別の値になりました。ソルトはダイジェストの中に含まれるので、保存用のカラムを別に用意する必要はありません。
          </p>
          <p>
            1回の計算に時間をかけても、短いパスワードは少ない回数で突き止められます。<code>has_secure_password</code>{' '}
            は1文字のパスワードも受け付けるので、会員登録や再設定の画面を作るときは{' '}
            <code>{'validates :password, length: {minimum: 15}, allow_nil: true'}</code>{' '}
            のように文字数の下限をモデルに書きます。Webアプリの安全対策を公開している団体OWASPの資料では、パスワードだけでログインする場合、15文字より短いものを弱いパスワードとしています。すでに漏れたことのあるパスワードを断る方法は、「漏えいしたパスワード」の節で扱います。
            <code>allow_nil: true</code> を付けると、名前だけを更新するときのように <code>password</code> が{' '}
            <code>nil</code> なら文字数を調べません。
          </p>
          <h3>メールアドレスとパスワードを照合する</h3>
          <p>
            ログイン時の照合には <code>Account.authenticate_by</code>{' '}
            を使います。メールアドレスとパスワードが正しければアカウントが返り、どちらかが間違っていれば{' '}
            <code>nil</code> が返ります。
          </p>
          <p>
            このメソッドは、該当するメールアドレスがないときも、パスワードの計算をしてから <code>nil</code>{' '}
            を返します。計算を省くと、登録済みのメールアドレスだけレスポンスが遅くなり、その差から会員かどうかを調べられるからです。
            <code>find_by</code> でアカウントを検索し、見つかったときだけパスワードを調べるコードには、この問題があります。
            <code>authenticate_by</code>{' '}
            はRails 7.1で追加されたので、7.0までのアプリではアカウントがないときも同じ計算をするコードを自分で書きます。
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
          <CodeBlock
            lang="rb"
            title="app/controllers/logins_controller.rb"
            code={extractRegion(service, 'sign_in')}
            caption="create アクションです。ログインフォームから送信されたメールアドレスとパスワードを受け取ります。"
          />
          <h3>照合に失敗したらアクションを終える</h3>
          <p>
            <code>unless</code> は <code>if</code>{' '}
            の逆で、条件が成り立たないときに処理を実行します。1行の後ろに書くと、その行全体に条件が付きます。
            <code>account</code> が <code>nil</code> なら、<code>head 401</code> を実行し、<code>return</code>{' '}
            でアクションを終えます。<code>head</code>{' '}
            は指定したステータスコードだけを返し、レスポンスボディを空にするメソッドです。401は認証が必要なことを、204は処理が成功し、返すレスポンスボディがないことを表します。
          </p>
          <p>
            <code>return</code> を外すと、401を設定した後も次の行に進みます。<code>account</code> は <code>nil</code> のままなので、
            <code>account.logins</code> で <code>{authData.apps.own.errors.without_return.join(': ')}</code>{' '}
            という例外が発生しました。<code>head</code> や <code>render</code>{' '}
            はレスポンスの内容を決めるだけで、アクションを終わらせません。1つのアクションで2回呼び出すと、今度は{' '}
            <code>{authData.apps.own.errors.twice[0]}</code> が発生します。
          </p>
          <h3>この端末のログインを記録する</h3>
          <p>
            認証に成功したら、まず <code>current_login&amp;.destroy!</code>{' '}
            で、この端末の前回のログイン記録を削除します。記録が残っていなければ何もしません。<code>current_login</code>{' '}
            の中身は次のコードで読みます。
          </p>
          <p>
            続けて <code>reset_session</code>{' '}
            でセッションを作り直します。第三者が先に用意したセッションをブラウザに使わせておき、本人がログインした後にそのセッションで操作する攻撃があるからです。この攻撃をセッション固定攻撃と呼びます。ログインの直後に作り直せば、ログイン前のセッションは使われなくなります。
          </p>
          <p>
            最後に、この端末のログイン記録を1件作成し、そのIDをセッションに保存します。<code>session</code>{' '}
            はハッシュと同じ書き方で値を読み書きでき、<code>session[:login_id]</code>{' '}
            に入れた値は、次のリクエストでも同じ書き方で取り出せます。
          </p>
          <p>
            会員IDをそのまま保存しないのは、サーバーの側で1台ずつログアウトさせるためです。会員IDだけを保存すると、Cookieが残っている端末を区別できず、1台だけを無効にすることもできません。ログイン記録のIDなら、その行を削除した時点で、その端末のCookieは使えなくなります。
          </p>
          <Hint>
            CookieStoreで保存できる大きさは、暗号化した後の値で約4KBまでです。検索結果の一覧のような大きなデータを <code>session</code>{' '}
            に入れると、<code>ActionDispatch::Cookies::CookieOverflow</code>{' '}
            という例外が発生します。セッションにはIDのような小さな値だけを入れ、残りはデータベースに保存します。
          </Hint>
          <h3>有効期限を決める</h3>
          <p>
            <code>2.hours.from_now</code> は今から2時間後の日時です。Railsでは数値に <code>hours</code> や{' '}
            <code>days</code>{' '}
            を付けて時間の長さを書けます。2時間にしたのは、予約の確認や変更は数分で終わり、図書館などの共有のパソコンから開く人もいるからです。毎日使う社内のアプリなら、勤務中に何度もログインし直さなくて済む長さにします。長くするほど、ログアウトを忘れた端末をほかの人が使える時間も長くなります。
          </p>
          <h3>Cookieからログイン中のアカウントを取得する</h3>
          <p>次のリクエストではセッションに保存したIDでログイン記録を検索し、その記録からアカウントを取得します。</p>
          <CodeBlock
            lang="rb"
            title="app/controllers/member_controller.rb"
            code={extractRegion(service, 'identify')}
            caption="MemberController は、ログインが必要なコントローラーの親クラスです。"
          />
          <p>
            <code>where("expires_at &gt; ?", Time.current)</code> は <code>?</code>{' '}
            の位置に現在時刻を当てはめ、有効期限が切れていない記録だけに絞ります。<code>&amp;.</code> は左側が{' '}
            <code>nil</code> なら右側のメソッドを呼び出さずに <code>nil</code>{' '}
            を返す書き方です。ログイン記録がないときや有効期限が切れているときは <code>current_login</code> が{' '}
            <code>nil</code> になるので、401を返してログインを求めます。
          </p>
          <p>
            <code>require_account</code> の <code>head 401</code> に <code>return</code>{' '}
            がないのは、メソッドの最後の行で、後に続く処理がないからです。このメソッドを予約や名簿のアクションの前に呼び出す方法は、第14章で説明します。
          </p>
          <p>
            実習で送っている <code>GET /me</code>{' '}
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
          <Decision
            label="病院の受付のパソコン"
            hint="病院の受付に、数人の職員が交代で使うパソコンがあります。開いているのは、患者の予約を変更できる画面です。ログインの有効期限をどう決めますか。"
            options={[
              [
                '最後の操作から15分にする',
                '操作している間は切れず、離れた席のログインは15分で切れます。ログイン記録に最後の操作の日時を保存し、確認するたびに今の時刻と比べます。リクエストのたびに行を更新すると書き込みが増えるので、1分以上たったときだけ更新します。',
                true,
              ],
              [
                '勤務時間に合わせて、ログインから8時間にする',
                'ログインは朝の1回で済みます。ただし、交代するときにログアウトを忘れると、次の職員が前の職員のアカウントで患者の予約を変更します。変更履歴にも前の職員が残るので、後から調べても誰の操作か分かりません。',
                false,
              ],
            ]}
          />
        </>
        <>
          <h2>ログアウトする端末の範囲</h2>
          <p>
            「共有のパソコンからログアウトしたい」ときと「パスワードを他人に知られたかもしれない」ときでは、ログアウトさせたい端末の範囲が違います。このサービスでは、ログアウトは操作中の端末だけ、パスワード再設定は本人のすべての端末を対象にします。
          </p>
          <CodeBlock
            lang="rb"
            title="app/controllers/logins_controller.rb"
            code={extractRegion(service, 'sign_out')}
            caption="destroy アクションです。"
          />
          <p>
            ログアウトではその端末のログイン記録を削除し、セッションを作り直します。パスワード再設定では本人のログイン記録をすべて削除します。ほかの端末に古いCookieが残っていても、次のリクエストでは該当するログイン記録が見つからないので、401になります。
          </p>
          <CodeBlock
            lang="rb"
            title="app/models/account.rb"
            code={extractRegion(service, 'password_reset')}
            caption="本人確認が済んだ後の処理です。transaction で更新と削除をまとめる理由は第16章で説明します。"
          />
          <p>
            再設定の申請を受け付けたときは、メールアドレスが登録済みかどうかにかかわらず同じメッセージを表示します。その人が会員かどうかを第三者に知られないようにするためです。再設定用のリンクには短い有効期限を設け、一度使ったら無効にするのが今回の方針です。この2つを実現する方法は「再設定用のリンク」の節で調べます。実習のボタンは、本人確認が済んだ後の処理だけを再現しています。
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
          <CodeBlock
            lang="rb"
            title="spec/requests/logins_spec.rb"
            code={extractRegion(spec, 'devices')}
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
            <CodeBlock
              lang="rb"
              title="2つの delete_all の定義を調べるコード"
              code={extractRegion(spec, 'locate_delete')}
              caption="変数の owner は会員ID 101のアカウントです。"
            />
            <p>
              <code>[ ]</code> の中には、調べたいオブジェクトを2つ並べました。<code>map</code>{' '}
              は配列の要素を1つずつブロックに渡し、ブロックの最後の行の値を集めて新しい配列を作るメソッドです。1回目の{' '}
              <code>records</code> には <code>owner.logins</code>、2回目には{' '}
              <code>Login.where(account_id: owner.id)</code> が入ります。<code>source_location</code>{' '}
              はファイルと行番号の配列を返すので、<code>file, line =</code>{' '}
              と書くと2つの変数に分けて代入できます。<code>method.owner</code>{' '}
              は、メソッドを定義しているクラスやモジュールを返します。
            </p>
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
        <>
          <h2>ログインの処理がアプリの中に見つからないとき</h2>
          <p>
            前の節までで、イベント予約サービスにログインとログアウトができるようになりました。ここからの5つの節では、仕事で引き継いだアプリの認証を調べます。第14章はここまでの内容だけで読めるので、先に第14章を読んでから戻ってもかまいません。
          </p>
          <p>
            写真クラブの会員サイトの修正を頼まれました。退会した会員が、ログインしたままのブラウザで自分の予約を開けるそうです。予約の画面のコントローラーを開くと、ログインに関係しそうなコードは2か所だけでした。
          </p>
          <CodeBlock lang="rb" title="app/controllers/reservations_controller.rb（会員サイト）" code={extractRegion(clubController, 'controller')} />
          <p>
            <code>before_action</code> はアクションの前に呼び出すメソッドを指定する書き方です。ところが、
            <code>authenticate_user!</code> の定義をアプリの中で検索しても、1件も見つかりません。ログイン中の会員を返している{' '}
            <code>current_user</code> も同じです。
          </p>
          <h3>メソッドが定義されている場所を調べる</h3>
          <p>
            第9章で使った <code>source_location</code>{' '}
            は、コントローラーのメソッドにも使えます。Railsコンソールでコントローラーのインスタンスを作り、
            <code>method</code> にメソッドの名前を渡しました。
          </p>
          <CodeBlock
            lang="rb"
            title="bin/rails console（ファイルのパスの前半は省略）"
            code={`ReservationsController.new.method(:authenticate_user!).source_location
# => ["…/${devise.source.file}", ${devise.source.line}]`}
          />
          <p>
            定義していたのは、Deviseというgemでした。Deviseはログインやパスワードの再設定など、会員の認証に必要な機能をまとめたgemです。
            <code>bundle open devise</code>{' '}
            を実行すると、アプリが使っているバージョンのgemのファイルをエディターで開けます。表示された{devise.source.line}行目を読みます。
          </p>
          <CodeBlock
            lang="rb"
            title={devise.source.file}
            code={extractRegion(devise.lines.join(''))}
          />
          <p>
            <code>class_eval</code>{' '}
            は次の行から始まる文字列をRubyのコードとして実行するメソッドです。文字列の中では、メソッドの名前が{' '}
            <code>{'authenticate_#{mapping}!'}</code> と書かれています。<code>config/routes.rb</code> に{' '}
            <code>devise_for :users</code> と書くと、Deviseは <code>mapping</code> の位置に <code>user</code>{' '}
            を入れてメソッドを定義します。gemの中を <code>authenticate_user!</code>{' '}
            で検索しても見つからないのはこのためです。<code>warden</code>{' '}
            はログイン状態の保存と確認のためにDeviseが使っている別のgemです。
          </p>
          <h3>どのアプリにもある5つの処理</h3>
          <p>
            認証の処理は、会員の照合、ログイン状態の保存、リクエストごとの確認、未ログインのときのレスポンス、ログアウトの5つに分けて探せます。Railsにはこの5つをアプリの中に作るコマンドもあり、認証ジェネレーターと呼ばれます。実習では、この章で書いたコード、認証ジェネレーターで作ったアプリ、Deviseを入れたアプリに同じ操作をした記録を比べられます。
          </p>
          {show('3つの実装でログインする', () => setStep('login'))}
          <p>
            ログイン状態の保存先が違います。この章のコードは <code>logins</code>、認証ジェネレーターは{' '}
            <code>sessions</code>{' '}
            テーブルに行を追加しました。Deviseは行を追加せず、会員IDなどの値をCookieのセッションに保存しています。操作を「ログイン後」に変えると、次のリクエストで会員を取得するSQLも比べられます。
          </p>
          <Rows
            label="5つの処理が書いてあるファイルとメソッド"
            columns={['探す処理', 'この章のコード', '認証ジェネレーター', 'Devise']}
            rows={processes}
          />
          <p>
            未ログインのときに認証ジェネレーターとDeviseが返した302は、第9章の303と同じように、別のURLを開かせるステータスコードです。レスポンスはリクエストの形式でも変わります。JSONを求めるリクエストに、Deviseは
            {devise.json.status}とエラーの内容を返しました。認証ジェネレーターのコードはJSONにも{authData.apps.generated.json.status}
            を返すので、APIを追加するときは <code>request_authentication</code> を書き換えます。作られたコードは次の節で読みます。
          </p>
          <h3>Deviseがセッションに保存する値を読む</h3>
          <p>
            次に、会員サイトのモデルを開きます。Deviseの設定は <code>devise</code> の行にまとめて書かれています。
          </p>
          <CodeBlock lang="rb" title="app/models/user.rb" code={extractRegion(clubUser, 'modules')} />
          <p>
            Deviseの機能はモジュールに分かれていて、ここに書いた機能だけが有効になります。この5つは順に、会員の照合、会員登録、パスワードの再設定、ログインの維持、メールアドレスとパスワードのバリデーションです。連続して失敗したアカウントをロックする{' '}
            <code>:lockable</code> や、メールアドレスが本人のものかを確認する <code>:confirmable</code> も追加できます。
          </p>
          {show('Deviseで再設定した後に、元の端末で開く', () => setStep('after_reset'))}
          <p>
            Deviseは会員IDのほかに、ダイジェストの先頭の29文字をセッションに保存します。bcryptのダイジェストは、計算の方法を表す7文字、ソルトの22文字、計算した結果の31文字を並べた文字列です。セッションに入るのはソルトまでで、計算した結果は入りません。
          </p>
          <p>
            次のリクエストでは、会員IDで会員を検索し、セッションの値が今のダイジェストの先頭と同じかを確認します。パスワードを変えるとソルトも変わるので、ほかの端末ではログインし直しになりました。ログイン記録のテーブルがなくても、すべての端末を無効にできます。その代わり、1台だけをログアウトさせることや、ログイン中の端末を一覧に表示することは、Deviseだけではできません。必要なら、この章の <code>logins</code> のようなテーブルを追加します。
          </p>
          <h3>退会した会員のログインを無効にする</h3>
          <p>
            最初の依頼に戻ります。<code>users</code> テーブルには、退会した日時を保存する <code>withdrawn_at</code>{' '}
            というカラムがあります。Deviseはこのカラムを確認しないので、ログイン中のブラウザには
            {devise.withdrawn.status}を返していました。削除するログイン記録もないので、確認の条件を増やします。
          </p>
          <CodeBlock lang="rb" title="app/models/user.rb" code={extractRegion(fixedUser, 'active')} />
          <p>
            <code>active_for_authentication?</code>{' '}
            は、ログインのときと、その後のリクエストのたびにDeviseが呼び出すメソッドです。Deviseが用意したメソッドを{' '}
            <code>super</code>{' '}
            で呼び出し、退会していないという条件を加えました。修正した後は、ログイン中のブラウザも新しいログインも、ログイン画面へリダイレクトされました。
          </p>
          <p>
            この章のコードや認証ジェネレーターのアプリでは、退会の処理でその会員のログイン記録を削除し、照合の対象からも退会した会員を除きます。記録を削除するだけだと、もう一度ログインできます。照合を変えるだけだと、ログイン中の端末が残ります。
          </p>
        </>
        <>
          <h2>機材の貸し出しアプリを引き継ぐ前に確認すること</h2>
          <p>
            写真クラブの事務局は撮影機材の貸し出しを別のRailsアプリで管理しています。このアプリの保守も頼まれました。Gemfileに{' '}
            <code>devise</code> はなく、ログインの処理は認証ジェネレーターで作られています。
          </p>
          <p>
            <code>bin/rails generate authentication</code>{' '}
            は、Rails 8.0で追加されたコマンドです。実行すると、モデル、コントローラー、ビュー、マイグレーションがアプリの中に作られます。
          </p>
          <CodeBlock lang="txt" title="作られたファイル（テスト、メール、WebSocketのファイルは省略）" code={generatedFiles} />
          <h3>リクエストごとの確認</h3>
          <p>
            最初に開くのは <code>authentication.rb</code> です。中のメソッドは <code>ApplicationController</code> に追加された{' '}
            <code>include Authentication</code>{' '}
            の行によって、すべてのコントローラーで使えるようになります。この仕組みは第28章で説明します。
          </p>
          <CodeBlock
            lang="rb"
            title="app/controllers/concerns/authentication.rb（リクエストごとの確認）"
            code={checkCode}
          />
          <p>
            <code>require_authentication</code> が、この章の <code>require_account</code> に当たります。
            <code>resume_session</code> はCookieの <code>session_id</code> と同じIDの行を <code>sessions</code>{' '}
            テーブルから検索し、<code>Current.session</code> に入れます。<code>||=</code> は、左側が <code>nil</code>{' '}
            のときだけ右側の値を代入する書き方です。行が見つからなければ、<code>request_authentication</code>{' '}
            が、開こうとしたURLをセッションに保存してからログイン画面へリダイレクトします。ログインに成功すると、保存したURLの画面が開きます。
          </p>
          {show('ログインした後の画面を開く', () => setStep('open'))}
          <p>
            「認証ジェネレーター」の列では <code>sessions</code> の行を検索してから、その行の <code>user_id</code>{' '}
            で会員を取得しています。この章で書いたコードと同じ順番です。
          </p>
          <p>
            <code>Current</code> は1件のリクエストを処理している間だけ値を保持するオブジェクトです。
            <code>Current.session</code> は <code>sessions</code> テーブルの行を表し、Cookieのセッションを読み書きする{' '}
            <code>session</code> とは別のものです。名前が似ているので、読むときに区別してください。
          </p>
          <h3>ログインとログアウト</h3>
          <CodeBlock
            lang="rb"
            title="app/controllers/concerns/authentication.rb（ログインとログアウト）"
            code={loginCode}
            caption="長い行は、表示するために途中で改行しました。"
          />
          <p>
            <code>start_new_session_for</code> は、ブラウザの種類を表す <code>user_agent</code> と接続元の{' '}
            <code>ip_address</code> を付けてログイン記録の行を追加し、そのIDをCookieに保存します。<code>tap</code>{' '}
            は作成した行をブロックに渡してから、同じ行を返すメソッドです。<code>signed</code>{' '}
            を付けて保存したCookieは、ブラウザの側で書き換えると無効になります。<code>permanent</code>{' '}
            はCookieの期限を20年後にし、<code>httponly</code> はJavaScriptからCookieを読めないようにします。
            <code>same_site</code> は別のサイトからのリクエストにCookieを付ける条件を決める設定で、第17章で説明します。
          </p>
          <h3>引き継いだときに確認する3つのこと</h3>
          <p>
            1つ目はログインの期限です。<code>sessions</code>{' '}
            テーブルに期限のカラムはなく、ログアウトするまでログインが続きます。この章の <code>logins</code> のように期限を決めるなら、カラムを追加し、確認する処理に条件を加えます。
          </p>
          <p>
            2つ目は <code>allow_unauthenticated_access</code>{' '}
            を書いたコントローラーです。生成されたコードはすべての画面でログインを必須にし、これを書いた画面だけをログインなしで公開します。Deviseのアプリでも、
            <code>ApplicationController</code> に <code>before_action :authenticate_user!</code>{' '}
            を書き、公開する画面だけ <code>skip_before_action</code>{' '}
            で外すと、新しい画面を作るときの書き忘れを防げます。
          </p>
          <p>
            3つ目はパスワードを再設定するコードです。Rails 8.1で作ると、新しいパスワードを保存した後に本人のログイン記録をすべて削除するコードになります。
          </p>
          <CodeBlock
            lang="rb"
            title="app/controllers/passwords_controller.rb（Rails 8.1で作ったコード）"
            code={updateCode}
            caption="長い行は、表示するために途中で改行しました。"
          />
          {show('別の端末でパスワードを再設定する', () => setStep('reset'))}
          <p>
            「認証ジェネレーター」の列ではパスワードを更新した後に <code>sessions</code>{' '}
            の行を2件とも削除しています。
          </p>
          <p>
            Rails 8.0が作る <code>update</code> には <code>@user.sessions.destroy_all</code>{' '}
            の行がありません。この行を消して試すと、パスワードを再設定した後も、ほかの端末はログインしたままでした。作られたコードはRailsを更新しても変わらないので、8.0で作ったアプリにはこの行を自分で追加します。
          </p>
        </>
        <>
          <h2>先月の再設定メールのリンクが使えるかを調べる</h2>
          <p>
            写真クラブの会員サイトについて、担当者からもう1つ相談がありました。事務所の共有のパソコンに、先月届いたパスワード再設定のメールが残っています。誰かがリンクを開いて、パスワードを変えてしまわないかという相談です。
          </p>
          <p>
            再設定用のリンクを開いた人は、今のパスワードを知らなくても新しいパスワードを設定できます。会員IDのような番号だけをURLに入れると、番号を変えて他人のパスワードまで変えられます。そこで、ほかの人が作れない文字列を入れます。この文字列をトークンと呼びます。
          </p>
          <p>
            メールを後から見た人に使われないように、トークンには短い有効期限を設け、一度使ったら無効にします。認証ジェネレーターと、会員サイトが使っているDeviseが、この2つをどう実現しているかを調べます。
          </p>
          <h3>認証ジェネレーターのトークン</h3>
          <p>
            認証ジェネレーターのアプリでは、入力画面を表示する前と新しいパスワードを保存する前に、次のメソッドを呼び出します。
          </p>
          <CodeBlock
            lang="rb"
            title="app/controllers/passwords_controller.rb"
            code={linkCode}
            caption="長い行は、表示するために途中で改行しました。"
          />
          <p>
            <code>find_by_password_reset_token!</code>{' '}
            はトークンから会員を検索し、無効なトークンなら例外を発生させます。<code>rescue</code>{' '}
            の下の行は、この例外が発生したときだけ実行され、再設定を申請する画面へ移ります。
          </p>
          {show('期限を過ぎたリンクを使う', () => setLink('expired'))}
          <p>
            期限は作ってから15分です。15分たったリンクを開くと入力画面は表示されず、新しいパスワードを直接送信しても変わりませんでした。トークンの入ったURLはRailsのログにもそのまま残っていましたが、期限が短ければ、後でログを読んだ人には使えません。
          </p>
          <p>
            このトークンは <code>has_secure_password</code> を書いたモデルで <code>password_reset_token</code>{' '}
            を呼び出すと作れます。中には会員ID、期限、ソルトの最後の10文字などが入り、署名が付いています。署名は、サーバーだけが持つ鍵を使って中身から計算した値です。会員IDや期限を書き換えると、署名と一致しなくなります。
          </p>
          <p>
            <code>password_reset_token</code> はRails 8.0で追加されました。7.1と7.2のアプリでは第54章で使う{' '}
            <code>generates_token_for</code> に期限とソルトを指定すると、同じ仕組みのトークンを作れます。
          </p>
          {show('一度使ったリンクをもう一度使う', () => setLink('used'))}
          <p>
            「既存アプリの認証」の節で見たように、パスワードを変えるとソルトも変わります。トークンに入っているソルトと一致しなくなるので、同じリンクはもう使えません。使ったかどうかを保存するカラムは不要です。
          </p>
          <h3>Deviseのトークン</h3>
          <p>
            Deviseはランダムなトークンをメールで送り、<code>users</code> テーブルの <code>reset_password_token</code>{' '}
            にはハッシュ値だけを保存します。テーブルを読まれても、ハッシュ値からリンクを作ることはできません。作った日時は{' '}
            <code>reset_password_sent_at</code> に保存し、パスワードを変えると両方のカラムを <code>NULL</code>{' '}
            に戻します。期限は <code>reset_password_within</code> で決まり、会員サイトの設定はデフォルトの
            {devise.links.hours}時間のままでした。
          </p>
          <p>
            担当者には、先月のリンクではパスワードを変えられないと答えられます。ただし、答える前にリンクを開いてみるだけでは、確認したことになりません。
          </p>
          {show('期限を過ぎたリンクの記録に戻す', () => setLink('expired'))}
          <p>
            Deviseは期限を過ぎたリンクでも入力画面を表示しました。トークンを調べるのは、新しいパスワードが送信されたときだからです。画面が表示されただけでは、リンクが有効かどうかは分かりません。開発環境で、新しいパスワードを送信した結果まで確認します。
          </p>
          <p>
            担当者からは続けてもう1つ相談が届きました。次の節ではほかのサービスから漏れたパスワードへの備えを考えます。
          </p>
        </>
        <>
          <h2>ほかのサービスから漏れたパスワードへの備え</h2>
          <p>
            写真クラブの会員の多くが使っているカメラの通販サイトから、メールアドレスとパスワードが漏れました。担当者の相談は「会員サイトも危ないでしょうか」というものです。漏れたのは通販サイトの情報で、会員サイトの情報ではありません。それでも、同じメールアドレスとパスワードを会員サイトにも登録している人がいれば、漏れた情報を手に入れた人がその会員としてログインできます。
          </p>
          <p>
            漏れたメールアドレスとパスワードの組をほかのサービスで次々に試す攻撃を、パスワードリスト攻撃と呼びます。担当者からは「5回続けて間違えた会員をロックする」「3か月ごとに全員のパスワードを変えてもらう」という2つの案も出ました。ロックは開発環境で試し、定期的な変更は公的な指針で調べます。
          </p>
          <h3>2種類の攻撃を試す</h3>
          <p>
            会員サイトに5人の会員を登録し、2種類の攻撃を試しました。1つはよく使われるパスワードを1人に20個まで順番に試す攻撃です。もう1つがパスワードリスト攻撃で、漏れた組を1人に1回だけ試します。実習の最初の表は今の設定での結果です。通販サイトと同じパスワードを使っていた3人は、1回でログインされました。
          </p>
          {show('5回続けて間違えたらロックする', () => setGuard('lock'))}
          <p>
            ロックすると、順番に試す攻撃は5回で止まります。ところが、漏れた組を試した結果は変わりません。正しいパスワードを1回送るだけなので、間違えた回数が増えないからです。さらに、ロックされた5人は自分で正しいパスワードを入力してもログインできなくなりました。会員のメールアドレスを知っている人なら、わざと5回間違えてその会員をロックさせることもできます。ロックが解除されるのは、届いたメールのリンクを開いたときか、1時間たったときです。
          </p>
          <p>
            会員ごとではなく接続元のIPアドレスごとに回数を数えれば、1人に1回ずつ試す攻撃も途中で止められます。ただし、接続元を変えながら試されると止められません。回数を制限する方法は第17章で見て、第53章でログインの処理に付けます。
          </p>
          {show('15文字以上のパスワードだけを受け付ける', () => setGuard('length'))}
          <p>
            「認証とパスワード」の節で見た15文字の下限も試しました。短いパスワードを使っていた伊藤さんと佐藤さんは登録のときにエラーになり、別のパスワードを選びました。青木さんと小林さんのパスワードは15文字以上なので、通販サイトと同じものを登録できます。どれだけ長くても、漏れたパスワードをそのまま送られれば一致します。
          </p>
          <p>
            3か月ごとに変えてもらっても、漏れたパスワードは次に変える日まで使えます。アメリカの国立標準技術研究所（NIST）の指針は定期的な変更を求めてはならないとし、漏れた証拠があるときに変えさせるよう定めています。変える日が決まっていると、末尾の数字を1つ増やすような、推測しやすい変え方をする人が多いからです。総務省の案内でも、定期的な変更は不要とされています。
          </p>
          <h3>漏えいしたパスワードの一覧との照合</h3>
          <p>
            過去に漏れたパスワードを集め、同じものが使われないように公開しているサービスがあります。その1つのPwned Passwordsでは、あるパスワードが漏れたデータの中に何回見つかったかを無料のAPIで調べられます。会員登録や再設定のときに照合すれば、漏れたことのあるパスワードを受け付けないようにできます。NISTの指針もパスワードを決めるときに、漏れたものやよく使われるものの一覧と照合するよう定めています。
          </p>
          <p>
            照合のためでも、会員のパスワードを外部のサービスに送るわけにはいきません。そこで、SHA-1という方法でハッシュ化し、先頭の5文字だけを送ります。SHA-1のハッシュ値は0〜9とA〜Fを使った40文字の値です。
          </p>
          <CodeBlock
            lang="txt"
            title="ilovephotography を調べたときの通信（2026年12月26日）"
            code={exchange}
          />
          <p>
            返ってきたのは、同じ5文字で始まるハッシュ値の一覧です。残りの35文字と、見つかった回数が1行ずつ並んでいます。会員サイトは自分で計算した残りの35文字がこの中にあるかを調べます。<code>ilovephotography</code>{' '}
            は{lookup.count.toLocaleString('ja-JP')}回見つかっていました。同じ5文字で始まるハッシュ値は{lookup.lines.toLocaleString('ja-JP')}
            個あるので、Pwned Passwordsの側ではどのパスワードを調べているのかが分かりません。
          </p>
          <Hint>
            SHA-1は計算が速く、大量に試すのを難しくできないので、会員のパスワードの保存には使えません。保存にはこれまでどおりbcryptを使います。
          </Hint>
          <p>
            この処理はpwnedというgemにまとめられていて、モデルにバリデーションを1つ加えると使えます。
          </p>
          <CodeBlock lang="rb" title="app/models/user.rb" code={leakedUser} />
          <p>
            <code>not_pwned</code> はこのgemが追加するバリデーションで、一覧にあるパスワードなら <code>message</code>{' '}
            の文をエラーに加えます。<code>open_timeout</code> と <code>read_timeout</code>{' '}
            は、接続とレスポンスを待つ秒数です。指定しないとどちらも60秒なので、Pwned Passwordsに障害が起きている間は会員登録がなかなか終わりません。何も返さないサーバーに接続させて試すと、
            {silent.seconds}秒後に照合をあきらめ、会員を登録しました。照合できなければ登録もエラーにする設定（<code>on_error: :invalid</code>
            ）もありますが、会員サイトでは外部のサービスの障害で会員登録を止めないほうを選びました。
          </p>
          <p>
            このバリデーションは、テストで会員を作るたびに外部のサービスへ接続します。テストでは第58章で使うWebMockなどで、決めたレスポンスを返すようにします。
          </p>
          {show('登録のときに照合する', () => setGuard('leaked'))}
          <p>
            青木さん、伊藤さん、佐藤さんは登録のときにエラーになり、別のパスワードを選びました。小林さんのパスワードはまだ一覧にありません。漏れたばかりのパスワードは一覧に加わるまで見つけられません。
          </p>
          <h3>登録済みの会員のパスワードを調べる</h3>
          <p>
            バリデーションを加えても、登録済みの会員のパスワードは変わりません。保存してあるのはbcryptのダイジェストなので、一覧と照合することもできません。パスワードそのものが届くのはログインのときです。<code>Devise::SessionsController</code>{' '}
            を継承したコントローラーを作り、ルートの <code>devise_for</code> に指定して、ログインのときに照合します。
          </p>
          <CodeBlock lang="rb" title="config/routes.rb（一部）" code={extractRegion(clubRoutes, 'sessions')} />
          <CodeBlock lang="rb" title="app/controllers/users/sessions_controller.rb" code={leakedSessions} />
          <p>
            Deviseの <code>create</code>{' '}
            はログインに成功すると、渡されたブロックを実行します。一覧にあるパスワードなら、ログアウトさせてから再設定のメールを送り、<code>return</code>{' '}
            で <code>create</code> を終えます。<code>flash.clear</code>{' '}
            は、Deviseが先に設定した「ログインしました」という通知を消すための行です。<code>leaked?</code>{' '}
            は照合できなかったときに <code>false</code> を返すので、Pwned Passwordsに障害が起きていてもログインできます。
          </p>
          <p>
            ログインさせたままパスワードの変更画面を開くと、漏れた組を試した他人も新しいパスワードを決められます。登録済みのメールアドレスに再設定のリンクを送れば、受け取れるのは本人です。
          </p>
          {show('ログインのときに照合する', () => setGuard('login'))}
          <p>
            青木さん、伊藤さん、佐藤さんは登録済みのパスワードのままですが、どちらの攻撃でも会員の画面は開かれませんでした。認証ジェネレーターのアプリなら、<code>authenticate_by</code>{' '}
            が会員を返した後、<code>start_new_session_for</code> を呼び出す前に照合します。
          </p>
          <h3>会員への連絡と多要素認証</h3>
          <p>
            実習で比べた5つの設定のどれでも、小林さんのアカウントへのログインは防げませんでした。そこで、通販サイトと同じパスワードを使っていたら変えてほしいと、今日のうちに会員全員へ知らせます。メールのパスワードも同じなら、先にそちらを変えてもらいます。再設定のメールを他人に読まれるからです。
          </p>
          <p>
            管理者のように全員の情報を開けるアカウントでは、多要素認証も使います。多要素認証とは、パスワードに加えて別の方法でも本人かどうかを確認する仕組みです。スマートフォンのアプリに表示される6桁の数字を入力する方法などがあり、パスワードが漏れただけではログインされません。数字を確認する処理は会員の照合とログイン状態の保存の間に入れます。先に保存すると、数字を入力していない人も会員の画面を開けてしまうからです。認証ジェネレーターにもDeviseにもこの機能はないので、第93章で作ります。
          </p>
          <Decision
            label="90日ごとの変更を求める取引先"
            hint="会社向けの勤怠管理サービスを開発しています。導入を検討している会社から届いた確認表に「パスワードは90日ごとに変更させること」という項目がありました。どう答えますか。"
            options={[
              [
                '90日ごとに変更を求める機能を作る',
                '項目は満たせますが、末尾の数字だけを変えたパスワードが増え、漏れたパスワードも最長で90日間使えます。ほかの会社のユーザーにも同じ手間がかかります。',
                false,
              ],
              [
                '代わりの対策と、その根拠を書いて答える',
                '漏えいしたパスワードの一覧との照合、15文字以上の下限、多要素認証を挙げ、NISTの指針と総務省の案内を添えます。それでも相手の社内の規則で変更が必要なら、その会社のユーザーだけを対象にした機能の費用を見積もります。',
                true,
              ],
            ]}
          />
          <p>
            次の節では担当者から届いたほかの依頼を、Deviseの設定で実現します。その後で、新しいアプリの認証を何で作るかを選びます。
          </p>
        </>
        <>
          <h2>変えたい動作からDeviseの設定を探す</h2>
          <p>会員サイトの動作を変える依頼も3つ届いています。</p>
          <ul>
            <li>30分間操作がなければ、自動でログアウトしてほしい</li>
            <li>ログインしたら、予約の一覧を開いてほしい</li>
            <li>会員登録のときに、名前も入力してもらいたい</li>
          </ul>
          <p>Deviseを使うアプリでは、何を変えるかによって開くファイルが決まっています。</p>
          <Rows
            label="Deviseの設定を書く場所"
            columns={['変えたいこと', '開く場所']}
            rows={[
              ['使う機能を増やす、減らす', 'app/models/user.rb の devise の行'],
              ['パスワードの文字数、再設定用のリンクの期限', 'config/initializers/devise.rb の password_length、reset_password_within'],
              ['操作がないときの期限、失敗できる回数', 'config/initializers/devise.rb の timeout_in、maximum_attempts'],
              ['ログイン後に表示する画面', 'ApplicationController に after_sign_in_path_for を書く'],
              ['会員登録で受け取る項目', 'ApplicationController で devise_parameter_sanitizer に加える'],
              ['ログイン画面のHTML', 'bin/rails generate devise:views で app/views/devise にコピーしてから直す'],
              ['ログインや会員登録の処理', 'Deviseのコントローラーを継承し、ルートの devise_for に controllers: で指定する'],
              ['URLに対応するコントローラー', 'bin/rails routes -g sign_ で調べる'],
            ]}
          />
          <h3>操作がないときの期限を付ける</h3>
          <p>
            <code>timeout_in</code> は操作がないときの期限で、モデルの <code>devise</code> の行に <code>:timeoutable</code>{' '}
            を加えると使われます。
          </p>
          <CodeBlock lang="rb" title="config/initializers/devise.rb（一部）" code="config.timeout_in = 30.minutes" />
          <p>
            実習の最初の表に、期限を付ける前と後の結果を並べました。操作がないまま31分たつと、ログイン画面に移ります。ところが、ログイン画面で「ログインしたままにする」を選んだ人は、31分たっても一覧を開けます。この欄を選ぶと、
            {rememberDays}日間有効な <code>remember_user_token</code>{' '}
            というCookieも保存され、Deviseはこの人を期限の対象から外すからです。共有のパソコンのための依頼なら、<code>:rememberable</code>{' '}
            も外すかどうかを担当者に確認します。
          </p>
          <p>
            前の節で試したロックも手順は同じです。モデルに <code>:lockable</code> を加え、<code>maximum_attempts</code>{' '}
            に回数を書きます。ただし、失敗した回数などは <code>users</code> テーブルに保存するので、
            <code>failed_attempts</code>、<code>unlock_token</code>、<code>locked_at</code>{' '}
            の3つのカラムも追加します。Deviseが作ったマイグレーションには、この3つを追加する行がコメントで書いてあります。
          </p>
          <h3>ログインした後の画面を変える</h3>
          <p>
            ログインした後は <code>after_sign_in_path_for</code>{' '}
            が返すURLに移ります。会員サイトではトップページだったので、予約の一覧に変えます。
          </p>
          <CodeBlock
            lang="rb"
            title="app/controllers/application_controller.rb（ログインした後の画面）"
            code={extractRegion(clubApplication, 'landing')}
          />
          {show('ログインした後の画面を比べる', () => setRequest('landing'))}
          <p>
            Deviseは、ログインしていない人が開こうとしたURLをセッションに保存しています。<code>stored_location_for</code>{' '}
            はそのURLを取り出すメソッドです。<code>reservations_path</code>{' '}
            だけを返すように書くと、メールのリンクから予約の詳細を開いた人まで、ログインした後に一覧へ移ってしまいます。
          </p>
          <h3>会員登録で名前も保存する</h3>
          <p>
            <code>users</code> テーブルに <code>name</code>{' '}
            カラムを追加し、<code>bin/rails generate devise:views</code> でコピーした会員登録の画面に名前の欄を足しました。登録は成功しますが、名前が保存されません。Deviseのコントローラーも第8章で見たStrong
            Parametersで、受け取る項目を許可したものだけに絞っているからです。
          </p>
          <CodeBlock
            lang="rb"
            title="app/controllers/application_controller.rb（受け取る項目）"
            code={extractRegion(clubApplication, 'name')}
          />
          {show('名前の保存を許可した結果を見る', () => setRequest('name'))}
          <p>
            <code>:sign_up</code> は会員登録の画面を表します。登録した後の変更画面でも名前を受け取るなら、<code>:account_update</code>{' '}
            にも同じ行を書きます。<code>if: :devise_controller?</code> は、Deviseのコントローラーのときだけ実行するという条件です。
          </p>
          <h3>新しいアプリでの選び方</h3>
          <p>
            写真クラブの2つのアプリは、認証の作り方が違っていました。新しいアプリを作るときは、必要な機能から選びます。
          </p>
          <Rows
            label="認証の作り方の選び方"
            columns={['作り方', '選ぶ場合', '続けて必要になること']}
            rows={[
              [
                '認証ジェネレーター',
                'メールアドレスとパスワードだけでログインできればよい',
                '会員登録、パスワードの文字数の制限、ログインの期限、アカウントのロックは自分で書く。作られたコードは、Railsを更新しても変わらない',
              ],
              [
                'Devise',
                'メールアドレスの確認やロックなど、複数の機能が必要',
                'gemを更新して修正を取り込む。画面の流れを大きく変えると、上書きするコードが増える',
              ],
              ['すべて自分で書く', 'どちらにも合わない要件がある', '5つの処理をすべて設計し、テストする'],
            ]}
          />
          <p>
            ふだんは認証ジェネレーターを選びます。コードがアプリの中にあり、ここまでに読んだ範囲で動作を説明できるからです。必要な機能がいくつもDeviseのモジュールにあるなら、自分で書いて直し続けるより、Deviseを選びます。DeviseのREADMEは初めてRailsアプリを作る人に、先に自分で認証を書いて仕組みを理解することを勧めています。自分で書く場合もハッシュ化と照合には{' '}
            <code>has_secure_password</code> と <code>authenticate_by</code> を使います。
          </p>
          <p>
            すでに動いている認証は、書き方が好みに合わないという理由では置き換えません。置き換えると、全員がログインし直しになり、再設定のリンクやカラムの名前も変わります。GoogleやLINEなど、ほかのサービスのアカウントを使うログインと、パスワードの代わりに使うパスキーは第93章で扱います。
          </p>
          <Decision
            label="なくしたノートPCのログイン"
            hint="Rails 8.1の認証ジェネレーターで作った備品管理アプリがあります。社員が、ログインしたままのノートPCを電車に忘れました。同じ社員のスマートフォンは仕事で使っている最中です。どう対応しますか。"
            options={[
              [
                '社員情報の画面で、パスワードを別の値に変える',
                'ノートPCはログインしたままです。ほかの端末のログイン記録を削除しているのは、再設定の画面を処理する PasswordsController です。別の画面でパスワードだけを更新すると、この削除は実行されません。',
                false,
              ],
              [
                'sessionsテーブルから、ノートPCの行を削除する',
                '次のリクエストから、ノートPCだけがログイン画面に移ります。行には ip_address、user_agent、created_at があるので、ノートPCの行を選べます。見分けられないときは、その社員の行をすべて削除し、スマートフォンでログインし直してもらいます。',
                true,
              ],
            ]}
          />
          <p>
            第14章ではイベント予約サービスに戻ります。ログインしている人が誰かは分かるようになったので、次はその人が開いてよい予約かどうかを確認します。
          </p>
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
  const { panel, show } = usePanel()
  const [writing, setWriting] = useState<Writing>('scattered')
  const [pundit, setPundit] = useState<PunditView>({ person: 'staff', operation: 'update', verify: false })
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
      <Panel ref={panel} shared={tab < 3}>
        {tab === 3 ? (
          <PermissionLab writing={writing} select={setWriting} />
        ) : tab === 4 ? (
          <PunditLab view={pundit} select={setPundit} />
        ) : (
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
        )}
      </Panel>
      <Reading id="14" tab={tab}>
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
            実習の表で「天体観測会の主催者」の行を見てください。名簿は200ですが、予約の詳細と名前の変更は404です。次に「写真教室の主催者」の行を見ましょう。同じ主催者でも担当するイベントが違うので、天体観測会の名簿は開けません。
          </p>
          <p>
            もし「主催者かどうか」だけで判定すると、写真教室の主催者も天体観測会の名簿を開けてしまいます。主催者が自分のイベントに参加者として申し込むこともあります。その場合、自分の予約の詳細は開けますが、ほかの参加者の予約の詳細は開けません。誰が、どの予約やイベントに、どの操作をするのかを組み合わせて判定します。
          </p>
          <h3>許可する操作だけを書き出す</h3>
          <p>
            権限を決めるときは、許可する操作を書き出し、書いていない操作はすべて拒否します。必要な操作を書き忘れても、使えない人から連絡が来るので直せます。反対に、禁止する操作を書き出す方法では、後から追加した操作を書き忘れると全員に許可してしまいます。許可しすぎても操作する人は困らないので、間違いに気づくのも遅れます。
          </p>
          <p>
            主催者と相談するときは、実習のように人と操作を並べた表を用意し、空欄をなくしてから実装します。この表は後でテストを書くときにもそのまま使えます。
          </p>
          <Decision
            label="図書館の職員に許可する操作"
            hint="市の図書館の予約サイトで、窓口の職員から「電話で頼まれた予約の取り消しを、本人の代わりに行いたい」と相談されました。職員にどこまで許可しますか。"
            options={[
              [
                '利用者のパスワードを聞き、代わりにログインする',
                '記録には利用者本人の操作として残るので、職員が取り消したことが分かりません。電話でパスワードを伝える習慣ができると、職員を名乗る相手にも教えてしまいます。職員は自分のアカウントでログインし、許可された操作だけを行います。',
                false,
              ],
              [
                '予約の取り消しだけを許可し、操作した職員を記録する',
                '必要な操作だけを許可する方法です。誰が取り消したかを残しておけば、「取り消した覚えがない」という問い合わせにも答えられます。取り消しに要らない貸し出しの履歴は職員の画面に表示しません。',
                true,
              ],
              [
                '利用者と同じ操作をすべて許可する',
                '取り消しはできますが、貸し出しの履歴を見ることや、新しい予約を入れることまで許可されます。職員のパスワードが1人分漏れただけで、すべての利用者の情報を読まれるおそれがあります。ほかの操作は必要になったときに理由を確認して追加します。',
                false,
              ],
            ]}
          />
        </>
        <>
          <h2>ログイン中のアカウントのデータだけを検索する</h2>
          <p>
            第7章ではURLのイベントIDだけでイベントを検索しました。予約でも同じように{' '}
            <code>Reservation.find(params[:id])</code>{' '}
            と書くと、全員の予約が検索対象になります。そこで、第13章で認証したアカウントの予約だけを検索対象にします。
          </p>
          <CodeBlock
            lang="rb"
            title="app/controllers/reservations_controller.rb"
            code={extractRegion(service, 'access')}
            caption="show は予約の詳細、roster は名簿を返すアクションです。"
          />
          <p>
            <code>@account</code> はログイン中のアカウントで、<code>@account.reservations</code>{' '}
            は本人の予約だけを検索します。ここから予約番号1を検索すると、青木さんなら見つかり、伊藤さんなら見つかりません。
          </p>
          <p>
            <code>roster</code>{' '}
            は第11章の名簿を、イベントの主催者だけが取得できるように作り直したアクションです。まず{' '}
            <code>hosted_events</code>{' '}
            で、ログイン中のユーザーが主催するイベントだけを検索します。次に、<code>confirmed</code>{' '}
            で予約中のレコードに絞り、<code>order(:id)</code> で予約番号順に並べます。<code>confirmed</code>{' '}
            は予約のモデルに定義した検索条件で、キャンセルした予約を除きます。予約の状態を保存するカラムは第16章で追加します。最後の{' '}
            <code>pluck(:id, :name)</code>{' '}
            は予約番号と名前の値だけを取得するメソッドです。<code>render json:</code>{' '}
            は、取得した値をJSONというデータ形式で返します。
          </p>
          <p>
            予約番号1が検索範囲にない場合は、第7章と同じように <code>find</code>{' '}
            が例外を発生させるので、404を返します。その予約番号が実在するかどうかを相手に知らせないように、存在しない予約番号のときと同じレスポンスにしています。
          </p>
          <h3>アクションの前にログインを確認する</h3>
          <p>
            <code>@account</code> に値を入れているのは、第13章で作った <code>require_account</code>{' '}
            です。どのアクションでも最初に実行するために、コントローラーの先頭で <code>before_action</code> に指定します。
          </p>
          <CodeBlock
            lang="rb"
            title="app/controllers/reservations_controller.rb"
            code={`class ReservationsController < MemberController
  before_action :require_account`}
          />
          <p>
            Railsは <code>show</code> や <code>roster</code> を呼び出す前に、毎回 <code>require_account</code>{' '}
            を呼び出します。未ログインなら <code>require_account</code> の <code>head 401</code>{' '}
            でレスポンスが決まります。<code>before_action</code>{' '}
            のメソッドでレスポンスが決まると、Railsはその後のアクションを呼び出さないので、<code>show</code>{' '}
            は実行されません。アクションごとに、ログインを確認して <code>return</code> するコードを書く必要はありません。
          </p>
          <p>
            <code>before_action :require_account, only: [:show]</code>{' '}
            のように、確認するアクションだけを指定することもできます。ただし、後から追加したアクションの名前を書き忘れると、ログインしていない人にも公開されます。ふだんはすべてのアクションで確認し、公開してよいアクションだけを{' '}
            <code>skip_before_action :require_account, only: [:index]</code> のように外します。
          </p>
          <p>
            第12章で作ったイベントの編集画面も、公開する前に同じ方法で直します。<code>EventsController</code>{' '}
            では募集ページの <code>show</code> だけをログインなしで公開し、ほかのアクションでは{' '}
            <code>@account.hosted_events</code>{' '}
            からイベントを検索します。ほかの主催者のイベントは検索範囲にないので、編集画面のURLを開いても404になります。新しいイベントを{' '}
            <code>@account.hosted_events.new(event_params)</code> で作ると、作った人が主催者として保存されます。
          </p>
          <h3>変更できる項目も制限する</h3>
          <CodeBlock
            lang="rb"
            title="app/controllers/reservations_controller.rb"
            code={extractRegion(service, 'update')}
            caption="名前の変更を受け付ける update アクションです。"
          />
          <p>
            実習の表で「変更」の列の数字を選ぶと、<code>PATCH /reservations/1</code>{' '}
            というリクエストが表示されます。第12章の編集画面と同じく、<code>params.expect</code>{' '}
            で変更できる項目を絞っていて、受け取るのは名前だけです。変更した人の会員IDはフォームから受け取らず、ログイン中のアカウントから取得します。フォームの値を使うと、送信する人が別の会員のIDに書き換えられるからです。
          </p>
          <p>
            <code>change!</code>{' '}
            は名前の更新と変更履歴の追加をまとめて行うメソッドで、中身は第16章で読みます。<code>actor:</code> や{' '}
            <code>action:</code>{' '}
            は引数の名前です。名前を付けて渡すと、3つの値がそれぞれ何を表すかを、呼び出す側のコードでも読み取れます。成功したときは第13章のログインと同じ204を返します。
          </p>
        </>
        <>
          <h2>画面を使わずに送られるリクエスト</h2>
          <p>
            変更ボタンを本人の画面にだけ表示すれば、操作の間違いを減らせます。ただし、ボタンが表示されていなくても、同じURLに直接リクエストを送ることはできます。そのため、サーバー側でも権限を確認します。
          </p>
          <p>
            URLの予約番号を1つずつ変えて送れば、ほかの人の予約も試せます。サーバーが持ち主を確認せずに返してしまう不具合を、IDOR（Insecure Direct Object Reference）と呼びます。前の節の <code>Reservation.find(params[:id])</code>{' '}
            は、この不具合のあるコードです。
          </p>
          <p>
            攻撃する人だけがそのようなリクエストを送るわけではありません。たとえば主催者が交代した後も、前の主催者のブラウザにイベントの編集画面が開いたままなら、「更新する」のボタンからリクエストが届きます。画面を表示したときに権限があっても、リクエストが届いたときの権限をもう一度調べます。
          </p>
          <CodeBlock
            lang="rb"
            title="spec/requests/reservations_spec.rb"
            code={extractRegion(spec, 'denial')}
            caption="client はブラウザの代わりにリクエストを送るオブジェクト、visitor は伊藤さんのアカウントです。"
          />
          <p>
            伊藤さんの予約番号は2です。このテストでは予約番号1を指定すると404になってレスポンスボディが空であることと、予約番号2なら200で閲覧できることの両方を確認しています。拒否されることだけをテストすると、どの予約も開けない不具合を見落とします。
          </p>
          <h3>テストする人と操作の選び方</h3>
          <p>
            1つの操作につき、許可する人と拒否する人を最低1人ずつ選びます。拒否する人には間違えて許可しやすい相手を選びます。予約の詳細なら、同じイベントに参加している伊藤さんです。検索範囲を <code>@account.reservations</code>{' '}
            からイベント全体の予約に広げてしまうと、伊藤さんのテストは失敗しますが、写真教室の主催者のテストは成功したままです。名簿なら、別のイベントの主催者を選びます。
          </p>
          <p>
            変更する操作ではステータスコードだけでなくデータも確認します。更新した後で権限を調べるような間違いがあると、404を返していても名前は変わっているからです。サンプルアプリのテストでは、保存した名前と変更履歴の件数が変わらないことも確認しました。
          </p>
          <Hint>
            実習の表で「伊藤さん」の行の「変更」を選ぶと、追加された変更履歴が0件だったことを確認できます。
          </Hint>
        </>
        <>
          <h2>リンクを隠しても変更できてしまうとき</h2>
          <p>
            主催者から2つの相談がありました。1つは電話で連絡してきた参加者の名前を、名簿の画面から直したいという相談です。もう1つは当日の受付を手伝うスタッフにも名簿を見せたいという相談です。スタッフは名前を確認するだけで、変更はしません。この節ではスタッフを登録できる小さなアプリを作って試しました。第15章からのコードにはこの機能を含めません。
          </p>
          <p>
            1つ目の相談では会員のモデルに <code>manages?</code> を作り、イベントの主催者なら <code>true</code>{' '}
            を返すようにしました。名簿を開く <code>roster</code>、名簿に表示する「名前を変更」のリンク、編集画面の{' '}
            <code>edit</code>、保存する <code>update</code> で、この <code>manages?</code>{' '}
            を呼び出します。2つ目の相談では、スタッフも名簿を開けるように <code>manages?</code> の条件を増やしました。
          </p>
          <CodeBlock
            lang="rb"
            title="app/models/account.rb"
            code={extractRegion(policySetup, 'manages')}
            caption="self は、@account.manages?(event) と呼び出したときの @account を指します。staff? は、そのイベントの受付を手伝うスタッフとして登録されているかを調べるメソッドです。"
          />
          <p>
            すると、スタッフの名簿にも「名前を変更」のリンクが表示されました。そこで名簿のビューを開き、リンクを表示する条件だけを主催者に変えました。画面からリンクが消えたので、修正は終わったように見えます。
          </p>
          <CodeBlock lang="erb" title="app/views/reservations/roster.html.erb" code={rosterLink} />
          <p>
            実習の表でスタッフの行を見てください。編集画面のURLを直接開くと200が返り、変更のリクエストも204で保存されました。<code>edit</code>{' '}
            と <code>update</code> はスタッフにも <code>true</code> を返すようになった <code>manages?</code>{' '}
            を使い続けています。
          </p>
          <CodeBlock
            lang="rb"
            title="app/controllers/reservations_controller.rb"
            code={extractRegion(scatteredController, 'update')}
          />
          <h3>操作ごとに判定のメソッドを作る</h3>
          <p>
            原因は、担当者かどうかを調べる1つのメソッドを、名簿を見る操作と名前を変更する操作の両方に使ったことです。担当者の範囲を広げると、広げるつもりのなかった操作まで許可されます。そこで、名前を変更してよいかどうかを返すメソッドを1つ作り、リンクの表示にも、<code>edit</code> と{' '}
            <code>update</code> にも同じメソッドを使います。
          </p>
          <CodeBlock lang="rb" title="app/policies/reservation_policy.rb" code={extractRegion(reservationPolicy, 'policy')} />
          <p>
            誰がどの操作をしてよいかを判定するこのようなクラスを、ポリシーと呼びます。Railsの特別な機能は使っていません。<code>new</code>{' '}
            に渡した会員と予約を <code>initialize</code> が受け取り、インスタンス変数に入れます。<code>update?</code>{' '}
            は、その会員が本人か主催者なら <code>true</code> を返します。<code>app/policies</code>{' '}
            のように新しいディレクトリを作ったときは、開発サーバーを再起動すると、Railsがその中のクラスを見つけます。
          </p>
          <CodeBlock
            lang="rb"
            title="app/controllers/reservations_controller.rb"
            code={extractRegion(plainController, 'update')}
          />
          <p>
            ビューの条件も <code>ReservationPolicy.new(@account, ticket).update?</code>{' '}
            に変えました。名簿を開けるかどうかは、対象が予約ではなくイベントなので、<code>EventPolicy</code> の{' '}
            <code>roster?</code> に書きます。スタッフの条件を加えるのは <code>roster?</code> だけです。
          </p>
          <CodeBlock lang="rb" title="app/policies/event_policy.rb" code={extractRegion(eventPolicy, 'roster')} />
          {show('ポリシーにまとめたアプリの記録を見る', () => setWriting('plain'))}
          <p>
            スタッフの編集画面と変更は404になり、名前は変わっていません。主催者が直した場合の変更履歴には、参加者ではなく主催者の会員IDが残ります。
          </p>
          <h3>人と操作の表でテストを書く</h3>
          <p>
            ポリシーはHTTPリクエストを送らずに呼び出せるので、人と操作のすべての組み合わせをテストできます。主催者と決めた表を、そのまま配列に書きました。
          </p>
          <CodeBlock lang="rb" title="spec/policies/reservation_policy_spec.rb" code={extractRegion(policySpec, 'table')} />
          <p>
            <code>|person, update, roster|</code>{' '}
            は配列の1行にある3つの値を順番に受け取る書き方です。<code>people</code>{' '}
            は人の名前からアカウントを取得できるように用意した値です。<code>update?</code>{' '}
            にスタッフを加えてしまうと、スタッフの行だけが失敗しました。
          </p>
          <CodeBlock lang="txt" title="スタッフにも変更を許可したときの結果" code={policyData.broken_spec} />
          <p>
            ポリシーのテストが成功しても、コントローラーがポリシーを呼び出しているとは限りません。操作ごとに許可する人と拒否する人を1人ずつ選び、前の節のようなリクエストスペックも書きます。名前の変更なら、主催者とスタッフを選びます。
          </p>
          <h3>ポリシーのクラスを作る時期</h3>
          <p>
            第15章からのサンプルアプリにはポリシーのクラスを作りません。予約の変更は本人だけ、名簿は主催者だけなので、<code>@account.reservations</code>{' '}
            と <code>@account.hosted_events</code>{' '}
            から検索すれば足りるからです。条件を書く場所が1つしかない間にクラスへ移しても、読むファイルが増えるだけです。次のどれかに当てはまったら、操作ごとのメソッドにまとめます。
          </p>
          <ul>
            <li>同じ操作の条件を、ビューとコントローラーのように2か所以上に書いている。</li>
            <li>データを見ることはできるのに、変更はできない人がいる。</li>
            <li>許可する立場が増え、条件に <code>||</code> が並んでいる。</li>
          </ul>
          <p>
            すでに条件が散らばっているアプリでは、操作を1つ選び、その条件を書いた場所をビュー、コントローラー、ジョブから探して書き出します。条件が食い違っていたら、どれが仕様かを依頼者に確認します。確認せずに片方へそろえると、今まで使えていた人が使えなくなったり、許可してはいけない人に許可したりするからです。正しい表をテストに書いてから、1か所ずつポリシーに置き換えます。
          </p>
        </>
        <>
          <h2>Punditが実行する処理</h2>
          <p>
            Punditはポリシーのクラスを探して呼び出す処理をまとめたgemです。修正を頼まれたアプリの <code>app/policies</code>{' '}
            にクラスが並んでいたら、<code>Gemfile.lock</code> に <code>pundit</code>{' '}
            があるかを調べます。前の節の <code>ReservationPolicy</code> は、書き直さずにPunditから使えます。
          </p>
          <CodeBlock
            lang="rb"
            title="app/controllers/member_controller.rb に追加する行"
            code={extractRegion(punditMember, 'pundit')}
          />
          <p>
            <code>include</code>{' '}
            の行で、コントローラーとビューの両方からPunditのメソッドを呼び出せるようになります。Punditはデフォルトで{' '}
            <code>current_user</code> の戻り値をポリシーに渡します。このアプリの会員は <code>@account</code>{' '}
            に入っているので、<code>pundit_user</code> を書いて渡す値を変えました。<code>rescue_from</code>{' '}
            は、指定した例外が発生したときに実行する処理を書くメソッドです。ここでは、許可されない操作に403を返します。
          </p>
          <Rows
            label="Punditのメソッドが実行する処理"
            columns={['書くコード', 'Punditが実行する処理']}
            rows={[
              ['policy(ticket).update?', 'ReservationPolicy.new(@account, ticket).update? を呼び出す'],
              ['authorize ticket', 'アクションが update なら update? を呼び出し、falseなら例外を発生させる'],
              ['policy_scope(Reservation)', 'ReservationPolicy::Scope.new(@account, Reservation).resolve を呼び出す'],
              ['verify_authorized', 'authorize を1回も呼び出していなければ例外を発生させる'],
            ]}
          />
          <p>
            Punditは対象のクラスの名前に <code>Policy</code>{' '}
            を付けて、ポリシーのクラスを探します。呼び出すメソッドの決め方はgemの中の <code>authorize</code> を読むと分かります。
          </p>
          <CodeBlock lang="rb" title={policyData.source.file} code={policyData.source.code} />
          <p>
            <code>action_name</code> は実行中のアクションの名前です。<code>authorize ticket</code> のように2つ目の値を省くと、
            <code>update</code> アクションでは <code>update?</code> を呼び出します。別の名前のメソッドで判定するときは{' '}
            <code>authorize ticket, :update?</code> と書きます。
          </p>
          <h3>検索範囲と判定の使い分け</h3>
          <p>
            Punditを使うアプリでは、検索範囲を絞ってから操作を判定します。名簿と名前の変更を、次のように書き直しました。
          </p>
          <CodeBlock
            lang="rb"
            title="app/controllers/reservations_controller.rb"
            code={extractRegion(punditController, 'actions')}
          />
          <p>
            <code>policy_scope(Reservation)</code>{' '}
            は、この会員が見てよい予約だけを検索対象にします。範囲はポリシーの中の <code>Scope</code> に書きます。
          </p>
          <CodeBlock
            lang="rb"
            title="app/policies/reservation_policy.rb に追加する部分"
            code={extractRegion(reservationPolicy, 'scope')}
            caption="編集画面のアクションは edit なので、edit? も用意します。"
          />
          <p>
            <code>resolve</code> の <code>or</code>{' '}
            はどちらかの条件に当てはまる行を検索するメソッドです。<code>events</code>{' '}
            には、この会員が主催するイベントと、スタッフとして手伝うイベントの検索条件が入ります。スタッフの場合、
            <code>policy_scope(Reservation).find(1)</code> は次のSQLになりました。
          </p>
          <CodeBlock lang="sql" title="スタッフ（会員ID 106）の検索" code={scopeSql} />
          {show('スタッフが名前を変更する', () => setPundit({ person: 'staff', operation: 'update', verify: false }))}
          <p>
            スタッフは名簿で青木さんの予約を見られるので、検索では見つかります。その後の <code>update?</code> が{' '}
            <code>false</code> を返し、403になりました。人を「別の参加者」に変えると、検索の段階で見つからず、404になります。
          </p>
          <p>
            2つに分けると、返すステータスコードも決まります。見てよい範囲になければ404を返し、その予約があることを知らせません。見てよい範囲にあり、操作だけが許可されていないなら403を返します。スタッフは名簿で予約番号を見ているので、予約があることを隠す必要はありません。403なら、画面の表示やログから権限の問題だと気づけます。
          </p>
          <p>
            一覧の画面でも <code>policy_scope</code>{' '}
            から検索を始めます。全員の予約を取得してから1件ずつ判定する方法では、見せない予約まで読み込むことになり、20件ずつ表示する画面の件数もそろいません。
          </p>
          <h3>authorizeの書き忘れを見つける</h3>
          <p>
            当日の受付のために、来た人を受付済みにする <code>check_in</code>{' '}
            を追加しました。ところが、検索範囲の制限も <code>authorize</code> も書き忘れています。
          </p>
          <CodeBlock
            lang="rb"
            title="app/controllers/reservations_controller.rb"
            code={extractRegion(punditController, 'check_in')}
          />
          {show('別の参加者が受付済みにする', () => setPundit({ person: 'visitor', operation: 'check_in', verify: false }))}
          <p>
            別の参加者のリクエストでも、青木さんが受付済みになりました。Punditを入れても、<code>authorize</code>{' '}
            を呼び出さないアクションは何も確認しません。実習で <code>after_action :verify_authorized</code>{' '}
            を付けると、レスポンスは500に変わります。受付を担当するスタッフが操作しても500になるので、開発中に1回操作するか、リクエストスペックを1つ書けば、書き忘れに気づきます。
          </p>
          <p>
            ただし、これは権限の確認の代わりにはなりません。<code>after_action</code>{' '}
            はアクションの後に実行されるので、500を返した時点で、受付した日時はもう保存されています。調べるのは <code>authorize</code>{' '}
            を呼び出したかどうかだけで、ポリシーの条件が正しいかどうかは調べません。公開してよいアクションでは <code>skip_authorization</code>{' '}
            を呼び出し、書き忘れと区別します。<code>policy_scope</code> だけを使う一覧のアクションには、<code>verify_policy_scoped</code>{' '}
            を使います。
          </p>
          <h3>見せる項目もポリシーで決める</h3>
          <p>
            主催者から「名簿に参加者のメールアドレスも載せてほしい」と頼まれました。受付を手伝うスタッフには、これまでどおり予約番号と名前だけを見せます。名簿は画面のほかに、プログラムで読み取るJSONと、表計算ソフトで開けるCSVの形式でも受け取れます。
          </p>
          <p>
            最初のコードでは、主催者だけに見せる条件を画面のビューに書きました。スタッフでログインして3つの形式の名簿を受け取ると、画面にはないメールアドレスが、JSONとCSVに入っていました。表の2行目はこの後で修正したコードの結果です。
          </p>
          <Rows
            label="スタッフが受け取った名簿に、メールアドレスが入っているか"
            columns={['条件を書いた場所', '画面', 'JSON', 'CSV']}
            rows={columnRows}
          />
          <p>
            <code>policy_scope</code> は見せる行を絞り、<code>authorize</code>{' '}
            は操作を許可するかどうかを判定します。どちらも、行の中のどの項目を見せるかは決めていません。そこで、見せる項目の一覧をポリシーに書きました。
          </p>
          <CodeBlock
            lang="rb"
            title="app/policies/event_policy.rb に追加するメソッド"
            code={extractRegion(eventPolicy, 'columns')}
          />
          <CodeBlock
            lang="rb"
            title="app/controllers/reservations_controller.rb"
            code={extractRegion(chosenController, 'roster')}
          />
          <p>
            <code>policy(event)</code> は判定のときと同じ <code>EventPolicy</code> を返します。メールアドレスは <code>accounts</code>{' '}
            テーブルにあるので <code>joins(:account)</code> で結合し、一覧に書いた項目だけを <code>pluck</code>{' '}
            で読み込みます。<code>@columns.values</code> の前の{' '}
            <code>*</code> は配列の要素を1つずつ別の引数として渡す記号です。
          </p>
          <p>
            3つの形式のビューはどれも <code>@rows</code> の値をそのまま並べます。JSONとCSVの見出しには <code>@columns</code>{' '}
            のキーを使います。スタッフのときはメールアドレスを読み込んでいないので、後から別の形式を追加しても、条件を書き忘れて見せることはありません。
          </p>
          <p>
            リクエストスペックでは、スタッフとして3つの形式の名簿を受け取り、レスポンスの本文にメールアドレスが含まれないことを調べます。画面に表示されていなくても、HTMLの属性や、JavaScriptに渡すデータに入っていることがあるからです。参加者の名前が含まれることも一緒に調べておくと、エラーの画面が返ったときにテストが失敗します。
          </p>
          <p>
            見せない項目は検索と並べ替えの条件からも外します。スタッフがメールアドレスの一部で名簿を検索できると、入力する文字を変えながら結果の件数を見て、アドレスを推測できます。
          </p>
          <h3>既存アプリの権限を調べる順番</h3>
          <ol>
            <li>
              対象のアクションに <code>policy_scope</code> と <code>authorize</code> があるかを確認する。
            </li>
            <li>
              対応するポリシーで、判定のメソッドと <code>Scope</code> の条件を読む。
            </li>
            <li>
              親クラスの <code>ApplicationPolicy</code> を開き、書いていない操作が拒否されるかを確認する。Punditが作るひな型は、どの操作にも{' '}
              <code>false</code> を返す。
            </li>
            <li>同じデータをAPI、CSV、ジョブなどほかの場所でも扱っていないかを検索し、見せる項目も比べる。</li>
          </ol>
          <p>
            <code>app/models/ability.rb</code>{' '}
            がある場合は、CanCanCanというgemを使っている可能性があります。権限を <code>Ability</code> クラスに書き、
            <code>can?</code> や <code>authorize!</code>{' '}
            で確認する方法です。書く場所は違いますが、調べることは同じです。2つのgemを混ぜると同じ権限を2か所に書くことになるので、アプリがすでに使っているgemに合わせます。
          </p>
          <p>
            新しいアプリでポリシーが2つか3つしかない間は、前の節のように自分で呼び出しても困りません。コントローラーが増え、書き忘れの検出や検索範囲の書き方をそろえたくなったら、Punditを入れます。
          </p>
          <Decision
            label="経理担当から届いた承認のリクエスト"
            hint="社内の経費精算のアプリでは、経理担当は全員の申請を読めますが、承認できるのは申請者の上司だけです。経理担当の画面に承認ボタンはありません。経理担当のブラウザから承認のリクエストが届いたとき、どう処理しますか。"
            options={[
              [
                '404を返し、承認しない',
                '承認は止められます。ただし、経理担当の一覧にはその申請が表示されているので、見つからないという結果は事実と合わず、データの不具合だと思われるおそれがあります。404は申請を読めない人に返します。',
                false,
              ],
              [
                'ボタンがないので、サーバーでは確認しない',
                '上司だった人が異動した直後なら、ボタンのある画面を開いたままかもしれません。URLを知っている人は画面を使わずにリクエストを送ることもできます。ボタンを隠すだけでは承認を止められないので、サーバーでも判定します。',
                false,
              ],
              [
                '403を返し、承認しない',
                '経理担当は申請を読めるので、申請があることを隠す必要はありません。検索範囲では見つかり、承認の判定で拒否する処理になります。403なら、問い合わせを受けた人も権限の問題だと分かります。',
                true,
              ],
            ]}
          />
          <Hint>次の章では本人でも変更を受け付けない条件を決めます。</Hint>
        </>
      </Reading>
    </>
  )
}
