import { useState } from 'react'
import {
  ArrowRight,
  ClipboardList,
  Database,
  FileText,
  History,
  NotebookPen,
  RotateCcw,
  Trash2,
} from 'lucide-react'
import { Hint, Reading } from '../../components/Lesson'
import { CodeBlock, extractRegion, Shell } from '../../components/code'
import { Decision, Rows, Workshop } from '../../components/Workshop'
import { breakable } from '../../components/breakable'
import { Panel, usePanel } from '../../components/Lab'
import type { ChapterProps } from '../../desk'
import { keyRows, migration, modes, type Saving } from '../../labs/members/encryption'
import data from '../../../examples/member_records.json'
import service from '../../../examples/member_service.rb?raw'
import setup from '../../../examples/member_setup.rb?raw'
import spec from '../../../examples/member_spec.rb?raw'
import encrypted from '../../../examples/note_encryption/models/encrypted.rb?raw'
import deterministic from '../../../examples/note_encryption/models/deterministic.rb?raw'
import migrating from '../../../examples/note_encryption/models/migrating.rb?raw'
import changed from '../../../examples/note_encryption/models/changed.rb?raw'
import migrate from '../../../examples/note_encryption/migrate.rb?raw'
import { MigrationLab, NoteLab, type MigrationView } from './EncryptionLab'
import type { Way } from '../../labs/members/requests'
import { PlaceLab, RequestLab, type Request } from './RequestLab'
import { Places, Requests } from './Requests'

const fields = [
  {
    key: 'note',
    title: '貸し出しメモ',
    value: '双眼鏡を借りたい',
    purpose: '貸し出し担当が機材を用意するために読みます。受付の名簿には載せません。',
  },
  {
    key: 'name',
    title: '表示名',
    value: '青木 葵',
    purpose: '受付で参加者を確認するため、主催者の名簿に載せます。',
  },
  {
    key: 'id',
    title: '予約番号',
    value: '#1',
    purpose: '問い合わせが来たら、この番号で予約と変更履歴を検索します。',
  },
] as const

function Flow() {
  const [index, choose] = useState(0)
  const [deleted, erase] = useState(false)
  const { key, title, value, purpose } = fields[index]
  const note = key === 'note'
  const id = key === 'id'
  const paths = [
    {
      icon: Database,
      label: '予約テーブル',
      result: note && deleted ? '削除済み（NULL）' : value,
      visible: !note || !deleted,
    },
    { icon: ClipboardList, label: '受付の名簿', result: note ? '載せない' : value, visible: !note },
    {
      icon: FileText,
      label: 'リクエストのログ',
      result: id ? '登録時には未発行' : data.privacy.masked.reservation[key],
      visible: false,
    },
    { icon: History, label: '変更時の監査ログ', result: id ? '#1 · 会員ID 101が変更' : '記録しない', visible: id },
  ]
  return (
    <Workshop
      label="予約の情報が残る場所を調べる"
      left={
        <>
          <h3>
            <NotebookPen size={18} />
            予約番号1の情報
          </h3>
          <div className="field-paths">
            {fields.map((field, i) => (
              <button key={field.key} aria-pressed={index === i} onClick={() => choose(i)}>
                <span>
                  <small>{field.title}</small>
                  {field.value}
                </span>
                <ArrowRight size={17} />
              </button>
            ))}
          </div>
          <p className="small">申し込んだときの情報です。調べたい項目を選んでください。</p>
        </>
      }
      right={
        <div className="destinations" aria-live="polite">
          <h3>{title}の保存先と出力先</h3>
          <p>{purpose}</p>
          <ol>
            {paths.map(({ icon: Icon, label, result, visible }) => (
              <li key={label} className={visible ? 'kept' : ''}>
                <span>
                  <Icon size={17} />
                  {label}
                </span>
                <span>{result}</span>
              </li>
            ))}
          </ol>
          <button
            onClick={() => {
              choose(0)
              erase(!deleted)
            }}
          >
            {deleted ? (
              <>
                <RotateCcw size={16} />
                削除前に戻す
              </>
            ) : (
              <>
                <Trash2 size={16} />
                保存期間が過ぎたメモを削除
              </>
            )}
          </button>
          {deleted && (
            <p className="small">
              予約テーブルからメモを削除しました。この実習ではバックアップからの削除は扱いません。
            </p>
          )}
        </div>
      }
    />
  )
}

