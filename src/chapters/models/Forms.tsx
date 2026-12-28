import { useState } from 'react'
import type { ChapterProps } from '../../desk'
import { Hint, Reading } from '../../components/Lesson'
import { CodeBlock, extractRegion } from '../../components/code'
import { Decision, Rows } from '../../components/Workshop'
import { Panel, usePanel } from '../../components/Lab'
import { firstRow, type Place } from '../../labs/models/forms'
import {
  CheckLab,
  PermitLab,
  PlaceLab,
  SaveLab,
  SignupLab,
  type CheckView,
  type PermitView,
  type SaveView,
  type SignupView,
} from './FormsLab'
import createItems from '../../../examples/event_forms/schedule/create_schedule_items.rb?raw'
import oneByOne from '../../../examples/event_forms/schedule/one_by_one.rb?raw'
import eventModel from '../../../examples/event_forms/schedule/event.rb?raw'
import itemModel from '../../../examples/event_forms/schedule/schedule_item.rb?raw'
import editView from '../../../examples/event_forms/schedule/top/events/edit.html.erb?raw'
import rowView from '../../../examples/event_forms/schedule/views/events/edit.html.erb?raw'
import events from '../../../examples/event_forms/schedule/events_controller.rb?raw'
import locale from '../../../examples/event_forms/ja.yml?raw'
import uniqueItem from '../../../examples/event_forms/checks/uniqueness.rb?raw'
import checkedEvent from '../../../examples/event_forms/checks/event.rb?raw'
import inOrder from '../../../examples/event_forms/signup/steps/signups_controller.rb?raw'
import together from '../../../examples/event_forms/signup/transaction/signups_controller.rb?raw'
import withForm from '../../../examples/event_forms/signup/form/signups_controller.rb?raw'
import signupForm from '../../../examples/event_forms/signup/form/signup_form.rb?raw'
import nestedAccount from '../../../examples/event_forms/signup/nested/account.rb?raw'
import signupSpec from '../../../examples/event_forms/signup/signup_spec.rb?raw'

/** ビューの中から、本文で説明する行だけを取り出す。 */
const part = (pattern: RegExp) => extractRegion(pattern.exec(rowView)![0])
const rowErrors = part(/^ *<% row\.object[\s\S]*?<% end %>/m)
const checkbox = part(/^ *<%= row\.checkbox.*$/m)
const inputNames: Record<string, string> = { starts_at: '開始時刻', title: '内容', id: 'ID（隠しフィールド）' }

