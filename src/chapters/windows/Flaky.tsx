import { useState } from 'react'
import type { ChapterProps } from '../../desk'
import { Hint, Reading } from '../../components/Lesson'
import { CodeBlock, extractRegion } from '../../components/code'
import { Panel, usePanel } from '../../components/Lab'
import { Decision, Rows } from '../../components/Workshop'
import { bisect, causeRows, doubleRows, runData, seedRows, specRows, type Condition } from '../../labs/windows/flaky'
import { splitPatch } from '../../labs/windows/trial'
import type { LookView, Timing } from '../../labs/windows/systemSpec'
import { BugLab, DataLab, DoubleLab, RunLab, type BugView, type DataView, type DoubleView } from './FlakyLab'
import { LooksLab } from './LooksLab'
import { Readability, SystemSpec } from './SystemSpec'
import { TimingLab } from './SystemSpecLab'
import factories from '../../../examples/test_runs/project/spec/factories.rb?raw'
import helper from '../../../examples/test_runs/project/spec/rails_helper.rb?raw'
import eventSpec from '../../../examples/test_runs/project/spec/models/event_spec.rb?raw'
import seatsSpec from '../../../examples/test_runs/project/spec/models/seats_left_spec.rb?raw'
import rosterSpec from '../../../examples/test_runs/project/spec/models/roster_registration_spec.rb?raw'
import intakeSpec from '../../../examples/test_runs/project/spec/models/booking_intake_spec.rb?raw'
import fixed from '../../../examples/test_runs/fixed.diff?raw'
import doubleSpec from '../../../examples/flaky/doubles/double_spec.rb?raw'
import instanceSpec from '../../../examples/flaky/doubles/instance_double_spec.rb?raw'
import smtpSpec from '../../../examples/flaky/doubles/smtp_spec.rb?raw'
import layerSpec from '../../../examples/flaky/layers/intake_spec.rb?raw'
import slow from '../../../examples/slow_specs/records.json'
import slowSpec from '../../../examples/slow_specs/before_spec.rb?raw'
import quickSpec from '../../../examples/slow_specs/after_spec.rb?raw'

const changed = (file: string) =>
  splitPatch(fixed)
    .find((p) => p.file === file)!
    .lines.filter((l) => l.trim())
    .join('\n')
const night: Condition = { scope: 'all', clock: 'night', other: true }
const calm: Condition = { scope: 'alone', clock: 'morning', other: false }

