import { useState } from 'react'
import type { ChapterProps } from '../../desk'
import { Hint, Reading } from '../../components/Lesson'
import { CodeBlock, extractRegion } from '../../components/code'
import { Panel, usePanel } from '../../components/Lab'
import { Decision, Rows } from '../../components/Workshop'
import { SharedCache } from './SharedCache'
import { Cdn } from './Cdn'
import { CdnLab } from './CdnLab'
import { KeyLab, OutageLab, PageLab, RaceLab, RushLab, SharedLab, type PageView, type SharedView } from './StaleLab'
import { DeployLab, ListLab } from './FragmentLab'
import { DeployedCache, FragmentCache, OldCards } from './Fragments'
import { Redis } from './Redis'
import { RedisLab } from './RedisLab'
import type { CdnView } from '../../labs/measure/cdn'
import type { DeployWay, ListView } from '../../labs/measure/fragments'
import type { RedisView } from '../../labs/measure/redis'
import { judgeRows, type KeyWay, type RaceWay, type RushWay, type Use } from '../../labs/measure/stale'
import pages from '../../../examples/stale_seats/pages.rb?raw'
import seats from '../../../examples/stale_seats/seats.rb?raw'
import errors from '../../../examples/stale_seats/cache_errors.rb?raw'
import spec from '../../../examples/stale_seats/record_spec.rb?raw'

const controller = 'app/controllers/events_controller.rb'

