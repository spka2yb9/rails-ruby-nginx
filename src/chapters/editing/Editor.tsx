import { useState } from 'react'
import type { ChapterProps } from '../../desk'
import { Reading } from '../../components/Lesson'
import { CodeBlock, extractRegion, Shell } from '../../components/code'
import { Decision, Rows } from '../../components/Workshop'
import { Panel, usePanel } from '../../components/Lab'
import { editorData as data, keyLines, localeParts, missedLog, type LocalePart, type Operation } from '../../labs/editing/editor'
import {
  FlashLab,
  FormLab,
  LocaleLab,
  OperationLab,
  RemovalLab,
  type FlashView,
  type FormView,
  type RemovalView,
} from './EditorLab'
import application from '../../../examples/event_editor/app/config/application.rb?raw'
import columns from '../../../examples/event_editor/app/db/migrate/20270405000000_add_schedule_times_to_events.rb?raw'
import controller from '../../../examples/event_editor/app/app/controllers/events_controller.rb?raw'
import deletePage from '../../../examples/event_editor/app/app/views/events/delete.html.erb?raw'
import edit from '../../../examples/event_editor/app/app/views/events/edit.html.erb?raw'
import form from '../../../examples/event_editor/app/app/views/events/_form.html.erb?raw'
import helper from '../../../examples/event_editor/app/app/helpers/events_helper.rb?raw'
import layout from '../../../examples/event_editor/app/app/views/layouts/application.html.erb?raw'
import locale from '../../../examples/event_editor/app/config/locales/ja.yml?raw'
import model from '../../../examples/event_editor/app/app/models/event.rb?raw'
import routes from '../../../examples/event_editor/app/config/routes.rb?raw'
import spec from '../../../examples/event_editor/app/spec/requests/events_spec.rb?raw'
import testing from '../../../examples/event_editor/app/config/environments/test.rb?raw'

const all = localeParts.map((p) => p.value)
const without = (part: LocalePart) => all.filter((p) => p !== part)
/** 削除と中止のルートを加える前の routes.rb */
const firstRoutes = routes.replace(/ do\n {4}member do[\s\S]*?\n {2}end\n/, '\n')
const indented = (region: string, spaces: number) => extractRegion(locale, region).replace(/^/gm, ' '.repeat(spaces))
const failed = (name: keyof typeof data.specs) =>
  data.specs[name].filter(([, status]) => status === 'failed').map(([title]) => `「${title}」`).join('')