const steps = ['1回目', '2回目', '3回目', '61秒後']
function Limits() {
  const [count, advance] = useState(0)
  const { limits } = data.privacy
  const status = limits[count - 1]
  return (
    <div className="limits">
      <div className="bar">
        <code>GET /checks</code>
        <span className="badge record">実行記録</span>
      </div>
      <ol>
        {steps.map((label, i) => (
          <li key={label} className={count > i ? (limits[i] === 429 ? 'refused' : 'accepted') : ''}>
            <small>{label}</small>
            <code>{count > i ? limits[i] : '未実行'}</code>
          </li>
        ))}
      </ol>
      <p role="status">
        {count === 0
          ? '青木さんが予約の確認画面を開きます。ボタンを続けて3回押してみましょう。'
          : status === 429
            ? 'HTTP 429。青木さんの3回目のリクエストを拒否しました。同じ時刻に伊藤さんが送った1回目のリクエストは200です。'
            : count === 4
              ? 'HTTP 200。最初のリクエストから61秒たつと、また受け付けられました。'
              : 'HTTP 200。青木さんの' + count + '回目のリクエストを受け付けました。'}
      </p>
      <div className="row">
        <button className="primary" disabled={count === limits.length} onClick={() => advance(count + 1)}>
          {count === 3 ? '61秒後にもう一度開く' : '確認画面を開く'}
          <ArrowRight size={16} />
        </button>
        <button disabled={!count} onClick={() => advance(0)}>
          最初から見る
        </button>
      </div>
    </div>
  )
}

const model = 'app/models/reservation.rb'
const session = extractRegion(setup, 'session')
const filters = session.slice(session.indexOf('config.filter_parameters'))
const { column } = migration
const sizeOf = (length: number) => column.sizes.find(([size]) => size === length)?.[1]
const encryptAll = extractRegion(migrate, 'encrypt_all').replace('Migrating::', '')
const keys = `active_record_encryption:
  primary_key:
    - これまでの鍵 # 復号だけに使う
    - 新しい鍵 # 暗号化に使う
  key_derivation_salt: これまでと同じ値`

