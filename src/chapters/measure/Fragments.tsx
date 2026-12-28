import type { ReactNode } from 'react'
import { CodeBlock, extractRegion } from '../../components/code'
import { Decision, Rows } from '../../components/Workshop'
import { errorLine, fragmentData, listOf, ms, type DeployWay, type ListView } from '../../labs/measure/fragments'
import { staleData } from '../../labs/measure/stale'
import lists from '../../../examples/fragment_cache/lists.rb?raw'
import guide from '../../../examples/fragment_cache/guide.rb?raw'
import seats from '../../../examples/fragment_cache/seats.rb?raw'
import version from '../../../examples/fragment_cache/versions/app.rb?raw'
import card from '../../../examples/fragment_cache/views/lists/plain/_card.html.erb?raw'
import wrapped from '../../../examples/fragment_cache/views/lists/each/_card.html.erb?raw'
import together from '../../../examples/fragment_cache/views/lists/together/index.html.erb?raw'
import whole from '../../../examples/fragment_cache/views/lists/whole/index.html.erb?raw'
import final from '../../../examples/fragment_cache/views/lists/final/index.html.erb?raw'
import noted from '../../../examples/fragment_cache/versions/noted/cards/_card.html.erb?raw'
import top from '../../../examples/stale_seats/views/tops/whole/show.html.erb?raw'

type Show = (label: string, action?: () => void) => ReactNode
const controller = 'app/controllers/events_controller.rb'
const list = 'app/views/events/index.html.erb'
const cardView = 'app/views/events/_card.html.erb'
/** 見出しの行を除いた、一覧のビュー */
const body = (view: string) => view.trimEnd().split('\n').slice(1).join('\n')
/** カードの内容を省略した、cacheで囲む行 */
const around = wrapped.trimEnd().split('\n')
/** 記録ではモジュールをEventに加えて動かした。本文にはモデルに直接書く形で載せる。 */
const classMethod = (region: string) => extractRegion(seats, region).replace('def popular', 'def self.popular')
const plain = listOf({ way: 'plain', change: 'none' })
const { objects } = fragmentData

