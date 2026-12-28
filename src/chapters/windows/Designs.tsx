import { useState } from 'react'
import type { ChapterProps } from '../../desk'
import { Reading } from '../../components/Lesson'
import { CodeBlock, extractRegion } from '../../components/code'
import { Panel, usePanel } from '../../components/Lab'
import { Decision, Rows } from '../../components/Workshop'
import { moveRows, sizeRows, specRows, typoRows, type Plan, type Target } from '../../labs/windows/designs'
import { DesignLab, MailboxLab, PlanLab, StateLab, type DesignView, type StateView } from './DesignsLab'
import record from '../../../examples/designs/record.rb?raw'
import flags from '../../../examples/designs/states/flags.rb?raw'
import state from '../../../examples/designs/states/state.rb?raw'
import byCase from '../../../examples/designs/by_case/booking_notice.rb?raw'
import byClass from '../../../examples/designs/by_class/booking_notice.rb?raw'
import hostNotice from '../../../examples/designs/by_class/host_notice.rb?raw'
import byCaller from '../../../examples/designs/by_caller/host_reservations_controller.rb?raw'
import inside from '../../../examples/designs/sending/inside.rb?raw'
import injected from '../../../examples/designs/sending/injected.rb?raw'
import mailboxes from '../../../examples/designs/sending/mailboxes.rb?raw'
import insideSpec from '../../../examples/designs/sending/inside_spec.rb?raw'
import injectedSpec from '../../../examples/designs/sending/injected_spec.rb?raw'

const note = `決めたこと　通知は BookingNotice の1か所で分岐して選ぶ（案A）

選んだ理由
  今後の半年は、雨天時の案内と持ち物を参加者への文面に追加する予定がある。
  申し込み経路を増やす予定はない。
採用しなかった案
  案B　経路ごとの処理はどれも数行。共通の文面を変えるたびに3ファイルを直す。
  案C　文面をそろえるときに修正漏れがあっても、例外が発生せず気づけない。
見直す条件
  経路ごとに送信の時刻や方法まで変わり、1か所では読みにくくなったら案Bを試す。`