export function Flaky({ tab }: ChapterProps) {
  const { panel, show } = usePanel()
  const [data, setData] = useState<DataView>({ make: 'list', cleanup: 'rollback' })
  const [double, setDouble] = useState<DoubleView>({ kind: 'double', change: 'renamed' })
  const [run, setRun] = useState<Condition>(night)
  const [bug, setBug] = useState<BugView>({ bug: 'capacity', added: false })
  const [timing, setTiming] = useState<Timing>({ way: 'now', speed: 'fast' })
  const [look, setLook] = useState<LookView>({ look: 'before', name: '' })
  return (
    <>
      <Panel ref={panel}>
        {tab === 0 ? (
          <DataLab view={data} select={setData} />
        ) : tab === 1 ? (
          <DoubleLab view={double} select={setDouble} />
        ) : tab === 2 ? (
          <RunLab view={run} select={setRun} />
        ) : tab === 3 ? (
          <BugLab view={bug} select={setBug} />
        ) : tab === 4 ? (
          <TimingLab view={timing} select={setTiming} />
        ) : (
          <LooksLab view={look} select={setLook} />
        )}
      </Panel>
      <Reading id="52" tab={tab}>
        <>
          <h2>定員3人のイベントに、4人目が予約できた</h2>
          <p>
            満席のイベントに申し込むとエラーになることをテストします。担当者は予約を3件用意してから、4人目の申し込みを実行しました。エラーになるはずの4人目は、そのまま予約できました。
          </p>
          <p>
            このテストには会員、イベント、予約のレコードが必要です。テストを書くたびにすべてのカラムの値を指定すると、何をテストしているのか読み取りにくくなります。そこで、FactoryBotというgemを使います。モデルごとにデフォルト値を決めておくと、名前を指定するだけでオブジェクトを作成できます。
          </p>
          <CodeBlock title="spec/factories.rb" lang="rb" code={extractRegion(factories, 'factories')} />
          <p>
            デフォルト値は波かっこの中に書きます。予約の定義の中に <code>event</code>{' '}
            と書くと、関連するイベントも一緒に作成されます。
            <code>organizer factory: :account</code>{' '}
            は主催者を会員の定義から作成する指定です。<code>sequence</code>{' '}
            は呼び出すたびに番号を1つ増やすので、会員のメールアドレスは重複しません。
          </p>
          <p>
            担当者は <code>create_list</code> で予約を3件用意していました。件数を指定し、レコードをまとめて作成するメソッドです。
          </p>
          {show('予約を3件作成する', () => setData({ make: 'list', cleanup: 'rollback' }))}
          <p>
            「イベント」の行を見てください。予約ごとに別のイベントが作成されています。どのイベントにも予約は1件しかないので、4人目が予約できたのは正しい動作です。
          </p>
          {show('同じイベントに予約を3件作成する', () => setData({ make: 'shared', cleanup: 'rollback' }))}
          <p>
            イベントを1つ作成して渡すと、3件とも同じイベントの予約になりました。この準備に変えると、4人目は{' '}
            <code>Reservation::Conflict</code>{' '}
            のエラーになります。テストの結果に影響する値はFactoryBotのデフォルト値に任せず、テストの中に書きます。この例なら、定員も{' '}
            <code>create(:event, capacity: 3)</code> と書いておくと、デフォルト値を変えてもテストの意味が変わりません。
          </p>
          <h3>letに書いただけでは、データは作成されない</h3>
          <p>
            第5章で使った <code>let</code>{' '}
            のブロックは、その名前を最初に使うまで実行されません。名簿のテストに次の行を書いても、テストの中で <code>reservation</code>{' '}
            を使わなければ、伊藤さんの予約は作成されません。
          </p>
          <CodeBlock
            title="予約を用意したつもりの準備"
            lang="rb"
            code={'let(:reservation) { create(:reservation, event:, name: "伊藤") }'}
          />
          <p>
            「伊藤さんを表示する」というテストなら、名簿が空なので失敗します。注意が必要なのは「取り消した予約は表示しない」のようなテストです。予約がなくても成功するので、間違いに気づけません。テストの前に作成しておくデータは、
            <code>let!</code> で書くか、<code>before</code> の中で作成します。
          </p>
          <h3>データベースに保存しなくてよいテスト</h3>
          <p>
            「名前が空なら申し込めない」というバリデーションだけをテストするなら、データベースに保存する必要はありません。
          </p>
          {show('保存せずにオブジェクトだけを作る', () => setData({ make: 'build', cleanup: 'rollback' }))}
          <p>
            <code>build</code> はオブジェクトを作るだけなので、INSERTは0回です。<code>build_stubbed</code>{' '}
            も保存しませんが、IDを持ち、保存済みとして扱われるオブジェクトを返します。<code>create</code>{' '}
            は関連するレコードまで保存するため、予約1件を作成するのにINSERTを4回実行します。
          </p>
          <Hint>
            業務のアプリには <code>{'it { is_expected.to validate_presence_of(:name) }'}</code>{' '}
            のような1行のテストもあります。shoulda-matchersというgemの書き方で、名前を空にするとエラーになることを確認します。
            <code>is_expected</code> は <code>expect(subject)</code> と同じ意味です。<code>subject</code>{' '}
            はテストの対象のことで、書いていなければ、<code>RSpec.describe</code> に渡したクラスの <code>new</code>{' '}
            で作ったオブジェクトを使います。
          </Hint>
          <h3>テストの後にデータを残さない</h3>
          <p>作成したレコードが残っていると、次のテストの結果が変わることがあります。</p>
          {show('1件作成し、レコードを残す', () => setData({ make: 'create', cleanup: 'none' }))}
          <p>4行が残りました。第5章で紹介したrspec-railsには、これを防ぐ設定があります。</p>
          <CodeBlock title="spec/rails_helper.rb（一部）" lang="rb" code={extractRegion(helper, 'config')} />
          <p>
            <code>use_transactional_fixtures</code>{' '}
            は、テスト1件ごとにトランザクションを開始し、テストが終わったらロールバックする設定です。名前にはfixturesとありますが、FactoryBotで作成したレコードもロールバックされます。
          </p>
          {show('1件作成し、ロールバックする', () => setData({ make: 'create', cleanup: 'rollback' }))}
          <p>
            テストの中では4行が見えますが、テストの後は0行です。コミットしていないので、別のコネクションからは最初から見えません。そのため、2つのコネクションを使うテストでは、第42章と同じように{' '}
            <code>self.use_transactional_tests = false</code>{' '}
            と書いてこの設定を無効にし、コミットしたデータをテストの後に自分で削除します。
          </p>
          <Hint>
            <code>config.include</code> の2行は <code>create</code> や第15章で使った <code>travel_to</code>{' '}
            を、テストの中で直接呼び出せるようにする設定です。<code>before(:suite)</code>{' '}
            に書いた処理は、テスト全体の最初に1回だけ実行されます。前回の実行が途中で止まってデータが残った場合に備え、テーブルを空にしています。
          </Hint>
          <h3>時間のかかるテストを調べる</h3>
          <p>
            テストが増えると、CIの結果を待つ時間も延びます。<code>--profile</code>{' '}
            を付けて実行すると、時間のかかったテストが長い順に表示されます。名簿を1ページに50件ずつ表示する <code>Roster</code>{' '}
            クラスのテスト4件を実行した結果です。
          </p>
          <CodeBlock title="bundle exec rspec --profile 3" lang="txt" code={slow.before.profile} />
          <CodeBlock title="spec/models/roster_spec.rb（変更前）" lang="rb" code={extractRegion(slowSpec, 'spec')} />
          <p>
            51件の予約が必要なのは、2ページ目を確認する1件だけです。<code>before</code>{' '}
            に書いた準備はすべてのテストの前に実行されるので、見出しだけを確認するテストでも、会員と予約を51件ずつ作成していました。準備を必要なテストの中に移し、もう一度測ります。
          </p>
          <CodeBlock title="spec/models/roster_spec.rb（変更後）" lang="rb" code={extractRegion(quickSpec, 'spec')} />
          <Rows
            label="準備の場所ごとの実行結果"
            columns={['準備の場所', '実行したINSERT', '4件の所要時間']}
            rows={[
              ['before（変更前）', `${slow.before.inserts}回`, `${slow.before.seconds.toFixed(2)}秒`],
              ['必要なテストの中（変更後）', `${slow.after.inserts}回`, `${slow.after.seconds.toFixed(2)}秒`],
            ]}
          />
          <p>
            同じ準備を使う確認を1件のテストにまとめても、作成する回数は減ります。ただし、<code>expect</code>{' '}
            を並べると、最初に失敗した行で止まり、残りの結果が分かりません。<code>it</code> の説明の後に{' '}
            <code>:aggregate_failures</code> を付けると、最後まで確認し、失敗をまとめて表示します。
          </p>
          <p>
            <code>test-prof</code> というgemを追加し、<code>FPROF=1</code>{' '}
            を付けて実行すると、FactoryBotの定義ごとに、作成した件数とかかった時間が表示されます。変更前の結果では、会員が209件ありました。テストに会員は1人も書いていませんが、予約とイベントのデフォルト値から作成されています。件数の多い定義が見つかったら、そのレコードがテストの結果に関係するかを確認してください。
          </p>
          <CodeBlock title="FPROF=1 bundle exec rspec（変更前。一部）" lang="txt" code={slow.before.factories} />
          <Decision
            label="会議室の予約のデフォルト値"
            hint="会議室の予約を使うテストが200件あります。参加者の一覧を表示するテストだけは、参加者が10人必要です。どこで参加者を作成しますか。"
            options={[
              [
                '予約のデフォルト値に、参加者10人を追加する',
                'createを使うすべてのテストで、参加者のレコードが10件ずつ増えます。参加者がいないときの表示をテストするには、作成した10人を削除する準備も必要です。',
                false,
              ],
              [
                '参加者を追加する設定に名前を付け、必要なテストだけで指定する',
                'FactoryBotのtraitを使うと、create(:meeting, :with_members) のように書けます。ほかのテストのレコードは増えず、参加者が必要なこともテストから読み取れます。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>テストは成功したのに、通知が届かない</h2>
          <p>
            第51章では送信用のオブジェクトを引数で渡し、テストでは本物の代わりに、配列に記録するオブジェクトを使いました。テストで本物の代わりに使うオブジェクトを、テストダブルと呼びます。決めた値を返すだけのスタブや、指定したとおりに呼び出されたかを確認するモックも、テストダブルの種類です。第1章で画面の試作をモックと呼びましたが、それとは別のものです。
          </p>
          <p>
            別の担当者が <code>SmtpMailbox</code> の <code>deliver</code> を <code>post</code>{' '}
            という名前に変更しました。テストはすべて成功したのに、本番環境では通知が1通も届きません。
          </p>
          {show('メソッド名を変える', () => setDouble({ kind: 'double', change: 'renamed' }))}
          <p>
            呼び出す側は今も <code>deliver</code> を呼び出しています。本物の <code>SmtpMailbox</code>{' '}
            では例外が発生しますが、テストで使っていたのは次のテストダブルでした。
          </p>
          <CodeBlock title="spec/models/booking_notice_spec.rb" lang="rb" code={extractRegion(doubleSpec, 'spec')} />
          <p>
            <code>double(deliver: nil)</code> は <code>deliver</code> を呼び出すと <code>nil</code>{' '}
            を返すオブジェクトを作ります。本物のクラスに同じメソッドがあるかは確認しません。
            <code>have_received</code> と <code>with</code>{' '}
            は、メソッドが指定した引数で呼び出されたかを確認する書き方です。<code>ticket</code>{' '}
            は第51章のテストと同じ、伊藤さんの予約です。
          </p>
          <h3>本物のクラスにあるメソッドかを確認する</h3>
          <p>
            テストダブルを作る行を <code>instance_double</code> に変え、本物のクラスを指定します。
          </p>
          <CodeBlock title="spec/models/booking_notice_spec.rb" lang="rb" code={extractRegion(instanceSpec, 'spec')} />
          {show('同じ変更をinstance_doubleで試す', () => setDouble({ kind: 'instance_double', change: 'renamed' }))}
          <p>
            今度は <code>SmtpMailbox</code> に <code>deliver</code>{' '}
            がないというエラーでテストが失敗しました。必須の引数が増えた場合も、呼び出し方が合わないので失敗します。
          </p>
          <p>
            第51章の <code>ListMailbox</code>{' '}
            も、本物との違いは確認しません。記録した内容をテストで確認しやすい一方、本物の引数を変えたときは{' '}
            <code>ListMailbox</code> も忘れずに修正する必要があります。
          </p>
          <h3>送信した内容は本物のクラスでテストする</h3>
          <p>
            <code>SmtpMailbox</code> の中で、メールの本文を入れ忘れた場合を試します。
          </p>
          {show('本文を入れ忘れる', () => setDouble({ kind: 'instance_double', change: 'lost' }))}
          <p>
            メソッド名も引数も合っているので、テストは成功しました。ところが、サーバーに届いたメールには宛先しかありません。4通りのテストを比べると、次のようになります。
          </p>
          <Rows
            label="テストの送信先ごとに、変更を検出できたか"
            columns={['テストの送信先', 'メソッド名を変える', '引数を増やす', '本文を入れ忘れる']}
            rows={doubleRows}
          />
          <p>
            3つとも検出できたのは、ローカルのSMTPサーバーに実際に送信するテストです。サーバーの準備が必要なので、
            <code>SmtpMailbox</code> のテストだけで使います。申し込みのテストにはテストダブルを渡します。次のコードの{' '}
            <code>TestMailServer</code> は、テストの間だけ起動する教材用のSMTPサーバーです。<code>mailbox:</code>{' '}
            を省略したので、本物の <code>SmtpMailbox</code> で送信します。
          </p>
          <CodeBlock title="spec/models/smtp_mailbox_spec.rb" lang="rb" code={extractRegion(smtpSpec, 'spec')} />
          <h3>予約の受付処理はテストダブルに置き換えない</h3>
          <p>
            <code>BookingIntake</code>{' '}
            までテストダブルに置き換えると、定員の比較やSQLを間違えてもテストは成功します。テストで実行できるコードとデータベースは本物を使います。置き換えるのは、
            <code>SmtpMailbox</code> のように、アプリの外にあるサーバーと通信するクラスだけです。
          </p>
          <Decision
            label="通販の注文を確定するテスト"
            hint="通販サイトで注文を確定すると、在庫のテーブルの数を減らし、決済会社のAPIを呼び出します。在庫が足りない注文がエラーになることをテストします。何をテストダブルに置き換えますか。"
            options={[
              [
                '在庫を減らすクラスと、決済会社との通信の両方',
                '在庫のクラスが返す値も、テストで決めることになります。残り1個の商品を2個販売する不具合があっても、テストダブルは指定された値を返すので、テストは成功します。',
                false,
              ],
              [
                '決済会社との通信だけ',
                '在庫の数は実際のテーブルで確認できます。決済会社のレスポンスの形が変わってもテストダブルは変わらないので、本物のレスポンスと比べる確認は別に用意します。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>ローカルでは成功し、CIでだけ失敗する</h2>
          <p>
            夜8時30分に、CIから失敗の通知が届きました。全6件のテストのうち4件が失敗しています。担当者は翌朝、その4件をローカルで1件ずつ実行しました。
          </p>
          {show('翌朝、1件ずつ実行する', () => setRun(calm))}
          <p>
            コードは変更していないのに、4件とも成功しました。このように、同じコードで成功したり失敗したりするテストを、flaky
            test（不安定なテスト）と呼びます。
          </p>
          <p>
            CIとローカルでは、実行した範囲、時刻、同時に動いていた別のテストが違います。すべてを一度に変えると原因を区別できないので、翌朝の条件から1つずつ変えて、同じ4件を実行しました。
          </p>
          <Rows
            label="条件を1つだけ変えた結果"
            columns={['テスト', '全件を実行する', '夜に実行する', '別のテストも同時に実行する']}
            rows={causeRows}
          />
          <h3>時刻によって結果が変わる</h3>
          <p>夜に実行すると、締め切りのテストは1件だけでも失敗しました。</p>
          <CodeBlock title="spec/models/event_spec.rb" lang="rb" code={extractRegion(eventSpec, 'spec')} />
          <p>
            <code>be_open_for_changes</code> は <code>event.open_for_changes?</code> が <code>true</code>{' '}
            を返すかを確認する書き方です。締め切りを「実行した日の18時」にしたので、18時を過ぎてから実行すると、締め切り後のイベントになります。第15章と同じように <code>travel_to</code>{' '}
            を使い、判定に使う時刻をテストの中で固定しました。
          </p>
          <CodeBlock title="spec/models/event_spec.rb の変更" lang="txt" code={changed('spec/models/event_spec.rb')} />
          <p>締め切りの1秒前と、締め切りちょうどの時刻の両方をテストします。</p>
          <h3>実行する順番によって結果が変わる</h3>
          <p>
            <code>config.order = :random</code>{' '}
            を設定したので、RSpecは実行のたびにテストの順番を変えます。順番はシード（seed）と呼ばれる番号から決まり、シードが同じなら順番も同じです。CIのログには{' '}
            <code>Randomized with seed {runData.seed}</code> と出力されていました。
          </p>
          {show('同じシードで、朝に全件を実行する', () => setRun({ ...calm, scope: 'all' }))}
          <p>
            名簿の登録と、通知のテストが失敗しました。シードだけを変えて8回実行すると、失敗するテストも変わります。
          </p>
          <Rows label="シードごとに失敗したテスト" columns={['シード', '失敗したテスト']} rows={seedRows} />
          <p>
            シードが2と8のときは全件が成功しました。失敗したCIを再実行して成功しても、順番が変わっただけのことがあります。原因はコードに残っています。
          </p>
          <p>
            <code>--bisect</code>{' '}
            を付けると、RSpecは成功したテストを減らしながら実行を繰り返し、失敗の再現に必要なテストを探します。
          </p>
          <CodeBlock title={`bundle exec rspec --seed ${runData.seed} --bisect の出力（所要時間を除き、最後のコマンドを折り返した）`} lang="txt" code={bisect} />
          <p>
            朝の全件実行では2件が失敗し、4件が成功していました。成功した4件のうち、失敗の再現に必要なのは{' '}
            <code>seats_left_spec.rb[1:1]</code> だけです。<code>[1:1]</code> は、ファイルの1番目の{' '}
            <code>describe</code> にある1番目のテストを表します。
          </p>
          <CodeBlock title="spec/models/seats_left_spec.rb（準備と1件目）" lang="rb" code={extractRegion(seatsSpec, 'spec').split('\n\n').slice(0, 2).join('\n\n') + '\nend'} />
          <p>
            <code>before(:context)</code> に書いた準備は、この <code>describe</code>{' '}
            の最初に1回だけ実行されます。テスト1件ごとのトランザクションより前なので、作成した予約3件はロールバックされません。その後で、名簿のテストが実行されました。
          </p>
          <CodeBlock title="spec/models/roster_registration_spec.rb" lang="rb" code={extractRegion(rosterSpec, 'spec')} />
          <p>
            <code>Reservation.count</code>{' '}
            はテーブル全体を数えるため、残っていた3件を加えて5件になりました。準備をテスト1件ごとに実行し、そのテストで作成したイベントの予約だけを数えるように修正しました。
          </p>
          <CodeBlock
            title="2つのテストの変更"
            lang="txt"
            code={['spec/models/seats_left_spec.rb', 'spec/models/roster_registration_spec.rb'].map((f) => `${f}\n${changed(f)}`).join('\n\n')}
          />
          <p>
            通知のテストでは宛先を <code>guest2@example.test</code>{' '}
            と直接書いていました。1件だけで実行すると、イベントの主催者が1番、申し込んだ会員が2番になるので成功します。ただし、
            <code>sequence</code>{' '}
            の番号はロールバックしても元に戻りません。ほかのテストが先に会員を作成すると、番号が進みます。そこで、申し込んだ会員のメールアドレスと比べるように修正しました。
          </p>
          <CodeBlock
            title="spec/models/booking_notice_spec.rb の変更"
            lang="txt"
            code={changed('spec/models/booking_notice_spec.rb')}
          />
          <h3>同時に実行した別のテストの影響を受ける</h3>
          <p>残る1件は、最後の1席に2人が同時に申し込むテストです。</p>
          <CodeBlock title="spec/models/booking_intake_spec.rb（一部）" lang="rb" code={extractRegion(intakeSpec, 'spec')} />
          <p>
            スレッドを2つ作り、それぞれ別のコネクションから申し込みます。<code>book</code>{' '}
            はこのファイルで定義したメソッドです。予約の受付処理を呼び出し、予約できれば <code>:booked</code>、満席なら{' '}
            <code>:full</code> を返します。<code>value</code>{' '}
            はスレッドの処理が終わるのを待ち、その結果を返すメソッドです。<code>contain_exactly</code>{' '}
            は、片方が予約でき、もう片方が満席になったことを確認します。どちらが先かは問いません。
          </p>
          {show('朝に1件ずつ、別のテストと同時に実行する', () => setRun({ ...calm, other: true }))}
          <p>
            別のコネクションからもデータが見えるように、このテストは準備したデータをコミットしています。申し込む直前に、同じデータベースを使う別のCIの実行が始まり、最初の処理でテーブルを空にしました。イベントの行がなくなったため、
            <code>ActiveRecord::RecordNotFound</code>{' '}
            が発生しています。実行ごとに違う番号を環境変数 <code>TEST_ENV_NUMBER</code>{' '}
            で渡し、使うデータベースを分ければ、互いのデータに影響しません。番号ごとのデータベースは、テストを実行する前に作成しておきます。
          </p>
          <p>
            CIの待ち時間を短くするために、テストのファイルをいくつかのプロセスに分けて同時に実行するときも同じです。
            <code>parallel_tests</code> というgemは、プロセスごとに違う番号を同じ環境変数で渡します。
          </p>
          <CodeBlock title="config/database.yml の変更（要点）" lang="txt" code={changed('config/database.yml').split('\n').slice(1).join('\n')} />
          <h3>失敗したときと同じ条件で確認する</h3>
          <p>
            4件を修正した後、最初に失敗したときと同じ時刻とシードを使い、別のテストも同時に動かしながら、全件をもう一度実行しました。
          </p>
          <CodeBlock title={`bundle exec rspec --seed ${runData.seed} の出力（所要時間を除く）`} lang="txt" code={runData.fixed.output} />
          <p>
            全件が成功しました。すぐに修正できない場合は、シード、時刻、同時に動いていたテスト、エラーメッセージを記録し、修正する担当者と期限を決めます。
          </p>
          <Decision
            label="週に一度だけ失敗する棚卸しのテスト"
            hint="倉庫のアプリで、棚卸しのテストが週に一度ほど失敗します。再実行すると成功するので、チームは困っていません。どのように対応しますか。"
            options={[
              [
                '失敗したときのシードと時刻を記録し、同じ条件で再現する',
                '原因を調べる時間はかかります。その代わり、テストの準備の誤りか、棚卸しの処理の不具合かを区別できます。処理の不具合なら、倉庫の担当者が困る前に修正できます。',
                true,
              ],
              [
                '失敗したら、自動で3回まで再実行する',
                'CIはほとんど成功するようになります。棚卸しの処理に本物の競合があっても、3回のうち1回成功すれば誰も気づきません。',
                false,
              ],
            ]}
          />
        </>
        <>
          <h2>すべて成功しても、テストの漏れは残る</h2>
          <p>
            CIは成功するようになりました。成功から分かるのは、書いてあるテストが通ったことだけです。足りないテストを探すため、正しく動いているコードにわざと不具合を入れます。
          </p>
          {show('定員の比較を間違える', () => setBug({ bug: 'capacity', added: false }))}
          <p>
            比較演算子を1つ変えると、2件のテストが失敗しました。予約の受付処理のテストは名前が「満席なら予約を受け付けない」なので、どの仕様を満たさなくなったのかをすぐに読み取れます。
          </p>
          {show('担当者の確認を外す', () => setBug({ bug: 'organizer', added: false }))}
          <p>
            今度は画面とAPIのテストだけが失敗しました。<code>BookingIntake</code>{' '}
            に渡すのは、イベント、申し込む会員、名前、申し込み経路です。操作した人がそのイベントの担当者かどうかは確認していません。そのため、予約の受付処理のテストを増やしても、この不具合は見つかりません。
          </p>
          <h3>どのレイヤーでテストするかを決める</h3>
          <p>
            受付処理や通知のクラスを直接呼び出すテストと、画面やAPIにリクエストを送るテストでは、実行する範囲が違います。この範囲の違いを、テストのレイヤーと呼びます。第18章のモデルスペック、リクエストスペック、システムスペックを使い分け、不具合が起きる場所に近いレイヤーでテストします。この予約アプリでは、次のように分けます。
          </p>
          <Rows
            label="レイヤーごとにテストすること"
            columns={['テストの対象', '確認すること', 'テストの数']}
            rows={[
              ['予約の受付処理（モデルスペック）', '定員、締め切り、二重予約', '境界値ごとに1件'],
              ['画面とAPI（リクエストスペック）', '誰が操作できるか、レスポンスの内容', '申し込み経路ごとに成功を1件、エラーは代表的なものだけ'],
              ['通知（モデルスペック）', '誰に何を送るか', '申し込み経路ごとに1件'],
              ['SmtpMailbox（モデルスペック）', 'ローカルのSMTPサーバーに届いた内容', '1件'],
              ['ブラウザの操作（システムスペック）', '申し込みから完了画面の表示まで', '主な流れだけ'],
            ]}
          />
          <p>
            実習では、このうち受付処理、画面とAPI、通知のテストの一部を実行しています。
          </p>
          <p>
            第47章で、予約の受付処理を1つのクラスにまとめました。4つの申し込み経路すべてで満席をテストしなくても、どの経路も受付処理を呼び出すことを確認すれば十分です。
          </p>
          <h3>仕様とテストを対応させる</h3>
          <p>
            それぞれの仕様に、コードがその仕様を満たさなくなったときに失敗するテストが、少なくとも1件あるかを調べます。実習で選べる6種類の不具合を1つずつ入れると、次の結果になりました。
          </p>
          <Rows label="仕様と、不具合を検出したテスト" columns={['仕様', 'テストの対象', '失敗したテスト']} rows={specRows} />
          <p>「予約を登録した人を履歴に残す」という仕様には、対応するテストがありません。</p>
          {show('履歴に残す人を間違える', () => setBug({ bug: 'actor', added: false }))}
          <p>
            主催者が登録した予約なのに、履歴には参加者の会員IDが残ります。それでも、すべてのテストが成功しました。このままでは「身に覚えのない予約がある」と問い合わせを受けたときに、誰が登録したのかを間違えて回答することになります。
          </p>
          <CodeBlock title="spec/models/booking_intake_spec.rb に追加するテスト" lang="rb" code={extractRegion(layerSpec, 'actor')} />
          {show('履歴のテストを追加して、もう一度調べる', () => setBug({ bug: 'actor', added: true }))}
          <p>
            今度は不具合を検出できました。このテストの <code>book</code>{' '}
            は、森さんの予約を受付処理で登録し、その予約を返すメソッドです。前の節の <code>book</code> とは戻り値が違います。
          </p>
          <p>
            新しいテストを書いたら、テストの対象の行をわざと間違えた内容に変え、テストが失敗することを見てから元に戻します。
          </p>
          <h3>ミューテーションテスト</h3>
          <p>
            コードを少しだけ変更し、テストが失敗するかを調べる手法をミューテーションテストと呼びます。<code>mutant</code>{' '}
            というgemは比較演算子や条件を1か所ずつ自動で変更してテストを実行し、失敗したテストがなかった変更を表示します。変更の数だけテストを実行するので、時間がかかります。定員や料金を計算するクラスだけを指定するか、<code>--since main</code>{' '}
            を付けて、ブランチで変更したメソッドだけを調べます。オープンソース以外のプロジェクトで使うには、有料の契約が必要です。
          </p>
          <Hint>
            テスト中に実行された行の割合をカバレッジと呼び、SimpleCovなどのgemで調べられます。履歴を保存する行は、テストが足りなかったときも実行されていました。カバレッジを見ても、実行結果を確認していない行は見つかりません。
          </Hint>
          <h3>レビューで質問すること</h3>
          <p>
            差分をレビューするときは、変更した行ごとに「この行が間違っていたら、どのテストが失敗しますか」と質問します。答えられない行があれば、テストを追加するか、手動で確認した手順をプルリクエストに書いてもらいます。
          </p>
          <Decision
            label="延滞した人への貸し出し"
            hint="図書館で、返却期限を過ぎた本を持っている人には貸し出さないルールを追加しました。返却期限の当日はまだ貸し出せます。どのようなテストを追加しますか。"
            options={[
              [
                '貸し出し画面のテストに、1週間延滞した人の例を1件追加する',
                '延滞した人に貸し出さないことは確認できます。期限の当日の人にも貸し出さない不具合があっても、この1件では見つかりません。',
                false,
              ],
              [
                '貸し出し処理のテストに、期限の当日と翌日の例を追加する',
                'ルールの境界値を、少ない準備でテストできます。画面のテストには、貸し出せない理由が表示されることを1件だけ追加します。',
                true,
              ],
            ]}
          />
        </>
        <SystemSpec show={show} select={setTiming} />
        <Readability show={show} select={setLook} />
      </Reading>
    </>
  )
}