/** 第82章の7つ目の節。ビューの一部のHTMLを保存する。 */
export function FragmentCache({ show, select }: { show: Show; select: (v: ListView) => void }) {
  const go = (label: string, way: ListView['way'], change: ListView['change'] = 'none') => show(label, () => select({ way, change }))
  return (
    <>
      <h2>一覧を開くたびに60枚のカードを描画していた</h2>
      <p>
        受付開始の日は募集中のイベントの一覧も多くの人が開きます。一覧にはイベントの題、開催日時、解説員の名前、紹介文、受付中かどうかを載せた枠が、イベントの数だけ並んでいます。この1件分の枠をカードと呼びます。ステージング環境に60件のイベントを登録し、一覧を開いて調べました。
      </p>
      <CodeBlock title={controller} lang="rb" code={extractRegion(lists, 'index')} />
      <CodeBlock title={cardView} lang="erb" code={card.trimEnd()} />
      {go('カードを保存せずに表示する', 'plain')}
      <p>
        SQLは{plain.sql}本で、第79章で調べたN+1は起きていません。所要時間は{plain.milliseconds}
        ミリ秒です。1回なら短い時間ですが、1秒に100人が開くと、合わせて{(plain.milliseconds / 10).toFixed(1)}
        秒分の処理になります。カードの内容は誰が開いても同じなので、作ったHTMLを保存し、次からはそれを表示することにしました。
      </p>
      <h3>1枚ずつ保存すると遅くなった</h3>
      <p>
        ビューの一部を保存するには、その部分を <code>cache</code> ヘルパーで囲みます。ブロックの中で作ったHTMLが <code>Rails.cache</code>{' '}
        に保存され、次からは描画せずに使われます。保存する単位がビューの一部（フラグメント）なので、フラグメントキャッシュと呼びます。開発環境では、<code>bin/rails dev:cache</code>{' '}
        を実行して有効にするまで保存されません。
      </p>
      <CodeBlock title={cardView} lang="erb" code={[...around.slice(0, 2), '    …', ...around.slice(-2)].join('\n')} />
      {go('1枚ずつ保存した結果を見る', 'each')}
      <p>
        描画したカードは0枚になりました。ところが、所要時間は{ms('each')}
        に延びています。カード1枚ごとにRedisから読み取り、60回の往復を順番に待つためです。この一覧ではカードを1枚描画するより、Redisから1回読み取るほうが時間がかかりました。キャッシュを追加したら時間を測り直し、短くなったことを確認します。
      </p>
      <h3>60枚をまとめて読み取る</h3>
      <p>
        60回の読み取りは1回にまとめられます。カードを囲んだ <code>cache</code>{' '}
        は外し、一覧のビューで部分テンプレートを呼び出す行に <code>cached: true</code> を付けます。
      </p>
      <CodeBlock title={list} lang="erb" code={body(together)} />
      {go('まとめて読み取った結果を見る', 'together')}
      <p>
        RailsはRedisの <code>MGET</code> コマンドを使い、60枚のHTMLを1回で読み取りました。所要時間は{ms('together')}
        です。SQLも3本から1本に減りました。保存済みのHTMLを使うときは解説員の名前がいらないので、Railsが関連付けの読み込みを省いています。
      </p>
      <h3>変わったカードだけを描画し直す</h3>
      <p>イベント7のカードは次のキーで保存されています。</p>
      <CodeBlock title="Redisのキー（ダイジェストの後半を省略）" lang="txt" code={`views/events/_card:${fragmentData.key.digest.slice(0, 12)}…/events/7`} />
      <p>
        コロンの後の文字列はビューのファイルの内容から計算したダイジェストです。<code>events/7</code>{' '}
        は表示するイベントから作られます。イベントの <code>updated_at</code>{' '}
        は「キーと有効期限」の節で試した方法と同じように、バージョンとして一緒に保存されます。そのため、イベント7の題を変えると、イベント7のカードだけバージョンが合わなくなります。
      </p>
      {go('イベント7の題を変えてから開く', 'together', 'title')}
      <p>描画し直したのは1枚だけで、残りの59枚は保存済みのHTMLを使いました。</p>
      <h3>一覧もまとめて保存する</h3>
      <p>
        カードを並べた一覧も <code>cache</code> で囲みます。
      </p>
      <CodeBlock title={list} lang="erb" code={body(whole)} />
      {go('一覧も保存した結果を見る', 'whole')}
      <p>
        変更がなければ、イベントの件数と最後の更新日時を調べるSQLを1本実行し、一覧のHTMLを1回読み取るだけで済みます。所要時間は{ms('whole')}
        になりました。1件の題が変わったときは一覧を作り直しますが、残りの59枚は保存済みのカードを使います。このように保存する範囲を入れ子にする方法を、ロシアンドールキャッシュと呼びます。人形の中に一回り小さい人形が入っている、ロシアの人形にちなんだ名前です。
      </p>
      <p>
        一覧のキーはイベントを検索するSQLから作られます。検索条件に <code>starts_at: Time.current..</code>{' '}
        のように現在の時刻を書くと、開くたびにSQLが変わるので、保存した一覧を一度も使えません。最初のコードで <code>beginning_of_day</code>{' '}
        を付けたのは、その日のうちは同じSQLにするためです。
      </p>
      <Decision
        label="図書館の新着図書の一覧"
        hint="図書館の新着図書の一覧に、20冊のカードを表示しています。表示に800ミリ秒かかり、ログには「Views: 25ms」「ActiveRecord: 760ms」と出力されていました。何から直しますか。"
        options={[
          [
            '20冊のカードを cached: true で保存する',
            '減らせるのは、25ミリ秒の描画と、カードの表示に使う関連データのSQLです。20冊を選ぶSQLは開くたびに実行されるので、それが遅ければ、待ち時間はほとんど変わりません。',
            false,
          ],
          [
            '時間のかかっているSQLを特定する',
            '第80章と同じように、実行計画を調べて読む行を減らします。キャッシュが必要かどうかは、SQLを直した後の時間を測ってから決めます。',
            true,
          ],
        ]}
      />
    </>
  )
}