export function Editor({ tab }: ChapterProps) {
  const { panel, show } = usePanel()
  const [op, setOp] = useState<Operation>('index')
  const [filled, setFilled] = useState<FormView>({ screen: 'edit', input: 'ok' })
  const [flash, setFlash] = useState<FlashView>({ outcome: 'saved', way: 'flash' })
  const [kept, setKept] = useState<LocalePart[]>(all)
  const [removal, setRemoval] = useState<RemovalView>({ target: '9', way: 'none' })
  return (
    <>
      <Panel ref={panel}>
        {tab === 0 ? (
          <OperationLab op={op} select={setOp} />
        ) : tab === 1 ? (
          <FormLab view={filled} select={setFilled} />
        ) : tab === 2 ? (
          <FlashLab view={flash} select={setFlash} />
        ) : tab === 3 ? (
          <LocaleLab kept={kept} select={setKept} />
        ) : (
          <RemovalLab view={removal} select={setRemoval} />
        )}
      </Panel>
      <Reading id="12" tab={tab}>
        <>
          <h2>終了時刻の間違いを主催者が直せるようにする</h2>
          <p>
            募集ページを見た主催者から「天体観測会の終了が20時になっています。正しくは21時です」と連絡が来ました。数日前、開発者が日時の保存方法を変えたときに、終了時刻を間違えて入力していました。
          </p>
          <p>
            第6章では日時を「8月21日 19:00〜21:00」という文字列で保存しました。文字列では開催日の順に並べることも、終了が開始より後かを調べることもできません。そこで、日時型のカラムを2つ追加しました。
          </p>
          <CodeBlock title="db/migrate/20270405000000_add_schedule_times_to_events.rb" lang="rb" code={columns.trim()} />
          <p>
            <code>add_column</code> は既存のテーブルにカラムを追加するメソッドで、<code>datetime</code>{' '}
            は日時を保存する型です。開発者は追加したカラムにRailsコンソールで値を入力し、次のマイグレーションで古い{' '}
            <code>schedule</code> を削除しました。
          </p>
          <p>
            主催者は間違いに気づいても、自分では直せません。写真教室の主催者からも「秋に開く教室のページを自分で作りたい」と頼まれています。そこで、イベントの一覧、作成、編集、削除の画面を作ります。ログインの機能は第13章で作るので、それまではローカル環境だけで動かします。
          </p>
          <h3>7つの操作のルートを1行で定義する</h3>
          <p>
            データの作成（Create）、表示（Read）、更新（Update）、削除（Delete）を、頭文字からCRUDと呼びます。画面で使う操作は、一覧や入力画面の表示も含めると7つになります。第7章では{' '}
            <code>get "/events/:id"</code> のようにルートを1つずつ書きましたが、この7つのルートは <code>resources</code>{' '}
            の1行で定義できます。
          </p>
          <CodeBlock title="config/routes.rb" lang="rb" code={firstRoutes.trim()} />
          <p>
            ターミナルで <code>bin/rails routes</code> を実行すると、定義されたルートが表示されます。
            <code>-c events</code> は <code>EventsController</code> のルートだけに絞るオプションです。
          </p>
          <Shell title="bin/rails routes -c events の出力" lang="txt" code={data.routes.join('\n')} />
          <p>
            1行が1つのルートです。左からルートの名前、HTTPメソッド、パス、呼び出すアクションの順に並びます。
            <code>:id</code> には7のようなイベントIDが入ります。<code>(.:format)</code> は返す形式を{' '}
            <code>/events/7.json</code> のようにパスに書けることを表します。今回の画面では使いません。
          </p>
          <p>
            同じ <code>/events/7</code> でも、GETなら <code>show</code>、PATCHなら <code>update</code>、DELETEなら{' '}
            <code>destroy</code>{' '}
            が呼び出されます。PATCHは保存済みのデータの一部を変更するHTTPメソッド、DELETEは削除するHTTPメソッドです。PUTも{' '}
            <code>update</code> を呼び出しますが、RailsのフォームはPATCHを使います。
          </p>
          {show('終了日時を直して更新する', () => setOp('update'))}
          <p>
            主催者が編集画面で終了日時を21時に直した記録です。Railsは <code>ends_at</code>{' '}
            を更新した後に303を返し、ブラウザが募集ページを開いています。SQLの12:00は日本時間の21時です。データベースには日本時間から9時間を引いたUTCの時刻で保存されます。UTCは第15章で説明します。
          </p>
          <h3>PATCHとDELETEは _method を付けたPOSTで送る</h3>
          <p>
            ブラウザが送信したリクエストはPATCHではなく <code>POST /events/7</code>{' '}
            です。HTMLのフォームで指定できるHTTPメソッドは、GETとPOSTだけだからです。
          </p>
          <p>
            編集画面のフォームには <code>_method</code> という名前の入力欄もあり、値は <code>patch</code>{' '}
            です。画面に表示されないので、隠しフィールドと呼びます。Railsはルートを選ぶ前に <code>_method</code>{' '}
            を読み、PATCHのリクエストとして処理します。
          </p>
          {show('秋の写真教室を削除する', () => setOp('destroy'))}
          <p>
            削除も同じようにPOSTで送られ、<code>_method</code> の値は <code>delete</code> です。
          </p>
          <p>
            削除をGETのリンクで作ってはいけません。GETはデータを変えずに内容を取得するHTTPメソッドです。検索エンジンのクローラーや、リンク先を先に読み込むブラウザの機能は、人が押していないリンクを開くことがあります。GETで削除すると、そのときにイベントが消えてしまいます。データを変更する操作にはPOST、PATCH、DELETEを使います。
          </p>
          <h3>リンクのパスをルートの名前から作る</h3>
          <p>
            <code>bin/rails routes</code> の左端に出る名前に <code>_path</code>{' '}
            を付けたメソッドは、そのルートのパスを返します。このメソッドをパスヘルパーと呼びます。左端が空いている行では、パスが同じ上の行の名前を使います。
          </p>
          <Rows label="パスヘルパーと、返されるパス" columns={['パスヘルパー', '返されるパス']} rows={Object.entries(data.paths)} />
          <p>
            リンクやリダイレクト先には文字列の代わりにパスヘルパーを使います。パスを変更しても、名前が同じならリンクを直す必要はありません。名前が変わったときは画面を表示した時点で例外が発生するので、直し忘れに気づけます。保存済みのイベントのパスは{' '}
            <code>redirect_to @event</code> のようにモデルを渡すだけでも指定できます。
          </p>
          <h3>直すファイルを画面のURLから探す</h3>
          <p>
            初めて担当するアプリで「編集画面の見出しを変えてほしい」と頼まれたら、直すファイルを次の順に探します。
          </p>
          <ol>
            <li>
              ブラウザのアドレス欄でパスを確認します。編集画面なら <code>/events/7/edit</code> です。
            </li>
            <li>
              <code>bin/rails routes</code> の出力から、HTTPメソッドとパスが合う行を探します。IDの部分は <code>:id</code>{' '}
              と表示されています。
            </li>
            <li>
              右端が <code>events#edit</code> なら、<code>app/controllers/events_controller.rb</code> の <code>edit</code> と、
              <code>app/views/events/edit.html.erb</code> を開きます。
            </li>
          </ol>
          <Decision
            label="在庫の引き当てを取り消すリンク"
            hint="倉庫の在庫一覧に、注文のために確保した在庫を元に戻す「引き当てを取り消す」を追加します。ほかのリンクと見た目をそろえるため、GETのリンクで作る案が出ました。どう作りますか。"
            options={[
              [
                'GETのリンクで作る',
                '社内の巡回ツールなどが一覧のリンクを順番に開くと、誰も操作していない引き当てまで取り消されます。',
                false,
              ],
              [
                'フォームのボタンで作り、DELETEで送る',
                'リンクを順番に開くだけのツールでは取り消されません。ボタンの見た目はCSSでリンクとそろえられます。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>新規作成と編集で同じフォームを使う</h2>
          <p>
            第10章のフォームでは <code>form_with</code> の <code>url:</code> に送信先を、<code>scope:</code>{' '}
            にパラメータの名前を書きました。編集画面のフォームも同じ書き方で作るとどうなるかを、先に試しました。終了日時を21時に直して送信すると、天体観測会は20時のまま残り、同じ名前のイベントがID 9で追加されました。
          </p>
          <p>
            送信先が <code>/events</code> なので、新規作成の <code>create</code> が呼び出されたからです。編集画面では送信先を{' '}
            <code>/events/7</code> に変え、<code>_method</code> も付ける必要があります。<code>form_with</code> に{' '}
            <code>model:</code> でイベントを渡すと、この2つをRailsが決めます。
          </p>
          <div className="editor-html">
            <CodeBlock
              title="url: と scope: を書いて生成されたHTML（抜粋）"
              lang="erb"
              code={['<%= form_with scope: :event, url: "/events" do |form| %>', '', ...keyLines(data.by_url.html)].join('\n')}
            />
            <CodeBlock
              title="model: を書いて生成されたHTML（抜粋）"
              lang="erb"
              code={['<%= form_with model: @event do |form| %>', '', ...keyLines(data.forms.edit.html)].join('\n')}
            />
          </div>
          <p>
            違いは <code>action</code>、<code>_method</code>、ボタンの文字の3か所です。保存済みのイベントを渡すと、送信先は{' '}
            <code>/events/7</code>、<code>_method</code> は <code>patch</code> になりました。まだ保存していない{' '}
            <code>Event.new</code> を渡すと、送信先は <code>/events</code> になり、<code>_method</code>{' '}
            は付きません。入力欄には渡したイベントの値が入るので、第10章のように <code>value:</code> を書く必要もありません。
          </p>
          <h3>フォームを部分テンプレートにまとめる</h3>
          <p>
            フォームを部分テンプレートの <code>_form.html.erb</code>{' '}
            に書くと、新規作成と編集の両方の画面で使えます。画面ごとのビューに残るのは、見出しと、フォームを表示する1行だけです。
          </p>
          <CodeBlock title="app/views/events/edit.html.erb" lang="erb" code={edit.trim()} />
          <CodeBlock title="app/views/events/_form.html.erb" lang="erb" code={form.trim()} />
          <p>
            <code>render "form", event: @event</code> は <code>_form.html.erb</code> を表示し、その中で使う変数{' '}
            <code>event</code> に <code>@event</code> を渡します。部分テンプレートの中に <code>@event</code>{' '}
            と直接書くと、ほかの画面で使うときも同じ名前のインスタンス変数を用意しなければなりません。
          </p>
          <p>
            <code>datetime_field</code> は日時、<code>number_field</code> は数値の入力欄を作ります。
            <code>include_seconds: false</code> を付けると、値は分までになります。<code>errors.full_messages</code>{' '}
            はバリデーションのエラーメッセージの配列です。
          </p>
          <p>
            <code>form.label</code> と <code>form.submit</code>{' '}
            には表示する文字を渡していません。項目名とボタンの文字は「日本語の表示」の節で別のファイルにまとめて書きます。
          </p>
          <h3>保存できないときに入力画面をもう一度表示する</h3>
          <p>
            保存の処理は第10章の予約と同じ流れです。保存できたら303でリダイレクトし、できなければ422で入力画面を表示します。
          </p>
          <CodeBlock title="app/controllers/events_controller.rb" lang="rb" code={extractRegion(controller, 'save')} />
          <p>
            <code>update</code> は受け取った値をモデルに入れて保存し、成功すれば <code>true</code>、失敗すれば{' '}
            <code>false</code> を返します。<code>notice:</code> と <code>flash.now</code>{' '}
            は結果を通知する書き方で、次の節で説明します。
          </p>
          <p>
            実習の最初の記録では終了日時だけを直しています。表の色が付いた行は、最初に入っていた値から変えて送信した項目です。
            <code>UPDATE</code> に入っているのも、値が変わった <code>ends_at</code> だけでした。
          </p>
          {show('イベント名を空にして更新する', () => setFilled({ screen: 'edit', input: 'blank' }))}
          <p>
            <code>UPDATE</code> は発行されず、エラーメッセージが表示されました。<code>render :edit</code> は <code>edit</code>{' '}
            アクションを呼び出さず、<code>edit.html.erb</code> だけを表示します。<code>@event</code>{' '}
            には入力した値が残っているので、主催者は空の欄だけを入力し直せます。
          </p>
          <CodeBlock title="app/models/event.rb" lang="rb" code={extractRegion(model, 'validations')} />
          <p>
            <code>numericality</code> は数値かどうかを調べるバリデーションです。ここでは0より大きい整数だけを保存します。
            <code>comparison</code> はRails 7.0で追加された、ほかの値と比べるバリデーションです。<code>if:</code>{' '}
            に条件を書いたので、開始と終了の両方が入力されているときだけ比べます。<code>{'-> { }'}</code>{' '}
            の書き方は第29章で説明します。
          </p>
          {show('終了を開始より前にする', () => setFilled({ screen: 'edit', input: 'order' }))}
          <p>
            21:00のつもりで09:00と入力した間違いは、保存する前に見つかりました。一方、今回の20時は開始の19時より後なので、このバリデーションでは見つかりません。保存した後に募集ページへ移動するのは、参加者に見える内容を主催者がその場で確認できるようにするためです。
          </p>
          <CodeBlock title="app/controllers/events_controller.rb" lang="rb" code={extractRegion(controller, 'params')} />
          <p>
            受け取る項目は <code>event_params</code> にまとめ、<code>create</code> と <code>update</code> の両方で使います。
            <code>private</code> より下に書いたメソッドはクラスの外から呼び出せず、アクションにもなりません。
          </p>
          <p>
            <code>Event.new</code> と <code>update</code>{' '}
            は渡されたハッシュの値をまとめてモデルに代入します。この機能をマスアサインメントと呼びます。受け取った値をすべて渡すと、第8章の問いにあった{' '}
            <code>admin</code> のように、フォームにないカラムまで書き換えられます。許可した項目だけを渡すのは、これを防ぐためです。
          </p>
          <h3>入力した値が保存されないとき</h3>
          <p>
            イベントに持ち物の項目を増やすため、<code>belongings</code>{' '}
            のカラム、編集画面の入力欄、募集ページの表示を追加しました。ところが「上着」と入力して更新すると、「イベントを更新しました。」と通知されるのに、募集ページに持ち物が表示されません。開発環境のログで、値がどこまで届いたかを調べます。
          </p>
          <Shell title="log/development.log（実行時間などを省いて改行した抜粋）" lang="txt" code={missedLog} />
          <p>
            <code>Parameters</code> に <code>belongings</code>{' '}
            があるので、値はサーバーに届いています。しかし、その後に <code>UPDATE</code>{' '}
            がないので、コントローラーで除かれたと分かります。<code>event_params</code> に <code>:belongings</code>{' '}
            を追加すると、保存されるようになりました。
          </p>
          <p>
            <code>params.expect</code> は許可していない項目をログに出しません。第8章で紹介した <code>require</code> と{' '}
            <code>permit</code> の書き方なら、開発環境のログに{' '}
            <code>{data.item.permit.log.find((l) => l.startsWith('Unpermitted'))}</code> と出ます。<code>expect</code>{' '}
            を使うアプリでは <code>Parameters</code> と発行されたSQLを見比べて探します。
          </p>
          <h3>scaffold や標準のアプリとの違い</h3>
          <p>
            <code>bin/rails generate scaffold</code>{' '}
            は、ルート、コントローラー、ビュー、マイグレーションなどのひな型をまとめて作るコマンドです。ひな型では同じ{' '}
            <code>find</code> が <code>before_action</code>（第14章）にまとめられ、422は{' '}
            <code>:unprocessable_content</code>{' '}
            と書かれますが、動作は同じです。バリデーションと、削除してよい条件は入っていないので、自分で追加します。
          </p>
          <p>
            第2章で使った <code>--minimal</code>{' '}
            を付けずにアプリを作ると、ページ全体を読み込み直さずに画面を変えるTurboというライブラリも入ります。Turboも、保存できたら303、できなければ422が返ることを前提に動くので、コントローラーは同じ書き方で使えます。この教材ではTurboを使いません。
          </p>
          <Decision
            label="保存されない利用目的"
            hint="会議室の予約アプリに「利用目的」の欄を追加しました。入力して更新すると完了の通知が出ますが、詳細画面には表示されません。最初に何を調べますか。"
            options={[
              [
                'ログの Parameters と、その後の UPDATE に利用目的があるか',
                'Parameters だけにあればコントローラーを、UPDATE にもあれば詳細画面のビューを直します。どちらにもなければ、フォームの入力欄を調べます。',
                true,
              ],
              [
                '詳細画面のビューに、利用目的を表示するコードがあるか',
                'コードがあっても、保存されていなければ何も表示されません。保存されたかどうかはビューを読んでも分かりません。',
                false,
              ],
            ]}
          />
        </>
        <>
          <h2>すべての画面に同じリンクと保存の結果を表示する</h2>
          <p>
            主催者はどの画面からでもイベントの一覧へ戻りたいと考えています。同じリンクを4つのビューに書くと、変えるたびに4か所を直すことになります。すべての画面に共通する部分はレイアウトというテンプレートに書きます。
          </p>
          <CodeBlock title="app/views/layouts/application.html.erb" lang="erb" code={layout.trim()} />
          <p>
            <code>{'<%= yield %>'}</code> の位置に、<code>index.html.erb</code> や <code>edit.html.erb</code>{' '}
            の内容が入ります。<code>application.html.erb</code>{' '}
            という名前のレイアウトは、ほかの指定がない限り、すべての画面で使われます。
          </p>
          <p>
            <code>link_to</code> は表示する文字とリンク先から <code>{'<a>'}</code> タグを作るメソッドです。
            <code>notice</code> と <code>alert</code>{' '}
            は、コントローラーが設定した通知のメッセージを返します。通知がなければ <code>nil</code> を返すので、<code>if</code>{' '}
            の中は表示されません。<code>role</code> はその段落が通知であることをスクリーンリーダーに伝える属性です。
          </p>
          <h3>リダイレクトした後の画面には flash で通知する</h3>
          <p>
            更新に成功すると、ブラウザは303を受け取り、新しいリクエストで募集ページを開きます。第10章で見たように、インスタンス変数の値は次のリクエストに引き継がれません。そこで、次のリクエストまで値を残す{' '}
            <code>flash</code> に通知のメッセージを入れます。<code>redirect_to</code> の <code>notice:</code> は{' '}
            <code>flash[:notice]</code> にメッセージを入れる短い書き方です。この方法で表示する通知を、フラッシュメッセージと呼びます。
          </p>
          <p>
            実習の最初の記録は更新に成功したときのものです。送信した直後の募集ページには通知が出て、次に開いた一覧では消えています。
            <code>flash</code> の値はセッション（第13章）に保存され、次のリクエストで使うと消えます。
          </p>
          <h3>同じリクエストの画面には flash.now で通知する</h3>
          <p>
            更新に失敗したときは、リダイレクトせずに入力画面を表示します。この場合も <code>flash</code>{' '}
            を使うと、通知はどの画面に出るでしょうか。
          </p>
          {show('失敗の通知を flash に入れる', () => setFlash({ outcome: 'failed', way: 'flash' }))}
          <p>
            入力画面だけでなく、次に開いた一覧にも「保存できませんでした。」と出ています。入力をやめて一覧に戻った主催者は、別の操作に失敗したと思うかもしれません。今のリクエストだけで使うメッセージは{' '}
            <code>flash.now</code> に入れます。
          </p>
          {show('失敗の通知を flash.now に入れる', () => setFlash({ outcome: 'failed', way: 'now' }))}
          <p>
            通知は入力画面だけに出るようになりました。<code>redirect_to</code> の前では <code>flash</code>、
            <code>render</code> の前では <code>flash.now</code>{' '}
            を使います。続けて「保存の結果」を「保存できた」に変えると、リダイレクトの前に <code>flash.now</code>{' '}
            を使った場合を確認できます。このときはどちらの画面にも通知が出ません。
          </p>
          <h3>共通のファイルを直したときに表示が変わる画面</h3>
          <p>
            共通のファイルを直すと、複数の画面の表示が変わります。4つのファイルを1つずつ変更し、どの画面のHTMLが変わったかを調べました。
            <code>events_helper.rb</code> は日時の表示をまとめたファイルで、次の節で説明します。
          </p>
          <Rows
            label="変更したファイルと、HTMLが変わった画面"
            columns={['変更したファイル', '一覧', '募集ページ', '新規作成', '編集']}
            rows={data.reach.map(([path, seen]) => [
              String(path).replace('app/', ''),
              ...(seen as boolean[]).map((yes) => (yes ? '変わった' : '—')),
            ])}
          />
          <p>
            修正を頼まれた画面だけでなく、同じファイルを使うほかの画面も開いて確認します。<code>_form.html.erb</code>{' '}
            に「新規作成のときだけ表示する」といった条件が増えてきたら、フォームを画面ごとに分けます。
          </p>
          <h3>ビューのファイルを画面のHTMLから探す</h3>
          <p>
            画面のどの部分がどのファイルから作られたかは、開発環境のHTMLで調べられます。ブラウザの開発者ツールで編集画面のHTMLを開くと、次のコメントが入っています。
          </p>
          <Shell title="編集画面のHTMLに入っていたコメント" lang="txt" code={data.comments.map((c) => `<!-- ${c} -->`).join('\n')} />
          <p>
            <code>BEGIN</code> から <code>END</code> までが、そのファイルから作られた部分です。<code>rails new</code>{' '}
            で作ったアプリでは、開発環境でこのコメントが出るように最初から設定されています。古いバージョンから更新してきたアプリで出ないときは、
            <code>config/environments/development.rb</code> で{' '}
            <code>config.action_view.annotate_rendered_view_with_filenames</code> を <code>true</code> にします。
          </p>
        </>
        <>
          <h2>項目名とエラーメッセージを日本語にする</h2>
          <p>
            Railsが作る項目名やエラーメッセージは、最初の設定では英語です。イベント名を空にし、終了を開始より前にして送信したときの表示を、日本語にした後と並べました。
          </p>
          <Rows
            label="最初の設定と、日本語にした後の表示"
            columns={['画面の部分', '最初の設定', '日本語にした後']}
            rows={[
              ['項目名', 'Title', 'イベント名'],
              ['イベント名のエラー', "Title can't be blank", 'イベント名を入力してください'],
              [
                '終了日時のエラー',
                'Ends at must be greater than 2027-08-21 19:00:00 +0900',
                '終了日時は開始日時より後にしてください',
              ],
              ['ボタン', 'Update Event', '更新する'],
            ]}
          />
          <p>
            Railsはこのような文言を、言語ごとに用意したファイルから取得します。この仕組みをI18n（国際化）と呼びます。まず、使う言語を日本語に変えます。
          </p>
          <CodeBlock title="config/application.rb" lang="rb" code={extractRegion(application, 'locale')} />
          <p>
            <code>time_zone</code> は入力と表示に日本時間を使う設定です。日本語の文言は <code>config/locales/ja.yml</code>{' '}
            に書きます。言語ごとの文言を書くこのようなファイルを、ロケールファイルと呼びます。形式はYAMLで、インデントで項目の階層を表します。
          </p>
          <CodeBlock
            title="config/locales/ja.yml（項目名とエラーメッセージ）"
            lang="yml"
            code={`ja:\n  activerecord:\n${indented('names', 4)}\n${indented('errors', 2)}`}
          />
          <p>
            <code>errors.format</code> は項目名とエラーメッセージをつなぐ書式です。<code>{'%{attribute}'}</code> に項目名、
            <code>{'%{message}'}</code> にエラーメッセージが入ります。<code>reservations</code> と{' '}
            <code>restrict_dependent_destroy</code> は次の節でイベントを削除できない理由を表示するときに使います。
          </p>
          {show('エラーメッセージを外す', () => setKept(without('errors')))}
          <p>
            <code>Translation missing</code>{' '}
            の後に並んでいるのは、Railsがエラーメッセージを探した場所です。ドットは <code>ja.yml</code>{' '}
            の階層の区切りを表します。上から順に探し、最初に見つかったものを使います。一番上は1つの項目だけに使う文言、一番下はどのモデルでも使う文言です。
          </p>
          <p>
            終了日時の文言はその項目だけに使う場所に書きました。共通の文言を使うと「{data.locale.general}
            」となり、主催者には読みにくいからです。<code>{'%{count}'}</code> には比べた値がそのまま入ります。
          </p>
          {show('項目名を外す', () => setKept(without('names')))}
          <p>
            項目名がないと、カラム名から作った英語が表示されます。<code>Translation missing</code>{' '}
            とは出ないので、画面を見て探します。
          </p>
          <h3>ボタンと日時の書式</h3>
          <p>
            ボタンの文字と日時の書式も <code>ja.yml</code> に書きます。
          </p>
          <CodeBlock
            title="config/locales/ja.yml（ボタンと日時の書式）"
            lang="yml"
            code={`ja:\n${indented('buttons', 2)}\n${indented('formats', 2)}`}
          />
          <p>
            <code>form.submit</code> に文字を渡さないと、新規作成では <code>create</code>、編集では <code>update</code>{' '}
            の文言がボタンに表示されます。日時の書式では <code>%-m</code> が月、<code>%-d</code> が日、<code>%H:%M</code>{' '}
            が時刻を表します。<code>-</code> を付けると先頭の0が省かれ、08月ではなく8月になります。
          </p>
          <CodeBlock title="app/helpers/events_helper.rb" lang="rb" code={helper.trim()} />
          <p>
            <code>l</code> は日時を文字列にするメソッドで、<code>format: :event</code> と書くと <code>ja.yml</code> の{' '}
            <code>event</code>{' '}
            の書式を使います。「8月21日 19:00〜21:00」は一覧と募集ページの両方に表示するので、この処理を{' '}
            <code>app/helpers</code> のメソッドにまとめました。ビューで使うこのようなメソッドをヘルパーメソッドと呼びます。
          </p>
          <p>
            1行目の <code>module</code> は、メソッドをまとめるモジュールを作る書き方です。Railsは <code>app/helpers</code> のモジュールを読み込み、どのビューからも呼び出せるようにします。モジュールは第28章で詳しく説明します。
          </p>
          {show('日時の書式を外す', () => setKept(without('formats')))}
          <p>
            <code>l</code> は書式が見つからないと例外を発生させます。募集ページは500になり、参加者も開けません。
          </p>
          <h3>翻訳の漏れをテストで見つける</h3>
          <p>
            翻訳の漏れに本番で初めて気づくことがないように、テスト環境では例外を発生させます。<code>rails new</code>{' '}
            で作ったアプリでは次の行がコメントになっているので、先頭の <code>#</code> を外します。
          </p>
          <CodeBlock title="config/environments/test.rb" lang="rb" code={extractRegion(testing, 'strict')} />
          <p>
            これで、エラーメッセージが足りないと例外が発生します。項目名が足りないときは英語のままなので、項目名も調べるなら{' '}
            <code>true</code> を <code>:strict</code> に変えます。
          </p>
          <p>
            <code>rails-i18n</code>{' '}
            というgemを追加すると、共通のエラーメッセージ、ボタンの文字、曜日の名前などの日本語がまとめて入ります。自分で書くのは項目名と、アプリ独自の文言や書式だけになります。既存のアプリに日本語の文言を追加するときは、先に{' '}
            <code>Gemfile</code> にこのgemがあるかを確認してください。
          </p>
          <h3>項目を1つ増やすときに直す場所</h3>
          <p>
            持ち物の欄を例に、直す場所を1か所ずつ忘れたときの結果を調べました。項目を増やすときは次の5か所を直し、保存した値をテストで確認します。
          </p>
          <Rows
            label="直し忘れた場所と、その結果"
            columns={['直し忘れた場所', '「上着」と入力して更新した結果']}
            rows={[
              ['マイグレーション', '入力欄は表示されるが、更新すると500になる'],
              ['_form.html.erb', '入力欄が表示されない'],
              ['event_params', '更新に成功したと通知されるが、値は保存されない'],
              ['show.html.erb', '保存されるが、募集ページに表示されない'],
              ['ja.yml', `項目名が ${data.item.names.label} と英語で表示される`],
            ]}
          />
        </>
        <>
          <h2>予約があるイベントは削除できないようにする</h2>
          <p>
            主催者は、間違えて作ったイベントを自分で消したいと考えています。秋の写真教室にはまだ予約がないので、消しても困る人はいません。一方、天体観測会には2件の予約があります。予約まで消すと、申し込んだ人に連絡できなくなります。そこで、予約の件数を見てから削除か中止を選ぶ画面を作りました。
          </p>
          <CodeBlock title="app/views/events/delete.html.erb" lang="erb" code={deletePage.trim()} />
          <p>
            <code>button_to</code> はボタンが1つだけのフォームを作ります。<code>method: :delete</code> を付けると、
            <code>_method</code> の値が <code>delete</code> になります。
          </p>
          <p>
            この画面の表示と中止の操作は、<code>resources</code> の7つの操作に含まれません。イベント1件に対する操作のルートは{' '}
            <code>member</code> の中に追加します。
          </p>
          <CodeBlock title="config/routes.rb" lang="rb" code={routes.trim()} />
          <p>
            <code>get :delete</code> は <code>GET /events/:id/delete</code>、<code>post :call_off</code> は{' '}
            <code>POST /events/:id/call_off</code> のルートになります。パスヘルパーは <code>delete_event_path</code> と{' '}
            <code>call_off_event_path</code> です。
          </p>
          <p>
            実習の最初の記録では予約のない秋の写真教室を削除できました。天体観測会も同じように削除してみます。
          </p>
          {show('予約があるイベントを削除する', () => setRemoval({ target: '7', way: 'none' }))}
          <p>
            第9章で付けた外部キー制約により、MySQLがエラーを返しました。イベントだけを削除すると、存在しないイベントを予約が参照することになるからです。データは守られましたが、主催者には500の画面が表示され、削除できない理由が分かりません。
          </p>
          <h3>予約がある場合の動作を dependent で決める</h3>
          <p>
            イベントを削除するときに予約をどうするかは、<code>has_many</code> の <code>dependent:</code> で指定します。
          </p>
          {show('dependent: :destroy を指定して削除する', () => setRemoval({ target: '7', way: 'destroy' }))}
          <p>
            予約が1件ずつ削除された後に、イベントも削除されました。通知は「イベントを削除しました。」だけなので、主催者は予約が消えたことに気づけません。
            <code>:destroy</code> は注文の下書きとその明細のように、親がなくなれば不要になるデータに使います。
          </p>
          {show(':restrict_with_error を指定して削除する', () => setRemoval({ target: '7', way: 'restrict' }))}
          <p>
            <code>:restrict_with_error</code> は予約が1件でもあれば削除を中止し、イベントの <code>errors</code>{' '}
            に理由を追加します。残しておきたい記録があるときは、こちらを指定します。
          </p>
          <CodeBlock title="app/models/event.rb" lang="rb" code={extractRegion(model, 'reservations')} />
          <CodeBlock title="app/controllers/events_controller.rb" lang="rb" code={extractRegion(controller, 'destroy')} />
          <p>
            削除しなかったとき、<code>@event.destroy</code> は <code>false</code>{' '}
            を返します。そこで、エラーメッセージを通知に入れ、422で同じ画面を表示しました。
          </p>
          <p>
            <code>:restrict_with_error</code>{' '}
            は予約があるかを検索してから削除します。検索した直後に予約が入った場合も試すと、外部キー制約のエラーで500になり、新しい予約は残りました。
            <code>:restrict_with_error</code>{' '}
            は主催者に理由を伝えるために、外部キー制約は処理が重なったときにもデータを守るために、両方とも付けておきます。
          </p>
          <h3>予約があるイベントは中止にする</h3>
          <p>
            予約があるイベントを中止することになったら、イベントは削除せず、中止にした日時を保存します。そのために、
            <code>called_off_at</code> という日時型のカラムを追加しました。
          </p>
          <CodeBlock title="app/controllers/events_controller.rb" lang="rb" code={extractRegion(controller, 'call_off')} />
          <p>
            <code>Time.current</code> は現在の日時を返します。<code>||</code> は左側が <code>nil</code>{' '}
            なら右側の値を使う書き方なので、中止の操作が2回届いても最初の日時が残ります。<code>update!</code>{' '}
            のように名前の最後に <code>!</code> が付く保存のメソッドは、保存できなかったときに例外を発生させます。
          </p>
          {show('予約があるイベントを中止にする', () => setRemoval({ target: '7', way: 'call_off' }))}
          <p>
            予約は2件とも残り、募集ページには中止と表示されました。<code>called_off_at</code>{' '}
            がNULLなら開催予定、日時が入っていれば中止です。真偽値のカラムと違い、いつ中止にしたかも分かります。
          </p>
          <p>
            募集ページの表示を変えただけでは、申し込みは止まりません。予約を保存する処理でも <code>called_off_at</code>{' '}
            を調べ、中止ならエラーを返す必要があります。全員の予約をまとめてキャンセルする処理は第39章、参加者へのメールは第54章で扱います。
          </p>
          <p>
            削除するのは、間違えて作ったデータのうち、まだ誰も使っていないものだけにします。削除した行は元に戻せませんが、中止なら{' '}
            <code>called_off_at</code> をNULLに戻せば取り消せます。
          </p>
          <h3>動作が変わったら失敗するテストを書く</h3>
          <p>
            更新と削除の動作をテストに書きます。<code>event</code> は終了が20時のイベントで、テストごとに作成します。
          </p>
          <CodeBlock title="spec/requests/events_spec.rb（更新）" lang="rb" code={extractRegion(spec, 'update')} />
          <CodeBlock title="spec/requests/events_spec.rb（削除）" lang="rb" code={extractRegion(spec, 'destroy')} />
          <p>
            <code>http.patch</code> はPATCH、<code>http.delete</code> はDELETEのリクエストをアプリに送ります。
            <code>reload</code> はデータベースから値を読み直すメソッド、<code>Time.zone.local</code>{' '}
            は日本時間の日時を作るメソッドです。
          </p>
          <p>
            3つのテストが通ることを確認した後、コードをわざと1か所ずつ間違えて、テストをもう一度実行しました。
          </p>
          <Rows
            label="コードの変更と、失敗したテスト"
            columns={['コードの変更', '失敗したテスト']}
            rows={[
              ['event_params から :ends_at を外す', failed('params')],
              ['開始と終了を比べるバリデーションを消す', failed('order')],
              [':restrict_with_error を :destroy に変える', failed('dependent')],
            ]}
          />
          <p>
            どの間違いも少なくとも1つのテストで見つかりました。ステータスコードだけでなく、データベースに残った値も調べているからです。
          </p>
          <Decision
            label="破損した本を蔵書から外す"
            hint="図書館で、破損した本を蔵書の一覧から消してほしいと頼まれました。この本には過去の貸し出しの記録が20件あります。どう作りますか。"
            options={[
              [
                '本の行と、貸し出しの記録を削除する',
                '一覧からは消えますが、集計する貸し出しの件数も減ります。最後に誰が借りたかを聞かれても、調べられません。',
                false,
              ],
              [
                '廃棄した日のカラムを追加し、一覧から除く',
                '貸し出しの記録は残ります。検索や集計を作るたびに、廃棄した本を含めるかどうかを決める必要があります。',
                true,
              ],
            ]}
          />
          <h3>公開しているサーバーにはまだ置けない</h3>
          <p>
            天体観測会の終了は21時に直り、募集ページには「8月21日 19:00〜21:00」と表示されています。主催者は開発者に頼まずに、イベントを直したり作ったりできるようになりました。
          </p>
          <p>
            ただし、この画面にはログインがありません。URLを知っていれば、誰でも第11章の名簿を開き、イベントを編集し、削除も中止もできます。公開しているサーバーに置く前に、誰がログインしているのか、そのユーザーがどのイベントを編集してよいのかを確認する処理が必要です。次の章で、ログインの機能から作ります。
          </p>
        </>
      </Reading>
    </>
  )
}
