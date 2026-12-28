import { useState } from 'react'
import type { ChapterProps } from '../../desk'
import { Hint, Reading } from '../../components/Lesson'
import { CodeBlock, extractRegion, Shell } from '../../components/code'
import { Panel, usePanel } from '../../components/Lab'
import { Decision, Rows } from '../../components/Workshop'
import { grepRows, scopeRows, tenantsData, type Guard, type Lookup, type Plan, type Route, type Staff } from '../../labs/lead/tenants'
import type { Run, View } from '../../labs/lead/migration'
import type { OldPage, Way } from '../../labs/lead/oldUrls'
import { GuardLab, MoveLab, RosterLab, RouteLab } from './TenantsLab'
import { Cutover, Migration } from './Migration'
import { MigrationLab } from './MigrationLab'
import { OldUrls } from './OldUrls'
import { OldUrlsLab } from './OldUrlsLab'
import { SearchResults } from './SearchResults'
import { SearchResultsLab, type CardView } from './SearchResultsLab'
import rosters from '../../../examples/tenants/rosters.rb?raw'
import organization from '../../../examples/tenants/app/models/organization.rb?raw'
import current from '../../../examples/tenants/current.rb?raw'
import migration from '../../../examples/tenants/db/add_organization_to_reservations.rb?raw'
import backfill from '../../../examples/tenants/lib/organization_backfill.rb?raw'
import spec from '../../../examples/tenants/spec/tenants_spec.rb?raw'
import queries from '../../../examples/tenants/spec/tenant_queries_spec.rb?raw'

const roster = (region: string) => <CodeBlock title="app/controllers/rosters_controller.rb" lang="rb" code={extractRegion(rosters, region)} />

