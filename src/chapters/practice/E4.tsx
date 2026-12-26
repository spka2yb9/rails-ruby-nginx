import { CodeBlock } from '../../components/code'
import { Reading } from '../../components/Lesson'
import { Clue, ReviewPractice, RubyPractice, WritePractice } from '../../components/Task'
import type { ChapterProps } from '../../desk'
import { config, source } from './e4.task'

export function Practice({ tab }: ChapterProps) {
  return (
    <Reading id="e4" tab={tab}>
      <>
        <h2>設定ファイルをレビューする</h2>
        <p>
          体育館の利用申請アプリを、初めてステージングサーバー <code>gym01</code>{' '}
          に公開します。後輩がsystemdのユニットファイル、Pumaの設定、Nginxの設定をまとめて用意しました。デプロイにはCapistranoを使い、デプロイ先は <code>/srv/gym</code>{' '}
          です。環境変数は、管理者が <code>/etc/gym/staging.env</code> に書いてあります。
        </p>
        <p>
          このまま使うと、起動しない所や、外部から見えてはいけないものが見える所があります。適用する前に差分を読み、直してほしい行にコメントしてください。
        </p>
        <Clue>
          <p>
            第25章ではデプロイした後のGemfileがどのディレクトリにあるかを確認しました。Pumaの作業ディレクトリと比べてください。
          </p>
        </Clue>
        <Clue>
          <p>
            Pumaに直接リクエストを送れるのは、どのマシンでしょうか。また、ブラウザがHTTPSで接続したことを、RailsはどのヘッダーでNginxから受け取るでしょうか。
          </p>
        </Clue>
        <ReviewPractice id="e4/0" task={config}>
          <p>
            直した設定を反映する前に、<code>systemd-analyze verify</code> と <code>nginx -t</code>{' '}
            で書き方の誤りを調べます。ただし、どちらのコマンドでも、作業ディレクトリの間違いや、秘密鍵の置き場所の問題までは分かりません。設定を反映した後は、別のパソコンから <code>gym01</code>{' '}
            の9292番ポートに接続できないことと、HTTPSで開いた申請の画面で、保存した後のURLが <code>https://</code> で始まることを確かめます。
          </p>
        </ReviewPractice>
      </>
      <>
        <h2>404や502を返したのがどこかを判定する</h2>
        <p>
          動作確認の担当者から、404と502の報告が続けて届いています。毎回ログを目で確認するのは大変なので、アクセスログの1行を渡すと、レスポンスを返したのがNginxとRailsのどちらかを答えるメソッドを作りました。ログの書式は第24章と同じです。
        </p>
        <CodeBlock
          title="左から、HTTPメソッド、パス、ステータスコード、転送先、転送先が返したステータスコード"
          lang="txt"
          code="GET /courts/8 404 upstream=127.0.0.1:9292 upstream_status=404"
        />
        <p>
          ところが、Railsが返した404をNginxと判定したり、正常に開けた画面を「転送の失敗」と判定したりします。4つのテストがすべて通るように{' '}
          <code>AccessLog.source</code> を直してください。
        </p>
        <Clue>
          <p>
            <code>include?</code>{' '}
            は、行のどこかに文字列があれば真になります。「502」がステータスコード以外の場所に出てくるのは、どんな行でしょうか。
          </p>
        </Clue>
        <Clue>
          <p>
            <code>line.split(" ")</code> は空白で区切った文字列を配列にして返します。<code>a, b = 配列</code>{' '}
            と書くと、先頭から順に変数へ代入できます。
          </p>
        </Clue>
        <RubyPractice id="e4/1" task={source}>
          <p>
            行を空白で区切り、3番目のステータスコードと4番目の転送先を比べます。先頭が <code>_</code>{' '}
            の変数は、値を使わないことを読む人に伝える書き方です。
          </p>
          <p>
            404かどうかは判定に使っていません。転送先が <code>-</code> なら、ステータスコードに関係なくNginxが返しています。502でも、
            <code>upstream=-</code> でなければNginxが転送を試みているので、次に調べるのは転送先のポート番号と、Pumaが起動しているかどうかです。
          </p>
          <p>
            この方法では、パスに空白が入っていると区切る位置がずれます。Nginxは <code>$uri</code>{' '}
            を、<code>%20</code> を空白に戻した形で出力するからです。長く使うなら、ログをJSON形式で出力し、項目の名前で値を取り出せるようにします。
          </p>
        </RubyPractice>
      </>
      <>
        <h2>ロールバックの手順書を書き直す</h2>
        <p>
          前任者が残した手順書には「問題があれば <code>cap staging deploy:rollback</code>{' '}
          を実行する」とだけ書いてあります。今日の夕方にv6をデプロイしますが、担当するのは、この作業が初めての同僚です。
        </p>
        <p>分かっていることは次のとおりです。</p>
        <ul>
          <li>
            サーバーは <code>gym01</code> の1台だけで、サービスの名前は <code>gym.service</code>
          </li>
          <li>現在はv5が動いていて、職員が毎日、動作確認に使っている</li>
          <li>
            v6では申請のテーブルに利用目的の <code>purpose</code> カラムを追加する。<code>NULL</code> を許可し、v5のコードは使わない
          </li>
          <li>
            どのバージョンがレスポンスを返したかは、<code>X-Gym-Release</code> ヘッダーで分かる
          </li>
        </ul>
        <p>
          同僚が1人で実行できるように、ロールバックの手順書を書き直してください。戻すかどうかを決める条件、実行する順番、終わったことを確かめる方法を入れます。
        </p>
        <Clue>
          <p>
            第26章では、<code>current</code>{' '}
            のリンク先を戻しただけでは、動いているアプリのバージョンは変わりませんでした。サーバーが1台のときに、Pumaを停止する順番も思い出してください。
          </p>
        </Clue>
        <WritePractice
          id="e4/2"
          title="ロールバックの手順書"
          label="手順書の本文"
          rows={16}
          starter={`戻すかどうかを決める条件


始める前に確認すること


手順


終わったことの確認


`}
          points={[
            '戻す条件を、担当者が見て判断できる形で書いた',
            'v6で追加したカラムがあっても、v5が動くことを確認した',
            'Pumaの停止、ロールバック、起動の順番と、実行する場所を書いた',
            'リンク先とレスポンスヘッダーの両方で、v5に戻ったことを確かめる',
            'v6で保存した申請が残っているかを確かめる',
            '職員への連絡と、迷ったときの相談先を書いた',
          ]}
        >
          <h3>戻すかどうかを決める条件</h3>
          <p>
            デプロイの後、15分以内に次のどれかが起きたら戻します。申請の一覧が200で開かない、申請を1件保存できない、保存した申請を開けない。見た目の崩れだけなら戻さず、開発の担当者に連絡します。
          </p>
          <h3>始める前に確認すること</h3>
          <ul>
            <li>
              v6で追加した <code>purpose</code> カラムは残したままでよい。v5は使わず、<code>NULL</code> も許可している
            </li>
            <li>職員に「5分ほど使えなくなります」と伝え、申請の入力を止めてもらう</li>
            <li>v6で保存した申請の件数と、最後の申請の番号を書き留める</li>
          </ul>
          <h3>手順</h3>
          <ol>
            <li>
              <code>gym01</code> で <code>sudo systemctl stop gym.service</code> を実行する
            </li>
            <li>
              自分のパソコンで <code>bundle exec cap staging deploy:rollback</code> を実行し、エラーがないことを確認する
            </li>
            <li>
              <code>gym01</code> で <code>readlink -f /srv/gym/current</code> を実行し、その中の <code>REVISION</code> がv5であることを確認する
            </li>
            <li>
              <code>gym01</code> で <code>sudo systemctl start gym.service</code> を実行する
            </li>
          </ol>
          <h3>終わったことの確認</h3>
          <ul>
            <li>
              申請の一覧が200で開き、<code>X-Gym-Release</code> がv5になっている
            </li>
            <li>申請の件数が書き留めた数と同じで、最後の申請を開ける</li>
            <li>職員に再開を伝え、戻した理由と時刻を開発の担当者に連絡する</li>
          </ul>
          <p>
            手順の途中で結果が違ったら、次へ進まずに開発の担当者へ電話します。
          </p>
          <hr />
          <p>
            「問題があれば」という条件では、人によって判断が分かれます。画面のどこを見て、いつまでに決めるかを書いておくと、初めての人でも迷いません。データベースを戻す手順は入れていません。v6が追加したカラムはv5の動作に影響せず、バックアップから戻すと、デプロイの後に受け付けた申請が消えるからです。
          </p>
        </WritePractice>
      </>
    </Reading>
  )
}