export function Privacy({ tab }: ChapterProps) {
  const { panel, show } = usePanel()
  const [saving, save] = useState<Saving>('plain')
  const [view, look] = useState<MigrationView>({ code: 'encrypted', stage: 'before' })
  const [found, find] = useState<Way>('before')
  const [request, ask] = useState<Request>({ view: 'file', way: 'row', source: 'raw' })
  return (
    <>
      <Panel ref={panel} shared={tab < 4}>
        {tab < 4 && <Flow />}
        {tab === 4 && <NoteLab saving={saving} select={save} />}
        {tab === 5 && <MigrationLab view={view} select={look} />}
        {tab === 6 && <PlaceLab way={found} select={find} />}
        {tab === 7 && <RequestLab request={request} select={ask} />}
      </Panel>
      <Reading id="17" tab={tab}>
        <>
          <h2>貸し出しメモを読む必要がある人</h2>
          <p>
            青木さんの予約のメモには「双眼鏡を借りたい」と書いてあります。貸し出し担当は必要な台数を用意するために、このメモを読みます。しかし、受付で使う名簿にもメモを印刷すると、貸し出しに関わらない人まで内容を読めてしまいます。
          </p>
          <p>
            第14章では名簿を開ける人を主催者に限定し、名簿に載せる項目も予約番号と名前だけに絞りました。実習で「表示名」と「貸し出しメモ」を切り替え、同じ予約の情報でも保存先と出力先が違うことを確認しましょう。
          </p>
          <h3>ログに残る個人情報</h3>
          <p>
            障害を調べるときに読むログにも注意が必要です。たとえば、Railsが受け取ったパラメータをそのままログに出力すると、参加者の名前やメモまで読めてしまいます。そこで、ログで値を隠すパラメータを{' '}
            <code>filter_parameters</code> で指定します。
          </p>
          <CodeBlock lang="rb" title="config/application.rb" code={filters} />
          <p>
            <code>+=</code> は、これまでの配列に右側の項目を加えた配列を代入する書き方です。<code>=</code> と書くと、先に指定してあった項目が消えます。
          </p>
          <CodeBlock
            lang="json"
            title="申し込みのパラメータに適用した結果"
            code={JSON.stringify(data.privacy.masked, null, 2)}
          />
          <p>
            イベントIDの7は残り、名前とメモは <code>[FILTERED]</code>{' '}
            に置き換わりました。指定した文字がパラメータの名前の一部に含まれるときも、値が隠れます。
            <code>:name</code> と書くと <code>event_name</code> の値も読めなくなります。
          </p>
          <p>
            新しく作ったRailsアプリでは、<code>config/initializers/filter_parameter_logging.rb</code> に{' '}
            <code>passw</code> や <code>email</code>{' '}
            などのフィルターが最初から書かれています。参加者の名前やメモは入っていないので、個人情報のカラムを追加するときに一緒に指定します。
          </p>
          <p>
            アプリのコードで独自に出力した文字列や、URLを記録する別のサーバーのログでは、値が隠れているとは限りません。第13章の認証ジェネレーターが作る再設定用のリンクでは、トークンがURLのパスに入っています。<code>token</code>{' '}
            をフィルターに指定したアプリでも、リクエストのURLを出力する行にはトークンがそのまま残りました。ログの出力先ごとに、実際の内容を確認します。例外を外部のサービスに送って通知するアプリでは、そのサービスに送られる内容も確認します（第90章）。
          </p>
          <h3>調査に必要な情報を残す</h3>
          <p>
            個人情報を隠した後でも、障害を調べる手がかりは必要です。名前の代わりに、予約番号、会員ID、イベントIDを残します。参加者の名前が必要になったら、権限のある人がデータベースで調べます。
          </p>
          <p>
            誰がどんな操作をしたかを後から調べるための記録を監査ログと呼びます。第16章の変更履歴も監査ログの1つです。名前を訂正した場合は、日時、操作の種類、会員ID、予約番号を記録し、訂正前後の名前は記録しません。
          </p>
          <Decision
            label="注文の失敗を調べるログ"
            hint="通販サイトに「注文が完了しない」という問い合わせが週に数件届きます。次に起きたときに原因を調べられるように、注文の処理で何をログに残しますか。"
            options={[
              [
                '注文番号、会員ID、処理の段階、エラーの種類',
                '問い合わせた人の会員IDで検索すると、どの段階で失敗したかが分かります。氏名や住所が必要になったら、権限のある担当者が管理画面で確認します。ログを読む開発者が増えても、読める個人情報は増えません。',
                true,
              ],
              [
                '送信されたパラメータのすべて',
                '入力の内容までさかのぼって調べられますが、氏名、住所、電話番号がログにも残ります。ログは多くの開発者が読み、外部のログ管理サービスへ送ることもあります。会員が退会して注文のデータを削除しても、ログには残り続けます。',
                false,
              ],
            ]}
          />
        </>
        <>
          <h2>入力された名前の使い方ごとに対策する</h2>
          <p>
            名前に使える記号を制限する前に、入力された名前をどこで使うかを整理します。検索条件に使うときはデータベースが、画面に表示するときはブラウザが文字列を解釈します。解釈するプログラムが違うので、必要な対策も違います。
          </p>
          <p>
            <code>'</code> や <code>&lt;</code> を入力できないようにすると、O'Neilさんは自分の名前を登録できません。名前はそのまま保存し、SQLに渡すときとHTMLに出力するときに、それぞれの対策をします。
          </p>
          <h3>SQLインジェクションの対策</h3>
          <p>
            入力された文字列をSQLに直接連結すると、値の一部がSQLの命令として解釈されるおそれがあります。この問題をSQLインジェクションと呼びます。次の例では本人の予約に絞ってから、検索条件をカラム名と値に分けて渡します。
          </p>
          <CodeBlock
            lang="rb"
            title="spec/models/reservation_spec.rb"
            code={extractRegion(spec, 'lookup')}
            caption="予約番号1と2に同じ名前を登録し、予約番号1の本人として検索するテストです。"
          />
          <p>
            <code>params.expect(:name)</code> で名前を1つ取り出し、<code>where</code>{' '}
            に値として渡します。こうすると、<code>O'Neil</code> に含まれる引用符も名前の一部として扱えます。
          </p>
          <p>
            ただし、名前だけで全員の予約を検索すると、予約番号1と2の両方が見つかります。第14章と同じように{' '}
            <code>owner.reservations</code>{' '}
            から検索すると、同じ名前の人がいても、見つかるのは本人の予約番号1だけです。
          </p>
          <h3>XSSの対策</h3>
          <p>
            入力された文字列がHTMLの一部として解釈され、意図しないJavaScriptが実行される問題をXSS（クロスサイトスクリプティング）と呼びます。対策は第4章で扱ったエスケープです。たとえば名前に{' '}
            <code>{'<script>'}</code> と入力されても、HTMLに <code>{'&lt;script&gt;'}</code>{' '}
            と出力すれば、ブラウザはタグとして解釈せず、入力された文字をそのまま表示します。
          </p>
          <p>
            Railsの通常のERBテンプレートなら、本文に <code>{'<%= reservation.name %>'}</code>{' '}
            と書くだけで文字列がエスケープされます。入力された文字列に <code>html_safe</code>{' '}
            を付けると、エスケープされなくなってしまいます。入力されたURLをリンク先に使う場合は、許可するURLの種類も別に確認する必要があります。
          </p>
          <h3>CSRFの対策</h3>
          <p>
            CSRFはログイン中のユーザーのブラウザに、別のサイトから本人が意図しない操作をさせる攻撃です。第13章ではフォームにCSRFトークンを入れました。本人のCookieが付いていても、CSRFトークンのない変更にはRailsが
            {data.csrf}を返しました。
          </p>
          <CodeBlock
            lang="rb"
            title="config/application.rb"
            code={session.slice(0, session.indexOf('config.filter_parameters')).trimEnd()}
            caption="Cookieの設定です。CSRFトークンの検証はコントローラーで行います。"
          />
          <p>
            <code>secure</code> は通信を暗号化するHTTPSのときだけCookieを送信する指定です。<code>httponly</code>{' '}
            はページ内のJavaScriptによるCookieの読み取りを制限し、<code>same_site</code>{' '}
            は別のサイトからのリクエストにCookieを付ける条件を制限します。これらの設定をCSRFトークンの検証と組み合わせて使います。
          </p>
          <p>
            既存のアプリでは <code>key</code> を今使っている名前のままにします。変えると、ログインしている全員がログアウトします。<code>secure: true</code>{' '}
            を書くと、HTTPで動かすローカル環境やテストではCookieが付かず、ログインできません。<code>secure: Rails.env.production?</code> のように、HTTPSを使う環境だけで有効にします。
          </p>
        </>
        <>
          <h2>1分間に受け付けるリクエストの上限</h2>
          <p>
            1つのアカウントからリクエストが集中すると、ほかの参加者が予約を確認するときに待たされるかもしれません。一定の時間内に受け付けるリクエストの数に上限を設けることをレート制限と呼びます。
          </p>
          <p>
            動きが分かりやすいように、サンプルアプリの確認画面は1アカウントにつき1分間に2回までにしました。下のボタンで実行記録を1回ずつ進めてください。実際に1分待つ必要はありません。
          </p>
          <Limits />
          <CodeBlock
            lang="rb"
            title="app/controllers/checks_controller.rb"
            code={extractRegion(service, 'limit')}
            caption="ログインしているかを確認した後、show アクションだけにレート制限をかけます。"
          />
          <p>
            <code>by</code> には <code>-&gt; {'{ @account.id }'}</code>{' '}
            を指定します。ラムダと呼ばれる書き方で、呼び出すと会員IDを返します。リクエストの数はこの会員IDごとに数えます。上限を超えると、
            <code>with</code>{' '}
            で指定した処理が429を返します。429はリクエストが多すぎることを表すステータスコードです。
          </p>
          <p>
            <code>rate_limit</code>{' '}
            はRails 7.2で追加されました。7.1までのアプリではRack::Attackというgemがよく使われています。コントローラーを呼び出す前に、リクエストを数えて制限するgemです。
          </p>
          <p>
            <code>by</code>{' '}
            を省略すると、接続元のIPアドレスごとに数えます。会場のWi-Fiでは大勢が同じIPアドレスになり、1人が上限に達すると、ほかの参加者も確認画面を開けません。ログインした後の画面では会員IDで数えます。会員がまだ分からないログイン画面の制限は、第53章で扱います。
          </p>
          <h3>本番環境での上限の決め方</h3>
          <p>
            上限が2回では、電波が悪くてページを再読み込みした人もすぐに制限されます。そこで、まずログを集計し、ふだんのリクエスト数を調べます。たとえば、1人が1分間に開く回数が多くても5回なら、上限を20回にして始めます。公開した後は429を返した件数を調べ、ふつうに使っている人が制限されていれば上限を上げます。
          </p>
          <p>制限されたユーザーにはいつから再びアクセスできるかを画面で伝えます。</p>
          <p>
            サンプルアプリでは <code>MemoryStore</code>{' '}
            を使い、Railsが動いている1つのプロセスのメモリにリクエストの数を保存しました。プロセスとは実行中のプログラムのことです。2つのプロセスがリクエストを交互に受け取ると、3回目のリクエストが届いた時点でも、片方のプロセスは2回、もう片方は1回と数えるので、どちらも上限を超えません。全体で制限するには両方のプロセスから同じデータを読み書きできる保存先が必要です。
          </p>
        </>
        <>
          <h2>返却後にメモを削除する時期</h2>
          <p>
            貸し出す物が双眼鏡だけなら、自由に入力できるメモ欄を「双眼鏡を借りる」という選択肢に変える方法もあります。参加者が連絡先などを誤って入力することを減らせます。
          </p>
          <p>
            今回は問い合わせに備えて、返却を確認した日から30日後に貸し出しメモを削除することにします。この期間は教材用に決めたものです。実際には次のことを運営側に確認して決めます。
          </p>
          <ul>
            <li>メモを読む仕事が、いつ終わるか</li>
            <li>仕事が終わった後、何日後まで問い合わせが届くか</li>
            <li>法律や社内のルールで、残す期間が決まっていないか</li>
          </ul>
          <p>
            予約のレコードは申し込みの問い合わせで使うので残します。メモのカラムだけを <code>NULL</code> に更新します。
          </p>
          <p>
            実習で「保存期間が過ぎたメモを削除」を押すと、予約テーブルのメモは <code>NULL</code>{' '}
            になります。名簿と監査ログにはもともとメモが含まれていないので、変わりません。残っている予約番号もほかのテーブルと照合すれば、本人を特定できる情報です。
          </p>
          <h3>バックアップに残っているメモ</h3>
          <p>
            障害に備えて取得したバックアップには、削除したメモが残っているかもしれません。そのため、バックアップにも保存期間と閲覧権限を決めておきます。復元の訓練では、保存期間が過ぎたメモをもう一度削除してから、サービスを再開できることまで確認します。
          </p>
          <Hint>
            監査ログについても閲覧権限と保存期間を決めます。メモを削除したときは、対象の予約番号、実行日時、結果を記録しておけば、削除した値を記録しなくても、処理が成功したかどうかを後から確認できます。
          </Hint>
        </>
        <>
          <h2>バックアップのファイルから病気のメモが読める</h2>
          <p>
            バックアップからデータベースを復元する訓練を、外部の会社に手伝ってもらいました。作業の後で担当者から「参加者の病気のことを書いたメモが読めましたが、大丈夫でしょうか」と連絡が来ました。森さんはメモの欄に「ぜんそくがあるので、吸入器を持って行きます」と書いていました。
          </p>
          <p>
            第14章では名簿を開ける人をコントローラーで確認しました。しかし、バックアップのファイルはRailsを使わずに開けるので、この確認は行われません。データベースを管理する人が <code>SELECT</code>{' '}
            を実行したときも同じです。ファイルやテーブルを直接読む人に内容を見せたくなければ、保存する値のほうを変えます。
          </p>
          <p>
            実習は同じ3件の申し込みを、メモの保存方法を変えて受け付けた記録です。最初に表示しているのは、そのまま保存したときに森さんのメモがどう見えたかです。
          </p>
          <p>
            {show('encrypts :note で保存した記録に切り替える', () => save('encrypted'))}
            「見えた値」の上の3行が、読めない文字列に変わります。
          </p>
          <h3>カラムを暗号化して保存する</h3>
          <p>
            鍵を持っている人だけが元に戻せる形に値を変換することを暗号化、元の値に戻すことを復号と呼びます。Railsではモデルの <code>encrypts</code>{' '}
            に暗号化するカラムを指定します。
          </p>
          <CodeBlock lang="rb" title={model} code={extractRegion(encrypted, 'model')} />
          <p>
            Railsはメモを保存する直前に、設定してある鍵で暗号化し、<code>ticket.note</code>{' '}
            で読み出すときに復号します。鍵の作り方は次の節で扱います。コントローラーとビューのコードは変えていません。予約番号3のメモはテーブルに次の形で保存されました。
          </p>
          <CodeBlock
            lang="json"
            title="予約番号3の note（読みやすいように改行し、p の途中を省略）"
            code={JSON.stringify(JSON.parse(modes.encrypted.select), null, 2).replace(/("p": ".{40}).+"/, '$1…"')}
          />
          <p>
            暗号化する前の値を平文、暗号化した後の値を暗号文と呼びます。<code>p</code> が暗号文です。<code>iv</code>{' '}
            は暗号化するたびに変わるランダムな値、<code>at</code>{' '}
            は保存した後に書き換えられていないことを確認するための値です。<code>iv</code>{' '}
            が毎回変わるので、青木さんと伊藤さんが書いた「双眼鏡を借りたい」も、別々の暗号文になりました。
          </p>
          <h3>暗号化した後に読める人と読めない人</h3>
          <p>
            暗号化した後に内容を読めなくなったのは、データベース、バックアップ、SQLのログを読む人です。
            {show('そのまま保存した記録に戻す', () => save('plain'))}
            「開発環境のSQLのログを読む」の行を見てください。この章の最初の節で <code>filter_parameters</code> に{' '}
            <code>note</code> を指定しましたが、<code>INSERT</code>{' '}
            の行にはメモがそのまま出力されています。フィルターが隠すのは、パラメータの行だけです。本番環境ではふだんSQLを出力しませんが、調査のためにログレベルを <code>debug</code>{' '}
            に変えると同じ行が残ります。
          </p>
          <p>
            一方、<code>ticket.note</code>{' '}
            と貸し出し担当の画面では、どの保存方法でもメモを読めました。Railsは鍵を持っているので、読み出した値を自動で復号します。第14章の検索範囲を付け忘れれば、暗号化したメモも復号されて、別の参加者に表示されます。サーバーに侵入した人や、本番環境のコンソールを使う開発者も読めます。権限の判定と保存期間は、暗号化した後も必要です。
          </p>
          <p>
            クラウドのデータベースにはディスクとスナップショットを暗号化する機能もあります。こちらは、保存に使うディスクの内容を直接読まれないようにする機能です。データベースに接続した人には復号した値を返すので、<code>SELECT</code>{' '}
            の結果にも、接続して書き出したダンプにも平文が入ります。
          </p>
          <h3>暗号化すると使えなくなる検索</h3>
          <p>
            <code>where(note: "双眼鏡を借りたい")</code>{' '}
            は、暗号化すると1件も見つかりません。Railsは検索する値も暗号化してから比べますが、<code>iv</code>{' '}
            が違うので同じ暗号文にならないからです。<code>LIKE</code>{' '}
            で一部の文字を探すことも、メモの順に並べ替えることもできません。
          </p>
          <p>
            完全に一致する値を検索したいカラムには <code>deterministic: true</code> を付けます。
            {show('deterministic: true を付けた記録に切り替える', () => save('deterministic'))}
          </p>
          <CodeBlock lang="rb" title={model} code={extractRegion(deterministic, 'model')} />
          <p>
            同じ値がいつも同じ暗号文になるので、予約番号1と2が見つかりました。その代わり、テーブルを読む人にも、2人のメモが同じ内容だと分かります。「はい」と「いいえ」のように値の種類が少ないカラムでは、件数の違いから内容を推測されるかもしれません。
          </p>
          <p>
            Railsガイドも、検索に使わないカラムには <code>deterministic</code>{' '}
            を付けないことを勧めています。使うのは、ログインで完全に一致する会員を探すメールアドレスのようなカラムです。
          </p>
          <h3>保存する必要があるかを先に確認する</h3>
          <p>
            貸し出し担当が知りたいのは、双眼鏡を借りるかどうかだけです。前の節で触れたように、自由に書けるメモを選択肢に変えれば、病気のことを書く欄はなくなります。暗号化したデータは鍵と一緒に漏れれば読まれますが、保存していないデータは漏れません。
          </p>
          <p>
            病歴は個人情報保護法で要配慮個人情報に分類されています。取得や第三者への提供には、原則として本人の同意が必要です。安全のために健康の情報を預かるなら、誰が何のために読み、いつ削除するかを主催者と決めます。そのうえでメモとは別の入力欄を作り、保存するカラムを暗号化します。
          </p>
          <p>
            すべてのカラムを暗号化することは勧めません。名前まで暗号化すると、問い合わせのときに名前の一部で参加者を探せなくなります。次の2つに当てはまるカラムから選びます。
          </p>
          <ul>
            <li>ほかの人に読まれたときに、本人が大きな不利益を受ける</li>
            <li>一部の文字での検索、並べ替え、集計に使わない</li>
          </ul>
          <Decision
            label="会員の電話番号の暗号化"
            hint="スポーツジムの会員アプリで、電話番号を暗号化することになりました。受付では会員証を忘れた人に電話番号を聞き、番号が一致する会員を検索します。encrypts :phone に deterministic: true を付けますか。"
            options={[
              [
                '付ける',
                '同じ番号は同じ暗号文になるので、番号が一致する会員を検索できます。家族が同じ番号を登録していれば、テーブルを読む人にも同じ番号だと分かります。「090-1234-5678」と「09012345678」は違う暗号文になるため、保存するときと検索するときに、数字だけの形にそろえます。',
                true,
              ],
              [
                '付けない',
                '電話番号では会員を検索できないので、今の受付の手順が使えなくなります。付けずに済むのは、会員番号や氏名から探し、本人が言った電話番号と画面の番号を見比べる手順に変えられるときです。受付の手順が変わるので、店舗の担当者と相談して決めます。',
                false,
              ],
            ]}
          />
        </>
        <>
          <h2>暗号化した後に前の予約の画面が開かない</h2>
          <p>
            <code>encrypts :note</code>{' '}
            を付けたコードを公開すると、新しい申し込みは保存できました。ところが、貸し出し担当が前の日に申し込まれた予約を開くと、500エラーになりました。
          </p>
          <p>
            実習は、動かすコードとテーブルのメモの状態を組み合わせて、画面に表示された値を調べた記録です。最初は <code>encrypts :note</code>{' '}
            だけを付けたコードで、暗号化する前に保存したメモを読んでいます。3件とも <code>Decryption</code>{' '}
            という例外が発生しました。<code>encrypts</code>{' '}
            を付けると、Railsはテーブルの値をすべて暗号文として扱います。前に保存したメモは平文なので、復号に失敗します。
          </p>
          <h3>保存してあるメモを暗号化する手順</h3>
          <p>平文と暗号文が混ざっている間は、どちらも読めるようにするオプションを付けます。</p>
          <CodeBlock lang="rb" title={model} code={extractRegion(migrating, 'model')} />
          <p>
            {show('オプションを付けたコードで、一部だけ暗号文のテーブルを読む', () =>
              look({ code: 'migrating', stage: 'during' }),
            )}
            平文の3件も、オプションを付けた後に保存した予約番号4も読めました。
          </p>
          <p>
            モデルにこのオプションを書くだけで使えるのは、Rails 8.1からです。8.0までのアプリでは、平文のメモを読むと例外が発生します。
            <code>config/application.rb</code> に{' '}
            <code>config.active_record.encryption.support_unencrypted_data = true</code> と書き、モデルには{' '}
            <code>encrypts :note</code> だけを書きます。
          </p>
          <p>次の順番で、すべてのメモを暗号文に変えます。</p>
          <ol>
            <li>
              暗号文が収まるように、<code>note</code> を <code>text</code> 型に変える
            </li>
            <li>
              <code>support_unencrypted_data: true</code> を付けて公開する。この後に保存するメモは暗号文になる
            </li>
            <li>
              保存してあるメモを <code>encrypt</code> で暗号化する
            </li>
            <li>平文のメモが残っていないことを、SQLで件数を数えて確認する</li>
            <li>
              <code>support_unencrypted_data: true</code> を外して公開する
            </li>
          </ol>
          <CodeBlock lang="rb" title="保存してあるメモを暗号化する" code={encryptAll} />
          <CodeBlock
            lang="sql"
            title="平文のメモを数える"
            code={`SELECT COUNT(*) FROM reservations WHERE note NOT LIKE '{"p":%';`}
          />
          <p>
            <code>find_each</code> は予約を1,000件ずつ取得し、1件ずつブロックに渡します。取得した後に参加者がメモを直すと、前の内容で上書きしてしまいます。そこで{' '}
            <code>with_lock</code> で予約を読み直し、ロックしている間に暗号化します。<code>encrypt</code>{' '}
            は暗号文に変えた値を <code>UPDATE</code>{' '}
            で保存します。バリデーションは実行せず、更新日時も変えません。記録では、実行した後に平文のメモが{migration.states.after.left}件になりました。
          </p>
          <p>
            <code>deterministic: true</code>{' '}
            を付けたカラムでは、平文が残っている間、その行を検索しても見つかりません。メールアドレスなら、前からの会員がログインできなくなります。手順の2から4の間は{' '}
            <code>config.active_record.encryption.extend_queries = true</code>{' '}
            も設定し、平文と暗号文の両方を検索します。
          </p>
          <p>
            最後にオプションを外すと、復号の失敗に気づけるようになります。オプションを付けたまま、違う鍵を設定して試したところ、例外は発生せず、画面に暗号文がそのまま表示されました。
          </p>
          <h3>暗号文に必要なカラムの長さ</h3>
          <p>
            手順の1で型を変えるのは、暗号文が平文より長くなるからです。8文字の「双眼鏡を借りたい」は{sizeOf(8)}文字の暗号文になりました。
            <code>note</code>{' '}
            は255文字まで保存できるカラムですが、日本語のメモを1文字ずつ長くして保存すると、{column.limit + 1}文字のときに{' '}
            <code>ActiveRecord::ValueTooLong</code> という例外が発生しました。
          </p>
          <p>
            <code>encrypts</code>{' '}
            を付けると、平文が255文字を超えたらエラーにするバリデーションが自動で追加されます。暗号文の長さは確認しないので、この例外は防げません。先に、長い文章を保存できる{' '}
            <code>text</code> 型へ変えておきます。
          </p>
          <CodeBlock lang="rb" title="マイグレーション" code="change_column :reservations, :note, :text" />
          <p>
            型を変えるとき、MySQLはテーブルを作り直し、終わるまで書き込みを待たせます。予約が多いテーブルでは、変更にかかる時間を先に調べます。本番環境での進め方は第70章で詳しく扱います。
          </p>
          <h3>前のコードへ戻すときの準備</h3>
          <p>
            公開した後に別の不具合が見つかり、<code>encrypts</code> を付ける前のコードへ戻す場合も考えておきます。
            {show('encrypts を付ける前のコードで、暗号文に変えた後のテーブルを読む', () =>
              look({ code: 'plain', stage: 'after' }),
            )}
            メモは暗号文のまま表示され、貸し出し担当は何を用意すればよいか分かりません。
          </p>
          <p>
            前のコードへ戻す前に、オプションを付けたコードで、各予約の <code>decrypt</code> を同じように{' '}
            <code>with_lock</code>{' '}
            の中で実行し、メモを平文に直します。記録では、直した後のテーブルを前のコードで読むと、4件とも元のメモが表示されました。戻した後は、その間に保存された暗号文が残っていないかを数えます。
          </p>
          <p>
            手順の2まで進めて数日動かし、問題がないことを確認してから3へ進むと、戻すときに直すメモが少なく済みます。暗号化を始める前に取得したバックアップには、平文のメモが残っています。保存期間が過ぎてファイルを削除するまでは、読める人を限定しておきます。
          </p>
          <h3>鍵の作り方と保管する場所</h3>
          <p>暗号化に使う値は次のコマンドで作ります。</p>
          <Shell title="ローカル環境" code="bin/rails db:encryption:init" />
          <p>
            表示された <code>primary_key</code>、<code>deterministic_key</code>、<code>key_derivation_salt</code> の3つを、
            <code>bin/rails credentials:edit</code>{' '}
            で保存します。credentialsは鍵やパスワードを暗号化してファイルに保存するRailsの機能です。鍵をコードに直接書くと、Gitのリポジトリを読める人がメモも復号できます。
          </p>
          <p>
            鍵を設定していない環境でメモを保存すると、次の例外が発生します。
          </p>
          <Shell title="鍵がないときの例外" lang="txt" code={migration.missing_key} />
          <p>
            第18章で扱うCIのように、鍵を置かずにテストだけを実行する環境では、<code>config/environments/test.rb</code>{' '}
            にテスト用の値を書いておきます。
          </p>
          <p>
            本番環境の3つの値をなくすと、暗号文を元に戻す方法はありません。かといって、バックアップと同じ場所に鍵を置くと、ファイルを受け取った人がメモを復号できます。鍵はデータベースのバックアップとは別の場所に保管します。復元の訓練では保管してある鍵を使い、画面にメモが表示されることまで確認します。
          </p>
          <h3>鍵を新しくする手順</h3>
          <p>
            鍵が漏れた疑いがあるときや、鍵を知っている人が担当を外れたときは、新しい鍵に替えます。
            <code>primary_key</code> には鍵を順番に並べて書けます。
          </p>
          <CodeBlock lang="yml" title="credentials" code={keys} />
          <p>
            Railsは最後の鍵で暗号化し、復号するときは読める鍵が見つかるまで順番に試します。古い鍵で保存した予約番号1と、鍵を2つにした後に保存した予約番号5を、3通りの設定で読みました。
          </p>
          <Rows label="鍵の設定と、読めた値" columns={['primary_key の設定', '予約番号1', '予約番号5']} rows={keyRows.map((row) => row.map(breakable))} />
          <p>
            すぐに新しい鍵だけにすると、前に保存したメモを読めなくなります。鍵を2つ並べて公開し、すべてのメモを{' '}
            <code>encrypt</code>{' '}
            で暗号化し直してから、古い鍵を外します。この順番で試すと、新しい鍵だけでも2件とも読めました。
          </p>
          <p>
            サーバーが2台以上あると、公開している途中は、古い鍵だけで動いているサーバーが残ります。そのサーバーは新しい鍵で保存されたメモを読めません。先に2行の順番を逆にし、新しい鍵、古い鍵の順で全部のサーバーに公開します。この順番なら古い鍵で暗号化するので、どのサーバーでも読めます。その後で、上の順番に入れ替えて公開します。
          </p>
          <p>
            鍵を替える前に取得したバックアップを復元するときは、古い鍵で復号します。そのバックアップを保存している間は、アプリの設定から外した後も、古い鍵を保管しておきます。
          </p>
          <p>
            <code>deterministic: true</code>{' '}
            のカラムに使う鍵は1つしか設定できません。2つ並べると <code>{migration.fixed_key}</code>{' '}
            というメッセージの例外が発生しました。鍵を替える可能性も考えて、検索に使うカラムだけに付けます。
          </p>
          <h3>暗号化の方法を変えるとき</h3>
          <p>
            検索に使わなくなったカラムから <code>deterministic: true</code> を外すと、前に保存した値を復号できません。
            <code>previous:</code> に前の設定を書くと、どちらの方法で保存した値も読めます。
          </p>
          <CodeBlock lang="rb" title={model} code={extractRegion(changed, 'model')} />
          <p>
            記録では <code>previous:</code> を書かないと <code>Decryption</code>{' '}
            の例外が発生し、書くと元のメモを読めました。すべての値を <code>encrypt</code> で暗号化し直したら、
            <code>previous:</code> を外します。
          </p>
        </>
        <Places show={show} select={find} />
        <Requests show={show} select={(next) => ask((now) => ({ ...now, ...next }))} />
      </Reading>
    </>
  )
}
