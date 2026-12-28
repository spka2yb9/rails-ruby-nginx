import { useState } from 'react'
import type { ChapterProps } from '../../desk'
import { Hint, Reading } from '../../components/Lesson'
import { CodeBlock, extractRegion } from '../../components/code'
import { Decision, Rows } from '../../components/Workshop'
import { Panel, usePanel } from '../../components/Lab'
import { apps, kindData, mistakes, pickChange, touched } from '../../labs/models/kinds'
import {
  ChangeLab,
  GuardLab,
  MessageLab,
  SplitLab,
  StorageLab,
  type ChangeView,
  type GuardView,
  type MessageView,
  type SplitView,
  type StorageView,
} from './KindsLab'
import addKind from '../../../examples/event_kinds/apps/enum/db/1_add_kind_to_events.rb?raw'
import addChecks from '../../../examples/event_kinds/apps/enum/db/2_add_kind_checks_to_events.rb?raw'
import enumEvent from '../../../examples/event_kinds/apps/enum/event.rb?raw'
import helper from '../../../examples/event_kinds/messages/case/events_helper.rb?raw'
import stiEvent from '../../../examples/event_kinds/messages/sti/event.rb?raw'
import visitEvent from '../../../examples/event_kinds/messages/sti/visit_event.rb?raw'
import addDetails from '../../../examples/event_kinds/apps/has_one/db/1_create_event_details.rb?raw'
import hasOneEvent from '../../../examples/event_kinds/apps/has_one/event.rb?raw'
import delegatedEvent from '../../../examples/event_kinds/apps/delegated/event.rb?raw'
import jsonEvent from '../../../examples/event_kinds/storages/json.rb?raw'
import addDate from '../../../examples/event_kinds/storages/add_recording_date.rb?raw'

/** モデルのファイルから、本文で説明する行だけを並べる。 */
const model = (file: string, ...regions: string[]) =>
  ['class Event < ApplicationRecord', ...regions.map((r) => extractRegion(file, r).replace(/^(?=.)/gm, '  ')), 'end']
    .join('\n')
    .replace(/\n(?= {2}(?:validates :place|def ))/, '\n\n')
const { messages, used } = kindData
const { errors } = messages.sti.becomes
const cell = { refused: '拒否した', saved: '保存された', none: '起こらない' }