export function Forms({ tab }: ChapterProps) {
  const { panel, show } = usePanel()
  const [save, setSave] = useState<SaveView>({ saving: 'rows', input: 'blank' })
  const [permit, setPermit] = useState<PermitView>({ permit: 'no_id', edit: 'edit' })
  const [check, setCheck] = useState<CheckView>({ check: 'uniqueness', change: 'same' })
  const [signup, setSignup] = useState<SignupView>({ way: 'steps', situation: 'full' })
  const [place, setPlace] = useState<Place>('nested')
  return (
    <>
      <Panel ref={panel}>
        {tab === 0 ? (
          <SaveLab view={save} select={setSave} />
        ) : tab === 1 ? (
          <PermitLab view={permit} select={setPermit} />
        ) : tab === 2 ? (
          <CheckLab view={check} select={setCheck} />
        ) : tab === 3 ? (
          <SignupLab view={signup} select={setSignup} />
        ) : (
          <PlaceLab view={place} select={setPlace} />
        )}
      </Panel>
      <Reading id="45" tab={tab}>
        <>
          <h2>エラーが出たのに、一部の行だけ変わっていた</h2>
          <p>
            天体観測会では、受付と説明、月の観察、星座の話を順番に行います。主催者から「当日の進行表を募集ページに載せたい」と依頼がありました。1つのイベントに何行もあるので、進行表は別のテーブルに保存します。
          </p>
          <CodeBlock title="db/migrate/…_create_schedule_items.rb" lang="rb" code={extractRegion(createItems, 'migration')} />
          <p>
            その後、準備に時間がかかることが分かり、開始を10分遅らせることになりました。主催者が1つの画面で直せるように、編集画面には3行分の入力欄を並べます。最初に書いたのは、送信された行を1行ずつ保存する処理です。
          </p>
          <CodeBlock title="app/controllers/schedules_controller.rb" lang="rb" code={extractRegion(oneByOne, 'update')} />
          <p>
            <code>params.expect</code> の <code>[[ ]]</code>{' '}
            は行の配列を受け取る書き方です。内側のかっこに、1行の中で許可する項目を書きます。<code>all?</code>{' '}
            はすべての要素が真のときに <code>true</code>{' '}
            を返すので、1行でも保存できなければ入力画面をもう一度表示します。
          </p>
          <p>主催者は3行とも時刻を10分遅らせましたが、2行目の内容を誤って消したまま送信しました。</p>
          {show('1行ずつ保存し、2行目の内容が空の場合', () => setSave({ saving: 'rows', input: 'blank' }))}
          <p>
            入力画面が表示されたので、主催者は1行も保存されていないと思っています。ところが、1行目と3行目の時刻は変わっていました。
            <code>update</code>{' '}
            を行ごとに呼び出すと、トランザクションも行ごとに分かれます。2行目を保存できなくても、先に保存した1行目は元に戻らず、3行目の保存も続きます。
          </p>
          <p>
            画面にも困った点があります。2行目の時刻は入力した19:40ではなく、保存されている19:30に戻っていました。入力した内容が消え、エラーメッセージも出ていないので、主催者には何が起きたかが分かりません。
          </p>
          <h3>3行の変更をイベントの update にまとめる</h3>
          <p>
            3回の <code>update</code> を第39章の <code>transaction</code>{' '}
            で囲めば、一部の行だけが変わることは防げます。それでも、入力した内容とエラーを画面に残す処理は、自分で書かなければなりません。Railsの{' '}
            <code>accepts_nested_attributes_for</code> を使うと、保存と表示の両方をイベントの <code>update</code>{' '}
            に任せられます。
          </p>
          <CodeBlock title="app/models/event.rb" lang="rb" code={extractRegion(eventModel, 'event')} />
          <CodeBlock title="app/models/schedule_item.rb" lang="rb" code={extractRegion(itemModel, 'item')} />
          <p>
            <code>accepts_nested_attributes_for :schedule_items</code> を書くと、イベントの <code>update</code> に、行の値を{' '}
            <code>schedule_items_attributes</code>{' '}
            という名前で渡せるようになります。関連する行の値を親のモデルに渡して保存するこの仕組みを、ネストした属性（nested attributes）と呼びます。
            <code>allow_destroy</code> と <code>reject_if</code> は次の節で使います。
          </p>
          <CodeBlock title="app/views/events/edit.html.erb" lang="erb" code={editView.trimEnd()} />
          <p>
            <code>fields_for</code> はイベントの <code>schedule_items</code> を1行ずつブロックに渡します。<code>row</code> は{' '}
            <code>form</code>{' '}
            と同じように入力欄を作るオブジェクトです。作られた入力欄の名前には、0から始まる行の番号が付いていました。
          </p>
          <Rows
            label="1行目の入力欄"
            columns={['入力欄', 'name 属性', '値']}
            rows={firstRow
              .map((f) => [inputNames[/\[(\w+)\]$/.exec(f.name)![1]], f.name, f.value])
              .filter(([name]) => name)}
          />
          <p>
            IDの隠しフィールドは、保存済みの行に <code>fields_for</code>{' '}
            が自動で付けたものです。番号ごとに分かれた行の値も、先ほどと同じ <code>[[ ]]</code>{' '}
            で受け取れます。コントローラーは許可した値を <code>update</code> に渡すだけです。<code>:_destroy</code>{' '}
            は次の節で、行を削除するときに使います。
          </p>
          <CodeBlock
            title="app/controllers/events_controller.rb"
            lang="rb"
            code={`${extractRegion(events, 'update')}\n\nprivate\n\n${extractRegion(events, 'params')}`}
          />
          {show('まとめて保存し、2行目の内容が空の場合', () => setSave({ saving: 'top', input: 'blank' }))}
          <p>
            今度は1行も変わっていません。<code>update</code>{' '}
            はイベントと3行のバリデーションを先にすべて実行し、1つでも失敗すると <code>UPDATE</code>{' '}
            を発行しません。入力した内容も画面に残りました。入力画面に表示しているのが、送信された値を代入した後のオブジェクトだからです。
          </p>
          {show('まとめて保存し、3行とも正しい場合', () => setSave({ saving: 'top', input: 'good' }))}
          <p>3行とも正しければ、1つのトランザクションの中で3行を更新します。</p>
          <h3>エラーを行のそばに表示する</h3>
          <p>
            2行目が空のとき、画面には「進行表の内容を入力してください」と出ていました。3行なら探せますが、20行の進行表では、どの行が空なのかを上から順に確かめることになります。
          </p>
          <p>
            エラーは行のオブジェクトにも入っています。<code>row.object</code> はその行の <code>ScheduleItem</code>{' '}
            を返すので、行の入力欄の下に、その行のエラーだけを表示します。
          </p>
          <CodeBlock title="app/views/events/edit.html.erb（fields_for のブロックに追加）" lang="erb" code={rowErrors} />
          {show('エラーを行ごとに表示する', () => setSave({ saving: 'each', input: 'blank' }))}
          <p>
            2行目の下に「内容を入力してください」と表示されました。主催者は直した時刻を入力し直さずに、2行目の内容だけを入力できます。
          </p>
          <Hint>
            行のエラーはイベントの <code>errors</code> にも、<code>schedule_items.title</code>{' '}
            という項目名で入っています。日本語の項目名は第12章で作った <code>ja.yml</code> の <code>event/schedule_items</code>{' '}
            の下に書きます。書かないと、項目名だけが <code>Schedule items title</code> という英語で表示されます。
          </Hint>
          <CodeBlock title="config/locales/ja.yml（項目名）" lang="yml" code={extractRegion(locale, 'names')} />
          <Decision
            label="入荷した20行の保存"
            hint="倉庫の入荷画面では20行をまとめて登録します。送信された3行目の数量だけが空でした。どのように保存しますか。"
            options={[
              [
                '正しい19行を保存し、3行目だけエラーにする',
                '20行が残った画面から担当者が送信し直すと、保存済みの19行がもう一度登録されます。保存できた行を画面から取り除き、残りが1行だと分かるように表示する処理が必要です。',
                false,
              ],
              [
                '1行も保存せず、20行の入力と3行目のエラーを表示する',
                '担当者は3行目の数量だけを入力し、そのまま送信し直せます。ブラウザを閉じると入力が消えるので、行数が多い画面では、途中の内容を下書きとして保存する機能も検討します。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>更新するたびに、進行表の行が増える</h2>
          <p>
            進行表を公開した翌日、主催者から「2行目の時刻を直しただけなのに、募集ページに同じ行が2つずつ表示される」と連絡がありました。
          </p>
          {show('id を許可せずに、2行目の時刻を変える', () => setPermit({ permit: 'no_id', edit: 'edit' }))}
          <p>
            フォームは3行分のIDを送信しています。ところが、前の日の変更で、コントローラーの <code>params.expect</code> から{' '}
            <code>:id</code>{' '}
            が削除されていました。変更した人は、画面に入力欄がないので不要だと思ったそうです。許可されていない項目は取り除かれるため、イベントに渡されたのは時刻と内容だけでした。
          </p>
          <p>
            ネストした属性は行ごとに <code>id</code> があるかを調べます。<code>id</code>{' '}
            があればその行を更新し、なければ新しい行を追加します。追加もふつうの操作なので、エラーにはなりません。元の3行が残ったまま、3行が追加されました。
          </p>
          {show('id も許可して、2行目の時刻を変える', () => setPermit({ permit: 'screen', edit: 'edit' }))}
          <p>
            <code>:id</code> を元に戻すと、2行目だけが更新されました。<code>UPDATE</code> を発行するのは、値が変わった行だけです。
          </p>
          <h3>行の追加と削除</h3>
          <p>
            新しい行も入力できるように、編集画面を開くときに空の行を1つ用意します。保存済みの行を消すためのチェックボックスも付けます。
          </p>
          <CodeBlock title="app/controllers/events_controller.rb" lang="rb" code={extractRegion(events, 'edit')} />
          <CodeBlock title="app/views/events/edit.html.erb（行の入力欄の横）" lang="erb" code={checkbox} />
          <p>
            <code>checkbox</code> はRails 8.0で付いた名前です。7系までのアプリでは <code>check_box</code> と書きます。
          </p>
          <p>
            <code>build</code> で用意した行はまだ保存されていないので、<code>fields_for</code>{' '}
            はIDの隠しフィールドを付けません。時刻と内容を入力して送信すると、新しい行が追加されます。
          </p>
          <p>
            主催者が何も入力しなかった行は、<code>reject_if: :all_blank</code>{' '}
            によって無視されます。この指定を外して試すと、時刻を1行直しただけなのに、空の行の「開始時刻を入力してください」というエラーで保存できませんでした。
          </p>
          {show('3行目の「削除する」にチェックを付ける', () => setPermit({ permit: 'screen', edit: 'remove' }))}
          <p>
            チェックを付けると <code>_destroy</code> の値が1になり、その行が削除されます。<code>allow_destroy: true</code>{' '}
            はこの削除を許可する指定です。書かなければ <code>_destroy</code> は無視され、行は残ります。
          </p>
          <p>
            画面に空の行が1つしかなくても、送信する側は行をいくつでも増やせます。<code>accepts_nested_attributes_for</code> に{' '}
            <code>limit: 50</code>{' '}
            を付けると、51行以上を受け取ったときに例外が発生し、1行も保存されません。
          </p>
          <h3>別のイベントの行のIDを送信した場合</h3>
          <p>
            隠しフィールドの値もURLのイベントIDと同じように、送信する人が変更できます。1行目のIDを写真教室の行のID
            4に、内容を「中止」に変えて送信しました。写真教室は別の主催者が担当しています。
          </p>
          {show('写真教室の行のIDを送る', () => setPermit({ permit: 'screen', edit: 'photo' }))}
          <p>
            404になり、どの行も変わりませんでした。ネストした属性は親のイベントに属する行の中だけから <code>id</code>{' '}
            を探します。見つからなければ <code>ActiveRecord::RecordNotFound</code> が発生し、ほかの行も保存されません。
          </p>
          <p>
            ただし、親のイベントを変更してよいかは調べません。この確認は第14章と同じようにコントローラーで行います。
            <code>@event</code> は <code>@account.hosted_events.find(params[:id])</code>{' '}
            で取得しているので、天体観測会の主催者が写真教室のURLへ送信した場合も404になりました。
          </p>
          <h3>画面で編集する項目だけを許可する</h3>
          <p>
            後輩から「行を別のイベントへ移せるように、<code>:event_id</code> も許可しました」というPRが届きました。
          </p>
          {show('event_id も許可した場合', () => setPermit({ permit: 'event_id', edit: 'move' }))}
          <p>
            3行目に <code>event_id</code>{' '}
            を付けて8を送信すると、「星座の話」が写真教室の進行表へ移りました。送信した時点では天体観測会の行なので、IDの確認では止まりません。天体観測会の主催者が、担当していない写真教室の募集ページを変更できてしまいます。
          </p>
          {show('画面の項目だけを許可した場合', () => setPermit({ permit: 'screen', edit: 'move' }))}
          <p>
            画面で編集する項目だけを許可していれば、<code>event_id</code>{' '}
            は取り除かれます。行を移す機能が必要なら、移動先のイベントも <code>@account.hosted_events</code>{' '}
            から探す処理を、別のアクションに書きます。
          </p>
          <Hint>
            更新に成功したように見えるのに行が変わらないときは、<code>params.expect</code>{' '}
            のかっこを確認します。内側の <code>[ ]</code> を書き忘れて <code>[:id, :starts_at, :title, :_destroy]</code>{' '}
            とすると、行の値がすべて取り除かれます。第8章で紹介した <code>require</code> と <code>permit</code>{' '}
            で書かれたアプリでは反対に、内側の <code>[ ]</code> を付けずに{' '}
            <code>schedule_items_attributes: [:id, :starts_at, :title, :_destroy]</code> と書きます。
          </Hint>
          {show('内側の [ ] を書き忘れた場合', () => setPermit({ permit: 'single', edit: 'edit' }))}
          <Decision
            label="注文の明細で許可する項目"
            hint="通販サイトの注文を編集する画面で、明細の数量を変えられるようにしました。後輩のコードは order_items_attributes: [[:id, :quantity, :unit_price, :_destroy]] を許可しています。画面にある入力欄は数量と「削除する」だけです。どうコメントしますか。"
            options={[
              [
                '入力欄がないので、このままでよい',
                'ブラウザの開発者ツールで unit_price の入力欄を追加して送信すると、単価を1円にした明細が保存されます。画面の入力欄と許可する項目は、別々に確認します。',
                false,
              ],
              [
                'unit_price を外してもらう',
                '画面に入力欄がなくても、送信する値は変更できます。許可していなければ、単価を1円に書き換えて送信されても取り除かれます。単価はサーバーで、商品の価格から設定します。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>同じ時刻の行が2つ並んだ</h2>
          <p>
            主催者が「月の観察」と「星座の話」の時刻を直したとき、両方に20:00と入力しました。募集ページには20:00の行が2つ並び、参加者から「どちらに行けばよいですか」と問い合わせがありました。
          </p>
          <p>
            1つのイベントの中では同じ開始時刻の行を1つだけにします。担当者はまず、第38章で使った <code>uniqueness</code>{' '}
            を行のモデルに追加しました。
          </p>
          <CodeBlock title="app/models/schedule_item.rb" lang="rb" code={extractRegion(uniqueItem, 'item')} />
          {show('uniqueness を追加して、2行とも20:00にする', () => setCheck({ check: 'uniqueness', change: 'same' }))}
          <p>
            それでも、20:00の行が2つ保存されました。実習の「最初から」を押し、SQLを1つずつ進めてください。
            <code>SELECT 1</code>{' '}
            で始まる2つのSQLが、同じ時刻の行を探しています。このときテーブルにあるのは、変更する前の19:30と20:15の行です。同じ画面から送信されたもう1行とは比べないので、2行とも確認を通りました。
          </p>
          <p>反対に、保存しても問題のない変更がエラーになることもあります。</p>
          {show('uniqueness のまま、2行の時刻を入れ替える', () => setCheck({ check: 'uniqueness', change: 'swap' }))}
          <p>
            入れ替えた後の時刻は重なりません。しかし確認する時点では、それぞれが相手の変更前の時刻と重なります。20:15の行を削除して同じ時刻の行を追加する場合も、追加する行がエラーになりました。
          </p>
          <h3>保存した後に残る行をイベントで比べる</h3>
          <p>
            比べる必要があるのは、保存した後に残る行どうしです。送信された値は保存する前に <code>schedule_items</code>{' '}
            の各行へ代入されています。すべての行を参照できるイベントのモデルに、確認の処理を書きます。
          </p>
          <CodeBlock title="app/models/event.rb" lang="rb" code={extractRegion(checkedEvent, 'event')} />
          <p>
            <code>validate</code> には第43章のようなブロックの代わりに、確認を行うメソッドの名前も渡せます。
            <code>marked_for_destruction?</code> は、「削除する」にチェックが付いた行で <code>true</code>{' '}
            を返します。この行を除いてから、第33章の <code>tally</code> で時刻ごとの行数を数えています。
          </p>
          <p>
            同じ時刻の行が2つ以上あれば、それぞれの行にエラーを追加します。最初の節で作ったビューは行のエラーを表示するので、主催者は直す行が分かります。イベントの{' '}
            <code>:base</code>{' '}
            にも追加しているのは、保存を止めるためです。行にだけ追加した場合は、エラーの付いた2行がそのまま保存されました。
          </p>
          {show('イベントで確認し、2行とも20:00にする', () => setCheck({ check: 'event', change: 'same' }))}
          <p>今度は保存されません。2行の時刻を入れ替える変更と、削除した行と同じ時刻の行を追加する変更は、どちらも保存できます。</p>
          <Hint>
            <code>validate</code> の行は <code>has_many</code> より後に書いてください。<code>has_many</code>{' '}
            も行のバリデーションを実行し、そのときに行の <code>errors</code> を空にするからです。<code>validate</code>{' '}
            を先に書くと、行に追加したエラーが消え、イベントのエラーだけが残りました。
          </Hint>
          <h3>2人が同時に編集する場合</h3>
          <p>
            2人の担当者が別々の画面で20:45の行を1つずつ追加すると、両方とも保存されました。それぞれの画面には、重なる行がなかったからです。進行表は主催者が1人で編集するので、このアプリでは対策していません。
          </p>
          <p>
            防ぐ必要があるなら、第41章の <code>with_lock</code> の中で <code>update</code>{' '}
            を呼び出します。ロックを取得した後に行を読み込み直すので、後から保存する側は先に追加された20:45の行とも比べます。この書き方で試すと、2人目はエラーになりました。
          </p>
          <p>
            <code>event_id</code> と <code>starts_at</code>{' '}
            のユニークインデックスでも重複は防げます。ただし、2行の時刻を入れ替えると、1つ目の <code>UPDATE</code>{' '}
            を実行した時点で時刻が重なるため、<code>RecordNotUnique</code> が発生しました。
          </p>
          <Decision
            label="商品コードの重複"
            hint="倉庫の商品を1つずつ登録する画面があります。商品コードが重ならないことをどこで確認しますか。"
            options={[
              [
                '商品のモデルの uniqueness と、ユニークインデックス',
                '1回に保存するのは1行だけなので、保存済みの行と比べれば足ります。2人が同時に同じコードを登録しても、後の INSERT はユニークインデックスが拒否します。',
                true,
              ],
              [
                '倉庫のモデルで、すべての商品を読み込んで比べる',
                '商品を1つ登録するたびに、全商品の行を読み込みます。商品が10万件に増えると登録に時間がかかり、同時に登録された重複も見つけられません。',
                false,
              ],
            ]}
          />
        </>
        <>
          <h2>会員登録だけが残り、申し込み直せなくなった</h2>
          <p>
            申し込むには、先に会員登録が必要です。参加者から「別々の画面で入力するのが面倒です」という声があり、会員登録と申し込みを1つの画面にまとめました。入力するのは、メールアドレス、パスワード、予約名の3つです。
          </p>
          <p>
            担当者は会員を保存してから、第16章の <code>reserve!</code> を呼び出す処理を書きました。<code>reserve!</code>{' '}
            は締め切り、二重予約、定員を確認し、予約と変更履歴を保存するメソッドです。
          </p>
          <CodeBlock title="app/controllers/signups_controller.rb" lang="rb" code={extractRegion(inOrder, 'create')} />
          <p>
            満席なら例外が発生します。コントローラーには第31章の <code>rescue_from</code>{' '}
            も書いてあり、入力画面にエラーを表示して422を返します。
          </p>
          <p>
            公開した後、高橋さんから「空席が出たので申し込み直したら、今度はメールアドレスのエラーになった」と問い合わせがありました。
          </p>
          {show('順番に保存し、満席の後に再送信する', () => setSignup({ way: 'steps', situation: 'full' }))}
          <p>
            1回目の送信では会員を保存した後に、満席だと分かりました。画面にはエラーが出ましたが、<code>accounts</code>{' '}
            には高橋さんの行が残っています。2回目は残っていた会員とメールアドレスが重なり、申し込みの処理まで進めません。高橋さんは登録が済んだことを知らされていないので、ログインして申し込めることにも気づけません。
          </p>
          <h3>2つの保存を1つのトランザクションにまとめる</h3>
          <CodeBlock title="app/controllers/signups_controller.rb" lang="rb" code={extractRegion(together, 'create')} />
          {show('トランザクションにまとめ、満席の後に再送信する', () => setSignup({ way: 'transaction', situation: 'full' }))}
          <p>
            満席の例外が <code>transaction</code> のブロックの外へ伝わると、会員の <code>INSERT</code>{' '}
            もロールバックされます。会員が残っていないので、2回目の送信では登録と申し込みの両方に成功しました。
          </p>
          <p>会員だけが残る問題は直りましたが、画面の表示にはまだ2つの問題があります。</p>
          {show('トランザクションのまま、2つの項目を空にする', () => setSignup({ way: 'transaction', situation: 'blank' }))}
          <p>
            1つ目は、エラーが1つずつしか表示されないことです。<code>create!</code>{' '}
            が例外を発生させると、そこで処理が終わります。予約名も空だったことは、メールアドレスを入力して送信し直すまで分かりません。
          </p>
          {show('トランザクションのまま、同じ内容が同時に2回届く', () => setSignup({ way: 'transaction', situation: 'twice' }))}
          <p>
            2つ目は、送信ボタンが2回押された場合です。どちらのリクエストも、会員がまだいないときに <code>uniqueness</code>{' '}
            の確認を通りました。後の <code>INSERT</code> はユニーク制約に違反し、第38章で扱った <code>RecordNotUnique</code>{' '}
            が発生します。この例外は処理していないので、2つ目のリクエストは500になりました。
          </p>
          <h3>画面の入力を1つのクラスにまとめる</h3>
          <p>
            この画面の入力は会員と予約の2つのモデルに分かれています。そこで、画面の3つの項目を持つクラスを作り、入力の確認と保存の処理もそこに書きます。このようなクラスをフォームオブジェクトと呼びます。
          </p>
          <CodeBlock title="app/forms/signup_form.rb（前半）" lang="rb" code={extractRegion(signupForm, 'fields')} />
          <p>
            <code>ActiveModel::Model</code> を <code>include</code> すると、テーブルのないクラスでも、値を渡して <code>new</code>{' '}
            を呼び出したり、<code>validates</code> や <code>errors</code> を使ったりできます。<code>attribute</code> は{' '}
            <code>ActiveModel::Attributes</code> のメソッドで、項目の名前と型を決めます。型を <code>:integer</code> や{' '}
            <code>:boolean</code> にすると、画面から文字列で届いた値がその型に変換されます。
          </p>
          <p>
            <code>attr_accessor :event</code> と書くと、値を読み取る <code>event</code> と、値を代入する <code>event=</code>{' '}
            の2つのメソッドが定義されます。申し込むイベントは画面の入力ではなくURLのIDで決まるので、コントローラーから渡します。
          </p>
          <p>
            <code>validate</code> のブロックでは会員のバリデーションも実行し、<code>errors.merge!</code>{' '}
            で会員のエラーをフォームのエラーに加えています。予約名の必須は <code>Reservation</code>{' '}
            にも書いてありますが、保存を始める前に両方のエラーを表示するために、フォームにも書きました。
          </p>
          <CodeBlock title="app/forms/signup_form.rb（後半）" lang="rb" code={extractRegion(signupForm, 'save')} />
          <p>
            <code>save</code> は保存できれば <code>true</code> を返し、できなければ理由を <code>errors</code> に加えて{' '}
            <code>false</code> を返します。例外を <code>with_lock</code>{' '}
            のブロックの外側で処理しているので、どの例外が発生しても、会員と予約はロールバックされています。
          </p>
          <p>
            2つの保存は <code>Account.transaction</code> ではなく <code>event.with_lock</code>{' '}
            でまとめました。会員を保存するときは、<code>uniqueness</code> の確認で通常の <code>SELECT</code>{' '}
            が実行されます。ロックの前に会員を保存すると、第41章で予約が4件になった処理と同じく、<code>reserve!</code>{' '}
            がロックを待つ間に入った予約を数えられません。最後の1席に2人の申し込みが同時に届く場合を試すと、
            <code>Account.transaction</code> では定員3人に予約が4件入り、<code>event.with_lock</code> では3件でした。
          </p>
          <p>
            最後の <code>rescue</code> で処理するのは、<code>invalid?</code>{' '}
            では見つからず、保存するときのバリデーションで失敗した場合です。ロックを待つ間に同じメールアドレスの会員が登録された場合と、
            <code>Reservation</code> にだけあるバリデーションに失敗した場合があります。試しに、予約名を10文字までにするバリデーションを{' '}
            <code>Reservation</code>{' '}
            にだけ追加し、11文字で送信しました。<code>e.record</code>{' '}
            は保存できなかった予約なので、そのエラーを加えて「予約名は10文字以内で入力してください」と表示できました。
          </p>
          <CodeBlock title="app/controllers/signups_controller.rb" lang="rb" code={extractRegion(withForm, 'create')} />
          <p>
            コントローラーはイベントの <code>update</code> と同じ形になりました。ビューには{' '}
            <code>{'form_with model: @signup, url: event_signups_path(@event)'}</code>{' '}
            と書きます。フォームオブジェクトからは送信先を決められないので、<code>url:</code>{' '}
            で指定します。送信される値の名前はクラス名から <code>signup_form</code> になります。
          </p>
          <p>保存できた後にログインした状態にする処理は、第13章と同じなので省きました。</p>
          {show('フォームオブジェクトで、2つの項目を空にする', () => setSignup({ way: 'form', situation: 'blank' }))}
          <p>2つのエラーがまとめて表示されました。</p>
          {show('フォームオブジェクトで、同じ内容が同時に2回届く', () => setSignup({ way: 'form', situation: 'twice' }))}
          <p>
            2つ目のリクエストは500にならず、「メールアドレスはすでに存在します」と表示されました。ロックを待った後にもう一度{' '}
            <code>uniqueness</code> を確認し、重複を見つけています。別のイベントの画面から同時に登録すると、互いのロックを待たないので{' '}
            <code>RecordNotUnique</code> が発生します。<code>errors.add</code> に <code>:taken</code> を渡すと、
            <code>uniqueness</code> のバリデーションと同じメッセージになります。
          </p>
          <p>
            <code>app/forms</code> は新しく作ったディレクトリです。<code>app</code>{' '}
            の下のどのディレクトリを自動読み込みの対象にするかは、起動するときに決まります。作った後は開発サーバーを再起動してください。
            <code>uninitialized constant SignupForm</code> と表示されたら、再起動したかを最初に確認します。
          </p>
          <Hint>
            「メールアドレスはすでに存在します」と表示すると、その人が会員だと第三者にも分かります。第13章のパスワード再設定ではこれを避けるために、どのメールアドレスでも同じメッセージを表示しました。会員登録でも避けるなら、画面には「確認のメールを送りました」とだけ表示し、登録済みの人にはログインの案内を送ります。
          </Hint>
          <Decision
            label="利用者カードの発行と本の予約"
            hint="図書館の画面で、利用者カードの発行と本の予約を同時に行えるようにします。本の予約が上限の人数に達していた場合、利用者カードはどうしますか。"
            depends="本を予約できなかった人にも利用者カードを発行してよいかで決めます。図書館の担当者に選んでもらい、どちらの場合も、カードを発行したかどうかを画面に表示します。"
            options={[
              [
                'カードも発行せず、入力画面にエラーを表示する',
                '2つの保存を1つのトランザクションにまとめます。別の本を選び、同じ画面からもう一度送信できます。',
                true,
              ],
              [
                'カードだけは発行する',
                'カードはほかの本を借りるときにも使えるので、残す仕様も選べます。その場合は「利用者カードを発行しました。本の予約はできませんでした」と表示し、予約だけを送信する画面へ移動させます。発行したことを伝えないと、送信し直したときに重複のエラーになります。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>定員3人のイベントに、4人目の予約が入った</h2>
          <p>
            後輩から「進行表と同じように、会員のモデルに <code>accepts_nested_attributes_for</code>{' '}
            を書けば、フォームオブジェクトは要らないのではないですか」と質問がありました。
          </p>
          <CodeBlock title="app/models/account.rb" lang="rb" code={extractRegion(nestedAccount, 'account')} />
          <p>
            この書き方でも、会員と予約は1つのトランザクションで保存されます。質問に答えるために、保存処理を書く場所だけを変え、同じ5つのテストを実行しました。実習のコードにある{' '}
            <code>**input</code> は、メールアドレスとパスワードをまとめて受け取る引数です。
          </p>
          {show('会員のネストした属性で保存する', () => setPlace('nested'))}
          <p>
            満席のときも、受付の終了後も、予約が保存されました。ネストした属性は <code>reservations</code>{' '}
            に行を追加するだけで、<code>reserve!</code>{' '}
            を呼び出しません。定員と締め切りの確認も、変更履歴の追加も行われないので、定員3人のイベントに4人目の予約が入ります。
          </p>
          {show('フォームオブジェクトで保存する', () => setPlace('form'))}
          <p>
            フォームオブジェクトは <code>reserve!</code>{' '}
            を呼び出すので、5件とも成功します。進行表をネストした属性で保存できたのは、行の値を確認するだけで済み、ほかに呼び出す処理がなかったからです。
          </p>
          <h3>保存処理を書く場所の選び方</h3>
          <Rows
            label="保存する内容と、処理を書く場所"
            columns={['保存する内容', '処理を書く場所', '例']}
            rows={[
              ['1つのモデルの項目', 'モデルのバリデーションと update', 'イベント名、定員'],
              ['親と、その親だけに属する行', '親のモデルのネストした属性', 'イベントと進行表'],
              ['複数のモデル。保存するときに必ず呼び出す処理がある', 'フォームオブジェクト', '会員登録と申し込み'],
            ]}
          />
          <p>
            1つのモデルだけを保存する画面には、フォームオブジェクトを作りません。<code>Event</code>{' '}
            とほとんど同じ項目の <code>EventForm</code>{' '}
            を作ると、定員の上限を変えるたびに、モデルとフォームの両方を直すことになるからです。
          </p>
          <p>
            モデルに <code>if: :signing_up?</code>{' '}
            のような「この画面のときだけ」のバリデーションが増えてきたら、フォームオブジェクトに分けることを検討します。条件に使う値を設定し忘れた画面では、確認が行われないまま保存されるからです。どの画面でも守るルールはモデルとテーブルの制約に残します。
          </p>
          <h3>会員も予約も残っていないことをテストする</h3>
          <CodeBlock title="spec/forms/signup_form_spec.rb（満席の場合）" lang="rb" code={extractRegion(signupSpec, 'full')} />
          <p>
            <code>seed</code> は練習用のデータを作り、<code>sign_up</code>{' '}
            は実習に表示したメソッドを呼び出します。<code>saved</code>{' '}
            は、会員と予約がテーブルに残っているかを返すメソッドです。最後の行では、エラーが空ではないことを確認しています。
          </p>
          <p>
            エラーがあることだけを調べると、順番に保存する書き方でもこのテストは成功します。残った会員を見つけるには、テーブルの行も調べる必要があります。
          </p>
          <p>
            満席や空の項目のような組み合わせは、フォームオブジェクトのテストで調べます。リクエストスペックで調べるのは、成功したときの303、エラーのときの422、存在しないイベントを指定したときの404のような、画面とのやり取りだけにします。
          </p>
          <p>
            同じ受付の処理を、主催者の代理入力やCSVの取り込みからも呼び出すようになると、画面ごとのクラスだけでは足りません。そのときの置き場所は第47章で扱います。
          </p>
          <Decision
            label="会議室の予約に付ける備品"
            hint="会議室の予約画面で、プロジェクターやマイクなどの備品を何行でも追加できるようにします。備品を貸し出すときは、在庫を確認する Equipment#lend! を必ず呼び出します。どこに書きますか。"
            options={[
              [
                '予約のモデルのネストした属性',
                '備品の行は保存されますが、lend! は呼び出されません。1台しかないプロジェクターを、同じ時間の2つの予約に貸し出すことになります。',
                false,
              ],
              [
                '予約の保存と lend! をまとめたフォームオブジェクト',
                '1つのトランザクションにまとめれば、在庫が足りないときは予約も備品の貸し出しも残りません。備品の行は配列で受け取り、足りない備品を行ごとに表示します。',
                true,
              ],
            ]}
          />
          <p>
            会員登録と同時に申し込めるようになり、イベントも申し込みも増えました。主催者の画面には何十件ものイベントが並び、目的のものを探すのに時間がかかっています。次の章では条件を組み合わせた検索と、日ごとの申し込みの集計を作ります。
          </p>
        </>
      </Reading>
    </>
  )
}
