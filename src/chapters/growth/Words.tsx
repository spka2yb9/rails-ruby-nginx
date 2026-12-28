import { useState } from 'react'
import type { ChapterProps } from '../../desk'
import { Hint, Reading } from '../../components/Lesson'
import { CodeBlock, extractRegion } from '../../components/code'
import { Panel, usePanel } from '../../components/Lab'
import { Decision, Rows } from '../../components/Workshop'
import { costOf, growthData, msText, num, pageOf, secText, spellingData, wordData } from '../../labs/growth/words'
import {
  CostLab,
  PageLab,
  SpellingLab,
  SyncLab,
  TitlesLab,
  type CostView,
  type PageView,
  type SpellingView,
  type SyncView,
  type TitlesView,
} from './WordsLab'
import wordsIndex from '../../../examples/event_words/add_words_index.rb?raw'
import matching from '../../../examples/event_words/matching.rb?raw'
import searchTextColumn from '../../../examples/event_spelling/add_search_text.rb?raw'
import searchText from '../../../examples/event_spelling/search_text.rb?raw'
import synonyms from '../../../examples/event_spelling/matching.rb?raw'
import eventIndex from '../../../examples/event_index/event_index.rb?raw'
import indexJob from '../../../examples/event_index/index_event_job.rb?raw'

const { build, patterns, like_one, title_first } = wordData
const [fullTextHall, likeHall] = [pageOf('words', '会場'), pageOf('both', '会場')]
const cost = (size: '50000' | '500000', range: 'all' | 'upcoming') => {
  const { ms, count } = costOf(size, range, '天文', 'like')
  return ms + count
}
const slashed = (sql: string) => sql.replaceAll('\\"', '"')