/** 第82章の8つ目の節。保存したHTMLが古いまま残る原因と対策。 */
export function OldCards({ show, select }: { show: Show; select: (v: ListView) => void }) {
  const go = (label: string, way: ListView['way'], change: ListView['change']) => show(label, () => select({ way, change }))
  return (
    <>
      <h2>解説員の名前を直したのに、カードは古いままだった</h2>
      <p>
        解説員の渡辺さんから「名前の漢字は『渡邊』です」と連絡があり、管理画面で直しました。ところが、一覧のカードには「渡辺」と表示されています。
      </p>
      {go('名前を直した後の一覧を見る', 'whole', 'guide')}
      <p>
        変わったのは <code>guides</code> テーブルの行で、イベントの <code>updated_at</code>{' '}
        は前のままです。カードのキーもバージョンも変わらないので、保存済みのHTMLが使われました。カードに関連データを表示するなら、そのデータが変わったときにも、イベントの更新日時を変える必要があります。
      </p>
      <CodeBlock title="app/models/guide.rb" lang="rb" code={extractRegion(guide, 'touch')} />
      <p>
        <code>touch_all</code> は条件に合う行の <code>updated_at</code>{' '}
        をまとめて現在の時刻にするメソッドです。1人の解説員は複数のイベントを担当するので、担当するイベントのすべてに反映します。<code>belongs_to</code>{' '}
        で1件のイベントに属するモデルなら、「キーと有効期限」の節で使った <code>touch: true</code>{' '}
        も使えます。どちらも第41章の <code>lock_version</code>{' '}
        を増やすので、そのときイベントを編集していた主催者の保存は409のエラーになります。解説員の名前のように、変わることが少ない値だけに使います。
      </p>
      {go('担当するイベントの更新日時も変える', 'final', 'guide')}
      <p>
        渡邊さんが担当する{listOf({ way: 'final', change: 'guide' }).drawn.length}枚だけを描画し直し、正しい名前を表示しました。
      </p>
      <h3>更新しなくても変わる表示</h3>
      <p>
        「受付中」の表示は締め切りの時刻を過ぎると「受付終了」に変わります。ただし、時刻が過ぎても、イベントの行は更新されません。
      </p>
      {go('締め切りの10秒後に開く', 'whole', 'deadline')}
      <p>
        締め切りを過ぎても「受付中」と表示されました。このカードはイベントが更新されるまで残ります。そこで、受付中かどうかもカードのキーに含めます。<code>cached</code>{' '}
        にはキーに使う値を返す処理も渡せます。一覧の <code>cache</code> には有効期限を付けます。
      </p>
      <CodeBlock title={list} lang="erb" code={body(final)} />
      {go('キーと有効期限を加えた結果を見る', 'final', 'deadline')}
      <p>
        締め切りの10秒後はまだ「受付中」です。保存した一覧の有効期限が切れるまで、最大で1分遅れます。申し込みを受け付けるかどうかは <code>BookingIntake</code>{' '}
        が現在の時刻で判定するので、締め切りの後に予約が増えることはありません。1分の遅れも許されない画面では一覧の <code>cache</code>{' '}
        を外し、カードだけを保存します。
      </p>
      <h3>会員の名前は共有する範囲に含めない</h3>
      <p>
        カードには全員に同じ内容を表示していました。会員ごとに違う内容を <code>cache</code>{' '}
        で囲むと、ほかの会員の画面にも表示されます。次の例では募集ページの上部に、開いた人の予約も表示しています。
      </p>
      <CodeBlock title="app/views/events/_top.html.erb" lang="erb" code={top.trimEnd()} />
      <p>
        <code>cache</code> で囲む範囲を変えて、伊藤さんの次に青木 葵さんが開いた結果を比べました。
      </p>
      <Rows
        label="保存した範囲と表示された名前"
        columns={['cacheで囲んだ範囲', '伊藤さんの画面', '次に開いた青木 葵さんの画面']}
        rows={[
          ['イベント名と会員の名前', ...staleData.fragments.whole.map((n) => n + 'さんの予約')],
          ['イベント名だけ', ...staleData.fragments.split.map((n) => n + 'さんの予約')],
        ]}
      />
      <p>
        キーに使ったのはイベントだけなので、伊藤さんの名前を含むHTMLが次に開いた青木さんにも表示されました。保存するのは全員に共通のイベント名だけにして、会員の名前は{' '}
        <code>cache</code> ブロックの外で表示します。会員ごとの内容を保存する場合は、<code>cache [@event, @account]</code>{' '}
        のように、キーに会員も含めます。
      </p>
      <p>
        申し込みのフォームも <code>cache</code>{' '}
        の外に書きます。囲むと、最初に開いた人のCSRFトークンをほかの人も送ることになり、申し込みが422になることがあります。
      </p>
      <p>
        会員の名前を表示するヘルパーを作るなら、その中で <code>uncacheable!</code> を呼び出しておきます。Rails 7.0で追加されたメソッドです。
        <code>cache</code> ブロックの中で使われると <code>UncacheableFragmentError</code>{' '}
        が発生するので、囲む範囲の間違いにテストで気づけます。Rails 7.2までに作ったアプリではテスト環境のキャッシュが無効になっているので、
        <code>config/environments/test.rb</code> の <code>perform_caching</code> を <code>true</code> に変えておきます。
      </p>
      <Decision
        label="ニュースサイトの公開時刻"
        hint="ニュースサイトの一覧では記事のカードに「3分前」のような公開からの時間を表示しています。カードを保存すると、時間がたっても「3分前」のままになりました。どのように修正しますか。"
        options={[
          [
            'カードには公開日時を載せて保存し、「3分前」への変換はブラウザのJavaScriptで行う',
            '日時は変わらないので、保存したカードを使い続けられます。ページを開いたままにしている人にも、新しい時間を表示できます。JavaScriptが動かなければ、公開日時がそのまま表示されます。',
            true,
          ],
          [
            'カードのキーに、公開からの分数も含める',
            '表示は正しくなりますが、1分ごとにすべてのカードのキーが変わり、描画し直します。保存したカードを使えるのは、1分以内に開いた人だけです。',
            false,
          ],
        ]}
      />
    </>
  )
}

