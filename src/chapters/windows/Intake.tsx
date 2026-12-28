import { useState } from 'react'
import type { ChapterProps } from '../../desk'
import { Hint, Reading } from '../../components/Lesson'
import { CodeBlock, extractRegion, Shell } from '../../components/code'
import { Panel, usePanel } from '../../components/Lab'
import { Decision, Rows } from '../../components/Workshop'
import type { PauseSpot } from '../../labs/windows/intake'
import { CallLab, PauseLab, PlaceLab, TrialLab, type CallView, type PlaceView, type TrialView } from './IntakeLab'
import copied from '../../../examples/intake/repeated/host_reservations_controller.rb?raw'
import own from '../../../examples/intake/repeated/event.rb?raw'
import intake from '../../../examples/intake/gathered/booking_intake.rb?raw'
import web from '../../../examples/intake/gathered/reservations_controller.rb?raw'
import roster from '../../../examples/intake/gathered/roster_registration.rb?raw'
import spec from '../../../examples/intake/windows_spec.rb?raw'
import setup from '../../../examples/intake/setup.rb?raw'
import rules from '../../../examples/intake/places.rb?raw'

export function Intake({ tab }: ChapterProps) {
  const { panel, show } = usePanel()
  const [spot, setSpot] = useState<PauseSpot>('pause_web')
  const [call, setCall] = useState<CallView>({ from: 'web', scene: 'open' })
  const [trial, setTrial] = useState<TrialView>({ request: 'pause', design: 'gathered' })
  const [place, setPlace] = useState<PlaceView>({ rule: 'name', place: 'model' })
  return (
    <>
      <Panel ref={panel}>
        {tab === 0 ? (
          <PauseLab spot={spot} select={setSpot} />
        ) : tab === 1 ? (
          <CallLab view={call} select={setCall} />
        ) : tab === 2 ? (
          <TrialLab view={trial} select={setTrial} />
        ) : (
          <PlaceLab view={place} select={setPlace} />
        )}
      </Panel>
      <Reading id="47" tab={tab}>
        <>
          <h2>受付を停止したのに予約が増えた</h2>
          <p>
            天体観測会（イベントID 7）を開く市民センターから、8月21日は工事で使えないかもしれないと連絡がありました。主催者からは「会場が決まるまで、新しい申し込みの受付を停止したい」という依頼が届きました。担当者は <code>events</code>{' '}
            テーブルに <code>paused</code> というカラムを追加し、申し込みの処理に条件を1行書きました。
          </p>
          <p>
            これで、参加者本人の画面からは申し込めなくなりました。ところが、電話を受けた主催者が森さんの予約を登録すると、受付を停止したはずのイベントに予約が入りました。
          </p>
          {show('本人の画面の処理だけに条件を追加する', () => setSpot('pause_web'))}
          <p>
            RSpecの結果を見ると、「主催者の代理入力」と「CSVのインポート」が失敗しています。前者は主催者が参加者の代わりに予約を登録する画面、後者は名簿のファイルから予約をまとめて登録する処理です。どちらも受付を停止したイベントの予約を受け付けていました。この教材では、本人の画面も含め、予約を申し込む方法のことを申し込み経路と呼びます。
          </p>
          <h3>同じ処理が3か所にある</h3>
          <p>
            本人の画面は、第16章で紹介した <code>reserve!</code>{' '}
            を呼び出します。第7部までに決めた締め切り、二重予約、定員の条件を確認し、予約と変更履歴を1つのトランザクションで保存するメソッドです。
          </p>
          <CodeBlock title="app/models/event.rb" lang="rb" code={extractRegion(own, 'reserve')} />
          <p>
            条件に合わなければ、その行で例外を発生させます。<code>exists?</code> は条件に合う行があれば{' '}
            <code>true</code> を返すメソッドです。<code>account:</code>{' '}
            のように値を省略すると、同じ名前の変数の値が渡されます。
          </p>
          <p>
            変更履歴に操作した人として記録するのは、申し込んだ本人です。その後、主催者が電話で受けた申し込みを、参加者の代わりに登録する画面も必要になりました。この画面では、履歴に主催者を記録します。担当者は{' '}
            <code>reserve!</code> の中身をコントローラーにコピーし、履歴に記録する人を変えました。
          </p>
          <CodeBlock
            title="app/controllers/host/reservations_controller.rb"
            lang="rb"
            code={extractRegion(copied, 'create')}
          />
          <p>
            <code>find_by!</code> は第7章の <code>find_by</code>{' '}
            と同じように検索し、会員が見つからなければ例外を発生させます。<code>tap</code>{' '}
            はブロックに予約を渡し、ブロックが終わると同じ予約を返すメソッドです。ここでは、予約を返す前に履歴を追加しています。
            <code>source</code> は、どの経路から申し込んだかを記録するために追加したカラムです。
          </p>
          <p>
            主催者が持っている名簿をまとめて登録する処理も試作中で、ここにも同じコードをコピーしています。締め切り、二重予約、定員、履歴のルールが3か所に書かれた状態です。
          </p>
          {show('3か所すべてに条件を追加する', () => setSpot('pause_repeated'))}
          <p>
            今度はすべて成功しました。追加したのは、どれも受付が停止中かどうかを確認する1行です。CSVのインポートでは例外を発生させず、
            <code>next</code> でその人の登録をやめて、次の人の処理に進みます。
          </p>
          <p>
            次にルールが変わったときも、担当者は3か所の処理を探し出し、同じように修正する必要があります。1か所を見落としても、ほかの申し込み経路のテストは成功します。
          </p>
          <h3>申し込み経路ごとに同じテストを実行する</h3>
          <p>修正漏れがある経路を調べるため、同じテストを申し込み経路ごとに実行しました。次のコードはその1つです。</p>
          <CodeBlock title="spec/requests/booking_sources_spec.rb（一部）" lang="rb" code={extractRegion(spec, 'pause')} />
          <p>
            <code>event</code> は天体観測会のレコードです。<code>book</code>{' '}
            は森さんの予約を申し込むメソッドで、申し込み経路ごとに用意しています。予約できれば <code>true</code>、できなければ{' '}
            <code>false</code>{' '}
            を返します。テスト名の後ろの <code>:pause</code>{' '}
            は実行するテストを選ぶためのタグです。結果は申し込み経路ごとに分かれて表示されるので、どの経路で条件が漏れているかが分かります。
          </p>
          <Decision
            label="図書館の貸し出し"
            hint="図書館のシステムで、1人が借りられる本を5冊から10冊に増やします。貸し出しの処理は窓口、自動貸出機、予約した本の受け取りの3か所にあります。最初に何をしますか。"
            options={[
              [
                '冊数を確認している処理を検索し、3か所で6冊目と11冊目を借りるテストを書く',
                '修正が必要な場所を先に把握できます。10冊に変えた後は、3か所とも6冊目を借りられ、11冊目はエラーになるかを、同じテストで比べられます。',
                true,
              ],
              [
                '窓口の処理を修正し、動作を確認してからリリースする',
                '窓口では10冊まで借りられますが、自動貸出機では6冊目がエラーになります。利用者から問い合わせを受けて、残りの処理に気づくことになります。',
                false,
              ],
            ]}
          />
        </>
        <>
          <h2>予約の受付処理を1つのクラスにまとめる</h2>
          <p>
            3か所の処理から、予約を登録する部分を取り出して比べると、変わるのは「どのイベントか」「誰の予約か」「名前は何か」「どの経路から申し込んだか」だけです。これらを引数で受け取り、残りを共通化します。
          </p>
          <CodeBlock title="app/models/booking_intake.rb" lang="rb" code={extractRegion(intake, 'intake')} />
          <p>
            引数は <code>event:</code> のように名前を付けて渡します。<code>source</code>{' '}
            は申し込み経路です。本人の画面は <code>web</code>、主催者の代理入力は <code>host</code>、CSVのインポートは{' '}
            <code>csv</code>{' '}
            を渡します。履歴に記録する人もこのクラスの中で決めます。<code>source</code> が <code>host</code> か{' '}
            <code>csv</code> なら主催者、それ以外なら申し込んだ本人です。申し込み経路は、<code>reservations</code>{' '}
            テーブルに追加した <code>source</code> カラムに保存しました。
          </p>
          {show('本人の画面から申し込む', () => setCall({ from: 'web', scene: 'open' }))}
          <p>
            「最初から」を押し、「次へ」で進めてください。コントローラーはログイン中の会員と送信された名前を取得し、予約の受付処理を呼び出します。受付処理はイベントの行をロックして条件を確認し、予約と履歴を追加します。最後に、コントローラーがブラウザを予約の画面にリダイレクトします。
          </p>
          {show('Railsコンソールから呼び出す', () => setCall({ from: 'console', scene: 'open' }))}
          <p>
            コンソールから呼び出すと、コントローラーの列には何も表示されません。それでも、受付処理とテーブルの列に出る内容は、主催者の画面から登録したときと同じです。ログインやURLに関わる処理を受付処理に入れていないので、画面がなくても呼び出せます。
          </p>
          <h3>エラーの伝え方は呼び出し元が決める</h3>
          <p>定員に達したイベントに、主催者が森さんを登録しようとした場合も見てみましょう。</p>
          {show('満席のイベントに、主催者の画面から登録する', () => setCall({ from: 'host', scene: 'full' }))}
          <p>
            受付処理は <code>Reservation::Conflict</code>{' '}
            を発生させるだけです。これを409のレスポンスに変換したのは、コントローラーの親クラスに書いた、第31章の{' '}
            <code>rescue_from</code> です。コンソールやCSVのインポートではステータスコードを使わないので、例外を受け取った側がそれぞれの方法で結果を伝えます。
          </p>
          <CodeBlock title="app/models/roster_registration.rb" lang="rb" code={extractRegion(roster, 'register')} />
          <p>
            CSVのインポートでは、受け付けられなかった行の例外を <code>rescue</code> で受け取り、<code>nil</code>{' '}
            を返して次の行に進みます。<code>filter_map</code> はブロックが返した値から <code>nil</code> と{' '}
            <code>false</code> を除き、配列にまとめるメソッドです。
          </p>
          <p>予約の受付処理に書く処理と、コントローラーに書く処理は、次のように分けました。</p>
          <Rows
            label="処理を書く場所"
            columns={['処理', '書く場所', 'ほかの申し込み経路でも使うか']}
            rows={[
              ['ログインと、担当のイベントかどうかの確認', 'コントローラー', '経路ごとに違う'],
              ['送信された値の取り出し', 'コントローラー', '経路ごとに違う'],
              ['締め切り、二重予約、定員の確認', '予約の受付処理', 'すべての経路で同じ'],
              ['予約と履歴を1つのトランザクションで保存する', '予約の受付処理', 'すべての経路で同じ'],
              ['ステータスコードとリダイレクト先', 'コントローラー', '画面だけで使う'],
            ]}
          />
          <p>本人の画面のコントローラーは、次のコードになりました。</p>
          <CodeBlock title="app/controllers/reservations_controller.rb" lang="rb" code={extractRegion(web, 'create')} />
          <p>
            コントローラーに残ったのは、リクエストから値を取り出す部分と、結果をレスポンスに変換する部分です。操作する権限があるかどうかも、受付処理を呼び出す前にコントローラーで確認します。
          </p>
          <p>
            第38章では、同じ会員がもう一度申し込んだら、すでにある予約の画面を表示すると決めました。この場合も、受付処理は{' '}
            <code>already_booked</code>{' '}
            の例外を発生させるだけにします。上のコードでは省きましたが、本人の画面のコントローラーで例外を受け取り、その予約の画面にリダイレクトすれば、受付処理を変えずに第38章と同じ動作になります。
          </p>
          <p>
            <code>reserve!</code> は、第45章の <code>SignupForm</code> でも呼び出しています。ここも <code>BookingIntake.call</code>{' '}
            に変え、<code>source</code> には <code>web</code>{' '}
            を渡します。残しておくと、この後で受付処理に加える条件や通知が、会員登録と同時の申し込みだけ抜けます。
          </p>
          <Decision
            label="ログイン中のユーザーの渡し方"
            hint="会議室を予約する処理をクラスにまとめます。予約する人はログイン中のセッションから分かります。この人をどう渡しますか。"
            options={[
              [
                'コントローラーでユーザーを取得し、引数で渡す',
                '代理の予約でも、会議室を使う人を渡すだけで済みます。テストでは、ログインの準備をせずに呼び出せます。',
                true,
              ],
              [
                'session をクラスに渡し、クラスの中でログイン中のユーザーを取得する',
                '夜間に自動で実行する処理やコンソールには session がないので、そこからは呼び出せません。代理で予約する機能を作ると、ログインした人と会議室を使う人が別になり、クラスを書き直すことになります。',
                false,
              ],
            ]}
          />
        </>
        <>
          <h2>仕様変更によって、修正する場所の数が変わる</h2>
          <p>
            共通化した受付処理に、受付停止の条件を追加します。経路ごとに書いたコードでは、3つのファイルを修正しました。
          </p>
          {show('共通化した処理に受付停止の条件を追加する', () => setTrial({ request: 'pause', design: 'gathered' }))}
          <p>変更したのは1行だけです。3つの経路とも、受付の停止中は申し込めなくなりました。</p>
          <p>
            <code>BookingIntake</code>{' '}
            のように、1つの操作に必要な処理をまとめたクラスを、サービスクラスやサービスオブジェクトと呼ぶことがあります。Railsに用意された特別な種類のクラスではなく、普通のRubyのクラスです。
          </p>
          <Hint>
            <code>app/services</code> というディレクトリを作り、そこに置くチームもあります。<code>app</code>{' '}
            の下に作ったディレクトリは第30章で扱った自動読み込みの対象になるので、第45章の <code>app/forms</code>{' '}
            と同じように、サーバーを再起動すれば使えます。この教材では、予約のルールを探しやすいように{' '}
            <code>app/models</code> に置きました。
          </Hint>
          <h3>どちらの設計でも1か所で済む変更</h3>
          <p>
            インポートした名簿に、名前の前後に空白が入った行がありました。どの経路から届いた名前でも、空白を取り除いて保存することにします。
          </p>
          {show('経路ごとに書いたまま、名前の空白を取り除く', () => setTrial({ request: 'trim', design: 'repeated' }))}
          <p>
            受付処理が3か所に分かれていても、変更するのは <code>Reservation</code> モデルの1行だけです。
            <code>normalizes</code>{' '}
            はカラムに値を代入するたびに、決めた形に整えるRailsの機能です。<code>squish</code>{' '}
            は前後の空白を取り除き、途中で続いている空白を1つにまとめます。名前を整えるルールはすべての保存に当てはまるので、受付処理には書きません。
            <code>normalizes</code> を使えるのはRails 7.1からです。7.0までのアプリではバリデーションの前に実行される{' '}
            <code>before_validation</code> に同じ処理を書きます。
          </p>
          <h3>共通化する条件</h3>
          <p>次の3つに当てはまる処理をクラスにまとめると、修正する場所が減ります。</p>
          <ol>
            <li>2つ以上の呼び出し元が、同じルールを守る</li>
            <li>予約と履歴のように、複数のテーブルをまとめて更新する</li>
            <li>画面やログインの話をしなくても、処理だけを説明できる</li>
          </ol>
          <p>
            1つのテーブルに1行を保存するだけなら、コントローラーから <code>create</code>{' '}
            を呼び出せば十分です。呼び出し元が1つしかない段階で、先にクラスを作る必要もありません。
          </p>
          <h3>共通化しないほうがよい場合</h3>
          <p>
            次の依頼は「予約していない人も、会場の外から見学できるようにしたい」です。見学を申し込んだ会員のIDと名前を記録し、定員には数えません。予約した人が見学を申し込んでもかまいません。
          </p>
          {show('見学も共通の受付処理に入れる', () => setTrial({ request: 'visit', design: 'gathered' }))}
          <p>
            二重予約と定員を確認する行に「見学でなければ」という条件が付きました。見学のときだけ別のテーブルに保存し、
            <code>next</code> でブロックの処理を終える行も増えています。見学と予約で共通なのは、締め切りの判定だけです。それでも、見学のために変更した受付処理を3つの経路が使っているので、予約のテストもすべて実行し直す必要があります。
          </p>
          {show('見学は別の処理として書く', () => setTrial({ request: 'visit', design: 'repeated' }))}
          <p>
            別の処理として書くと、追加したのは新しいファイルだけです。予約の処理は変更していません。見学にも締め切りを設けるなら、
            <code>open_for_changes?</code> で判定する行をこのファイルに書きます。
          </p>
          <p>
            共通化するかどうかは、「一方のルールが変わったら、もう一方も必ず同じように変わるか」で判断します。定員のルールを変えると、3つの経路はすべて同じように変わりますが、見学には影響しません。名前とイベントを保存するところが似ていても、変わる理由が違うなら別々に書きます。
          </p>
          <h3>申し込み経路ごとの違いが増えてきたとき</h3>
          <p>
            3つの経路のうち、1つだけルールが変わることもあります。「締め切りの後も、主催者だけは参加者を追加できるようにしたい」という依頼で試します。
          </p>
          {show('主催者だけ締め切り後も登録できるようにする', () =>
            setTrial({ request: 'late', design: 'gathered' }),
          )}
          <p>
            共通の受付処理に <code>source</code>{' '}
            の条件が入りました。1つなら読めますが、同じような条件が増えると、経路ごとのルールを読み取りにくくなります。申し込み経路ごとに処理を分ける設計は、第51章で比較します。
          </p>
          <p>
            引き継いだアプリで、引数や条件がすでに増えすぎていることもあります。その場合は、次の条件を足す前に、呼び出し元ごとに分け直せるかを調べます。まず、呼び出し元がどの引数を渡しているかを表にし、今の結果を確かめるテストを呼び出し元ごとに書きます。次に、共通の処理を呼び出し元ごとにコピーし、その呼び出し元では使わない条件と引数を消します。
          </p>
          <p>
            短くなったコードを並べると、どこでも必要な処理と、似ていただけの処理を見分けられます。定員の確認のように、どの経路も必ず守る処理だけを、もう一度1つのメソッドにまとめます。ここまでは動作を変えないので、新しい条件を足す変更とは別のプルリクエストにします。
          </p>
          <Decision
            label="通販の注文と、撮影用の持ち出し"
            hint="通販サイトで、注文の処理をクラスにまとめました。社員が撮影用に商品を持ち出す記録も「商品と個数を保存する」処理なので、同じクラスに入れる案が出ています。どうしますか。"
            options={[
              [
                '同じクラスに入れ、持ち出しのときは支払いと配送をスキップする',
                '支払い、配送先、購入数の上限の行に「持ち出しでなければ」という条件が付きます。注文のルールを変えるたびに、持ち出しで正しくスキップできるかも確認することになります。',
                false,
              ],
              [
                '持ち出しは別に書き、在庫を減らす処理だけを両方から呼び出す',
                '在庫の数え方が変われば、どちらも同じように変わります。支払いと配送は注文だけのルールなので、持ち出しのコードには出てきません。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>名前のバリデーションはモデルに書く</h2>
          <p>
            受付処理に書いたルールが適用されるのは、受付処理を通ったときだけです。コンソールで{' '}
            <code>reservations.create!</code>{' '}
            を直接呼び出すと、受付処理を通りません。どの保存でも守るルールと、受付のときだけ守るルールを分けて考えます。
          </p>
          <CodeBlock title="app/models/reservation.rb" lang="rb" code={extractRegion(rules, 'name')} />
          {show('名前の必須チェックをモデルに書く', () => setPlace({ rule: 'name', place: 'model' }))}
          <p>
            <code>validates</code>{' '}
            に書いたバリデーションは、<code>save</code> や <code>create</code>{' '}
            を呼び出すたびに実行されます。コンソールから名前が空の予約を追加しても、エラーになりました。「書く場所」を「予約の受付処理」に変えると、名前のない予約が保存されます。
          </p>
          <p>
            第41章で使った <code>update_all</code>{' '}
            のように、バリデーションを実行しないメソッドもあります。こうしたメソッドで保存するときにも守りたいルールは、<code>NOT NULL</code>{' '}
            やユニーク制約のような、テーブルの制約としても設定します。
          </p>
          <h3>締め切りをモデルに書くと、ほかの操作も失敗する</h3>
          <p>
            締め切りの判定も、同じように <code>Reservation</code> モデルに書いてみます。<code>validate</code>{' '}
            にブロックを渡し、<code>errors.add</code> で <code>:base</code>{' '}
            にエラーを追加する書き方は第43章と同じです。
          </p>
          <CodeBlock title="app/models/reservation.rb" lang="rb" code={extractRegion(rules, 'closed')} />
          {show('締め切りの判定をモデルに書く', () => setPlace({ rule: 'closed', place: 'model' }))}
          <p>
            去年の紙の名簿を予約のテーブルに移行すると、締め切りを過ぎたイベントなのでエラーになりました。第17章で決めた、返却後に貸し出しメモを削除する処理も失敗しています。どちらも新しい申し込みではないので、締め切りとは関係がありません。
          </p>
          <h3>履歴をモデルに書くと、操作した人が分からない</h3>
          <p>
            予約を追加するたびに履歴も残したいので、<code>after_create</code>{' '}
            を使う案もあります。新しいレコードを追加した後に、指定した処理を実行するコールバックです。
          </p>
          <CodeBlock title="app/models/reservation.rb" lang="rb" code={extractRegion(rules, 'log')} />
          {show('履歴の保存をモデルに書く', () => setPlace({ rule: 'log', place: 'model' }))}
          <p>
            履歴の書き忘れはなくなりますが、主催者が登録したのに、履歴には森さんが操作した人として残りました。予約のレコードには、操作した人の情報が入っていないからです。
            <code>source</code> を見て主催者を記録するように修正しても、去年の名簿を移行したときに、新しく申し込んだときと同じ履歴が付く問題は残ります。
          </p>
          <h3>Railsの規約に任せる範囲</h3>
          <p>
            名前やファイルの置き場所を決められた形にそろえると、Railsは設定を書かなくても対応するクラスを見つけます。この命名や配置のルールがRailsの規約です。次のルートを書くと、
            <code>POST /events/7/reservations</code> は <code>ReservationsController</code> の <code>create</code>{' '}
            で処理されます。<code>/host</code> が付くURLは <code>Host::ReservationsController</code> が処理します。
          </p>
          <CodeBlock title="config/routes.rb（一部）" lang="rb" code={extractRegion(setup, 'routes')} />
          <p>
            第12章では <code>resources</code> で7つの操作のルートを定義しました。使う操作だけを定義するときは{' '}
            <code>only:</code> に書きます。<code>events</code> の <code>only: []</code>{' '}
            は、イベント自体のルートを作らず、内側に書いた予約のURLに <code>/events/:event_id</code>{' '}
            を付けるための書き方です。<code>namespace :host</code> を使うと、URLの先頭に <code>/host</code>
            、コントローラーの名前に <code>Host::</code> が付きます。
          </p>
          <p>
            URLの形、コントローラーの名前、ファイルの場所を、その都度決めずに済みます。後から参加した人も、URLを見れば、どのファイルを読めばよいか分かります。
          </p>
          <p>
            一方、締め切りを確認し、予約と履歴をまとめて保存する処理をどのファイルに置くかは、規約では決まりません。チームで「呼び出し元が2つ以上ある処理は{' '}
            <code>app/models</code>{' '}
            のクラスにまとめ、コントローラーから呼び出す」のように決め、理由と一緒に記録しておきます。
          </p>
          <Shell title="コピーした処理が残っていないか検索する" code={'grep -rn "confirmed.count" app'} />
          <p>
            <code>-r</code> はディレクトリの中のファイルをすべて検索し、<code>-n</code>{' '}
            は見つかった行の番号を表示するオプションです。共通化した後の検索で <code>booking_intake.rb</code>{' '}
            以外のファイルが見つかったら、そこでも定員を確認していないかを調べます。残席数の表示のように、人数を数えるだけの処理は残しておいてかまいません。
          </p>
          <Decision
            label="病院の受付"
            hint="診察の受付に「診察券番号は8桁」と「受付は11時半まで」という2つのルールがあります。どちらも受付のモデルのバリデーションに書く案が出ました。2つのルールをどこに書きますか。"
            options={[
              [
                '桁数はモデルのバリデーションに、受付時間は受付処理に書く',
                '桁数はいつ保存してもチェックされます。受付時間は新しく受け付けるときだけ確認するので、受付済みの情報は後からでも訂正できます。',
                true,
              ],
              [
                '両方ともモデルのバリデーションに書く',
                '11時半を過ぎると、受付済みの人の保険証の番号を直すだけの保存もエラーになります。急患を後から記録することもできません。',
                false,
              ],
            ]}
          />
          <p>
            3つの申し込み経路が同じ受付処理を通るようになりました。市民センターを予定どおり使えると分かり、天体観測会の受付も再開しています。次の章では、主催者が持っている名簿のファイルを受け取り、この処理で参加者をまとめて登録します。
          </p>
        </>
      </Reading>
    </>
  )
}