export function Words({ tab }: ChapterProps) {
  const { panel, show } = usePanel()
  const [page, setPage] = useState<PageView>({ way: 'name', word: '土星' })
  const [titles, setTitles] = useState<TitlesView>({ input: '星', shape: 'quoted', kind: 'default' })
  const [spelling, setSpelling] = useState<SpellingView>({ rule: 'utf8mb4_0900_ai_ci', comparison: 'like' })
  const [sync, setSync] = useState<SyncView>({ scene: 'stopped', guard: 'off' })
  const [scale, setScale] = useState<CostView>({ size: '500000', range: 'all', word: '天文' })
  return (
    <>
      <Panel ref={panel}>
        {tab === 0 ? (
          <PageLab view={page} select={setPage} />
        ) : tab === 1 ? (
          <TitlesLab view={titles} select={setTitles} />
        ) : tab === 2 ? (
          <SpellingLab view={spelling} select={setSpelling} />
        ) : tab === 3 ? (
          <SyncLab view={sync} select={setSync} />
        ) : (
          <CostLab view={scale} select={setScale} />
        )}
      </Panel>
      <Reading id="81" tab={tab}>
        <>
          <h2>「星」で検索しても天体観測会が見つからない</h2>
          <p>
            募集ページの検索欄に「星」と入力した人から、「夜の天体観測会が見つからない」と問い合わせがありました。検索に使っているのは第46章で主催者の画面のために作った{' '}
            <code>EventSearch</code>{' '}
            で、調べるのはイベント名と解説員の名前だけです。このイベントの名前に「星」という文字はなく、説明文に「望遠鏡で月と土星を見ます」と書かれていました。
          </p>
          <p>
            説明文も検索すれば見つかりますが、心配なのは件数です。サービスを使う主催者が増え、過去の分も含めるとイベントは5万件になりました。本番環境に近い件数のデータで、MySQLが何行を読むかを調べます。
          </p>
          <p>
            1文字の「星」には別の問題もあるので、次の節で扱います。この節では説明文に書かれている「土星」で調べます。実習は、イベント名を <code>LIKE</code> で調べた結果です。開始日時の新しい順に20件まで表示します。1件も見つからず、5万行をすべて読みました。
          </p>
          {show('説明文も LIKE で調べる', () => setPage({ way: 'both', word: '土星' }))}
          <p>
            説明文も条件に加えると{num(pageOf('both', '土星').found)}
            件が見つかり、夜の天体観測会も含まれていました。読んだのは{num(pageOf('both', '土星').rows)}行です。<code>starts_at</code>{' '}
            のインデックスを使って新しい順に読み、条件に合う20件がそろったところで読み終えています。
          </p>
          {show('「天文」を探す', () => setPage({ way: 'both', word: '天文' }))}
          <p>
            「天文」を含むイベントはありません。20件がそろわないので、今度は最後の行まで読みました。<code>'%天文%'</code>{' '}
            のような部分一致では、見つかる件数の少ない語ほど多くの行を読みます。
          </p>
          <h3>インデックスを使える条件</h3>
          <p>
            <code>title</code> にインデックスを張り、<code>%</code> の位置を変えて調べました。<code>type</code> は{' '}
            <code>EXPLAIN</code> の結果です。<code>range</code> は範囲を絞って読むこと、<code>ALL</code>{' '}
            はすべての行を読むことを表します。
          </p>
          <Rows
            label="% の位置と読んだ行"
            columns={['title の条件', 'type', '読んだ行', '見つかった件数']}
            rows={Object.entries(patterns).map(([pattern, r]) => [`LIKE '${pattern}'`, r.type, num(r.rows), num(r.found)])}
          />
          <p>
            インデックスには、イベント名が先頭の文字から順に並んでいます。「天体」で始まる名前は1か所にまとまっているので、そこだけを読めました。名前の途中に「天体」がある行は、離れた場所に散らばっています。
            <code>%</code> で始まる条件では、インデックスがあっても範囲を絞り込めません。
          </p>
          <h3>語から行を探すFULLTEXTインデックス</h3>
          <p>
            文章の途中にある語を探すために、MySQLにはFULLTEXTインデックスがあります。文章を短い語に分け、それぞれの語がどの行にあるかを保存するインデックスです。語から行を探すこのようなデータを転置インデックスと呼び、転置インデックスを使った検索を全文検索と呼びます。
          </p>
          <p>
            英語の文章はスペースで語に分けられますが、日本語には語の区切りがありません。そこで、MySQLに付属するngramパーサーを使い、文章を連続する2文字ずつに分けます。「夜の天体観測会」なら、「夜の」「の天」「天体」「体観」「観測」「測会」の6つを登録します。「観測」という語には「流星群の観測会」の行も登録されるので、「観測」で検索すると両方の行が見つかります。
          </p>
          <CodeBlock title="db/migrate/…_add_words_index_to_events.rb" lang="rb" code={extractRegion(wordsIndex, 'migration')} />
          <p>
            <code>add_index</code> にも <code>type: :fulltext</code>{' '}
            というオプションがありますが、パーサーは指定できないので、<code>execute</code> でSQLを実行します。
            <code>WITH PARSER ngram</code>{' '}
            を付けないと、スペースなどで区切られた部分がまとめて1つの語になり、「天体」では見つかりません。
          </p>
          {show('全文検索で「天文」を探す', () => setPage({ way: 'words', word: '天文' }))}
          <p>
            検索するときは、<code>MATCH</code> にカラムを、<code>AGAINST</code>{' '}
            に探す語を渡します。「天文」という語はインデックスに登録されていないので、1行も読まずに0件と分かりました。「土星」に変えると、見つかった
            {num(pageOf('words', '土星').rows)}行だけを読みます。
          </p>
          <p>
            <code>MATCH</code> のカラムはインデックスと同じ組み合わせにします。<code>MATCH(title)</code>{' '}
            と書くと「{wordData.mismatch}」というエラーになりました。<code>AGAINST</code> の <code>"</code> と{' '}
            <code>IN BOOLEAN MODE</code> は次の節で説明します。
          </p>
          <h3>「会場」では LIKE のほうが速い</h3>
          <p>
            全文検索に変えても、速くなるとは限りません。「道具は会場で貸し出します」のように、説明文に「会場」と書かれたイベントは
            {num(fullTextHall.found)}件あります。
          </p>
          {show('全文検索で「会場」を探す', () => setPage({ way: 'words', word: '会場' }))}
          <p>
            全文検索では、見つかった{num(fullTextHall.rows)}
            行をすべて読み、開始日時の順に並べ替えてから20件を選びました。かかった時間は{msText(fullTextHall.ms)}です。
            <code>LIKE</code> なら新しい順に{num(likeHall.rows)}行を読んだところで20件がそろい、{msText(likeHall.ms)}で終わりました。
          </p>
          <p>
            <code>LIKE '%…%'</code>{' '}
            を見つけただけでは、全文検索に変える理由になりません。よく検索される語で <code>EXPLAIN ANALYZE</code>{' '}
            を実行し、読んだ行数と見つかった件数を比べてから決めます。
          </p>
          <h3>インデックスの追加中は申し込みも待つ</h3>
          <p>
            5万件のテーブルにFULLTEXTインデックスを追加すると、{secText(build.ms)}かかりました。その間もほかのコネクションからの{' '}
            <code>SELECT</code> は{msText(build.read)}で終わっています。一方、<code>UPDATE</code> と <code>SELECT … FOR UPDATE</code>{' '}
            は{secText(build.lock)}待ちました。予約の受付処理は <code>event.with_lock</code>{' '}
            でイベントの行をロックするので、申し込みも同じだけ待つことになります。
          </p>
          <p>
            第70章で調べた普通のインデックスは、<code>LOCK=NONE</code>{' '}
            を指定すると、書き込みを受け付けながら追加できました。FULLTEXTインデックスに指定すると、次のエラーになります。
          </p>
          <CodeBlock title="FULLTEXTインデックスに LOCK=NONE を指定した結果" lang="txt" code={build.refused.replace(' Try ', '\nTry ')} />
          <p>
            本番環境のデータを復元したDBで所要時間を測り、申し込みの少ない時間帯に実行します。待たせられないほど時間がかかるなら、第83章で扱う、コピーしたテーブルと入れ替える方法を検討します。
          </p>
          <h3>schema.rb にはngramの指定が残らない</h3>
          <p>
            マイグレーションを実行すると、<code>db/schema.rb</code> には次の行が追加されます。
          </p>
          <CodeBlock title="db/schema.rb（追加された行）" lang="rb" code={wordData.schema[0]} />
          <p>
            <code>ngram</code>{' '}
            の指定がありません。このファイルから作ったDBでは「天体」で検索しても夜の天体観測会が見つかりませんでした。CIのテスト用のDBも{' '}
            <code>schema.rb</code> から作るので、本番環境とは違う結果になります。
          </p>
          <p>
            <code>config/application.rb</code> に <code>config.active_record.schema_format = :sql</code> と書くと、Railsは{' '}
            <code>schema.rb</code> の代わりに <code>db/structure.sql</code> を使います。<code>mysqldump</code>{' '}
            でテーブルの定義をSQLのまま書き出したファイルなので、<code>WITH PARSER ngram</code>{' '}
            も残ります。ファイルを書き出す開発環境には <code>mysqldump</code>、ファイルからDBを作るCIには <code>mysql</code>{' '}
            のコマンドをインストールしておきます。
          </p>
          <Decision
            label="商品コードの検索"
            hint="倉庫の商品は30万件あります。担当者は商品コードの先頭の4文字で商品を探しますが、検索条件は LIKE '%A102%' になっていて、毎回30万行を読んでいます。どう修正しますか。"
            options={[
              [
                '% を後ろだけに付けて、商品コードのインデックスを使う',
                '先頭の4文字で読む範囲が決まり、インデックスを新しく追加する必要もありません。商品コードの途中の文字で探す人がいると見つからなくなるので、変更する前に、実際に入力された値を調べます。',
                true,
              ],
              [
                '商品コードにFULLTEXTインデックスを追加する',
                '途中の文字からも探せます。その代わり、商品を登録するたびに、分けた語もインデックスに書き込みます。先頭の文字で探す人だけなら、追加したインデックスの更新とストップワードの設定を続ける理由がありません。',
                false,
              ],
            ]}
          />
        </>
        <>
          <h2>全文検索に変えると「星」が0件になった</h2>
          <p>
            ステージング環境で <code>EventSearch</code>{' '}
            の条件を全文検索に変えると、「星」や「AI」で検索しても1件も表示されなくなりました。実習では名前の違う9件のイベントについて、インデックスに登録された語と検索の結果を調べます。
          </p>
          <p>
            最初に探しているのは「星」です。「星空観察会」から登録された語は「星空」「空観」「観察」「察会」で、「星」という1文字の語はありません。
          </p>
          {show('「星*」と書いて探す', () => setTitles({ input: '星', shape: 'star', kind: 'default' }))}
          <p>
            語の後ろに <code>*</code>{' '}
            を付けると、その文字で始まる語を探します。「星群」を含む「流星群の観測会」は見つかりましたが、「夏の流れ星」から登録されたのは「れ星」なので見つかりません。2文字ずつ登録したインデックスでは、1文字の検索に漏れが出ます。
          </p>
          <h3>英字の語が登録されていない</h3>
          <p>「AI」は2文字なのに見つかりませんでした。</p>
          {show('「AI」を探す', () => setTitles({ input: 'AI', shape: 'quoted', kind: 'default' }))}
          <p>
            「AI入門」から登録されたのは「入門」だけです。MySQLは <code>a</code> や <code>is</code>{' '}
            のように多くの英文に含まれる語をストップワードと呼び、全文検索の対象から除きます。ngramパーサーはストップワードを含む語も除くので、
            <code>a</code> と <code>i</code> を含む「ai」は登録されませんでした。
          </p>
          {show('「Rails」を探す', () => setTitles({ input: 'Rails', shape: 'quoted', kind: 'default' }))}
          <p>
            「Rails」は「ra」「ai」「il」「ls」に分けられ、残ったのは「ls」だけです。そのため、同じ「ls」を含む「Bells演奏会」も表示されました。ストップワードを使わないように、MySQLの設定を変えます。
          </p>
          <CodeBlock title="MySQLの設定ファイル（my.cnf）" lang="txt" code={'[mysqld]\ninnodb_ft_enable_stopword = OFF'} />
          {show('ストップワードなしのインデックスで「Rails」を探す', () => setTitles({ input: 'Rails', shape: 'quoted', kind: 'all' }))}
          <p>
            設定を変えた後に作成したインデックスでは、「Rails勉強会」だけが見つかります。作成済みのインデックスは設定を変えても元のままなので、作り直します。先に削除すると、作り終わるまで検索がエラーになります。別の名前で追加してから、前のものを削除してください。この設定は{' '}
            <code>structure.sql</code> にも残りません。開発環境とCIのMySQLにも同じ設定を書いておきます。
          </p>
          <h3>自然言語モードとブールモード</h3>
          <p>
            <code>AGAINST</code> には検索の種類を指定できます。何も指定しないと、自然言語モードになります。
          </p>
          {show('「天体観測会」を自然言語モードで探す', () => setTitles({ input: '天体観測会', shape: 'natural', kind: 'all' }))}
          <p>
            自然言語モードは検索語から分けた「天体」「体観」「観測」「測会」のうち、どれか1つでも含むイベントを、関連の強い順に返します。「流星群の観測会」も「観測」と「測会」を含むので、結果に入りました。
          </p>
          {show('ブールモードに変える', () => setTitles({ input: '天体観測会', shape: 'plain', kind: 'all' }))}
          <p>
            <code>IN BOOLEAN MODE</code> を付けたブールモードでは、分けた語が続けて並ぶイベントだけが見つかります。ただし、<code>+</code>、
            <code>-</code>、<code>*</code>、かっこなどの記号は条件を組み合わせる演算子として扱われます。
          </p>
          {show('「(天体」をブールモードで探す', () => setTitles({ input: '(天体', shape: 'plain', kind: 'all' }))}
          <p>
            かっこが1つ混ざっただけで0件になりました。<code>"</code>{' '}
            で囲むと、その中の記号は演算子として扱われません。この書き方で、ユーザーの入力から検索条件を作ります。
          </p>
          <CodeBlock title="app/models/event.rb" lang="rb" code={extractRegion(matching, 'matching')} />
          <p>
            入力をスペースで区切り、語ごとに <code>"</code> で囲みました。先頭の <code>+</code>{' '}
            は「この語を必ず含む」という指定です。正規表現の <code>{'\\p{L}'}</code> は文字、<code>{'\\p{N}'}</code>{' '}
            は数字に一致します。「星」や「C++」のように、文字か数字が2つ続かない語は <code>LIKE</code> で調べます。
          </p>
          <p>
            <code>%( )</code> を使うと、<code>"</code> を含む文字列をエスケープせずに書けます。最後の <code>reduce</code>{' '}
            は <code>events</code> から始めて、短い語の数だけ <code>where</code>{' '}
            を続けて呼び出します。短い語が2つなら、<code>LIKE</code> の条件が2つ付きます。
          </p>
          <p>
            5万件のうち、「星」を含むイベントは{num(like_one.found)}件です。<code>LIKE</code>{' '}
            で最初の20件を取得するために読んだのは{num(like_one.rows)}行でした。見つからない文字でも、最初の節の「天文」と同じように、0.2秒もかからずに全部の行を読み終わります。この件数なら、1文字の語に{' '}
            <code>LIKE</code> を使っても困りません。
          </p>
          <h3>1文字ずつ登録する設定</h3>
          <p>
            MySQLの <code>ngram_token_size</code>{' '}
            を1にすると、1文字ずつ登録され、「星」も全文検索で見つかります。その代わり、「会場」は「会」と「場」に分かれ、2つが続けて並ぶ行を探すことになります。同じ5万件から「会場」を探す時間は、
            {msText(fullTextHall.ms)}から{msText(wordData.single.pages['会場'].ms)}に延びました。
          </p>
          <p>
            この値はMySQLの起動時にしか指定できず、ngramを使うすべてのインデックスに適用されます。値を変えて再起動すると、それまで見つかっていた「天体」まで0件になり、インデックスを作り直すまで見つかりませんでした。
          </p>
          <h3>「京都」で「東京都」が見つかる</h3>
          <p>
            ngramで調べるのは文字の並びです。「京都」で探すと「東京都の歴史を歩く」も見つかり、「AI」で探すと、「Rails勉強会」も「rails」の中に「ai」があるので見つかります。どちらも <code>LIKE</code> の部分一致と同じ結果です。単語の区切りで探す方法は最後の節で説明します。
          </p>
          <h3>全文検索のテスト</h3>
          <p>
            全文検索で見つかるのは、コミットした行だけです。トランザクションの中でイベントを1件追加して調べると、<code>LIKE</code>{' '}
            では見つかり、<code>MATCH</code> では0件でした。第52章で見たとおり、テストで作成したデータはコミットせずにロールバックするので、このままでは全文検索のテストが失敗します。該当するテストだけ{' '}
            <code>self.use_transactional_tests = false</code> と書き、作成したデータは <code>after</code> で削除します。
          </p>
          <Decision
            label="1文字の検索が多いサイト"
            hint="飲食店を紹介するサイトに30万件の店があります。検索語の3割は「麺」や「丼」のような1文字です。1文字の語をどのように探しますか。"
            depends="よく入力される1文字の語で、LIKE の検索にかかる時間を測って決めます。遅い語が多いなら、MySQLを再起動できる日を確かめてから、1文字ずつ登録します。"
            options={[
              [
                '1文字の語だけを LIKE で調べる',
                'MySQLの設定を変えずに済みます。多くの店に含まれる語なら、20件がそろったところで読み終わります。めったに使われない文字では30万行を読むので、よく入力される1文字の語で時間を測っておきます。',
                true,
              ],
              [
                'ngram_token_size を1にして、1文字ずつ登録する',
                'どの文字でも、含まれる店だけを読みます。一方、2文字以上の語は1文字ずつ探してから並び順を調べるので、遅くなることがあります。MySQLを再起動してからインデックスを作り直すまでの間、検索をどうするかも決めます。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>「ガイド」で「ｶﾞｲﾄﾞ」が見つからない</h2>
          <p>
            主催者が半角カタカナで登録した「町歩きｶﾞｲﾄﾞ養成講座」は、「ガイド」と入力しても見つかりません。反対に、「パン」を探した人には「ハンドベル演奏会」が表示されていました。
          </p>
          <p>
            どの文字を同じとみなすかは、第33章で扱った照合順序で決まります。実習では同じ語として見つけたい5組と、別の語として扱いたい2組を調べます。最初の表はMySQL
            8.4のデフォルトの照合順序で <code>LIKE</code> を使った結果です。
          </p>
          <p>
            <code>utf8mb4_0900_ai_ci</code> の <code>ai</code> は濁点やアクセント記号の違いを、<code>ci</code>{' '}
            は大文字と小文字の違いを区別しないという意味です。濁点や半濁点の違いを区別しないので、「パン」と「ハン」も同じ語とみなされました。
          </p>
          {show('= で比べる', () => setSpelling({ rule: 'utf8mb4_0900_ai_ci', comparison: 'equal' }))}
          <p>
            <code>=</code> では、「ガイド」と「ｶﾞｲﾄﾞ」も同じ語になります。半角の「ｶﾞ」は「ｶ」と濁点の2文字です。<code>=</code>{' '}
            は文字列全体を比べますが、<code>LIKE</code>{' '}
            は1文字ずつ比べるので、「ガ」の1文字と「ｶﾞ」の2文字は一致しません。<code>=</code>{' '}
            で一致した語が <code>LIKE</code> でも見つかるとは限らないということです。
          </p>
          {show('日本語用の照合順序で LIKE を使う', () => setSpelling({ rule: 'utf8mb4_ja_0900_as_cs', comparison: 'like' }))}
          <p>
            <code>as</code> と <code>cs</code>{' '}
            が付いた照合順序は、濁点の有無も大文字と小文字も区別します。「パン」と「ハン」は別の語になりましたが、今度は「rails」で「Rails勉強会」が見つかりません。
            <code>utf8mb4_bin</code> は文字コードが違う文字をすべて区別するので、見つけたい5組が1組も見つからなくなります。この3つの照合順序ではどれを選んでも、7組すべてが期待どおりにはなりませんでした。
          </p>
          <h3>表記をそろえた検索用のカラム</h3>
          <p>そこで、イベント名と説明文の表記をそろえ、検索にだけ使うカラムへ保存します。</p>
          <CodeBlock
            title="db/migrate/…_add_search_text_to_events.rb"
            lang="rb"
            code={extractRegion(searchTextColumn, 'migration')}
          />
          <p>
            <code>events</code> は申し込みのたびに使うテーブルなので、第70章のように <code>lock_wait_timeout</code>{' '}
            を5秒にしてから追加します。
          </p>
          <CodeBlock title="app/models/search_text.rb" lang="rb" code={extractRegion(searchText, 'normalize')} />
          <p>
            <code>unicode_normalize(:nfkc)</code>{' '}
            は、半角カタカナを全角に、全角の英数字を半角に変えるRubyのメソッドです。複数の表記がある文字を1つの表記に変えることを、文字の正規化と呼びます。続けて{' '}
            <code>downcase</code> で小文字に、<code>tr</code>{' '}
            でカタカナをひらがなに変えます。違いをなくした後の文字をそのまま比べるので、照合順序は <code>utf8mb4_bin</code>{' '}
            にしました。
          </p>
          <CodeBlock title="app/models/event.rb" lang="rb" code={extractRegion(searchText, 'save')} />
          {show('表記をそろえたカラムを LIKE で調べる', () => setSpelling({ rule: 'normalized', comparison: 'like' }))}
          <p>
            検索語も同じ <code>SearchText.normalize</code>{' '}
            で変えてから比べると、7組すべてが期待どおりになりました。全文検索を使う場合は、FULLTEXTインデックスも <code>search_text</code>{' '}
            に作成します。
          </p>
          <p>
            <code>before_save</code> が実行されるのは、イベントを保存するときだけです。すでにあるイベントの <code>search_text</code> は{' '}
            <code>NULL</code> なので、第70章のバックフィルと同じように少しずつ更新します。検索するカラムを{' '}
            <code>search_text</code> に変えるのは、全部のイベントを更新した後です。<code>update_all</code>{' '}
            もコールバックを実行しません。<code>update_all</code> で名前を「昼の天体観測会」に変えると、「昼の」では見つからず、変更前の「夜の」で見つかりました。
          </p>
          <h3>解説員の名前も検索用のカラムに入れる</h3>
          <p>
            第46章の検索ではイベント名と解説員の名前を <code>or</code> でつないでいました。<code>MATCH</code> と解説員の条件を{' '}
            <code>or</code>{' '}
            でつなぐと、FULLTEXTインデックスは使われず、{num(wordData.either.rows)}行をすべて読みました。解説員の名前も{' '}
            <code>search_text</code>{' '}
            に含めておけば、1つの条件で探せます。その場合は、解説員の名前や担当が変わったときにも <code>search_text</code>{' '}
            を更新します。
          </p>
          <h3>「天文」で天体観測会を探す</h3>
          <p>
            表記をそろえても、「天文」では夜の天体観測会が見つかりません。名前にも説明文にも「天文」と書かれていないからです。同じ意味で使われる語を同義語と呼びます。検索するときに同義語も加え、どちらかを含むイベントを探します。
          </p>
          <CodeBlock title="app/models/event.rb" lang="rb" code={extractRegion(synonyms, 'matching')} />
          <p>
            <code>SYNONYMS</code>{' '}
            には、入力する語も一緒に探す語も表記をそろえた後の形で書きます。1文字の語や「C++」を{' '}
            <code>LIKE</code>{' '}
            で調べる部分は、前の節と同じです。ブールモードのかっこの中に語を並べると、どれか1つを含む行が見つかります。「天文　望遠鏡」という入力は次の条件になり、夜の天体観測会が見つかりました。
          </p>
          <CodeBlock title="「天文　望遠鏡」から作られた条件" lang="sql" code={slashed(spellingData.sql)} />
          <p>
            検索のたびに、検索語と見つかった件数を <code>search_logs</code>{' '}
            というテーブルに保存しています。どの語を同義語にするかは、ここで0件だった語を調べて決めます。検索語には人の名前や電話番号が含まれることもあるので、会員IDは一緒に保存しません。いつまで残すかは第83章で、テーブルの大きさを調べてから決めます。
          </p>
          <Hint>
            「髙橋」と「高橋」のような漢字の違いは、<code>unicode_normalize</code>{' '}
            ではそろいません。漢字とひらがなも別の文字のままです。人の名前を探す画面では読み仮名のカラムを用意し、一緒に検索します。
          </Hint>
          <Decision
            label="部品の品番の表記"
            hint="部品の品番は「AB-12」ですが、注文する人は「ab12」や「ＡＢ－１２」とも入力します。品番のカラムにはユニークインデックスがあります。どのように検索しますか。"
            options={[
              [
                '品番のカラムの照合順序を変える',
                '大文字と小文字、全角と半角は同じ文字として比べられます。ハイフンの有無は照合順序ではそろわないので、「ab12」では見つかりません。ユニークインデックスの判定も変わり、すでにある品番と重複することがあります。',
                false,
              ],
              [
                '英数字だけを残した検索用のカラムを追加する',
                '入力も同じ方法で変換すると、3つの書き方がどれも「ab12」になります。元の品番は表示や伝票に使えます。「AB-12」と「A-B12」のように別の部品が同じ値になることがあるので、見つかった部品を一覧で選べるようにします。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>変えたはずのイベント名で検索できない</h2>
          <p>
            「カメラで検索したときは、名前に『カメラ』があるイベントを先に表示してほしい」という要望もありました。そこで、検索語との関連の強さを点数にし、点数の高い順に並べられるOpenSearchを、ステージング環境で試します。
          </p>
          <p>
            OpenSearchやElasticsearchのように、検索のために作られたデータベースを検索エンジンと呼びます。イベントをJSONに変えて登録し、その1件分をドキュメントと呼びます。MySQLのインデックスとは別のものですが、ドキュメントの保存先もインデックスと呼びます。MySQLではテーブルに当たります。
          </p>
          <p>
            ところが、主催者が名前を「夜の天体観測会（追加募集）」に変えた後、「追加募集」で検索しても見つかりませんでした。イベントを保存した直後にOpenSearchへ送信していましたが、そのときOpenSearchは停止していました。実習の図はこのときの順番です。
          </p>
          <p>
            MySQLとOpenSearchは別のサーバーなので、1つのトランザクションでは更新できません。送信に失敗しても、MySQLの変更は残ります。
          </p>
          {show('ジョブで送信する', () => setSync({ scene: 'stopped', guard: 'on' }))}
          <p>
            送信をジョブに移すと、主催者には保存した結果をすぐに表示できます。失敗したジョブは間隔を空けてリトライされ、OpenSearchが起動した後に新しい名前が保存されました。
          </p>
          <CodeBlock title="app/models/event.rb" lang="rb" code={extractRegion(indexJob, 'callback')} />
          <CodeBlock title="app/jobs/index_event_job.rb" lang="rb" code={extractRegion(indexJob, 'job')} />
          <p>
            ジョブにはイベントのIDだけを渡します。実行するときにMySQLから読むので、リトライが遅れても、その時点の内容を送信できます。イベントが削除されていれば、ドキュメントも削除します。
            <code>Faraday</code>{' '}
            はOpenSearchのgemがHTTPの通信に使っているgemで、接続できないと <code>Faraday::Error</code> の例外が発生します。
          </p>
          <h3>順番が入れ替わった更新</h3>
          <p>
            主催者が名前を続けて2回変えると、2つのジョブが別のスレッドで同時に実行されることがあります。
          </p>
          {show('2回続けて変更し、バージョンを付けない', () => setSync({ scene: 'order', guard: 'off' }))}
          <p>
            先に始まったジョブは1回目の変更を読んだ後で遅れました。その間に次のジョブが2回目の内容を送信し、遅れて届いた1回目の内容で上書きされています。
          </p>
          {show('lock_version を付ける', () => setSync({ scene: 'order', guard: 'on' }))}
          <CodeBlock title="app/models/event_index.rb（保存と削除）" lang="rb" code={extractRegion(eventIndex, 'save')} />
          <p>
            <code>lock_version</code>{' '}
            は第41章の楽観的ロックで使った、更新のたびに1増えるカラムです。この値をドキュメントのバージョンとして渡し、
            <code>version_type</code> を <code>external</code>{' '}
            にすると、OpenSearchは保存済みのバージョンより大きいときだけ保存します。1回目の内容は409になり、新しい名前が残りました。
            <code>CONFLICT</code>{' '}
            は、409のときにgemが発生させる例外のクラスを入れた定数です。新しい内容がすでに保存されているので、受け取った後は何もしません。
          </p>
          <h3>作り直しとエイリアス</h3>
          <p>
            日本語の分け方や登録する項目を変えるときは、OpenSearchのインデックスを作り直します。作り直す間も検索できるように、<code>events_v2</code>{' '}
            という新しいインデックスにすべてのイベントを登録してから切り替えます。Railsが指定する <code>events</code>{' '}
            は、インデックスに付けた別名です。これをエイリアスと呼び、どのインデックスを指すかを変えられます。
          </p>
          {show('作り直している間に名前を変更する', () => setSync({ scene: 'rebuild', guard: 'off' }))}
          <p>
            登録が終わってから切り替えるまでの間に、主催者が名前を変えました。ジョブの送信先は、まだエイリアスが指していた{' '}
            <code>events_v1</code> です。切り替えた後の <code>events_v2</code> には、前の名前が残っています。
          </p>
          {show('切り替えた後に再送する', () => setSync({ scene: 'rebuild', guard: 'on' }))}
          <CodeBlock title="app/models/event_index.rb（作り直し）" lang="rb" code={extractRegion(eventIndex, 'rebuild')} />
          <p>
            コードを省略した <code>SETTINGS</code> には項目の型と日本語の分け方を書いてあります。<code>import</code>{' '}
            は渡したイベントをまとめて登録するメソッドです。登録を終えたら、切り替える前に件数を比べます。登録に失敗したインデックスに切り替えると、検索結果が減るからです。
          </p>
          <p>
            切り替えた後は、作り直しを始めた時刻より後に更新されたイベントをもう一度送信します。同じ内容がすでに保存されていれば409になるだけなので、重ねて送信しても構いません。ただし、作り直している間に削除されたイベントは、この再送では消えません。次に説明する毎晩の比較で見つけます。
          </p>
          <h3>送信されなかった変更を探す</h3>
          <p>
            <code>update_all</code>、<code>delete_all</code>、<code>insert_all</code> は <code>after_commit</code>{' '}
            を実行しません。Redisに接続できなければ、ジョブの登録も失敗します。そこで毎晩、MySQLとOpenSearchのIDとバージョンを1,000件ずつ比べます。コールバックを実行せずにイベントを1件ずつ変更、削除、追加してから比べると、3件とも違いが見つかりました。違いのあるイベントはもう一度送信します。
          </p>
          <p>
            変更を見つけられるのは、<code>lock_version</code> も増えている場合だけです。<code>update_all(title: "…")</code>{' '}
            のようにハッシュで渡すと、Railsは <code>lock_version</code> も1増やします。<code>update_columns</code>{' '}
            や、SQLを文字列で渡した <code>update_all</code> では増えないので、一緒に <code>lock_version</code>{' '}
            も増やします。
          </p>
          <p>
            翌日まで待てない検索なら、第56章のアウトボックスを使います。送信待ちの行をイベントの変更と同じトランザクションで保存しておけば、ジョブを登録できなくても、後から探して送信できます。
          </p>
          <h3>表示する内容はMySQLから読む</h3>
          <p>OpenSearchから受け取るのはイベントのIDだけにして、画面に表示する名前や残席数はMySQLから読みます。</p>
          <CodeBlock title="app/models/event_index.rb（検索）" lang="rb" code={extractRegion(eventIndex, 'search')} />
          <p>
            <code>multi_match</code> は複数の項目から探す検索で、<code>type: "phrase"</code>{' '}
            を付けると、分けた語が続けて並ぶドキュメントだけが見つかります。<code>title^3</code>{' '}
            はイベント名に一致したときの点数を3倍にする指定です。<code>_source: false</code>{' '}
            を付けたので、ドキュメントの内容は返されず、IDと点数が届きます。
          </p>
          <p>
            「カメラ」で検索すると、最初の20件はすべて、名前に「カメラ」を含むイベントになりました。
            <code>in_order_of</code> は渡したIDの順番に並べて取得するメソッドです。
          </p>
          <p>
            保存したドキュメントを検索できるようになるまでには、デフォルトの設定で1秒ほどかかります。保存した直後に検索すると0件でした。主催者が保存した後に開くページは、検索結果ではなくMySQLから読んだイベントの詳細にします。
          </p>
          <Decision
            label="検索結果に表示する在庫"
            hint="通販サイトは商品を検索エンジンにも登録しています。売り切れた商品が検索結果に「在庫あり」と表示されました。どう修正しますか。"
            options={[
              [
                '在庫数が変わるたびに、ドキュメントも更新する',
                '注文のたびに送信が増え、送信が遅れている間は、売り切れた商品がまた「在庫あり」と表示されます。「在庫あり」で絞り込む検索が必要なら、在庫がなくなったときと入荷したときだけ更新する方法もあります。',
                false,
              ],
              [
                '検索エンジンからはIDだけを受け取り、在庫数はMySQLから読む',
                '表示する在庫数はいつもMySQLと同じになります。1ページ分の商品は1回のSQLで読めます。売り切れた商品を結果から除くと、20件の予定が18件になるようなことがあるので、「売り切れ」と表示して残すかどうかも決めます。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>検索エンジンを本番環境にも追加するか</h2>
          <p>
            検索エンジンを追加すると、管理するサーバーが増え、同期の失敗も監視することになります。本番環境に追加する前に、MySQLだけでは足りない理由があるかを調べます。実習の時間は最初の20件を取得するSQLと、見つかった件数を数えるSQLの合計です。
          </p>
          <p>
            最初の表示は、イベントが50万件に増えたと仮定して、「天文」を探した結果です。<code>LIKE</code>{' '}
            では、今の5万件なら{msText(cost('50000', 'all'))}で終わる検索に{secText(cost('500000', 'all'))}
            かかりました。すべての行を読むので、イベントが増えるほど時間が延びます。
          </p>
          {show('これから開くイベントだけを検索する', () => setScale({ size: '500000', range: 'upcoming', word: '天文' }))}
          <p>
            募集ページで探すのは、これから申し込めるイベントです。開始日時の条件を加えると、調べる行は
            {num(growthData.sizes['500000'].upcoming)}行に減り、{msText(cost('500000', 'upcoming'))}
            で終わりました。過去のイベントを読んでいたことが、遅くなる一番の原因でした。
          </p>
          {show('今と同じ5万件で検索する', () => setScale({ size: '50000', range: 'upcoming', word: '天文' }))}
          <p>
            今の件数なら、<code>LIKE</code> でも{msText(cost('50000', 'upcoming'))}
            です。検索の方法を変える前に、範囲を絞ってもよいかと、何秒以内に表示することを目標にするかを、画面を使う人と決めます。
          </p>
          <h3>3つの方法を選ぶ条件</h3>
          <p>MySQLで範囲を絞る方法から順に検討し、足りない理由があるときだけ次の方法に進みます。</p>
          <Rows
            label="検索の方法と選ぶ条件"
            columns={['方法', '選ぶ条件', '増える作業']}
            rows={[
              ['範囲を絞って LIKE', '範囲を絞った後の時間が、目標に収まる', 'ほとんどない'],
              [
                'FULLTEXTインデックス',
                '範囲を絞れず、件数の少ない語や0件の語で時間がかかる',
                'ストップワードと1文字の語への対応、インデックスを追加する時間の確保',
              ],
              [
                '検索エンジン',
                '打ち間違いの補正、地域ごとの件数、単語の区切りでの検索が必要',
                'サーバーの管理、同期と照合、作り直し、バージョンアップ',
              ],
            ]}
          />
          <p>
            このサービスの募集ページは、これから開くイベントに絞り、<code>search_text</code> を <code>LIKE</code>{' '}
            で調べることにしました。過去のイベントも探す運営の担当者の画面には、件数が増えて時間がかかるようになったら、FULLTEXTインデックスを追加します。
          </p>
          <p>
            OpenSearchは本番環境に追加しません。名前に「カメラ」があるイベントを先に表示するだけなら、MySQLでも{' '}
            <code>ORDER BY title LIKE '%カメラ%' DESC, starts_at</code>{' '}
            と並べられます。これから開くイベントの中で実行すると、{msText(title_first.ms)}で終わりました。
          </p>
          <h3>検索エンジンを追加するとき</h3>
          <p>
            記録に使ったOpenSearchは、1台で5万件のイベントを登録しただけで、約1GBのメモリを使いました。本番環境では、1台が停止しても検索できるように複数のサーバーを用意します。その分のサーバーの料金がかかります。同期の遅れを誰が監視するかと、OpenSearchが停止したときに検索の画面に何を表示するかも、追加する前に決めておきます。
          </p>
          <p>
            既存のRailsアプリではSearchkickというgemがよく使われています。モデルに <code>searchkick</code>{' '}
            と書くと、保存するたびにドキュメントを更新し、<code>Event.search("カメラ")</code>{' '}
            で検索できます。デフォルトでは保存の処理の中で送信し、<code>callbacks: :async</code>{' '}
            を指定するとジョブで送信します。解説員のような関連先の変更は自動では反映されません。gemを使っていても、送信の失敗と作り直しの動作は前の節と同じように調べます。
          </p>
          <p>
            「京都」で「東京都」を見つけたくないなら、文章を単語に分ける解析器を使います。日本語ではkuromojiが広く使われ、「関西国際空港」を「関西」「国際」「空港」に分けられます。OpenSearchの公式イメージには含まれていないので、プラグインとして追加します。
          </p>
          <h3>既存のアプリの検索を見直す手順</h3>
          <p>検索が遅い、見つからないという相談を受けたら、次の3つを調べてから方法を決めます。</p>
          <Rows
            label="検索を見直すときに調べること"
            columns={['調べること', '調べ方', '決めること']}
            rows={[
              [
                '読んだ行と見つかった件数',
                'ログから遅いSQLを選び、EXPLAIN ANALYZE を付けて実行する',
                '範囲を絞るか、インデックスを追加するか',
              ],
              ['実際に入力された語', '0件だった語、1文字の語、英字の語をそれぞれ数える', '表記をそろえるか、同義語を登録するか'],
              ['探したいデータの範囲', '画面を使う人に、過去のデータも探すかを確認する', '検索条件に期間を加えるか'],
            ]}
          />
          <Decision
            label="問い合わせ記録の検索"
            hint="社内の問い合わせ記録が8万件になり、本文の検索に3秒かかるようになりました。使うのは20人の担当者で、ほとんどは直近1年の記録を探します。検索エンジンを追加しますか。"
            options={[
              [
                '最初は直近1年だけを検索し、「すべての期間」を選べるようにする',
                '多くの検索で読む行が減り、増えるサーバーもありません。すべての期間を選んだときは遅いままなので、選ばれる回数を記録し、多ければFULLTEXTインデックスを追加します。',
                true,
              ],
              [
                '検索エンジンを追加する',
                'どの期間の検索も速くなります。20人のために、サーバーの管理と同期の監視を続けることになります。打ち間違いの補正や単語の区切りでの検索も必要だと分かっているなら、その要望と合わせて判断します。',
                false,
              ],
            ]}
          />
          <p>
            検索で読むのは、必要な行だけになりました。募集ページには、まだ見直すところがあります。何千人もの人がページを開くたびに、同じ残席数を計算しているからです。次の章では計算した結果をキャッシュに保存し、古い残席数が表示される原因も調べます。
          </p>
        </>
      </Reading>
    </>
  )
}