/** 第82章の9つ目の節。新旧のバージョンが同じキャッシュを使うときの注意。 */
export function DeployedCache({ show, select }: { show: Show; select: (v: DeployWay) => void }) {
  const go = (label: string, way: DeployWay) => show(label, () => select(way))
  return (
    <>
      <h2>デプロイの途中で、募集ページがエラーになった</h2>
      <p>
        募集ページの残席数は最大で1分古くなります。そこで「残り1席（12:01現在）」のように、数えた時刻も表示することにしました。キャッシュに保存する値を、整数からハッシュに変えます。
      </p>
      <CodeBlock title="app/models/event.rb（変更前）" lang="rb" code={extractRegion(seats, 'number')} />
      <CodeBlock title="app/models/event.rb（変更後）" lang="rb" code={extractRegion(seats, 'with_time')} />
      <p>
        テストは成功し、ローカル環境でも正しく表示されました。ところが、ステージング環境で第71章のローリングデプロイを試すと、サーバーを1台ずつ更新している間に募集ページが500を返しました。
      </p>
      {go('値の形だけを変えた場合を見る', 'shape')}
      <p>
        更新の途中は変更前のapp02と変更後のapp01が同じRedisを使います。app01は、app02が保存した整数からハッシュの値を取り出そうとしました。1分後には反対に、app01が保存したハッシュをapp02が整数として使っています。ログには次のエラーが記録されました。
      </p>
      <CodeBlock title="log/production.log（エラーの行）" lang="txt" code={[10, 80].map((at) => errorLine('shape', at)).join('\n')} />
      <h3>値の形を変えたらキーも変える</h3>
      <p>
        変更後のコードではキーの最後に <code>v2</code> を付けます。
      </p>
      <CodeBlock title="app/models/event.rb" lang="rb" code={extractRegion(seats, 'versioned')} />
      {go('キーも変えた場合を見る', 'versioned')}
      <p>
        キーが違えば、それぞれのバージョンは自分が保存した値だけを読み取ります。前のリリースに戻したときも同じです。前のキーで保存した値は有効期限が切れると使われなくなるので、削除する作業はいりません。<code>Rails.cache.delete</code>{' '}
        のように同じキーを使うコードがほかにもあれば、一緒に変えます。
      </p>
      <h3>ビューを変えるとキーも変わる</h3>
      <p>一覧のカードに定員も載せる変更では、キーを書き換えていません。</p>
      {go('カードのビューを変えた場合を見る', 'template')}
      <p>
        カードのキーにはビューのダイジェストが入っているので、ビューを変えると自動で別のキーになります。その代わり、デプロイの直後は60枚を描画し直します。描画に時間のかかる画面なら、アクセスが集中する時刻の直前にはデプロイしません。
      </p>
      <h3>ヘルパーだけを変えると古いHTMLが残る</h3>
      <p>
        次に、開催日時に曜日を付けるため、カードで使っている <code>event_time</code> ヘルパーを変更しました。ビューは変えていません。
      </p>
      <CodeBlock title="app/helpers/events_helper.rb" lang="rb" code={extractRegion(version, 'helper')} />
      {go('ヘルパーだけを変えた場合を見る', 'helper')}
      <p>
        ダイジェストはビューのファイルから計算されるので、ヘルパーを変えてもキーは変わりません。app01も変更前に保存されたHTMLを使い、曜日のない日時を表示しました。Railsガイドではビューにコメントを足してダイジェストを変える方法を紹介しています。
      </p>
      <CodeBlock title={`${cardView}（先頭の2行）`} lang="erb" code={noted.split('\n').slice(0, 2).join('\n')} />
      {go('ビューにもコメントを足した場合を見る', 'noted')}
      <p>
        キーが変わり、app01は曜日の付いた日時を表示しました。<code>cache</code>{' '}
        で囲んだビューから使うヘルパーを変えるときは、ビューも変えたかどうかをレビューで確認します。
      </p>
      <h3>モデルのオブジェクトを保存しない</h3>
      <p>一覧の上には予約の多いイベントを3件表示しています。選ぶときに予約をすべて数えるので、結果を1時間保存していました。</p>
      <CodeBlock title="app/models/event.rb" lang="rb" code={classMethod('records')} />
      <p>
        <code>events</code> テーブルに会場の <code>venue</code>{' '}
        カラムを追加し、3件の会場も表示するリリースをデプロイすると、次のエラーが発生しました。
      </p>
      <CodeBlock title="log/production.log（エラーの行）" lang="txt" code={objects.Records.after.error!.join(' (') + ')'} />
      <p>
        保存したのはカラムを追加する前のオブジェクトなので、会場の値が入っていません。エラーにならない変更でも、保存した後に直した題や定員は、最大1時間古いまま表示されます。保存するのはIDだけにして、イベントは開くたびに読み込みます。
      </p>
      <CodeBlock title="app/models/event.rb" lang="rb" code={classMethod('ids')} />
      <p>
        第81章で使った <code>in_order_of</code>{' '}
        で、IDと同じ順番に並べています。このメソッドはRails 7.0から使えます。3件を主キーで読み込むSQLは短い時間で終わります。時間のかかる集計の結果だけを使い回し、題や会場には最新の値を表示できます。
      </p>
      <Decision
        label="宅配便の追跡画面"
        hint="宅配便の追跡画面では配送会社のAPIから取得した状況を { status: &quot;配達中&quot; } の形で10分間保存しています。次のリリースでは到着の予定時刻も eta という名前で保存し、画面に表示します。4台のサーバーを1台ずつ更新します。どのようにデプロイしますか。"
        options={[
          [
            '新しいキーに変えてデプロイする',
            '変更後のサーバーは eta のある値だけを読み取ります。新しいキーの値がない間は配送会社のAPIを呼び出すので、増えた回数が上限を超えないかを先に確認します。',
            true,
          ],
          [
            '更新が始まる直前に、Rails.cache.clear で値をすべて削除する',
            '削除した後も、変更前のサーバーは eta のない値を保存します。変更後のサーバーがそれを読み取ると、到着の予定時刻を表示できません。ほかの画面のキャッシュも消えるので、MySQLや配送会社のAPIにアクセスが集中します。',
            false,
          ],
        ]}
      />
    </>
  )
}