export function Kinds({ tab }: ChapterProps) {
  const { panel, show } = usePanel()
  const [guard, setGuard] = useState<GuardView>({ guard: 'none', entry: 'blank' })
  const [message, setMessage] = useState<MessageView>({ way: 'case', work: 'add' })
  const [split, setSplit] = useState<SplitView>({ split: 'has_one', task: 'blank' })
  const [storage, setStorage] = useState<StorageView>({ storage: 'columns', job: 'fresh' })
  const [change, setChange] = useState<ChangeView>({ app: 'enum', view: 'convert' })
  return (
    <>
      <Panel ref={panel}>
        {tab === 0 ? (
          <GuardLab view={guard} select={setGuard} />
        ) : tab === 1 ? (
          <MessageLab view={message} select={setMessage} />
        ) : tab === 2 ? (
          <SplitLab view={split} select={setSplit} />
        ) : tab === 3 ? (
          <StorageLab view={storage} select={setStorage} />
        ) : (
          <ChangeLab view={change} select={setChange} />
        )}
      </Panel>
      <Reading id="44" tab={tab}>
        <>
          <h2>参加URLのないオンライン開催が保存された</h2>
          <p>
            主催者から「冬は寒いので、オンラインでも星の話をしたい」と相談がありました。会場の開催とオンラインの開催では、登録する項目が違います。
          </p>
          <Rows
            label="開催方法ごとの必須の項目"
            columns={['開催方法', '必ず登録する項目', 'カラム']}
            rows={[
              ['会場', '場所、雨天時の連絡方法', 'place、rain_contact'],
              ['オンライン', '参加URL、録画の公開期限', 'join_url、recording_until'],
            ]}
          />
          <p>
            担当者は試しに、開催方法を表す <code>kind</code> と4つの項目を <code>events</code> に追加しました。
          </p>
          <CodeBlock title="db/migrate/…_add_kind_to_events.rb" lang="rb" code={extractRegion(addKind, 'migration')} />
          <p>
            会場の開催には参加URLがなく、オンラインの開催には場所がありません。どちらも保存できるように、4つの項目は <code>NULL</code>{' '}
            を許可しています。
          </p>
          {show('参加URLを空にして登録する', () => setGuard({ guard: 'none', entry: 'blank' }))}
          <p>
            保存はできましたが、<code>join_url</code>{' '}
            は空文字です。このまま募集すると、当日になっても参加者にURLを案内できません。
          </p>
          <h3>種類ごとに必須の項目を決める</h3>
          <p>
            <code>join_url</code> を <code>NOT NULL</code>{' '}
            にすると、会場の開催を保存できなくなります。そこで、種類によって確認する項目を変えます。
          </p>
          <CodeBlock title="app/models/event.rb" lang="rb" code={model(enumEvent, 'enum', 'validates')} />
          <p>
            <code>enum</code> はカラムに保存する値の一覧を決める書き方です。<code>event.online?</code> で種類を調べたり、
            <code>Event.online</code> でオンラインの開催だけを検索したりできます。<code>validate: true</code>{' '}
            を付けると、一覧にない値はバリデーションでエラーになります。付けなければ、代入したときに <code>ArgumentError</code>{' '}
            が発生します。<code>validate: true</code> はRails 7.1から使えます。
          </p>
          <p>
            <code>if: :online?</code> を付けたバリデーションは、<code>online?</code> が <code>true</code>{' '}
            を返すときだけ実行されます。
          </p>
          <p>
            <code>enum :kind, [:venue, :online]</code>{' '}
            のように配列を渡すと、名前ではなく並び順の番号（0、1）が保存されます。後から配列の途中に種類を追加すると番号の意味が変わり、オンラインの行が別の種類として読み込まれます。名前と保存する値を対応させて書けば、並び順を変えても影響はありません。
          </p>
          {show('バリデーションを追加して、参加URLを空にする', () => setGuard({ guard: 'model', entry: 'blank' }))}
          <p>今度はエラーになり、行は追加されません。</p>
          <h3>バリデーションを通らない更新もある</h3>
          <p>写真教室もオンラインに変えることになり、担当者はコンソールで種類だけを書き換えました。</p>
          {show('update_all で写真教室の種類を変える', () => setGuard({ guard: 'model', entry: 'switch' }))}
          <p>
            第41章で使った <code>update_all</code>{' '}
            はバリデーションを実行しないので、写真教室は参加URLのないオンライン開催になりました。このような更新でも守りたい条件は、テーブルの制約にします。
          </p>
          <CodeBlock title="db/migrate/…_add_kind_checks_to_events.rb" lang="rb" code={extractRegion(addChecks, 'migration')} />
          <p>
            CHECK制約は、行を保存するときにMySQLが確認する条件です。<code>{'<>'}</code> は「等しくない」という意味で、
            <code>{"kind <> 'online' OR (…)"}</code> は「オンラインではない、または2つの項目に値がある」と読みます。
          </p>
          {show('CHECK制約も追加して、update_all を実行する', () => setGuard({ guard: 'check', entry: 'switch' }))}
          <p>
            <code>ActiveRecord::CheckViolation</code>{' '}
            が発生し、写真教室の行は変わりませんでした。条件に合わない行が1つでも残っていると、CHECK制約の追加もこの例外で失敗します。先に追加した制約は残るので、そのままもう一度実行すると、今度は名前の重複でエラーになります。実行する前に、既存の行を修正してください。
          </p>
          <p>
            RailsとMySQLのバージョンによって動作が違います。<code>CheckViolation</code> はRails 8.1で追加された例外で、8.0までのアプリでは{' '}
            <code>ActiveRecord::StatementInvalid</code>{' '}
            が発生します。MySQL 8.0.16より前では、CHECK制約を書いてもエラーにならず、条件は確認されません。
          </p>
          <Hint>
            空文字は <code>NULL</code> ではないので、<code>IS NOT NULL</code>{' '}
            を確認するCHECK制約では拒否できません。フォームの空欄は空文字で届くため、<code>presence</code>{' '}
            のバリデーションも残します。件数の多いテーブルにCHECK制約を追加すると、終わるまで書き込みが待たされます。動いているアプリのテーブルを変更する手順は第70章で扱います。
          </Hint>
          <Decision
            label="本と雑誌を保存するテーブル"
            hint="図書館のシステムで、books テーブルに雑誌も保存することになりました。ISBNは本だけ、発行年月は雑誌だけで必須です。種類によって違う項目はこの2つだけです。どのように保存しますか。"
            options={[
              [
                'kind を追加し、ISBNと発行年月に NULL を許可する',
                '本と雑誌を1つのSQLで検索し、題名の順に並べられます。種類ごとに必須の項目はバリデーションとCHECK制約で確認します。',
                true,
              ],
              [
                'ISBNと発行年月を NOT NULL にする',
                '雑誌を保存するために、ISBNへ「なし」や「0」を入れることになります。本当の番号なのか、代わりの値なのかを区別できません。',
                false,
              ],
            ]}
          />
        </>
        <>
          <h2>前日のメールだけ、案内が空欄だった</h2>
          <p>
            開催方法が違うと、参加者に伝える内容も変わります。会場なら集合場所を、オンラインなら参加URLを案内します。そこへ、小学校を訪ねて星の話をする「出張の観測会」が加わりました。最初に決まったのは、青空小学校で開く「出前の星空教室」（イベントID
            23）です。
          </p>
          <p>
            案内の文章はヘルパーメソッドの <code>case</code> で種類ごとに分けています。
          </p>
          <CodeBlock
            title="app/helpers/events_helper.rb（一部）"
            lang="rb"
            code={extractRegion(helper, 'join') + '\n\n' + extractRegion(helper, 'reminder')}
          />
          {show('case で分けたアプリに、出張の観測会を追加する', () => setMessage({ way: 'case', work: 'add' }))}
          <p>
            募集ページには集合場所が表示されましたが、前日のメールの案内は空欄です。<code>reminder</code> に <code>"visit"</code>{' '}
            の行を書き忘れていました。<code>case</code> はどの <code>when</code> にも合わないと <code>nil</code>{' '}
            を返すので、エラーになりません。
          </p>
          <h3>種類ごとに子クラスを作る</h3>
          <p>
            第28章の継承を使って、種類ごとの処理をクラスに分ける方法もあります。<code>kind</code> の代わりに <code>type</code>{' '}
            というカラムを追加し、<code>Event</code> の子クラスを種類の数だけ作ります。
          </p>
          <CodeBlock title="app/models/event.rb" lang="rb" code={extractRegion(stiEvent, 'event')} />
          <CodeBlock title="app/models/visit_event.rb" lang="rb" code={extractRegion(visitEvent, 'visit')} />
          <p>
            <code>type</code> カラムがあると、Railsはその値を見て行ごとにクラスを選びます。<code>type</code> が{' '}
            <code>VisitEvent</code> の行を読み込むと、<code>VisitEvent</code>{' '}
            のオブジェクトになります。親クラスと子クラスが1つのテーブルを使うこの仕組みを、単一テーブル継承（STI）と呼びます。
          </p>
          {show('子クラスに分けたアプリに、出張の観測会を追加する', () => setMessage({ way: 'sti', work: 'add' }))}
          <p>
            <code>VisitEvent</code> にも <code>reminder</code> を書き忘れています。今度は親クラスの <code>reminder</code>{' '}
            が実行され、<code>NotImplementedError</code>{' '}
            が発生しました。必要なメソッドを子クラスに書いていないことを知らせる例外です。空欄のメールを送る前に、書き忘れに気づけます。
          </p>
          <p>
            この例外は <code>StandardError</code> を継承していません。第35章の夜間の処理のように、クラスを書かない{' '}
            <code>rescue</code> で1件ずつ失敗を受け取っていても、そこで処理全体が止まります。
          </p>
          <h3>種類を途中で変えると、別の種類のバリデーションが実行される</h3>
          <p>写真教室を会場からオンラインに変えます。参加URLはまだ決まっていません。</p>
          {show('子クラスに分けたアプリで、写真教室をオンラインに変える', () => setMessage({ way: 'sti', work: 'switch' }))}
          <p>
            参加URLがないのに保存できました。<code>photo</code> は <code>VenueEvent</code>{' '}
            として読み込んだオブジェクトです。<code>type</code> を書き換えても、実行されるのは <code>VenueEvent</code>{' '}
            のバリデーションでした。<code>case</code> で分けたアプリなら、同じ操作はエラーになります。
          </p>
          <p>
            この実習の <code>events</code> には前の節のCHECK制約を付けていません。付けていれば、MySQLがこの更新を拒否します。
          </p>
          <p>
            子クラスを変えるときは、<code>becomes!</code> で変更後のクラスのオブジェクトを作ってから保存します。
          </p>
          <CodeBlock
            title="写真教室を OnlineEvent に変える"
            lang="rb"
            code={`online = photo.becomes!(OnlineEvent)\nonline.save  # => ${messages.sti.becomes.value}\nonline.errors.full_messages\n# => [${errors.map((e) => JSON.stringify(e)).join(',\n#     ')}]`}
          />
          <h3>リンク先もクラスの名前で決まる</h3>
          <p>
            <code>link_to</code> にイベントを渡すと、Railsはクラスの名前からリンク先を決めます。
          </p>
          {show('子クラスに分けたアプリで、写真教室へのリンクを作る', () => setMessage({ way: 'sti', work: 'link' }))}
          <p>
            <code>VenueEvent</code> では <code>venue_event_path</code> を探すので、ルートが <code>resources :events</code>{' '}
            だけのアプリではエラーになりました。<code>link_to photo.title, event_path(photo)</code>{' '}
            のように、使うルートを指定します。
          </p>
          <h3>enum と子クラスの選び方</h3>
          <p>
            書き忘れに気づきたいだけなら、<code>case</code> に <code>else</code> を加えて例外を発生させる方法もあります。
          </p>
          <CodeBlock
            title="app/helpers/events_helper.rb の case に加える行"
            lang="rb"
            code={extractRegion(helper, 'raising').split('\n').find((l) => l.includes('else'))!.trim()}
          />
          <p>
            子クラスに分けるのは、種類ごとに違う処理がいくつもあり、しかも種類が途中で変わらない場合だけです。それ以外は{' '}
            <code>enum</code> を使います。
          </p>
          <Hint>
            <code>OnlineEvent</code> の子クラスとして <code>WebinarEvent</code> を作ると、<code>OnlineEvent.all</code> は{' '}
            <code>WebinarEvent</code>{' '}
            を読み込む前と後で結果が変わります。検索の条件に入るのは、読み込み済みのクラスだけだからです。開発環境ではクラスを初めて使うときに読み込むため、
            <code>config.eager_load = true</code>{' '}
            にするか、起動するときに子クラスを読み込みます。クラスの名前を変えるときは、行の <code>type</code>{' '}
            も更新します。古い名前の行を読み込むと、<code>ActiveRecord::SubclassNotFound</code> が発生します。
          </Hint>
          <Decision
            label="対面の診察とオンライン診療"
            hint="病院の予約に「対面」と「オンライン診療」があります。患者の都合で、当日に対面からオンラインへ変わることもあります。どのように保存しますか。"
            options={[
              [
                '子クラスに分ける',
                '変更のたびに、別のクラスのオブジェクトを作り直します。type だけを更新する処理が1か所でもあると、オンライン診療に必要な項目を確認せずに保存されます。',
                false,
              ],
              [
                'enum で種類を分ける',
                '種類の値を変えて保存すると、変更後の種類に必要な項目が確認されます。案内の文章のような違いは case で分け、else で書き忘れに気づけるようにします。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>種類だけの項目が増え、NULLの多いテーブルになった</h2>
          <p>
            会場の開催には最寄り駅、駐車場、集合場所も、オンラインの開催には配信の担当者と音声を確認する時刻も必要になりました。すべてを{' '}
            <code>events</code>{' '}
            に加えると、種類だけの項目は9つです。会場の行ではそのうち4つ、オンラインの行では5つがいつも <code>NULL</code>{' '}
            になります。どの項目がどの種類のものかも、カラムの名前からは分かりません。
          </p>
          <p>
            そこで <code>events</code>{' '}
            には共通の項目だけを残し、種類だけの項目を別のテーブルに分けます。実習で使うのは、最初の4つの項目だけです。
          </p>
          <CodeBlock title="db/migrate/…_create_event_details.rb" lang="rb" code={extractRegion(addDetails, 'migration')} />
          <p>
            種類ごとに分けたので、どのカラムも <code>NOT NULL</code>{' '}
            にできます。1つのイベントに同じ種類の行を2つ作れないように、<code>event_id</code>{' '}
            にはユニークインデックスを付けました。モデルには次のように書きます。
          </p>
          <CodeBlock title="app/models/event.rb" lang="rb" code={model(hasOneEvent, 'relations', 'way')} />
          <p>
            <code>has_one</code> は相手の行を1つだけ参照する関連付けです。<code>event.venue_detail</code> は{' '}
            <code>VenueDetail</code> のオブジェクトを返し、行がなければ <code>nil</code> を返します。
          </p>
          {show('has_one で、参加URLなしで保存する', () => setSplit({ split: 'has_one', task: 'blank' }))}
          <p>
            <code>save(validate: false)</code> はバリデーションを実行せずに保存します。それでも <code>join_url</code> が{' '}
            <code>NOT NULL</code> なので、MySQLが拒否しました。
          </p>
          <h3>一覧を表示すると、SQLの本数が増える</h3>
          <p>
            募集ページには会場とオンラインのイベントを開催日の順に並べます。開催日は <code>events</code>{' '}
            にあるので、並べ替えるSQLは1つで済みます。
          </p>
          {show('has_one で、一覧を表示する', () => setSplit({ split: 'has_one', task: 'list' }))}
          <p>
            4件の一覧に、SQLを5回発行しました。イベントごとに <code>venue_details</code>{' '}
            を検索しているので、50件なら51回になります。
          </p>
          {show('includes を付けて、一覧を表示する', () => setSplit({ split: 'has_one', task: 'preload' }))}
          <p>
            <code>includes</code>{' '}
            は関連付けた行をまとめて読み込む指定です。イベントが何件あっても、SQLは2回で済みます。SQLの本数が増えた原因を調べる手順は第79章で扱います。
          </p>
          <h3>events から詳細の行を参照する</h3>
          <p>
            <code>has_one</code>{' '}
            では、詳細の行がどちらのテーブルにもないイベントを保存できます。必ずどちらか1つを選ばせるために、<code>events</code>{' '}
            に詳細のIDを持たせる方法もあります。
          </p>
          <CodeBlock title="追加するカラム" lang="rb" code="add_reference :events, :detail, polymorphic: true, null: false" />
          <p>
            <code>polymorphic: true</code> を付けると、<code>detail_type</code> と <code>detail_id</code>{' '}
            の2つのカラムが追加されます。<code>detail_type</code> にモデルの名前を、<code>detail_id</code>{' '}
            にIDを保存するので、行ごとに違うテーブルを参照できます。このような関連付けをポリモーフィック関連付けと呼びます。
          </p>
          <CodeBlock title="app/models/event.rb" lang="rb" code={model(delegatedEvent, 'relations', 'way')} />
          <p>
            <code>delegated_type</code> はポリモーフィック関連付けを作り、<code>event.stream_detail?</code>{' '}
            のように種類を調べるメソッドも追加します。<code>detail</code> が返すのは <code>VenueDetail</code> か{' '}
            <code>StreamDetail</code> のオブジェクトなので、案内の文章はそれぞれのモデルに書きます。
          </p>
          {show('delegated_type で、イベントを delete で削除する', () => setSplit({ split: 'delegated', task: 'delete' }))}
          <p>
            イベントだけが消え、参加URLの行が残りました。参照するテーブルが行ごとに違うので、<code>detail_id</code>{' '}
            には外部キー制約を付けられません。実習で <code>has_one</code> に切り替えると、同じ操作は第43章と同じ{' '}
            <code>InvalidForeignKey</code> になります。
          </p>
          <Hint>
            会場とオンラインのイベントを、共通の項目も含めて別々のテーブルに保存する方法もあります。ただし、2つのテーブルにある行を開催日の順に並べ、20件ずつ表示する一覧は作りにくくなります。予約の{' '}
            <code>event_id</code> がどちらのテーブルを指すかも決められません。共通の項目は1つのテーブルに残します。
          </Hint>
          <Decision
            label="会議室と備品の予約"
            hint="会議室の予約アプリで、プロジェクターなどの備品も予約できるようにします。会議室だけの項目は定員、階、面積、備品だけの項目は型番、保管場所、返却の方法で、これからも増えそうです。一覧では一緒に名前の順で並べます。どのように保存しますか。"
            options={[
              [
                'すべての項目を1つのテーブルに保存する',
                '一覧は1つのSQLで表示できます。ただし項目が増えるたびに NULL のカラムも増え、必須の項目を確認する条件が長くなります。',
                false,
              ],
              [
                '名前などを1つのテーブルに残し、種類だけの項目を分ける',
                '名前の順の一覧は共通のテーブルを検索して作れます。会議室だけ、備品だけの項目に NOT NULL を付けられます。一覧に詳細を表示するときは includes を付けます。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>毎月のように、新しい種類の相談が来る</h2>
          <p>
            工作教室では材料費と持ち物を、上映会では作品名と上映時間を案内します。種類が増えるたびにカラムを追加していると、そのたびにマイグレーションとデプロイが必要です。
          </p>
          {show('種類ごとのカラムのまま、工作教室を登録する', () => setStorage({ storage: 'columns', job: 'fresh' }))}
          <p>
            <code>material_fee</code> というカラムがないので、例外が発生しました。そこで、種類ごとの項目を <code>details</code>{' '}
            という1つのJSONカラムに保存してみます。
          </p>
          <CodeBlock title="app/models/event.rb" lang="rb" code={extractRegion(jsonEvent, 'event')} />
          <p>
            JSONカラムには項目の名前と値の組をまとめて保存できます。<code>store_accessor</code>{' '}
            に項目の名前を書くと、<code>event.material_fee</code> のように、カラムと同じ書き方で読み書きできます。
          </p>
          {show('JSONカラムに、工作教室を登録する', () => setStorage({ storage: 'json', job: 'fresh' }))}
          <p>
            モデルの <code>enum</code> に <code>workshop</code> を、<code>store_accessor</code> に{' '}
            <code>:material_fee</code> と <code>:belongings</code>{' '}
            を書き足しただけで保存できました。使わない項目は行に入らないので、<code>NULL</code> のカラムもありません。
          </p>
          <h3>打ち間違えた名前も、日付ではない値も保存される</h3>
          <p>項目を自由に増やせる代わりに、カラムなら拒否される値も保存されます。</p>
          {show('JSONカラムで、項目名を打ち間違える', () => setStorage({ storage: 'json', job: 'typo' }))}
          <p>
            <code>details</code> に直接代入したので、綴りの違う <code>join_ulr</code>{' '}
            が新しい項目として増えました。代入するときは <code>store_accessor</code> が作ったメソッドを使います。
            <code>event.join_ulr = …</code> と書けば、カラムと同じように <code>NoMethodError</code> になります。
          </p>
          {show('JSONカラムで、公開期限と日付を比べる', () => setStorage({ storage: 'json', job: 'expired' }))}
          <p>
            JSONには日付の型がないので、<code>"2027-09-30"</code> という文字列が返ります。日付と比べる前に、
            <code>to_date</code> で変換する必要があります。
          </p>
          <h3>検索すると、すべての行を読む</h3>
          <p>録画を公開しているイベントを、公開期限で検索します。</p>
          {show('JSONカラムで、公開中の録画を探す', () => setStorage({ storage: 'json', job: 'search' }))}
          <p>
            <code>{"details->>'$.recording_until'"}</code>{' '}
            は、JSONから項目の値を取り出すMySQLの書き方です。10件を探すために、1,000件をすべて読みました。第38章の生成カラムを使うと、JSONの中の値にもインデックスを張れます。
          </p>
          <CodeBlock title="db/migrate/…_add_recording_date_to_events.rb" lang="rb" code={extractRegion(addDate, 'migration')} />
          <p>
            <code>CAST(… AS DATE)</code> は値を日付に変換するSQLの関数です。
          </p>
          {show('生成カラムを追加して、公開中の録画を探す', () => setStorage({ storage: 'index', job: 'search' }))}
          <p>
            読んだのは、見つかった10件だけになりました。日付に変換できない「来週」のような値は、保存するときにエラーになります。空文字も変換できないので、フォームの日付が空欄なら <code>nil</code> に変えてから保存します。
          </p>
          <p>
            JSONカラムに向くのは、画面に表示するだけで、種類ごとに項目が変わり続ける値です。検索や集計に使う項目は、最初から普通のカラムにします。
          </p>
          <Decision
            label="通販の商品の仕様"
            hint="通販の商品に、サイズ、素材、電圧、容量のような仕様を保存します。仕様の項目は分類ごとに違い、毎月増えます。商品の一覧は価格で絞り込み、仕様は商品のページに表示するだけです。どのように保存しますか。"
            options={[
              [
                '価格も仕様も、1つのJSONカラムに保存する',
                '価格で絞り込むたびに、すべての商品を読むことになります。価格に「未定」という文字列が入っても、MySQLは拒否しません。',
                false,
              ],
              [
                '価格はカラムに、仕様はJSONカラムに保存する',
                '価格にはインデックスを張り、数値だけを受け付けられます。仕様は、分類が増えてもマイグレーションなしで追加できます。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>会場とオンラインの同時開催を始める</h2>
          <p>
            主催者から「写真教室を会場で開きながら、オンラインでも配信したい」と依頼が届きました。1つのイベントに、会場とオンラインの両方の項目が必要です。ここまでの5つの方法に、同じ仕様を追加します。
          </p>
          {show('enum で、写真教室を同時開催に変える', () => setChange({ app: 'enum', view: 'convert' }))}
          <p>
            種類に <code>both</code> を加え、写真教室の行で空いていたカラムに値を入れました。
          </p>
          {show('delegated_type で、写真教室を同時開催に変える', () => setChange({ app: 'delegated', view: 'convert' }))}
          <p>
            1つのイベントから参照できる詳細は1行だけです。両方の項目を持つ <code>both_details</code>{' '}
            というテーブルを作り、値を写してから元の行を削除しました。録画の公開期限で検索するときは、2つのテーブルを調べることになります。
          </p>
          {show('has_one で、写真教室を同時開催に変える', () => setChange({ app: 'has_one', view: 'convert' }))}
          <p>
            <code>has_one</code> では <code>stream_details</code>{' '}
            に1行追加するだけです。会場とオンラインの行を最初から別々に持てるからです。
          </p>
          <h3>変更したコードと行を数える</h3>
          <p>
            同じ仕様を追加するために変更したファイルと行数、写真教室の行の変化を、方法ごとに数えました。ほかのイベントの行はどの方法でも書き換えていません。
          </p>
          <Rows
            label="同時開催を追加するために変更した量"
            columns={['保存の方法', '変更したファイル', '追加した行と削除した行', '写真教室の行の変化']}
            rows={apps.map(({ value, label }) => {
              const run = pickChange(value)
              return [label, `${run.files.length}つ`, `${run.added}行と${run.removed}行`, touched(run.rows)]
            })}
          />
          <p>
            変更したコードは実習の「変更したコード」で読めます。<code>joinable_online</code>{' '}
            はオンラインで参加できるイベントを検索するスコープです。<code>enum</code>{' '}
            とSTIでは、CHECK制約の作り直しが行数の半分以上を占めます。CHECK制約の条件だけを書き換えることはできないので、
            <code>remove_check_constraint</code> で削除してから追加し直しています。
          </p>
          <h3>MySQLが拒否した値を比べる</h3>
          <p>バリデーションを実行しないSQLで、不正な値を1つずつ保存してみました。</p>
          {show('JSONカラムに、不正な値を保存する', () => setChange({ app: 'json', view: 'wrong' }))}
          <p>同じ値を5つの方法で保存した結果です。</p>
          <Rows
            label="不正な値を保存した結果"
            columns={['保存しようとした値', ...apps.map((a) => a.label)]}
            rows={mistakes.map((m, i) => [m.label, ...apps.map((a) => cell[pickChange(a.value).wrong[i].state])])}
          />
          <p>
            JSONカラムで拒否されたのは、カラムとして残した種類の値だけでした。<code>has_one</code> と{' '}
            <code>delegated_type</code>{' '}
            では、詳細の行がないイベントを保存できます。<code>enum</code>{' '}
            とSTIでは種類と項目が同じ行にあるので、この状態は起こりません。
          </p>
          <h3>最初は1つのテーブルと enum を選ぶ</h3>
          <p>
            1つのテーブルなら、検索と一覧を1つのSQLで書け、種類ごとに必須の項目もMySQLで確認できます。種類だけの項目が増えてから別のテーブルに分けるときも、元のカラムの値を写せば移せます。別の方法を選ぶのは、次の状況になったときです。
          </p>
          <Rows
            label="別の方法を選ぶ状況"
            columns={['状況', '方法']}
            rows={[
              ['種類ごとに違う処理がいくつもあり、種類が途中で変わらない', 'STI'],
              ['種類だけの項目が多い。または、1つのイベントが複数の種類に当てはまる', 'has_one でテーブルを分ける'],
              ['種類だけの項目がほとんどで、必ず1つの種類に決まる', 'delegated_type でテーブルを分ける'],
              ['表示するだけの項目が、種類ごとに増え続ける', 'その項目だけをJSONカラムに保存する'],
            ]}
          />
          <h3>選ぶ前に、主催者と今のデータを確認する</h3>
          <p>
            主催者には、必ず入力してもらう項目、一覧で一緒に並べるか、種類がこれからも増えるか、1つのイベントが2つの種類に当てはまるかを確認します。すでに種類のカラムがあるアプリでは、値の入っている行も種類ごとに数えます。
          </p>
          <CodeBlock title="種類ごとに、値の入っている行を数えるSQL" lang="sql" code={used.sql} />
          <Rows
            label="種類ごとの件数"
            columns={used.columns}
            rows={used.rows}
          />
          <p>
            <code>COUNT(カラム名)</code> は、そのカラムが <code>NULL</code> ではない行を数えます。会場の行は{' '}
            <code>place</code> の数が <code>total</code> と同じでなければなりません。少なければ、CHECK制約を追加する前に修正する行が残っています。
          </p>
          <Decision
            label="診療と検査を同じ日に受ける予約"
            hint="病院の予約を1つのテーブルに保存し、kind で診療と検査を分けています。同じ日に診療と検査の両方を受ける予約が増え、来月からは予防接種も加わります。どのように変更しますか。"
            options={[
              [
                '診療、検査、予防接種の項目を別のテーブルに分ける',
                '予約に必要な行だけを追加するので、組み合わせが増えても種類の値は増えません。どの行もない予約は保存できるため、受付のときにバリデーションで確認します。',
                true,
              ],
              [
                'kind に「診療と検査」を追加する',
                '予防接種が加わると、「診療と予防接種」「検査と予防接種」のように、組み合わせの数だけ値が増えます。条件やCHECK制約も、そのたびに書き直します。',
                false,
              ],
            ]}
          />
          <p>
            オンライン開催は主催者への確認が終わってから公開します。次の章では会場で開く天体観測会に戻り、当日の進行表をまとめて編集する画面を作ります。
          </p>
        </>
      </Reading>
    </>
  )
}
