import type { ReactNode } from 'react'
import { Hint } from '../../components/Lesson'
import { CodeBlock, extractRegion, Shell } from '../../components/code'
import { Decision } from '../../components/Workshop'
import { crawlerLog, type CrawlerWay } from '../../labs/measure/crawlers'
import count from '../../../examples/crawlers/count.sh?raw'
import nginx from '../../../examples/crawlers/nginx.conf?raw'

const WIDTH = 84
/** コマンドと出力。長い行は途中で切る */
const ran = (region: 'agents' | 'sources') => {
  const output = crawlerLog[region].split('\n').map((line) => (line.length > WIDTH ? `${line.slice(0, WIDTH)}…` : line))
  return `$ ${extractRegion(count, region).trim()}\n${output.join('\n')}`
}
const number = (n: number) => n.toLocaleString('ja-JP')

/** 第84章の最後の節。大量に届いたアクセスの相手を調べ、検索エンジンのクローラーだけを減らす。 */
export function Crawlers({ open }: { open: (label: string, way: CrawlerWay) => ReactNode }) {
  return (
    <>
      <h2>募集も広告も始めていないのに、アクセスが8倍になった</h2>
      <p>
        受付開始の4日前、7月6日の朝、どの画面も開くまでに時間がかかるようになりました。届いたリクエストはふだんの8倍です。サーバーを増やす前に、誰がどのページを開いているのかを調べます。
      </p>
      <h3>誰がどのページを開いているかを数える</h3>
      <p>
        User-Agentは、ブラウザやプログラムが自分の名前を書いて送るヘッダーです。朝の1分間に届いた{number(crawlerLog.total)}
        件を、ALBのアクセスログからUser-Agentごとに数えました。
      </p>
      <Shell title="User-Agentごとに数え、多い順に3つ表示する（長い行は途中まで）" lang="txt" code={ran('agents')} />
      <p>
        <code>awk</code> に <code>-F'"'</code>{' '}
        を付けたのは、User-Agentの中にも空白があるからです。空白の代わりに引用符で区切ると、4番目の項目がUser-Agentになります。
      </p>
      <p>
        一番多いのは検索エンジンのGoogleの名前でした。Googleはページを自動で読み続けるプログラムを使って、検索結果を作ります。このようなプログラムをクローラーと呼びます。
      </p>
      <p>
        Googleの名前で開かれたページのうち{number(crawlerLog.weeks)}件は、 <code>/events?from=2071-03-16</code>{' '}
        のような、予定が1件もない週の一覧でした。1秒に{crawlerLog.weeks / 60}件の割合です。一覧の表示には0.5秒かかるので、「台数の計算」の節と同じように計算すると、3台のスレッド30本のうち約
        {Math.round((crawlerLog.weeks / 60) * 0.5)}本をこの一覧だけで使っています。ほかのページを開いた人は空いたスレッドを待つので、どの画面も遅くなりました。
      </p>
      <p>
        先月、公開しているイベントの一覧に「次の週」のリンクを追加していました。リンクは何年先までも続くので、クローラーは1週ずつたどって読み続けます。
      </p>
      <h3>名前のとおりの相手かを確かめる</h3>
      <p>User-Agentには誰でも好きな名前を書けます。Googleの名前で届いた分を、送信元のIPアドレスごとに数えました。</p>
      <Shell title="Googleの名前で届いた件数を、送信元ごとに数える" lang="txt" code={ran('sources')} />
      <p>
        <code>203.0.113.80</code>{' '}
        だけが多く、ほかの12個のIPアドレスからは225件ずつ届いていました。Googleのクローラーかどうかは、IPアドレスからホスト名を調べ、そのホスト名からIPアドレスを調べ直して判断します。
      </p>
      <Shell
        title="66.249.66.1を調べる（Googleの資料の例）"
        lang="txt"
        code={`$ host 66.249.66.1
1.66.249.66.in-addr.arpa domain name pointer crawl-66-249-66-1.googlebot.com.
$ host crawl-66-249-66-1.googlebot.com
crawl-66-249-66-1.googlebot.com has address 66.249.66.1`}
      />
      <p>
        ホスト名が <code>.googlebot.com</code>{' '}
        で終わり、2回目の結果が最初のIPアドレスと同じなら、Googleのクローラーです。Google Cloudを借りている人のサーバーは <code>.googleusercontent.com</code>{' '}
        で終わるので、Googleの名前が入っているだけでは判断できません。 <code>203.0.113.80</code>{' '}
        からはホスト名が見つかりませんでした。Googleの名前を書いただけの、別のプログラムです。
      </p>
      <h3>検索エンジンには429を返す</h3>
      <p>
        本物のクローラーは、止めずに件数だけを減らします。実習では、クローラー、1つのIPアドレスを全員で使う学校の40人、ほかの20人が、同時にイベントの一覧を開きます。
      </p>
      {open('送信元のIPアドレスごとに制限する', 'address')}
      <p>
        クローラーは1件も減りませんでした。12個のIPアドレスから分かれて届くので、どれも上限を超えないからです。反対に、学校の人には429を返しました。
      </p>
      {open('クローラーに403を返す', 'forbidden')}
      <p>
        Railsには届かなくなりました。しかしGoogleの資料によると、401や403を返してもアクセスは減らず、そのページは検索結果から外れます。検索してサイトを開く人がいなくなります。
      </p>
      {open('クローラーごとに1秒2件まで転送する', 'crawler')}
      <p>
        超えた分には429を返しました。429か503が続くと、Googleはアクセスを減らし、返さなくなると元に戻します。学校の人も、ほかの人も、1件も断られていません。
      </p>
      <CodeBlock title="/etc/nginx/conf.d/events.conf（一部）" lang="nginx" code={extractRegion(nginx, 'crawler')} />
      <p>
        <code>map</code> は変数の値をもとに、別の変数の値を決める指定です。 <code>~*</code>{' '}
        の後ろは大文字と小文字を区別しない正規表現で、User-Agentに <code>googlebot</code> か <code>bingbot</code>{' '}
        が含まれるときだけ、 <code>$crawler</code> に値が入ります。 <code>limit_req</code>{' '}
        はキーが空のリクエストを数えないので、ブラウザから開いた人は制限されません。
      </p>
      <p>
        429を何日も返し続けると、そのページも検索結果から外れることがあります。Googleの資料では、数時間から1、2日の間だけ使うように説明しています。設定を外す日を先に決め、それまでに原因を直します。
      </p>
      <h3>読まれるURLを減らす</h3>
      <p>
        原因は何年先までも続く「次の週」のリンクです。予定のある最後の週では、リンクを表示しないように直しました。検索結果に出す必要のないURLは <code>robots.txt</code>{' '}
        に書き、読まないように頼みます。
      </p>
      <CodeBlock title="public/robots.txt" lang="txt" code={'User-agent: *\nDisallow: /*?*from='} />
      <p>
        この書き方では、URLの <code>?</code> より後ろに <code>from=</code> があるページが対象になります。 <code>/events</code>{' '}
        とイベントごとのページは、これまでどおり読まれます。2番目に多かった <code>ExampleBot</code>{' '}
        が開いていたのも同じ一覧なので、この指定の対象になります。変えた内容がGoogleに伝わるまでに1日ほどかかることがあり、守らないクローラーもあるので、今日の負荷は429で下げます。
      </p>
      <Hint>
        生成AIの学習や、質問への回答に使うページを集めるクローラーもあります。OpenAIでは、学習用はGPTBot、検索用はOAI-SearchBotと名前が分かれていて、 <code>robots.txt</code>{' '}
        で別々に断れます。検索用まで断ると、AIの回答からサイトを開く人が減ることがあります。どれを断るかは、サイトの運営を担当する人と決めます。
      </Hint>
      <h3>名前を偽る相手はAWS WAFで止める</h3>
      <p>
        <code>203.0.113.80</code>{' '}
        は、「レート制限と縮退運転」の節で紹介したAWS WAFで遮断しました。別のIPアドレスから同じことをされても止められるように、送信元ごとの件数を制限するルールも加えます。学校や会社では大勢が同じIPアドレスを使うので、最初は遮断せずに数えるだけの <code>Count</code>{' '}
        で動かします。上限を超えた送信元を調べ、止めてはいけない相手が入っていないことを確かめてから、遮断する <code>Block</code>{' '}
        に変えます。
      </p>
      <p>
        第82章のようにすべてのリクエストをCloudFrontに通しているなら、WAFもCloudFrontに付けます。ALBには、どのリクエストもCloudFrontのIPアドレスから届きます。ALBに付けたWAFで送信元ごとに数えると、同じCloudFrontのサーバーを通った、関係のない人まで遮断します。
      </p>
      <Decision
        label="Countで1日動かした結果"
        hint="図書館の蔵書検索で、5分間に300件を超えた送信元を遮断するルールを Count で1日動かしました。超えた送信元は3つで、海外のサーバー、市役所の回線、図書館が使っている監視サービスです。どうしますか。"
        options={[
          [
            '監視サービスを対象から外し、市役所の回線が超えない上限に変えて、もう1日数える',
            '次の日に超えたのは、海外のサーバーだけでした。 Block に変えた後も、遮断した送信元と件数を1週間は毎日調べます。',
            true,
          ],
          [
            'ルールをそのままBlockに変える',
            '市役所の職員が、窓口で蔵書を検索できなくなります。監視サービスも遮断されるので、サイトは動いているのに、止まったという通知が届きます。',
            false,
          ],
        ]}
      />
      <p>
        準備を終えて、7月10日の12時を迎えます。負荷試験と見積もりをしていても、予想していなかった問題が起きることはあります。問題が起きたときに誰が何を調べ、申し込んだ人に何を伝えるかは、次の章から扱います。
      </p>
    </>
  )
}
