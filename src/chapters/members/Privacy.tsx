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
import { Hint, Reading, Sample } from '../../components/Lesson'
import { CodeBlock } from '../../components/code'
import { Workshop } from '../../components/Workshop'
import type { ChapterProps } from '../../desk'
import data from '../../../examples/member_records.json'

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
            <code>{count > i ? limits[i] : '—'}</code>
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

export function Privacy({ tab }: ChapterProps) {
  return (
    <>
      <Flow />
      <Reading id="16" tab={tab}>
        <>
          <h2>貸し出しメモを読む必要がある人</h2>
          <p>
            青木さんの予約のメモには「双眼鏡を借りたい」と書いてあります。貸し出し担当は必要な台数を用意するために、このメモを読みます。しかし、受付で使う名簿にもメモを印刷すると、貸し出しに関わらない人まで内容を読めてしまいます。
          </p>
          <p>
            第13章では名簿を開ける人を主催者に限定し、名簿に載せる項目も予約番号と名前だけに絞りました。上の実習で「表示名」と「貸し出しメモ」を切り替え、同じ予約の情報でも保存先と出力先が違うことを確認しましょう。
          </p>
          <h3>ログに残る個人情報</h3>
          <p>
            障害を調べるときに読むログにも注意が必要です。たとえば、Railsが受け取ったパラメータをそのままログに出力すると、参加者の名前やメモまで読めてしまいます。そこで、ログで値を隠すパラメータを{' '}
            <code>filter_parameters</code> で指定します。
          </p>
          <Sample
            path="member_spec.rb"
            region="filter"
            caption="サンプルアプリの filter_parameters の設定を、予約の入力例に適用します。"
          />
          <CodeBlock
            lang="json"
            title="フィルターを適用した結果"
            code={JSON.stringify(data.privacy.masked, null, 2)}
          />
          <p>
            イベントIDの7は残り、名前とメモは <code>[FILTERED]</code>{' '}
            に置き換わりました。ただし、アプリのコードで独自に出力した文字列や、URLを記録する別のサーバーのログでも値が隠れているとは限りません。ログの出力先ごとに、実際の内容を確認します。
          </p>
          <Hint>
            誰がどんな操作をしたかを後から調べるための記録を監査ログと呼びます。第15章の変更履歴も監査ログの1つです。名前を訂正した場合は、日時、操作の種類、会員ID、予約番号を記録し、訂正前後の名前は記録しません。
          </Hint>
        </>
        <>
          <h2>入力された名前の使い方ごとに対策する</h2>
          <p>
            名前に使える記号を制限する前に、入力された名前をどこで使うかを整理します。検索条件に使うときはデータベースが、画面に表示するときはブラウザが文字列を解釈します。解釈するプログラムが違うので、必要な対策も違います。
          </p>
          <h3>SQLインジェクションの対策</h3>
          <p>
            入力された文字列をSQLに直接連結すると、値の一部がSQLの命令として解釈されるおそれがあります。この問題をSQLインジェクションと呼びます。次の例では本人の予約に絞ってから、検索条件をカラム名と値に分けて渡します。
          </p>
          <Sample
            path="member_spec.rb"
            region="lookup"
            caption="予約番号1と2に同じ名前を登録し、予約番号1の本人として検索するテストです。"
          />
          <p>
            <code>params.expect(:name)</code> で名前を1つ取り出し、<code>where</code>{' '}
            に値として渡します。こうすると、<code>O'Neil</code> に含まれる引用符も名前の一部として扱えます。
          </p>
          <p>
            ただし、名前だけで全員の予約を検索すると、予約番号1と2の両方が見つかります。第13章と同じように{' '}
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
            CSRFはログイン中のユーザーのブラウザに、別のサイトから本人が意図しない操作をさせる攻撃です。第12章ではフォームにCSRFトークンを入れました。本人のCookieが付いていても、CSRFトークンのない変更にはRailsが
            {data.csrf}を返しました。
          </p>
          <Sample
            path="member_setup.rb"
            region="session"
            caption="サンプルアプリのCookieとログの設定です。CSRFトークンの検証はコントローラーで行います。"
          />
          <p>
            <code>secure</code> は、通信を暗号化するHTTPSのときだけCookieを送信する指定です。<code>httponly</code>{' '}
            はページ内のJavaScriptによるCookieの読み取りを制限し、<code>same_site</code>{' '}
            は別のサイトからのリクエストにCookieを付ける条件を制限します。これらの設定をCSRFトークンの検証と組み合わせて使います。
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
          <Sample
            path="member_service.rb"
            region="limit"
            caption="ログインしているかを確認した後、show アクションだけにレート制限をかけます。"
          />
          <p>
            <code>by</code> には <code>-&gt; {'{ @account.id }'}</code>{' '}
            を指定します。ラムダと呼ばれる書き方で、呼び出すと会員IDを返します。リクエストの数はこの会員IDごとに数えます。上限を超えると、
            <code>with</code>{' '}
            で指定した処理が429を返します。429はリクエストが多すぎることを表すステータスコードです。
          </p>
          <h3>本番環境での上限の決め方</h3>
          <p>
            上限が2回では、電波が悪くてページを再読み込みした人もすぐに制限されます。普段のリクエスト数や混雑時の待ち時間を調べて上限を決め、制限されたユーザーにはいつから再びアクセスできるかを伝えます。
          </p>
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
            今回は問い合わせに備えて、返却を確認した日から30日後に貸し出しメモを削除することにします。この期間は教材用に決めたものです。実際には情報の利用目的や保存に関するルールを、運営側に確認して決めます。
          </p>
          <p>
            上の実習で「保存期間が過ぎたメモを削除」を押してください。予約テーブルのメモは <code>NULL</code>{' '}
            になります。名簿と監査ログにはもともとメモが含まれていないので、変わりません。残っている予約番号もほかのテーブルと照合すれば、本人を特定できる情報です。
          </p>
          <h3>データの暗号化とバックアップ</h3>
          <p>
            通信中のデータはHTTPSで保護します。データベースに保存したメモを保護する方法の1つがActive
            Recordの暗号化です。暗号化した値を復号する鍵を誰が使えるようにするか、鍵を変更するときに以前の鍵で暗号化した値をどう読むかも決めておきます。
          </p>
          <p>
            障害に備えて取得したバックアップには、削除したメモが残っているかもしれません。そのため、バックアップにも保存期間と閲覧権限を決めておきます。復元の訓練では、保存期間が過ぎたメモをもう一度削除してから、サービスを再開できることまで確認します。
          </p>
          <Hint>
            監査ログについても閲覧権限と保存期間を決めます。メモを削除したときは、対象の予約番号、実行日時、結果を記録しておけば、削除した値を記録しなくても、処理が成功したかどうかを後から確認できます。
          </Hint>
        </>
      </Reading>
    </>
  )
}