export function Stale({ tab }: ChapterProps) {
  const { panel, show } = usePanel()
  const [page, setPage] = useState<PageView>({ way: 'plain', happening: 'same' })
  const [shared, setShared] = useState<SharedView>({ act: 'open', page: 'open', form: 'default' })
  const [cdn, setCdn] = useState<CdnView>({ policy: 'self', permit: 'denied' })
  const [key, setKey] = useState<KeyWay>('timed')
  const [race, setRace] = useState<RaceWay>('after')
  const [rush, setRush] = useState<RushWay>('timed')
  const [list, setList] = useState<ListView>({ way: 'plain', change: 'none' })
  const [card, setCard] = useState<ListView>({ way: 'whole', change: 'guide' })
  const [deploy, setDeploy] = useState<DeployWay>('shape')
  const [use, setUse] = useState<Use>('page')
  const [redis, setRedis] = useState<RedisView>('memory')
  return (
    <>
      <Panel ref={panel}>
        {tab === 0 ? (
          <PageLab view={page} select={setPage} />
        ) : tab === 1 ? (
          <SharedLab view={shared} select={setShared} />
        ) : tab === 2 ? (
          <CdnLab view={cdn} select={setCdn} />
        ) : tab === 3 ? (
          <KeyLab way={key} select={setKey} />
        ) : tab === 4 ? (
          <RaceLab way={race} select={setRace} />
        ) : tab === 5 ? (
          <RushLab way={rush} select={setRush} />
        ) : tab === 6 ? (
          <ListLab view={list} select={setList} />
        ) : tab === 7 ? (
          <ListLab view={card} select={setCard} />
        ) : tab === 8 ? (
          <DeployLab way={deploy} select={setDeploy} />
        ) : tab === 9 ? (
          <OutageLab use={use} select={setUse} />
        ) : (
          <RedisLab view={redis} select={setRedis} />
        )}
      </Panel>
      <Reading id="82" tab={tab}>
        <>
          <h2>開き直しても「残り1席」のままだった</h2>
          <p>
            受付開始の直後は、多くの人が募集ページを開いて残席数を確認します。残席数を返す <code>seats_left</code>{' '}
            メソッドは席を使っている予約の件数を数え、定員から引いています。開く人が増えるほど、予約を数えるSQLの実行とビューの描画を何度も繰り返します。
          </p>
          <p>
            一度計算した結果を保存しておき、次のリクエストで再利用すれば、この負荷を減らせます。このような仕組みをキャッシュと呼びます。ステージング環境で募集ページにキャッシュを追加し、申し込みのリハーサルをすると、「満員になったのに、何度開き直しても残り1席のままです」という報告が届きました。
          </p>
          <p>
            この章で扱うキャッシュは2種類あります。ブラウザなどがレスポンスを保存するHTTPキャッシュと、Railsが計算結果やHTMLの一部を保存する{' '}
            <code>Rails.cache</code> です。HTTPキャッシュのうち、1人のブラウザが保存する場合から調べます。
          </p>
          <h3>内容が同じなら本文を送らない</h3>
          <p>
            実習では残り1席のときに募集ページを開き、20秒後と70秒後に開き直しています。まず、コントローラーでキャッシュを指定していない場合の結果を見ます。
          </p>
          {show('キャッシュを指定していないページを開き直す', () => setPage({ way: 'plain', happening: 'same' }))}
          <p>
            20秒後のステータスコードは304でした。最初のレスポンスの <code>ETag</code>{' '}
            ヘッダーには、内容を識別する値が入っています。ブラウザは開き直すときに、保存しておいたETagを <code>If-None-Match</code>{' '}
            ヘッダーで送ります。内容が変わっていなければ、サーバーは本文のない304を返し、ブラウザは保存済みのページを表示します。
          </p>
          <p>
            Railsはデフォルトの設定で、レスポンスの本文からETagを計算します。本文の送信量は344バイトから0バイトになりましたが、SQLの本数は1回目と同じで、ビューも描画しています。本文を作り終えないと、ETagを計算できないからです。
          </p>
          <p>
            標準のレイアウトにある <code>csrf_meta_tags</code>{' '}
            は開くたびに違う文字列を出力するので、この記録では外してあります。入れたままだと本文が毎回変わり、デフォルトのETagでは304になりません。
          </p>
          <h3>ビューを描画する前に判定する</h3>
          <p>
            <code>fresh_when</code>{' '}
            を使うと、モデルから作ったETagとブラウザが送ってきた値を比較できます。同じなら、ビューを描画せずに304を返します。
          </p>
          <CodeBlock title={controller} lang="rb" code={extractRegion(pages, 'by_event')} />
          {show('イベントからETagを作り、途中で満員にする', () => setPage({ way: 'by_event', happening: 'booked' }))}
          <p>
            この書き方が「残り1席」のままだった原因です。モデルを渡した場合、ETagは主にIDと <code>updated_at</code>{' '}
            から決まります。最後の1席が予約されると <code>reservations</code>{' '}
            テーブルに行が追加されますが、イベントの <code>updated_at</code>{' '}
            は変わりません。そのためETagも変わらず、70秒後に開いても304を返しています。
          </p>
          <p>残席数を表示するページでは残席数もETagに含めます。</p>
          <CodeBlock title={controller} lang="rb" code={extractRegion(pages, 'by_seats')} />
          {show('残席数もETagに含める', () => setPage({ way: 'by_seats', happening: 'booked' }))}
          <p>
            満員になるとETagが変わり、新しいページを200で返しました。予約を数えるSQLは毎回実行しますが、残席数が同じ間はビューの描画を省略できます。会員の名前も表示するページなら、<code>@account</code>{' '}
            もETagに含めます。含めないと、別の会員でログインし直した後も304が返り、前の会員の名前が表示されます。
          </p>
          <p>
            ETagの判定に使えるメソッドには <code>stale?</code> もあります。引数は <code>fresh_when</code>{' '}
            と同じで、保存済みの内容が古ければ <code>true</code> を返します。JSONを作る処理などを <code>if stale?(@event)</code>{' '}
            の中に書くと、内容が変わったときだけ実行できます。
          </p>
          <h3>有効期限が切れるまで確認しない</h3>
          <p>
            ETagを使っても、変更があったかを確認するリクエストは毎回届きます。リクエストも減らしたい場合は、<code>Cache-Control</code>{' '}
            ヘッダーの <code>max-age</code> で有効期限を指定します。
          </p>
          <CodeBlock title={controller} lang="rb" code={extractRegion(pages, 'for_minute')} />
          {show('60秒間は保存済みのページを使う', () => setPage({ way: 'for_minute', happening: 'booked' }))}
          <p>
            20秒後はリクエストを送らず、保存済みの「残り1席」を表示しました。満員の表示に変わったのは、有効期限が切れた70秒後です。サーバーの負荷は減りますが、有効期限内の変更は画面に反映されません。これはリンクから開き直した場合の結果です。ブラウザの再読み込みボタンを押すと、有効期限内でもサーバーに確認します。
          </p>
          <p>
            申し込みのフォームがあるページで <code>fresh_when</code> や <code>expires_in</code>{' '}
            を使うなら、「共有キャッシュ」の節のように、CSRFトークンを申し込む直前に取得します。保存済みのページには前のセッションのトークンが残っていて、ログインし直した後に申し込むと422になるからです。
          </p>
          <Decision
            label="売り切れた商品の表示"
            hint="通販の商品ページは商品のモデルを fresh_when に渡しています。「売り切れたのに、開き直しても在庫ありと表示される」という問い合わせが届きました。在庫数は商品とは別のテーブルにあります。どう修正しますか。"
            options={[
              [
                '在庫数もETagに含める',
                '在庫数が変わるとETagも変わり、新しいページが返ります。価格やレビューの件数など、ほかにも別のテーブルの値を表示していないかを確認します。',
                true,
              ],
              [
                '商品ページの max-age を短くする',
                'max-age はサーバーに確認せずに保存済みのページを使う秒数です。短くしても、確認したときのETagが同じなら304が返り、「在庫あり」の表示が残ります。',
                false,
              ],
            ]}
          />
        </>
        <SharedCache
          show={show}
          open={(page) => setShared({ ...shared, act: 'open', page })}
          send={(form) => setShared({ ...shared, act: 'send', form })}
        />
        <Cdn show={show} open={setCdn} />
        <>
          <h2>計算した残席数をRails.cacheに保存する</h2>
          <p>
            共有キャッシュから返せるのは、全員に同じ内容を返すページだけです。会員の名前を表示するページなどでも計算を減らせるように、残席数だけをRailsの側で保存し、どの人のリクエストでも使えるようにします。
          </p>
          <CodeBlock title="app/models/event.rb" lang="rb" code={extractRegion(seats, 'timed')} />
          <p>
            第74章で使った <code>Rails.cache.fetch</code>{' '}
            は指定したキーの値がキャッシュにあれば、その値を返します。なければブロックを実行し、結果を保存してから返します。キーは保存した値を読み取るときに指定する名前です。<code>expires_in</code>{' '}
            には有効期限を指定します。どのサーバーからも同じ値を読み取れるように、<code>config.cache_store</code>{' '}
            で保存先にRedisを設定しました。Railsではこの保存先をキャッシュストアと呼びます。
          </p>
          {show('有効期限だけを指定した結果を見る', () => setKey('timed'))}
          <p>
            20秒後に最後の1席が予約されましたが、30秒後の画面は「残り1席」のままです。90秒後には反対に、キャンセルで1席空いたのに「満員です」と表示しています。予約やキャンセルがあってもキャッシュの値は変わらないので、最大で1分間、古い残席数を表示します。
          </p>
          <h3>イベントの更新日時をバージョンにする</h3>
          <p>
            予約があったときに計算し直す方法を2つ試します。1つ目はイベントの更新日時をキャッシュのバージョンとして使う方法です。
          </p>
          <CodeBlock title="app/models/event.rb" lang="rb" code={extractRegion(seats, 'versioned')} />
          <CodeBlock title="app/models/reservation.rb" lang="rb" code={extractRegion(seats, 'touch')} />
          <p>
            キーにモデルを含めると、Railsは <code>updated_at</code>{' '}
            をバージョンとして、値と一緒に保存します。読み取ったときにバージョンが違えば、保存済みの値を使わずに計算し直します。<code>touch: true</code>{' '}
            は予約を追加したり変更したりしたときに、イベントの <code>updated_at</code> も更新する指定です。
          </p>
          {show('更新日時をバージョンにした結果を見る', () => setKey('versioned'))}
          <p>
            予約とキャンセルの後に開いたページにも、正しい残席数を表示しました。その代わり、予約を保存するたびに <code>events</code>{' '}
            テーブルを更新するSQLが1本増えます。
          </p>
          <p>
            ただし、第41章の <code>lock_version</code> がイベントのテーブルにあるときは使いません。<code>touch: true</code> は{' '}
            <code>lock_version</code> も増やすので、同じイベントの予約を2人が同時にキャンセルすると、片方のキャンセルが{' '}
            <code>StaleObjectError</code> になり、保存されません。そのときは次の方法を使います。
          </p>
          <h3>予約のたびにキャッシュを削除する</h3>
          <p>
            2つ目は予約をコミットした後にキャッシュを削除する方法です。次に募集ページを開いた人のリクエストで、残席数を計算し直します。
          </p>
          <CodeBlock title="app/models/reservation.rb" lang="rb" code={extractRegion(seats, 'after')} />
          {show('予約のたびに削除した結果を見る', () => setKey('deleted'))}
          <p>
            この記録ではバージョンを使う方法と同じ残席数を表示しました。ただし、<code>update_all</code>{' '}
            のようにコールバックを実行しない方法で予約を変更すると、どちらの方法でも古い値が残ります。キャッシュの更新が漏れても古い値を使い続けないように、有効期限も指定しておきます。
          </p>
          <h3>値が変わる条件をキーに含める</h3>
          <p>
            <code>Rails.cache</code>{' '}
            に保存した値はどの会員のリクエストからも読み取れます。残席数はイベントごとに違うので、キーにイベントのIDを含めました。会員ごとに違う値を保存するなら、<code>["upcoming", account]</code>{' '}
            のように会員も含めます。含め忘れると、ほかの会員の値を表示します。
          </p>
          <Decision
            label="会議室の空き時間"
            hint="会議室の空き時間を日付ごとに表示するページがあります。rooms/3/slots というキーで5分間キャッシュしたところ、9月2日のページに9月1日の空き時間が表示されました。どのように修正しますか。"
            options={[
              [
                'キーに日付も含める',
                '日付ごとに別の値を保存できます。部署によって見える会議室が違うなら、部署もキーに含めます。',
                true,
              ],
              [
                '有効期限を1分に短くする',
                '別の日の空き時間が表示される時間は1分以内に減りますが、なくなりません。日付の違う値を、同じキーで保存しているからです。',
                false,
              ],
            ]}
          />
        </>
        <>
          <h2>削除したはずの古い残席数が表示された</h2>
          <p>
            予約のたびにキャッシュを削除するように変更し、申し込みのリハーサルをやり直しました。ところが、満員になった後に開いたのに「残り1席」と表示された人がいます。募集ページの表示と申し込みが重なる順序を固定して、原因を調べました。
          </p>
          {show('コミットした後に削除する場合を見る', () => setRace('after'))}
          <p>
            「最初から」を押して1行ずつ進めてください。図の <code>GET</code>、<code>SET</code>、<code>DEL</code>{' '}
            はRedisのコマンドで、それぞれ値を読み取る、保存する、削除するという意味です。募集ページのリクエストは、予約がコミットされる前に残席数を1と計算しました。その値を保存する前に、申し込みのリクエストがコミットとキャッシュの削除を終えています。最後に募集ページのリクエストが古い1を保存したので、次に開いた人にも「残り1席」と表示されます。
          </p>
          <p>コミットする前に削除すれば防げるでしょうか。</p>
          {show('コミットする前に削除する場合を見る', () => setRace('before'))}
          <p>
            今度はキャッシュを削除してからコミットするまでの間に、別の人が募集ページを開きました。コミット前の予約は数えられないので、ここでも古い1が保存されます。
          </p>
          <p>
            どちらの場合も70秒後には「満員です」に変わりました。有効期限を1分にしていたからです。予約のたびに削除していても有効期限を指定するのは、このような古い値を使い続けないためです。
          </p>
          <h3>バージョンが違う値は使われない</h3>
          <p>イベントの更新日時をバージョンにする方法でも、同じ順序で処理を重ねました。</p>
          {show('更新日時をバージョンにする場合を見る', () => setRace('versioned'))}
          <p>
            募集ページのリクエストはここでも古い1を保存しています。ただし、一緒に保存したバージョンは、予約が追加される前の更新日時です。次に開いた人が読み込んだイベントとはバージョンが違うので、保存済みの値を使わずに数え直しました。
          </p>
          <h3>受付の判定にはテーブルの値を使う</h3>
          <p>
            正しい残席数を表示しても、申し込むまでの間に満員になることがあります。そのため、申し込みを受け取ったときにも残席数を確認します。このときにキャッシュの値を使ってよいかを試しました。
          </p>
          <Rows
            label="判定に使った値と結果"
            columns={['キャッシュの値', '実際の残席数', '判定に使った値', '申し込みの結果', '予約の件数']}
            rows={judgeRows}
          />
          <p>
            キャッシュで判定すると、定員の300人を超えて受け付けたり、1席空いているのに満員のエラーを返したりします。第47章の{' '}
            <code>BookingIntake</code> はイベントの行をロックし、<code>reservations</code>{' '}
            テーブルの予約を数えてから受け付けるので、どちらの場合も正しく判定しました。
          </p>
          <p>
            募集ページの残席数が1分ほど古くても、申し込んだときに正しく判定すれば、定員を超えることはありません。そこで募集ページでは、有効期限を1分にするだけの方法を選びました。受付開始の直後は1秒に何件も予約が入るので、予約のたびに数え直す方法では、減らせる計算が少なくなるからです。
          </p>
          <p>
            予約の受付、変更、決済のようにデータを変更する処理では、キャッシュを使わず、テーブルの最新の値で判定します。「残り1席」を見て申し込んだ人が満員のエラーになることはあるので、エラー画面にはほかの人の予約で満員になったことを表示します。
          </p>
          <Decision
            label="図書館の「借りられます」の表示"
            hint="図書館の蔵書検索では「借りられます」という表示を5分間キャッシュしています。窓口で本を貸し出すとき、貸し出せるかどうかをどの値で判定しますか。"
            options={[
              [
                '検索画面と同じキャッシュの値',
                '数分前に別の人が借りた本も、貸し出せると判定されます。1冊の本に、2人分の貸し出しが記録されることがあります。',
                false,
              ],
              [
                'データベースの貸し出し記録',
                '検索画面の表示が古くても、貸し出しの判定は正しくなります。検索画面には「5分前までの情報」と表示しておくと、窓口で借りられなかった理由も説明できます。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>有効期限が切れた直後に同じ計算が重なる</h2>
          <p>
            有効期限を1分にすると、1分ごとに誰かのリクエストが予約を数え直します。アクセスが少なければ、計算するのは1件だけです。しかし、計算が終わる前に別のリクエストが届くと、そのリクエストもキャッシュに有効な値がないと判断し、同じ計算を始めます。
          </p>
          <p>
            有効期限が切れた直後に、20件のリクエストが同時に届く場合を試しました。キャッシュに保存した値は180、実際の残席数は95です。
          </p>
          {show('有効期限だけを指定した場合を見る', () => setRush('timed'))}
          <p>
            20件すべてが予約を数えました。このように、キャッシュの有効期限が切れたときに同じ計算が集中することを、キャッシュスタンピードと呼びます。残席数は短いSQL1本で計算できるので、影響は小さく済みます。一方、集計に数秒かかる場合は、多くのPumaのスレッドとデータベースのコネクションが同じ計算に使われ、ほかのリクエストも待たせることがあります。
          </p>
          <h3>計算が終わるまで古い値を返す</h3>
          <p>1件のリクエストだけが計算し、残りには古い値を返すように変更します。</p>
          <CodeBlock title="app/models/event.rb" lang="rb" code={extractRegion(seats, 'raced')} />
          <p>
            <code>race_condition_ttl</code>{' '}
            を指定すると、期限切れの値を最初に読み取ったリクエストが、その値をあと10秒だけ使えるように保存し直してから計算を始めます。計算中に届いたリクエストにはこの古い値を返します。
          </p>
          {show('race_condition_ttlも指定した場合を見る', () => setRush('raced'))}
          <p>
            計算したのは1件だけで、残りの19件には180を返しました。ただし、この方法が使えるのは、有効期限が切れてから10秒以内の値が残っている場合です。初めてアクセスがあったときや、Redisの再起動で値がなくなった直後は、計算が重なります。
          </p>
          <h3>アクセスが集中する前に計算しておく</h3>
          <p>
            7月10日の12時のように、アクセスが集中する時刻が分かっている場合は、リクエストとは別に計算しておく方法もあります。
          </p>
          <CodeBlock title="app/models/event.rb" lang="rb" code={extractRegion(seats, 'warmed')} />
          <p>
            <code>refresh_seats</code>{' '}
            を1分ごとにジョブで実行し、募集ページでは保存済みの値を読み取ります。値がなければ、その場で予約を数えます。
          </p>
          {show('1分ごとに計算しておいた場合を見る', () => setRush('warmed'))}
          <p>
            20件とも、ジョブが保存した95を表示しました。予約を数えたリクエストはありません。有効期限は計算する間隔より長い5分にしています。ジョブが1回失敗しても、前回の値を表示し続けられます。
          </p>
          <Hint>
            複数のイベントの残席数をまとめて計算すると、有効期限も同時に切れます。<code>expires_in: (60 + rand(20)).seconds</code>{' '}
            のように有効期限をずらすと、計算し直す時刻を分散できます。
          </Hint>
          <Decision
            label="通販の売れ筋ランキング"
            hint="通販のトップページに、集計に8秒かかる売れ筋ランキングを表示しています。キャッシュの有効期限は1時間で、切れるたびに多くの人のページが遅くなります。どのように修正しますか。"
            options={[
              [
                '1時間ごとのジョブで集計し、ページでは結果だけを読み取る',
                'ページを開いた人が集計を待つことはなくなります。ジョブが失敗したときに前回の結果を表示できるように、有効期限は1時間より長くします。',
                true,
              ],
              [
                '有効期限を24時間に延ばす',
                '遅くなるのは1日1回に減りますが、有効期限が切れたときに集計が重なることは変わりません。ランキングも最大1日古くなります。',
                false,
              ],
            ]}
          />
        </>
        <FragmentCache show={show} select={setList} />
        <OldCards show={show} select={setCard} />
        <DeployedCache show={show} select={setDeploy} />
        <>
          <h2>Redisが停止しても募集ページは表示できた</h2>
          <p>
            残席数をRedisに保存するなら、Redisに障害が発生したときの動作も調べておきます。ローカル環境で、Redisを停止した場合と、接続はできても応答しない場合を試しました。
          </p>
          {show('募集ページへの影響を見る', () => setUse('page'))}
          <p>
            どの状態でもステータスコードは200で、残席数も正しく表示されました。RailsのRedis用のキャッシュストアは、Redisのエラーが発生しても例外を発生させず、キャッシュに値がない場合と同じように扱います。そのため、<code>fetch</code>{' '}
            はブロックを実行し、予約を数えた結果を返しました。
          </p>
          <p>
            ただし、Redisが応答しない場合は、表示までに4秒かかっています。Redisの読み取りと書き込みのタイムアウトはデフォルトでそれぞれ1秒です。タイムアウトすると接続し直してもう一度試すので、読み取りに2秒、書き込みに2秒待ちました。Redisのサーバーが故障して接続できないときも、接続のタイムアウトが1秒なので、同じ4秒を待ちます。残席数はMySQLで数えたほうが速いので、3つとも短くします。
          </p>
          <CodeBlock title="config/environments/production.rb" lang="rb" code={extractRegion(spec, 'store')} />
          <p>0.2秒に変更すると、応答しない場合でも0.8秒で表示できました。</p>
          <h3>エラーが画面に出ない障害を検知する</h3>
          <p>
            募集ページは表示できるので、Redisの障害に気づくのが遅れることがあります。キャッシュストアで発生した例外は、Rails 7.0で追加されたエラーレポーター（<code>Rails.error</code>）に通知されます。次のクラスを登録し、ログに出力するようにしました。
          </p>
          <CodeBlock title="config/initializers/cache_errors.rb" lang="rb" code={extractRegion(errors, 'report')} />
          <p>
            <code>source</code> は例外を通知した部品の名前です。Rails 7.1から渡されるので、7.0のアプリでは引数から外し、例外のクラスで判定します。7.1からはキャッシュストアの設定に{' '}
            <code>error_handler:</code> を書くと <code>Rails.error</code>{' '}
            に通知されなくなります。すでに書いてあれば、その処理の中でログに出力します。
          </p>
          <p>
            1回の表示で、読み取りと書き込みの2件が記録されました。この行の数を集計し、続けて発生したときにアラートを出します。
          </p>
          <h3>Redisを使うほかの機能も試す</h3>
          <p>
            Redisが停止したときの動作は機能によって違います。第49章で使った <code>rate_limit</code>{' '}
            はリクエストの回数をキャッシュストアに保存しています。
          </p>
          {show('レート制限への影響を見る', () => setUse('limit'))}
          <p>
            Redisの動作中は1分間に5件まで受け付け、6件目から429を返しました。停止中は回数を数えられないので、8件とも受け付けています。Redisを使わないNginxのレート制限は、第84章で試します。
          </p>
          {show('ジョブの追加への影響を見る', () => setUse('job'))}
          <p>
            Sidekiqのジョブはキューに追加するときに例外が発生しました。第56章の <code>outbound_messages</code>{' '}
            のように、送信予定をMySQLに保存してあれば、Redisが復旧してから送信できます。
          </p>
          <Decision
            label="Redisが停止している間のログイン"
            hint="経費精算のアプリでは、ログインに5回続けて失敗したアカウントを15分間止めています。回数はRails.cacheでRedisに保存しています。Redisが停止し、復旧まで1時間かかる見込みです。社員400人は今日も経費を申請します。どうしますか。"
            options={[
              [
                'Redisが復旧するまで、ログインをすべて止める',
                'パスワードを何度でも試される心配はありませんが、ログインしていない社員は1時間、何もできません。失敗の件数が急に増え、攻撃を受けていると分かったときに選びます。',
                false,
              ],
              [
                'ログインは受け付け、Nginxの制限を厳しくする',
                '回数を数えられない間も、Redisを使わないNginxの制限で、同じ接続元からの試行を減らせます。大勢の社員が同じIPアドレスで接続するオフィスは、この制限から外します。失敗の件数を見続け、急に増えたらログインを止めます。',
                true,
              ],
            ]}
          />
          <p>
            Redisを使う機能は、停止したときの動作を機能ごとに試し、受け付け続けるか止めるかを決めておきます。次の節では、停止していないRedisで、待っていたジョブが失われた例を調べます。
          </p>
        </>
        <Redis show={show} select={setRedis} />
      </Reading>
    </>
  )
}