export function Tenants({ tab }: ChapterProps) {
  const { panel, show } = usePanel()
  const [[who, how], setRoster] = useState<[Staff, Lookup]>(['desk', 'organizer'])
  const [[route, fixed], setRoute] = useState<[Route, boolean]>(['digest', false])
  const [guard, setGuard] = useState<Guard>('where')
  const [plan, setPlan] = useState<Plan>('first')
  const [[run, view], setRun] = useState<[Run, View]>(['first', 'numbers'])
  const [[last, seen], setLast] = useState<[Run, View]>(['second', 'reasons'])
  const [[way, page], setOld] = useState<[Way, OldPage]>(['notice', 'coming'])
  const [card, setCard] = useState<CardView>({ head: 'untitled', place: 'search' })
  return (
    <>
      <Panel ref={panel}>
        {tab === 0 ? (
          <RosterLab who={who} how={how} select={(a, b) => setRoster([a, b])} />
        ) : tab === 1 ? (
          <RouteLab route={route} fixed={fixed} select={(a, b) => setRoute([a, b])} />
        ) : tab === 2 ? (
          <GuardLab value={guard} select={setGuard} />
        ) : tab === 3 ? (
          <MoveLab value={plan} select={setPlan} />
        ) : tab === 4 ? (
          <MigrationLab run={run} view={view} select={(a, b) => setRun([a, b])} />
        ) : tab === 5 ? (
          <MigrationLab cutover run={last} view={seen} select={(a, b) => setLast([a, b])} />
        ) : tab === 6 ? (
          <OldUrlsLab way={way} page={page} select={(a, b) => setOld([a, b])} />
        ) : (
          <SearchResultsLab view={card} select={setCard} />
        )}
      </Panel>
      <Reading id="92" tab={tab}>
        <>
          <h2>受付担当が名簿を開けなかった</h2>
          <p>
            夜の天体観測会は星空クラブという団体が開きます。当日の受付を任された担当者が自分のアカウントで名簿を開くと、404になりました。名簿を開けるのは、イベントを作成した主催者1人だけだからです。
          </p>
          <p>
            主催者は自分のパスワードを受付担当に教え、代わりにログインしてもらっていました。これでは予約の変更履歴に残る会員IDがいつも主催者のものになり、誰が変更したかを後から調べられません。受付担当が自分のアカウントで名簿を開けるようにします。
          </p>
          {show('今のコードで、受付担当が名簿を開く', () => setRoster(['desk', 'organizer']))}
          <p>
            今のコードは <code>events.organizer_id</code>{' '}
            がログイン中の会員IDと一致するイベントだけを検索します。受付担当の会員IDは6なので、イベントID 7は見つかりません。
          </p>
          {roster('organizer')}
          <h3>担当者かどうかだけを判定する場合</h3>
          <p>
            名簿を開ける人を増やすだけなら、「主催者側の担当者なら許可する」という条件に変える方法もあります。担当者を <code>memberships</code>{' '}
            テーブルに登録し、ログイン中の会員の行があるかを調べます。
          </p>
          {roster('role')}
          <p>
            ログイン中の会員の行がなければ、<code>head 404</code> で本文のない404のレスポンスを返し、そこで処理を終えます。
          </p>
          {show('写真クラブの担当者が名簿を開く', () => setRoster(['photo', 'role']))}
          <p>
            写真教室を主催する写真クラブの担当者にも、星空クラブの名簿を表示しました。このコードはログイン中の会員が担当者かどうかだけを調べ、イベントがどの団体のものかを調べていません。実習の図では別の団体から読み取った行を赤で示しています。
          </p>
          <h3>団体と所属をテーブルに保存する</h3>
          <p>
            どの団体のイベントかを判定できるように、団体を <code>organizations</code>、誰がどの団体に所属しているかを <code>memberships</code>{' '}
            に保存し、<code>events</code> には <code>organization_id</code>{' '}
            を追加します。1人が2つの団体に所属することもあるので、<code>accounts</code>{' '}
            に団体のIDを持たせる形にはしません。星空クラブでは主催者、写真クラブでは受付担当のように、団体によって役割が違う人もいます。役割を保存するときも、<code>memberships</code>{' '}
            に <code>role</code> のようなカラムを追加し、開いたイベントの団体に所属する行の値で判定します。
          </p>
          <CodeBlock
            title="app/models/organization.rb、app/models/membership.rb"
            lang="rb"
            code={extractRegion(organization, 'organization').replaceAll('ActiveRecord::Base', 'ApplicationRecord')}
          />
          <p>
            第43章の解説員と同じように、<code>through:</code> で中間テーブルを経由して関連付けました。<code>Account</code> にも{' '}
            <code>has_many :organizations, through: :memberships</code> を書き、会員が所属する団体を検索できるようにします。
          </p>
          <p>
            名簿を開くときは、ログイン中の会員が所属する団体、その団体のイベント、そのイベントの予約の順に検索します。URLも、
            <code>/organizations/1/events/7/roster</code> のように団体のIDを含む形に変えます。
          </p>
          {roster('organization')}
          {show('所属する団体から検索する', () => setRoster(['photo', 'organization']))}
          <p>
            写真クラブのイベントの中から検索するので、イベントID 7を指定しても404になりました。URLの団体のIDを星空クラブの1に書き換えた場合も、所属していないので最初の検索で404になります。「操作する人」を受付担当に切り替えると、名簿を200で開けます。
          </p>
          <p>
            受付担当が代理入力をしたら、変更履歴にも受付担当の会員IDを保存します。第47章の <code>BookingIntake</code>{' '}
            は代理入力とCSVの履歴に <code>event.organizer</code> を保存しているので、操作した会員を引数で渡す形に変えます。
          </p>
          <p>
            このように、1つのアプリとデータベースを複数の団体で使い、団体ごとにデータを分ける構成をマルチテナントと呼びます。この章では団体1つが1つのテナントです。
          </p>
          <Decision
            label="運営チームの権限"
            hint="複数の病院が使う受付アプリです。問い合わせに対応する運営チームは、どの病院の受付票も開く必要があります。どのように実装しますか。"
            options={[
              [
                '受付係の画面に「運営チームなら全件から検索する」という条件を追加する',
                'すべての画面に、病院で絞り込まない分岐が入ります。どこか1か所で判定を間違えると、受付係にも別の病院の受付票が表示されます。',
                false,
              ],
              [
                '運営チーム専用の画面を作り、開いた人と理由を記録する',
                '受付係の画面は必ず病院で絞り込む形のままにできます。運営チームが誰の受付票を開いたかも、後から調べられます。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>名簿を直した後も、別の団体の予約が届いた</h2>
          <p>
            名簿の画面は団体からたどって検索するように変更しました。ところが翌週の月曜日に、写真クラブの担当者から「週に1回届くメールに、知らないイベントの申し込みが並んでいる」と連絡がありました。
          </p>
          <p>
            予約を読み取るのは名簿の画面だけではありません。主催者が使う機能を調べると、週に1回のメール、CSVの出力、予約数の一覧、人気のイベントの4つでも予約を読み取っていました。
          </p>
          {show('修正前のメールを見る', () => setRoute(['digest', false]))}
          <p>
            メールを送る <code>WeeklyDigestJob</code>{' '}
            は、担当者ごとにキューに入れています。ジョブにはログインの情報がないので、団体のIDを引数で渡していました。ところが、そのIDを検索条件に使っていなかったため、すべての団体の予約を取得しています。
          </p>
          {show('修正後のメールを見る', () => setRoute(['digest', true]))}
          <p>
            会員が所属する団体を検索し、その団体の予約だけを取得するように直しました。<code>or return</code> は、左側の検索の結果が <code>nil</code>{' '}
            のときに、そこでメソッドを終える書き方です。所属が見つからなければ、メールを送らずに終了します。キューに入れてから実行するまでの間に、担当者がクラブを退会することもあるからです。
          </p>
          <h3>リクエストで受け取ったIDを信用しない</h3>
          <p>CSVの出力画面ではチェックボックスで選んだイベントのIDを送信します。</p>
          {show('CSVに別の団体のイベントIDを指定する', () => setRoute(['export', false]))}
          <p>
            画面に並ぶのは自分の団体のイベントだけですが、リクエストは書き換えられます。<code>event_ids</code>{' '}
            に8と7を指定すると、星空クラブの2人の名前もCSVに出力されました。修正後のコードは団体の予約の中からイベントIDで絞り込みます。
          </p>
          <h3>SQLが正しくても、キャッシュから別の団体の値が返る</h3>
          <p>予約数の一覧ではイベントごとの予約数を5分間キャッシュしています。</p>
          {show('先に星空クラブが開いた後の一覧を見る', () => setRoute(['summary', false]))}
          <p>
            キャッシュに保存するときのSQLには、団体の条件が付いています。それでも星空クラブの予約数が表示されたのは、キャッシュのキーが <code>reservation_counts</code>{' '}
            だけだからです。星空クラブの担当者が先に開いたときの値を、写真クラブの担当者にも返しました。第82章で会員をキーに含めたのと同じように、団体をキーに含めます。
          </p>
          <h3>参加者の名前がない集計も対象にする</h3>
          <p>「人気のイベント」は予約が多い順に3件を表示する画面です。</p>
          {show('修正前の人気のイベントを見る', () => setRoute(['ranking', false]))}
          <p>
            参加者の名前は表示していませんが、別の団体が開いたイベントの名前と予約数が分かります。募集の状況は団体の内部の情報なので、集計にも団体の条件を付けます。
          </p>
          <h3>調べる行をgrepで探す</h3>
          <p>
            主催者の画面とジョブから、モデル名で始まる検索と、キャッシュを使う行を探しました。修正漏れがないかを、この一覧で確認します。
          </p>
          <Shell title="主催者の画面とジョブを検索する" code="grep -rnE '\b(Event|Reservation)\.|Rails\.cache' app/controllers/host app/jobs" />
          <p>
            <code>-r</code> はディレクトリの中のファイルもすべて調べる指定、<code>-n</code> は行番号を表示する指定です。<code>-E</code>{' '}
            を付けると、<code>|</code> で区切った条件のどれかに一致する行を探せます。<code>\b</code> は単語の区切りを表します。
          </p>
          <Rows label="見つかった行" columns={['ファイルと行番号', 'コード']} rows={grepRows} />
          <p>
            4つとも修正した後に同じコマンドを実行すると、残るのはキャッシュの1行だけです。キーに団体を含めたかどうかは、前の行も読んで確認します。第49章のAPIのコードも同じように検索します。このコマンドでは、SQLを直接書いた行や、<code>@account.hosted_events</code>{' '}
            のようにほかのモデルから始まる検索は見つかりません。そのようなコードは、テーブル名やモデル名を変えて別に調べます。<code>hosted_events</code>{' '}
            のまま残した画面は、受付担当が開けず、団体を退会した人は開けてしまいます。
          </p>
          <h3>2つの団体のデータでテストする</h3>
          <p>
            テストデータに団体が1つしかないと、条件を忘れても結果は変わりません。2つの団体のデータを用意し、写真クラブの担当者としてすべての経路を実行します。
          </p>
          <CodeBlock
            title="spec/requests/tenants_spec.rb（一部）"
            lang="rb"
            code={[extractRegion(spec, 'only_own'), extractRegion(spec, 'export'), extractRegion(spec, 'summary')].join('\n\n')}
          />
          <p>
            <code>photo</code> は写真クラブの担当者、<code>Screen.new(4)</code> は天体観測会の主催者としてログインし、リクエストを送ります。
            <code>Screen</code> はテスト用に作ったクラスです。
          </p>
          <p>
            修正前は6件のうち5件が失敗し、修正後は6件とも成功しました。自分の団体のデータが表示されることも一緒に確認しています。何も表示しない不具合があっても、別の団体の名前は出てこないからです。
          </p>
          <Decision
            label="全店舗の平均"
            hint="複数の店舗が使う売上管理アプリに「自分の店舗の売上」と「全店舗の平均」を並べて表示する案が出ました。今使っている店舗は2つです。そのまま表示しますか。"
            options={[
              [
                '店舗が増えるまで平均を表示しない',
                '店舗数が何件以上なら表示するかを、店舗と相談して決めます。集計した値から元の売上を計算できないかも、件数ごとに確認します。',
                true,
              ],
              [
                '店舗名を表示しないので、平均をそのまま表示する',
                '自分の売上と平均が分かれば、もう1つの店舗の売上を計算できます。店舗名がなくても、どの店舗のことかは分かります。',
                false,
              ],
            ]}
          />
        </>
        <>
          <h2>団体の条件を書き忘れたときに気づく</h2>
          <p>
            4つの経路を直しても、来月追加する画面で同じ間違いが起こるかもしれません。書き忘れを防ぐ方法を4つ用意し、写真クラブの担当者として同じ間違いを試しました。
          </p>
          {show('毎回whereを書く場合を見る', () => setGuard('where'))}
          <p>
            <code>where</code> を書けば、別の団体のイベントは見つかりません。書き忘れると「夜の天体観測会」が返ってきます。例外は発生しないので、別の団体のデータを表示していることに気づけません。一方、ジョブに団体のIDを渡し忘れると、引数が足りないので例外が発生し、すぐに気づけます。
          </p>
          {show('関連付けからたどる場合を見る', () => setGuard('association'))}
          <p>
            書き忘れたときの結果は同じですが、書き忘れた行を探しやすくなります。正しいコードは <code>organization.events</code> のように団体から始まるので、
            <code>Event.</code> で始まる行があれば、団体からたどっていないと分かります。この検索をRSpecに入れ、CIで毎回実行します。
          </p>
          <CodeBlock title="spec/tenant_queries_spec.rb" lang="rb" code={extractRegion(queries, 'lint')} />
          <p>
            主催者の画面とジョブのファイルを1行ずつ読み、<code>Event.</code> か <code>Reservation.</code> を含む行の場所を{' '}
            <code>found</code> に集めます。前の節の修正前のコードでは4行が見つかって失敗し、修正後のコードでは成功しました。第55章の{' '}
            <code>NewsJob</code> のようにIDを受け取って1件を検索するジョブも見つかるので、別の団体のデータを読み込まないことを確認してから、対象のファイルから除きます。
          </p>
          <h3>default_scopeで条件を自動的に付ける</h3>
          <p>
            第43章の <code>default_scope</code> を使うと、モデルのすべての検索に同じ条件を付けられます。リクエストごとに値を保持する <code>Current</code>{' '}
            に、絞り込む団体を設定しておきます。
          </p>
          <CodeBlock
            title="app/models/current.rb、app/models/event.rb（一部）"
            lang="rb"
            code={extractRegion(current, 'current') + '\n\nclass Event < ApplicationRecord\n  ' + tenantsData.scopes[0].code + '\nend'}
          />
          {show('default_scopeの場合を見る', () => setGuard('default_scope'))}
          <p>
            <code>Event.find(7)</code> と書いても、別の団体のイベントは見つかりません。一方、団体を設定していないジョブでは条件が付かず、すべての団体の3件を数えました。<code>Current</code>{' '}
            の値を使えるのは、設定したリクエストを処理している間だけです。ジョブは後から別のプロセスで実行するので、画面で設定した団体は引き継がれません。
          </p>
          <p>団体が未設定のときの動作は条件の書き方によって変わります。</p>
          <Rows label="Current.organizationが未設定のときの動作" columns={['default_scopeに書く条件', 'Event.countの結果']} rows={scopeRows} />
          <p>
            0件が返る書き方なら別の団体のデータは表示しませんが、メールの内容が空になっても原因に気づきにくくなります。<code>default_scope</code>{' '}
            を使うなら、未設定のときに例外を発生させます。また、<code>Event.unscoped.find(7)</code>{' '}
            と書くと、条件が外れて「夜の天体観測会」が返ってきました。
          </p>
          <p>
            このアプリには、参加者が団体を選ばずにイベントを探す募集ページもあります。そこで毎回 <code>unscoped</code>{' '}
            を書くと、主催者の画面で間違って使われていても見分けられません。今回は <code>default_scope</code> を使わず、関連付けからたどる方法とRSpecの検査を組み合わせます。
          </p>
          <h3>外部キーに団体のIDを含める</h3>
          <p>
            ここまでの方法では、別の団体のイベントに予約を登録する間違いを防げません。この間違いはデータベースの外部キーで防ぎます。<code>reservations</code> にも <code>organization_id</code>{' '}
            を追加し、団体のIDとイベントIDの組み合わせで <code>events</code> を参照します。
          </p>
          <CodeBlock title="db/migrate/…_add_organization_to_reservations.rb" lang="rb" code={extractRegion(migration, 'migration')} />
          {show('外部キーの場合を見る', () => setGuard('foreign_key'))}
          <p>
            写真クラブの予約に星空クラブのイベントIDを指定すると、MySQLがエラーを返しました。実習で使った{' '}
            <code>Reservation.insert</code>{' '}
            は、バリデーションを実行せずに1行を追加するメソッドですが、外部キーがあれば、間違った行は保存されません。外部キーを追加しても検索の結果は変わらないので、ほかの方法と組み合わせて使います。
          </p>
          <p>
            外部キーのカラムに1つでも <code>NULL</code> があると、MySQLはその行を調べません。この方法を使うときは、第70章のように変更を1つずつ別のマイグレーションに分けます。既存の予約の <code>organization_id</code>{' '}
            にも値を入れ、最後に <code>NOT NULL</code> に変更します。
          </p>
          <Hint>
            <code>events</code> のユニークインデックスを追加しないと、MySQL 8.4は外部キーの追加をエラーにします。実際に試すと、
            <code>Missing unique key for constraint</code> と表示されました。
          </Hint>
          <p>
            予約にも団体のIDを保存すると、イベントを別の団体へ移すときに予約の行もすべて更新することになります。今は予約を必ずイベントからたどっているので、<code>reservations</code>{' '}
            には追加しません。予約を直接団体で検索する画面が増えたら、もう一度検討します。
          </p>
          <Decision
            label="200か所の検索"
            hint="倉庫の在庫アプリを、来月から2つ目の会社も使います。Stock. で始まる検索が200か所あり、すべて会社からたどる形に直すには2か月かかります。どちらの方法で進めますか。"
            depends="2つ目の会社の利用開始を遅らせられるかで決めます。遅らせられないなら、すべてのジョブ、生のSQL、unscopedを来月までに調べ終えられるかを見積もります。"
            options={[
              [
                '会社が未設定なら例外にするdefault_scopeを先に追加し、200か所は順番に直す',
                '直していない検索にも条件が付きます。設定を忘れたジョブは例外で止まるので、公開前にすべてのジョブを実行します。生のSQLとunscopedは別に調べます。',
                true,
              ],
              [
                '200か所を直し終わるまで、2つ目の会社の利用開始を延ばす',
                '直していない検索が残ったまま、2社のデータが入ることはありません。利用開始が1か月以上遅れることを、2つ目の会社に伝えます。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>どの団体のイベントか、決まらない行が残った</h2>
          <p>
            ここまでは、イベントに団体のIDが入っている状態で説明しました。本番の既存のイベントに保存していたのは、作成した会員のID（
            <code>organizer_id</code>）だけです。名簿の検索を切り替える前に、会員の所属を調べて <code>organization_id</code>{' '}
            に値を入れるバックフィルを行いました。この節では、そのときの手順を説明します。
          </p>
          {show('先に登録された所属を使って割り当てる', () => setPlan('first'))}
          <p>
            「星空の撮り方講座」を作成したのは、2つの団体に所属する担当者でした。先に登録された所属だけを見て星空クラブに割り当てると、本来の主催者である写真クラブの担当者は名簿を開けず、関係のない星空クラブの受付担当が開けるようになります。UPDATEは成功しているので、エラーからは気づけません。
          </p>
          <h3>1つに決まるイベントだけを更新する</h3>
          <p>作成した会員の所属を調べ、団体が1つに決まるイベントだけを更新する処理に変えました。</p>
          <CodeBlock title="lib/organization_backfill.rb（一部）" lang="rb" code={extractRegion(backfill, 'run')} />
          <p>
            <code>ids.one?</code> は、所属が1つだけのときに <code>true</code>{' '}
            になります。検索した後に別の処理が値を入れても上書きしないように、更新の条件にも <code>organization_id: nil</code>{' '}
            を書きます。最後に、団体が決まらなかったイベントのIDと名前を返します。
          </p>
          {show('所属が1つの主催者のイベントだけを更新する', () => setPlan('single'))}
          <p>
            決まらなかった3件は <code>NULL</code> のまま残っています。一覧にして、2つの団体と開発チームに確認しました。
          </p>
          <Rows
            label="残ったイベントを確認した結果"
            columns={['イベント', '決まらない理由', '確認した結果']}
            rows={[
              ['表示テスト', '開発チームが作成し、団体に所属していない', '予約がないことを確認して削除する'],
              ['春の観望会', '主催者が退会している', '星空クラブに割り当てる'],
              ['星空の撮り方講座', '主催者が2つの団体に所属している', '写真クラブに割り当てる'],
            ]}
          />
          {show('確認した結果を反映する', () => setPlan('asked'))}
          <p>
            <code>NULL</code> の行がなくなり、カラムを <code>NOT NULL</code> に変更できました。
          </p>
          <h3>名簿を開ける人の変化を確認する</h3>
          <p>
            すべてのイベントに団体を割り当てても、権限が正しいとは限りません。会員IDによる判定から団体による判定へ切り替える前に、イベントごとに名簿を開ける人を書き出し、切り替えた後の一覧と比べます。実習では「名簿を開ける人」を切り替えて確認できます。
          </p>
          <p>
            天体観測会の名簿を受付担当が開けるようになるのは、今回の目的どおりです。春の観望会の名簿は、退会した主催者が切り替え前まで開ける状態になっていました。開ける人が増えるイベントと減るイベントを2つの団体に伝え、問題がないことを確認してから切り替えます。
          </p>
          <h3>変更を分けてデプロイする</h3>
          <p>第70章と同じように、前のバージョンが動いていても問題が起きない順番に分けます。</p>
          <Rows
            label="移行の段階"
            columns={['段階', '内容', '次へ進む条件']}
            rows={[
              ['1', 'テーブルと、NULLを許可したorganization_idを追加する', '名簿と申し込みがこれまでどおり動く'],
              ['2', '新しいイベントに団体も保存する。権限は会員IDで判定する', 'どのサーバーも新しいバージョンになった'],
              ['3', '既存のイベントに団体を割り当てる', 'NULLが0件で、一覧を2つの団体が確認した'],
              ['4', '権限を団体で判定する', '名簿を開ける人が、確認した一覧と一致する'],
              ['5', 'organization_idをNOT NULLに変更する', '―'],
            ]}
          />
          <p>
            段階4で問題が見つかれば、会員IDで判定する前のバージョンにロールバックできます。<code>organizer_id</code>{' '}
            は作成した会員の記録として、切り替えた後も残しておきます。
          </p>
        </>
        <Migration show={show} select={(a, b) => setRun([a, b])} />
        <Cutover show={show} select={(a, b) => setLast([a, b])} />
        <OldUrls show={show} select={(a, b) => setOld([a, b])} />
        <SearchResults show={show} select={setCard} />
      </Reading>
    </>
  )
}