export function Designs({ tab }: ChapterProps) {
  const { panel, show } = usePanel()
  const [status, setStatus] = useState<StateView>({ way: 'flags', story: 'retry' })
  const [design, setDesign] = useState<DesignView>({ design: 'by_case', request: 'none' })
  const [target, setTarget] = useState<Target>('smtp')
  const [plan, setPlan] = useState<Plan>({ kiosk: 1, place: 1, summary: 1 })
  return (
    <>
      <Panel ref={panel}>
        {tab === 0 ? (
          <StateLab view={status} select={setStatus} />
        ) : tab === 1 ? (
          <DesignLab view={design} select={setDesign} />
        ) : tab === 2 ? (
          <MailboxLab target={target} select={setTarget} />
        ) : (
          <PlanLab plan={plan} select={setPlan} />
        )}
      </Panel>
      <Reading id="51" tab={tab}>
        <>
          <h2>再実行したインポートが「失敗」のまま表示される</h2>
          <p>
            第48章で作った名簿のインポートに、進行状況の表示を追加することになりました。画面には「処理中」「失敗」「完了」のどれかを表示し、まだ始めていなければ「待機中」と表示します。
          </p>
          <p>
            第48章ではインポートの状態を <code>state</code>{' '}
            という1つのカラムに保存しました。ここでは練習用のテーブルを作り、状態ごとに真偽値（<code>true</code> か{' '}
            <code>false</code>）のカラムを用意した場合と比べます。
          </p>
          <CodeBlock title="テーブルの定義（要点）" lang="rb" code={extractRegion(record, 'flag_table')} />
          <p>
            次のメソッドは、開始、完了、失敗のそれぞれで、変わるカラムだけを更新します。<code>label</code>{' '}
            は画面に表示する文を返すメソッドです。
          </p>
          <CodeBlock title="app/models/flag_import.rb（真偽値の3つのカラム）" lang="rb" code={extractRegion(flags, 'flags')} />
          {show('失敗した後に再実行する', () => setStatus({ way: 'flags', story: 'retry' }))}
          <p>
            2回目のインポートは最後まで終わったのに、画面の表示は「失敗」のままです。1回目に <code>true</code> になった{' '}
            <code>failed</code> が元に戻されず、<code>finished</code> と両方が <code>true</code> になっています。
          </p>
          <p>
            <code>start!</code> で <code>failed</code> を <code>false</code>{' '}
            に戻せば、この表示は直ります。ただし、操作を1つ追加するたびに、3つのカラムをすべて正しい値に更新しなければなりません。真偽値3つの組み合わせは8通りありますが、インポートの状態として意味があるのは4通りだけです。
          </p>
          <h3>状態を1つのカラムに保存する</h3>
          <p>
            「失敗」と「完了」は同時に成り立ちません。同時に成り立たない値を、第48章の <code>state</code>{' '}
            のように1つのカラムにまとめると、矛盾した行を保存できなくなります。次のコードでは、どの状態からどの状態に変えてよいかも決めています。
          </p>
          <CodeBlock title="app/models/state_import.rb（状態を表す1つのカラム）" lang="rb" code={extractRegion(state, 'state')} />
          {show('1つのカラムで表すコードで、同じ操作をする', () => setStatus({ way: 'state', story: 'retry' }))}
          <p>
            今度は「完了」と表示されました。ある状態から別の状態に変わることを状態遷移と呼びます。<code>MOVES</code>{' '}
            は許可する状態遷移の一覧で、キーが現在の状態、値の配列が次に変えてよい状態です。<code>move_to!</code> は、<code>MOVES</code>{' '}
            にない状態遷移なら <code>InvalidMove</code> という例外を発生させるメソッドです。
          </p>
          <p>4つの状態でそれぞれの操作を実行すると、次の結果になりました。</p>
          <Rows
            label="状態と操作の組み合わせ"
            columns={['現在の状態', '開始する', '完了にする', '失敗にする']}
            rows={moveRows}
          />
          <p>
            「エラー」の組み合わせでは例外が発生し、行は更新されません。操作を追加する前にこの表を埋めると、「完了したインポートをもう一度開始してよいか」のような、仕様の決め忘れに気づけます。
          </p>
          <p>
            第48章のように処理の途中でプロセスが止まると、状態は「処理中」のまま残ります。この表では「処理中」から開始できません。ほかに動いている処理がないことを確認し、「失敗」に変えてから、もう一度開始します。
          </p>
          {show('開始していないインポートを完了にする', () => setStatus({ way: 'state', story: 'skip' }))}
          <p>
            1行も処理していないインポートは「待機中」のままです。<code>with_lock</code>{' '}
            は現在の状態を確認してから更新するまで、行をロックします。ロックがないと、2つのプロセスが同時に「待機中」を読み取り、両方がインポートを開始することがあります。第41章でキャンセルの履歴が2件になったのと同じ原因です。
          </p>
          <h3>打ち間違えた値を保存しない</h3>
          <p>
            文字列のカラムにはどんな文字列でも保存できます。<code>finished</code> を <code>finish</code>{' '}
            と打ち間違えた更新を、3通りの書き方で試しました。カラムを用意しただけの場合、上の <code>StateImport</code>{' '}
            のように <code>validates</code> を書いた場合、第44章で使った <code>enum</code> を書いた場合です。
          </p>
          <CodeBlock title="enum に値の一覧を書くコード" lang="rb" code={extractRegion(record, 'enum')} />
          <Rows label="finishと打ち間違えた更新" columns={['書き方', '結果', '保存されている値']} rows={typoRows} />
          <p>
            <code>validates</code> に書いた <code>inclusion</code>{' '}
            は、一覧にない値をエラーにするバリデーションです。バリデーションがないと、どの表示にも当てはまらない値も保存できてしまいます。<code>enum</code>{' '}
            では、一覧にない値を代入した行で <code>ArgumentError</code> が発生します。第44章のように{' '}
            <code>validate: true</code>{' '}
            を付けると、代入しても例外は発生せず、保存するときのバリデーションでエラーになります。
          </p>
          <Decision
            label="図書館の本の状態"
            hint="図書館のシステムでは、本が「貸し出し中」か「取り置き中」かを2つの真偽値のカラムに保存しています。返却された本を修理する間は貸し出せないので、「修理中」も記録することになりました。どのように保存しますか。"
            options={[
              [
                '真偽値のカラムをもう1つ追加する',
                '貸し出し中と修理中が両方とも true の本を保存できます。貸し出すたびに、3つのカラムの組み合わせを確認することになります。',
                false,
              ],
              [
                '状態を表すカラムを1つ作り、許可する状態遷移を書く',
                '1冊の本の状態は1つに決まります。登録済みの本は2つのカラムの値から新しいカラムの値を決めて移行します。両方が true の本が見つかったら、移行する前に実物がどこにあるかを確認してください。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>申し込み経路ごとに、通知する相手と文面が違う</h2>
          <p>
            予約が入ったことを、参加者や主催者に通知することになりました。通知の内容は第49章までに増えた4つの申し込み経路ごとに違います。この節では、誰に何を通知するかを扱います。件名と本文のある予約確認メールは第54章で作ります。
          </p>
          <Rows
            label="申し込み経路ごとの通知"
            columns={['申し込み経路', '参加者への通知', '主催者への通知']}
            rows={[
              ['本人の画面', '予約を受け付けました', '送らない'],
              ['主催者の代理入力', '主催者が予約を登録しました', '登録した参加者の名前を、記録用に送る'],
              ['CSVのインポート', '主催者の名簿から予約を登録しました', '送らない'],
              ['API', '案内サイトが通知するので送らない', '送らない'],
            ]}
          />
          <h3>予約の受付処理には書かない</h3>
          <p>
            クラスやメソッドが担当する役割を責務と呼びます。<code>BookingIntake</code>{' '}
            の責務は予約を受け付けられるかどうかを確認して保存することです。ここに通知の処理まで書くと、文面を直すたびに、定員や二重予約を確認するコードも開くことになります。コンソールから受付処理を呼び出し、漏れていた予約を補ったときにも、参加者に通知が届きます。
          </p>
          <p>
            別のクラスの名前をコードに書いたり、そのメソッドを呼び出したりすることを、そのクラスに依存するといいます。通知の処理は予約の内容を読み取るので、予約に依存します。反対に、予約の受付処理からは通知の処理を呼び出しません。依存の向きを一方向にしておけば、文面をこれから何度変えても、受付処理を修正せずに済みます。
          </p>
          <h3>3つの設計案</h3>
          <p>
            第36章では、種類によって違うのが値だけなら表、計算の手順ならクラスを選びました。通知では文面だけでなく、送る相手と件数も申し込み経路によって違います。そこで、表にはまとめず、次の3つの案を比べます。
          </p>
          <p>案Aでは申し込み経路による分岐を1か所に書きます。</p>
          <CodeBlock title="案A　app/models/booking_notice.rb" lang="rb" code={extractRegion(byCase, 'deliver')} />
          <p>
            <code>Mailbox.deliver</code>{' '}
            は宛先と文面を渡すと通知を送るメソッドです。この節のテストでは、送信する代わりに宛先と文面を配列に記録しています。
          </p>
          <p>
            案Bでは、第36章のストラテジーパターンのように申し込み経路ごとにクラスを作り、予約の <code>source</code>{' '}
            に合うクラスを選びます。
            <code>constantize</code> は文字列と同じ名前のクラスを返すRailsのメソッドです。
          </p>
          <CodeBlock title="案B　app/models/booking_notice.rb" lang="rb" code={extractRegion(byClass, 'deliver')} />
          <CodeBlock title="案B　app/models/host_notice.rb" lang="rb" code={extractRegion(hostNotice, 'deliver')} />
          <p>
            案Cには通知を選ぶ処理がありません。コントローラーと、名簿を登録するクラスに、通知の文面を直接書きます。名簿を登録するクラスには、どの案でも第47章の{' '}
            <code>RosterRegistration</code> を使います。行ごとの結果を保存しないので、通知の書き方だけを比べられます。
          </p>
          <CodeBlock
            title="案C　app/controllers/host/reservations_controller.rb"
            lang="rb"
            code={extractRegion(byCaller, 'create')}
          />
          <p>どの案も同じRSpecのテストに成功します。違いが出るのは、次のような仕様変更を加えたときです。</p>
          <h3>申し込み経路を1つ増やす</h3>
          <p>締め切りの前に会場を訪れた人が、会場に置いた受付端末からも申し込めるようにします。</p>
          {show('案Aに、受付端末からの申し込みを追加する', () => setDesign({ design: 'by_case', request: 'kiosk' }))}
          <p>
            新しいコントローラーと、<code>source</code>{' '}
            に保存できる値の追加は、どの案でも必要です。案Aではこのほかに、<code>when</code>{' '}
            の分岐を1つ追加しました。「設計案」を案Bに切り替えるとクラスのファイルが1つ増え、案Cでは新しいコントローラーに文面が入ります。
          </p>
          <h3>参加者への文面をまとめて変える</h3>
          <p>参加者へのすべての通知に、集合場所を追加します。</p>
          {show('案Aで、文面に集合場所を追加する', () => setDesign({ design: 'by_case', request: 'place' }))}
          <p>3つの文面が同じファイルに並んでいるので、変更したファイルは1つだけです。</p>
          {show('案Cで、文面に集合場所を追加する', () => setDesign({ design: 'by_caller', request: 'place' }))}
          <p>
            案Cでは3つのファイルに同じ変更を書きました。どれか1つを忘れても予約は成功し、例外も発生しません。第47章で受付を停止したときと同じ種類の修正漏れです。案Bでも3つのファイルを変更しました。
          </p>
          <h3>1つの申し込み経路だけを変える</h3>
          <p>CSVのインポートでは参加者への通知をやめ、主催者に結果を1通だけ送ることにします。</p>
          {show('案Cで、CSVのインポートの通知を変える', () => setDesign({ design: 'by_caller', request: 'summary' }))}
          <p>
            案Cで変更したのは、名簿を登録するクラスだけです。案Aと案Bでは、通知の処理が予約を1件ずつ受け取ります。全員分の結果を1通にまとめる通知はこの形に合わないので、通知を選ぶ処理と名簿を登録するクラスの両方を変更することになりました。
          </p>
          <p>変更したファイルの数と、追加または削除した行の合計をまとめると、次のようになります。</p>
          <Rows label="仕様変更ごとの、変更したファイルと行の数" columns={['仕様変更', '案A', '案B', '案C']} rows={sizeRows} />
          <p>変更量が最も少ない案は、仕様変更の内容によって変わりました。</p>
          <Decision
            label="配送会社の伝票"
            hint="倉庫のシステムで、配送会社10社の伝票を作ります。必要な項目、用紙のサイズ、送り状番号のルールは会社ごとに違い、毎月どこか1社のルールが変わります。どのように設計しますか。"
            options={[
              [
                '会社ごとのクラスに分ける',
                '1社のルールが変わっても、その会社のクラスとテストだけを見れば済みます。住所の書き方のように全社で共通する部分があれば、別のメソッドにまとめておきます。',
                true,
              ],
              [
                '1つのメソッドの中で、会社ごとに分岐する',
                '10社分の項目と番号のルールが、1つのメソッドに並びます。1社の分を修正した後に、ほかの9社の伝票が変わっていないことも確認します。',
                false,
              ],
            ]}
          />
        </>
        <>
          <h2>開発中やテストでも、本物のサーバーにメールを送ってしまう</h2>
          <p>
            通知の内容が決まったので、実際にメールを送信する処理を追加します。担当者は送信用のオブジェクトをメソッドの中で作りました。説明を短くするため、この節では本人の画面から申し込んだときの通知だけを扱います。Railsでメールを送るときに使うAction
            Mailerは、第54章で紹介します。
          </p>
          <CodeBlock title="app/models/booking_notice.rb" lang="rb" code={extractRegion(inside, 'deliver')} />
          <p>
            <code>SmtpMailbox</code>{' '}
            はSMTPサーバー（メールの送信を受け付けるサーバー）に接続するクラスです。このコードはローカルで動かしても、テストで実行しても、必ずSMTPサーバーに接続して送信します。呼び出す側から、送信しない別のオブジェクトに変えることはできません。
          </p>
          <h3>送信用のオブジェクトを引数で受け取る</h3>
          <p>送信用のオブジェクトを、引数で受け取るように変更します。</p>
          <CodeBlock title="app/models/booking_notice.rb" lang="rb" code={extractRegion(injected, 'deliver')} />
          <p>
            メソッドの中で作っていたオブジェクトを、呼び出す側から渡せるようになりました。使うオブジェクトを外から受け取るこの書き方を、DI（Dependency
            Injection、依存性の注入）と呼びます。引数を省略すると <code>SmtpMailbox</code>{' '}
            を使うので、コントローラーのコードはこれまでと同じです。
          </p>
          <CodeBlock title="app/models/smtp_mailbox.rb" lang="rb" code={extractRegion(mailboxes, 'smtp')} />
          <CodeBlock title="spec/support/list_mailbox.rb" lang="rb" code={extractRegion(mailboxes, 'list')} />
          <p>
            <code>SmtpMailbox</code> はRubyのライブラリ <code>Net::SMTP</code>{' '}
            を使い、宛先のヘッダーと本文をSMTPサーバーに送ります。<code>\r\n</code>{' '}
            は改行を表し、ヘッダーと本文の間は空行で区切ります。この教材では、同じマシンで起動した教材用のSMTPサーバーに送信するので、接続先を{' '}
            <code>127.0.0.1</code> と環境変数 <code>SMTP_PORT</code> で指定しました。
          </p>
          <p>
            <code>ListMailbox</code> は送信せず、宛先と文面を配列に追加するだけです。<code>attr_reader</code>{' '}
            を書いてあるので、配列の内容は <code>letters</code> で読み取れます。<code>deliver(to:, text:)</code>{' '}
            を呼び出せるオブジェクトなら、どれでも渡せます。
          </p>
          {show('配列に記録するオブジェクトを渡す', () => setTarget('list'))}
          <p>
            予約はこれまでと同じように保存され、通知の内容は配列に入りました。SMTPサーバーには何も届いていません。ローカルで開発するときは、実習の「ターミナル」で使った{' '}
            <code>ScreenMailbox</code> のように、ターミナルに出力するオブジェクトを渡すと、内容をすぐに読めます。
          </p>
          {show('停止中のSMTPサーバーに送る', () => setTarget('stopped'))}
          <p>
            予約はコミット済みです。例外が発生したのは、その後のメールの送信です。コントローラーで何も対処しなければ、予約できた参加者にエラー画面を表示してしまいます。送信に失敗したときの扱いは第54章から順に決めます。
          </p>
          <h3>テストの準備を比べる</h3>
          <p>
            送信用のオブジェクトをメソッドの中で作るコードをテストするには、<code>Net::SMTP</code>{' '}
            の動作を置き換えます。<code>allow</code>{' '}
            はテストの間だけメソッドの動作を変えるRSpecの機能です。<code>and_yield(smtp)</code> は{' '}
            <code>start</code> に渡されたブロックを、<code>smtp</code> を引数にして実行する指定です。
            <code>receive(:send_message)</code> に続くブロックは、<code>send_message</code> の代わりに実行され、宛先と内容を{' '}
            <code>letters</code> に追加します。<code>instance_double</code> は次の章で説明します。
          </p>
          <CodeBlock title="メソッドの中で作るコードのテスト" lang="rb" code={extractRegion(insideSpec, 'spec')} />
          <p>
            <code>ticket</code> は伊藤さんの予約です。<code>match</code>{' '}
            に正規表現を書くと、送信した内容の一部が一致するかを調べられます。
          </p>
          <p>引数で受け取るコードなら、配列に記録するオブジェクトを渡すだけです。</p>
          <CodeBlock title="引数で受け取るコードのテスト" lang="rb" code={extractRegion(injectedSpec, 'spec')} />
          <p>
            接続のタイムアウトを設定するために、<code>SmtpMailbox</code> の中の <code>Net::SMTP.start</code> を、
            <code>Net::SMTP.new</code> で作ったオブジェクトの <code>start</code>{' '}
            を呼び出すコードに変更し、2つのテストをもう一度実行しました。
          </p>
          <Rows
            label="テストの準備と、送信のコードを変更した後の結果"
            columns={['送信用のオブジェクト', '準備のコード', '変更前', '送信のコードを変更した後']}
            rows={specRows}
          />
          <p>
            通知の内容は同じなのに、1つ目のテストは失敗します。<code>Net::SMTP.start</code>{' '}
            が呼び出されることを前提にしていたからです。2つ目のテストは <code>SmtpMailbox</code>{' '}
            を使わず、通知の宛先と文面だけを確認するので、成功しました。
          </p>
          <p>
            ただし、2つ目のテストが成功しても、実際に送信できるかは分かりません。<code>SmtpMailbox</code>{' '}
            にはローカルで起動したSMTPサーバーに接続するテストを別に用意します。
          </p>
          <h3>引数にしなくてよいもの</h3>
          <p>
            <code>BookingIntake</code>{' '}
            は引数で渡していません。どの呼び出し元でも同じ処理を使い、テストでも本物を実行できるからです。引数で渡せるようにするのは、外部のサーバーとの通信、現在時刻、乱数のように、テストや開発のときに差し替える理由があるものです。
          </p>
          <Decision
            label="会議室を使い始める時刻"
            hint="会議室には予約した時刻の15分前から入れます。15時に始まる予約で、14時45分ちょうどに入れるかをテストします。現在時刻をどのように渡しますか。"
            options={[
              [
                'メソッドの中で Time.current を呼び出す',
                'テストを実行した時刻によって結果が変わります。14時45分の結果を調べるには、テストの間だけ時刻を固定する準備が必要です。',
                false,
              ],
              [
                '引数 now で受け取り、省略されたら Time.current を使う',
                '第15章の open_for_changes? と同じ書き方です。14時44分と14時45分を順に渡すだけでテストできます。画面から呼び出すコードはこれまでと同じで、時刻を渡す必要がありません。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>どの設計案にも、変更量が増える仕様変更がある</h2>
          <p>
            「責務と依存の向き」の節では、3種類の仕様変更を1回ずつ加えました。これから何回ずつ変更するかを変えて、変更量の合計を比べます。
          </p>
          {show('共通の文面を6回変更する', () => setPlan({ kiosk: 0, place: 6, summary: 0 }))}
          <p>変更するファイルの合計は、案Aが6個、案Bと案Cが18個です。</p>
          {show('申し込み経路を4回増やす', () => setPlan({ kiosk: 4, place: 0, summary: 0 }))}
          <p>
            今度は案Cが最も少なくなります。案Bはこの3種類の仕様変更をどう組み合わせても最少になりません。クラスのファイルを申し込み経路ごとに分けたので、変更するファイルが多くなるためです。
          </p>
          <p>
            案Bの利点は、1つの申し込み経路を修正するときに、ほかの経路のコードを読まずに済むことです。今は経路ごとの処理が数行しかないので、この利点は大きくありません。配送会社の伝票のように、経路ごとの処理が長くなり、別々に変わるようになるほど、案Bが選びやすくなります。
          </p>
          <h3>設計原則によって、選ぶ案が違う</h3>
          <p>
            よい設計の目安として広く知られている考え方を、設計原則と呼びます。この通知の処理に当てはめると、原則によって合う案が違います。
          </p>
          <Rows
            label="設計原則と3つの設計案"
            columns={['設計原則', '考え方', '合う案', 'この例で増える手間']}
            rows={[
              ["DRY（Don't Repeat Yourself）", '同じ知識を1か所に書く', '案A', '申し込み経路が増えるほど、1つのメソッドが長くなる'],
              ['単一責任の原則', '1つのクラスを変更する理由を1つにする', '案B', '共通の文面を変えるたびに、3つのファイルを編集する'],
              ["YAGNI（You Aren't Gonna Need It）", '今必要なものだけを作る', '案C', '文面をそろえる依頼が来てから、共通化する'],
            ]}
          />
          <p>
            設計原則の名前だけでは案を選べません。これからありそうな仕様変更を主催者に聞き、その変更に少ない手間で対応できる案を選びます。
          </p>
          <p>
            単一責任の原則はSOLIDとまとめて呼ばれる5つの原則の1つです。ほかに、開放閉鎖の原則、リスコフの置換原則、インターフェース分離の原則、依存性逆転の原則があります。「DI（依存性の注入）」の節で、通知の処理がSMTPのクラスを直接使わず、送信用のオブジェクトを引数で受け取るようにした変更は、依存性逆転の原則に沿っています。
          </p>
          <h3>採用しなかった理由も残す</h3>
          <p>
            主催者によると、今後の半年は、雨天時の案内と持ち物を参加者への文面に追加したいそうです。申し込み経路を増やす予定はありません。<code>case</code>{' '}
            が1か所だけで、種類もほとんど増えないなら、そのまま残すという第36章の基準にも合います。この教材では案Aを選び、次のように記録しました。
          </p>
          <CodeBlock title="設計案を比べた記録（例）" lang="txt" code={note} />
          <p>
            採用しなかった理由も書いておくと、後から参加した人が同じ比較を最初からやり直さずに済みます。「見直す条件」には、当てはまるかどうかを後から判断できることを書きます。予定が変わって申し込み経路が増えたら、その時点の仕様変更をもとに、もう一度数えてください。
          </p>
          <h3>比較にかける時間</h3>
          <p>
            この章で3つの案をすべて実装したのは、差を数えて見せるためです。ふだんの仕事では最もありそうな仕様変更を1つ選び、案ごとに変更するファイルを書き出すだけでも比べられます。書き出しても差がなければ、チームが読み慣れている書き方を選びます。
          </p>
          <Decision
            label="返却期限の計算"
            hint="図書館の本の返却期限は貸し出しから14日後です。将来は雑誌とDVDも貸し出すかもしれないので、種類ごとに期限を計算するクラスを先に作る案が出ました。雑誌を貸し出すかどうかはまだ決まっていません。今の時点で、どこまで作りますか。"
            options={[
              [
                '本、雑誌、DVDのクラスを先に作る',
                '使われない2つのクラスにもテストが必要です。実際に雑誌を貸し出すとき、期限のルールが「次の号が出るまで」だと分かれば、作っておいたクラスを書き直すことになります。',
                false,
              ],
              [
                '今は14日後の計算だけを書き、雑誌の貸し出しが決まったら比べ直す',
                '今書くのは1行の計算だけです。期限の計算を1か所にまとめておけば、雑誌のルールが分かった時点で分け方を選べます。',
                true,
              ],
            ]}
          />
          <p>
            3つの案を比べられたのは、変更するたびに同じRSpecのテストを実行できたからです。次の章ではそのテストを扱います。テストデータの準備、外部のサーバーの代わりに使うオブジェクト、実行する順番によって結果が変わるテストを調べます。
          </p>
        </>
      </Reading>
    </>
  )
}
