import { useState } from 'react'
import type { ChapterProps } from '../../desk'
import { Hint, Reading } from '../../components/Lesson'
import { CodeBlock, extractRegion } from '../../components/code'
import { Panel, usePanel } from '../../components/Lab'
import { Decision, Rows } from '../../components/Workshop'
import type { Buffer, Trouble } from '../../labs/waiting/gateway'
import {
  BufferLab,
  ReuseLab,
  SizeLab,
  SourceLab,
  TroubleLab,
  type ReuseView,
  type SizeView,
  type SourceView,
} from './GatewayLab'
import { reuseData } from '../../labs/waiting/reuse'
import app from '../../../examples/gateway/config.ru?raw'
import conf from '../../../examples/gateway/nginx.conf?raw'
import ports from '../../../examples/ports/records.json'
import socketConf from '../../../examples/unix_socket/nginx.conf?raw'
import socketRecord from '../../../examples/unix_socket/records.json'

/** 接続元に使えるポート番号の数 */
const usable = ports.usual[1] - ports.usual[0] + 1

/** ソケットのファイルに接続できなかったときのNginxのエラーログと、その中の番号とメッセージ */
const socketError = (name: string) => socketRecord.cases.find((c) => c.name === name)?.error ?? ''
const reason = (line: string) => /\(\d+: .*?\)/.exec(line)?.[0] ?? ''

export function Gateway({ tab }: ChapterProps) {
  const { panel, show } = usePanel()
  const [buffer, setBuffer] = useState<Buffer>('off')
  const [size, setSize] = useState<SizeView>({ limit: 'default', size: '2000000' })
  const [trouble, setTrouble] = useState<Trouble>('read')
  const [source, setSource] = useState<SourceView>({ incident: 'refused', source: 'rails' })
  const [reuse, setReuse] = useState<ReuseView>({ timeout: '5s', gap: '3' })
  return (
    <>
      <Panel ref={panel}>
        {tab === 0 ? (
          <BufferLab mode={buffer} select={setBuffer} />
        ) : tab === 1 ? (
          <SizeLab view={size} select={setSize} />
        ) : tab === 2 ? (
          <TroubleLab name={trouble} select={setTrouble} />
        ) : tab === 3 ? (
          <SourceLab view={source} select={setSource} />
        ) : (
          <ReuseLab view={reuse} select={setReuse} />
        )}
      </Panel>
      <Reading id="63" tab={tab}>
        <>
          <h2>写真のダウンロードを追加したら、募集ページまで遅くなった</h2>
          <p>
            会場の写真をまとめた約105MBのZIPファイルを、Railsから配信することにしました。すると、誰かが写真をダウンロードしている間、ほかの人の募集ページもなかなか表示されなくなりました。
          </p>
          {show('今の設定で、2人が同時に開いた結果を見る', () => setBuffer('off'))}
          <p>
            実習の「Pumaのスレッド」の行を見てください。スレッドはリクエストを処理する実行の単位で、1つのスレッドが同時に処理できるリクエストは1件です。詳しくは第64章で調べます。写真を書き出している間、このスレッドは募集ページのリクエストを処理できません。
          </p>
          <h3>回線の遅いユーザーを待たずに、Pumaのスレッドを空ける</h3>
          <p>
            先週、Nginxの設定に <code>proxy_buffering off</code>{' '}
            を追加していました。この設定ではPumaから受け取ったデータを、Nginxがすぐにユーザーへ送信します。ユーザーの回線が遅いと、Pumaはデータを書き出す途中で待たされます。
          </p>
          <CodeBlock
            title="/etc/nginx/conf.d/events.conf（一部）"
            lang="nginx"
            code={extractRegion(conf, 'forward')
              .replace('PORT', '9292')
              .replace('BUFFERING', 'off')
              .replace(/^ *proxy_(connect|read)_timeout.*\n/gm, '')}
          />
          {show('proxy_buffering を on に変える', () => setBuffer('on'))}
          <p>
            Pumaが写真を書き出す時間が短くなりました。Nginxが先にレスポンスを受け取って保存し、ユーザーの回線の速さに合わせて送信しているからです。写真のダウンロードにかかる時間はほとんど変わらず、Pumaのスレッドが空くまでの時間だけが短くなりました。
          </p>
          <p>
            このように、送る側と受け取る側の速さが違うときに、データを一時的にためておくことをバッファリングと呼びます。Nginxはメモリに収まらないデータを一時ファイルに書き込みます。
            <code>proxy_buffering</code> のデフォルトは <code>on</code> です。
          </p>
          <h3>ファイルの送信をNginxに任せる</h3>
          <p>
            バッファリングを有効にしても、Railsは約105MBのファイルを最後まで読み込んでNginxに渡しています。ファイルがサーバーに保存されていれば、Nginxが直接読み込んで送信できます。
          </p>
          <CodeBlock title="app/controllers/photos_controller.rb" lang="rb" code={extractRegion(app, 'photos')} />
          <CodeBlock
            title="/etc/nginx/conf.d/events.conf（追加する部分）"
            lang="nginx"
            code={extractRegion(conf, 'private').replace('FILES', '/srv/events/shared')}
          />
          <p>
            ログインしているかどうかは、これまでどおり <code>ApplicationController</code>{' '}
            で確認します。確認した後、ファイルの場所を <code>X-Accel-Redirect</code>{' '}
            ヘッダーに書いて返すと、Nginxがそのファイルを読み込んで送信します。このヘッダーはブラウザには届きません。
          </p>
          {show('Nginxがファイルを送信する場合を見る', () => setBuffer('accel'))}
          <p>
            Pumaのスレッドはファイルの場所を返すとすぐに空きました。<code>internal</code> を付けた{' '}
            <code>location</code>{' '}
            は外部からのリクエストには404を返します。URLに <code>/private/photos/12.zip</code>{' '}
            と入力しても、ログインの確認を避けてダウンロードすることはできません。
          </p>
          <p>
            S3に保存したファイルなら、Railsで期限付きのURLを発行し、そのURLへリダイレクトします。ファイルはS3からブラウザに直接送信され、このサーバーを経由しません。
          </p>
          <h3>アップロードもバッファリングされる</h3>
          <p>
            ユーザーがアップロードするデータも、Nginxは最後まで受け取ってからPumaに転送します。遅い回線で名簿のファイルをアップロードする人がいても、Nginxが受信している間はPumaのスレッドを使いません。
          </p>
          <Hint>
            バッファリングを無効にするのは、処理の進捗を1行ずつ画面に表示する場合のように、データができた順にすぐ届けたいときです。サイト全体を{' '}
            <code>off</code> にせず、そのパスの <code>location</code>{' '}
            にだけ書きます。Railsが返すレスポンスに <code>X-Accel-Buffering: no</code>{' '}
            というヘッダーを付けると、Nginxの設定を変えずに、そのレスポンスだけを無効にできます。
          </Hint>
          <Decision
            label="通販サイトの商品一覧"
            hint="通販サイトで、処理の進捗を表示する画面のために proxy_buffering off をサイト全体に設定していました。商品一覧もときどき遅くなります。どう直しますか。"
            options={[
              [
                'Pumaのスレッドを増やす',
                '同時に処理できるリクエストは増えます。しかし、回線の遅いユーザーが増えれば、増やした分のスレッドも使い切ります。',
                false,
              ],
              [
                '進捗を返すパスだけを off にし、ほかは on に戻す',
                '商品一覧を返すスレッドはユーザーの受信を待たずに空きます。進捗の画面だけは、これまでどおりデータが少しずつ届きます。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>2MBの名簿をアップロードすると、413が返る</h2>
          <p>
            主催者が第48章で作った画面から名簿をアップロードすると、「413 Request Entity Too
            Large」と表示されました。サイズの小さい名簿なら成功します。Railsのログには、このリクエストの行がありません。
          </p>
          {show('2MBの名簿をアップロードした結果を見る', () =>
            setSize({ limit: 'default', size: '2000000' }),
          )}
          <p>
            Nginxはリクエストの本文のサイズに上限を設けています。デフォルトは1MBです。上限を超えたリクエストはPumaに転送せず、Nginxが413を返します。
          </p>
          {show('名簿のパスだけ、上限を10MBにする', () => setSize({ limit: 'large', size: '2000000' }))}
          <p>
            名簿のパスの <code>location</code> にだけ <code>client_max_body_size</code> を追加しました。
            <code>~</code> の後ろは正規表現で、<code>^</code> はパスの先頭、<code>\d+</code>{' '}
            は1文字以上の数字、<code>$</code>{' '}
            はパスの末尾を表します。そのため、どのイベントの名簿でもこの設定が使われます。12MBのファイルを選ぶと、今度は10MBの上限を超えて413が返ります。
          </p>
          <p>
            アップロード先のパスはアプリによって違うので、<code>bin/rails routes</code>{' '}
            で調べて書きます。この記録では <code>/events/番号/rosters</code> ですが、第48章のコントローラーなら{' '}
            <code>^/host/events/\d+/roster_imports$</code> です。
          </p>
          <p>
            第62章では <code>location ^~ /events/</code>{' '}
            を追加しました。この設定があると、名簿のパスでも正規表現は調べられず、上限は1MBのままです。両方を使う場合は、
            <code>location ^~ /events/</code> の中に名簿の <code>location</code> を書きます。
          </p>
          <h3>サイト全体の上限を大きくしない理由</h3>
          <p>
            すべてのパスで100MBまで受け付けると、ログイン画面にも100MBのデータを送信できます。同時に何件も送られれば、一時ファイルがディスクを使い切ることがあります。大きなファイルを受け取るパスを決め、そのパスの上限だけを大きくします。
          </p>
          <p>
            Railsにもサイズの上限を設定します。Nginxが返す413は英語だけの簡素な画面で、次に何をすればよいかが主催者に伝わりません。アップロードの画面に「10MBまで」と表示し、Railsでもサイズをチェックしてエラーの理由を表示します。
          </p>
          <p>
            数百MBの動画を受け取る場合は、上限を大きくせずに、ブラウザからS3などのストレージへ直接アップロードする方法もあります。Active
            Storageではフォームの <code>file_field</code> に <code>direct_upload: true</code>{' '}
            を指定します。Railsはアップロード先の期限付きURLを発行するだけで、ファイルはNginxとPumaを経由しません。ストレージの側では予約サービスの画面からのアップロードを許可する設定（CORS）が必要です。
          </p>
          <h3>WAFが403を返す場合</h3>
          <p>
            小さいファイルでも、アップロードしたときだけ403が返ることがあります。NginxとRailsのログには、そのリクエストの行がありません。ロードバランサーにAWS
            WAFを設定しているアプリなら、WAFが遮断した可能性があります。AWS
            WAFは、サーバーに届く前のリクエストを調べ、ルールに一致したものを遮断するサービスです。AWSが用意したルールの集まりの1つ、
            <code>AWSManagedRulesCommonRuleSet</code> には、本文が8KBを超えると遮断する <code>SizeRestrictions_BODY</code>{' '}
            が入っています。
          </p>
          <p>
            ALBのアクセスログで <code>elb_status_code</code> が403、<code>target_status_code</code> が <code>-</code>、
            <code>actions_executed</code> の最後が <code>waf</code>{' '}
            なら、WAFが遮断しています。一致したルールの名前は、WAFの管理画面に表示されるサンプルで調べます。サンプルは直近3時間に届いたリクエストの一部なので、それより前も調べられるように、WAFのログをS3などに保存しておきます。
          </p>
          <p>
            直すときは、ルールの集まりを丸ごと外さずに、<code>SizeRestrictions_BODY</code> だけを、遮断せずに数える{' '}
            <code>Count</code> に変えます。<code>Count</code>{' '}
            にしたルールも、一致したリクエストにラベルを付けます。このラベルが付いていて、パスが名簿の画面ではないリクエストを遮断するルールを後ろに追加すると、ほかの画面の上限は8KBのまま残ります。
          </p>
          <h3>待ち時間にも上限がある</h3>
          <p>サイズと同じように、待ち時間の上限もロードバランサーとNginxのそれぞれで決まっています。</p>
          <Rows
            label="タイムアウトのデフォルト"
            columns={['タイムアウト', 'デフォルト', '計測する時間']}
            rows={[
              ['ALB　接続のタイムアウト', '10秒', 'サーバーに接続できるまで'],
              ['ALB　idle timeout', '60秒', 'データが何も流れない時間'],
              ['Nginx　proxy_connect_timeout', '60秒', 'Pumaに接続できるまで'],
              ['Nginx　proxy_read_timeout', '60秒', 'Pumaから次のデータが届くまで'],
            ]}
          />
          <p>
            <code>proxy_read_timeout</code>{' '}
            はレスポンス全体にかかる時間の上限と間違えやすい設定です。前のデータを受け取ってから次のデータが届くまでの時間を計測するので、データが少しずつ届き続けていれば、60秒を過ぎてもタイムアウトしません。
          </p>
          <Decision
            label="集計に90秒かかる"
            hint="月末の集計画面を開くと、60秒で毎回504になります。集計には90秒かかります。どうしますか。"
            options={[
              [
                '集計をジョブに移し、終わったら通知する',
                '第55章のように、Pumaとは別のプロセスで集計します。画面はすぐに返ります。集計の進捗や、失敗したときの表示を用意する作業が増えます。',
                true,
              ],
              [
                'NginxとALBのタイムアウトを、どちらも120秒に延ばす',
                '集計結果は返るようになります。ただし、集計の間はPumaのスレッドを1つ使い続けます。何人かが同時に開くと、募集ページも待たされます。',
                false,
              ],
            ]}
          />
        </>
        <>
          <h2>504が返ったのに、予約は保存されていた</h2>
          <p>
            参加者から「エラーになったのでもう一度申し込むと、『すでに予約しています』と表示された」と連絡がありました。ログを見ると、1回目の申し込みには504を返しています。それなのに、予約のテーブルには予約が保存されていました。
          </p>
          {show('Railsの処理に2秒かかる場合を見る', () => setTrouble('read'))}
          <p>
            この実行記録ではNginxのタイムアウトを1秒に短縮しています。1秒を過ぎたところで、Nginxは504を返しました。それでもRailsの処理は中断されずに最後まで続き、予約を保存しました。
          </p>
          <p>
            第39章と第42章では、トランザクションの途中で失敗すると変更がロールバックされました。今回タイムアウトしたのはNginxで、Railsの処理は失敗していません。504が返ったことだけでは予約が保存されたかどうかを判断できないので、予約のテーブルを見て確認します。
          </p>
          <h3>Pumaに接続できない場合は2通りある</h3>
          <p>
            リクエストがPumaに届く前に失敗するときも、すぐにエラーになる場合と、タイムアウトするまで待つ場合に分かれます。
          </p>
          {show('Pumaが停止している場合を見る', () => setTrouble('refused'))}
          <p>
            待ち受けているプログラムがないので、接続はすぐに拒否されました。Nginxは502を返し、エラーログに{' '}
            <code>Connection refused</code> と出力しました。
          </p>
          {show('接続がタイムアウトする場合を見る', () => setTrouble('connect'))}
          <p>
            こちらは接続先から応答がなく、タイムアウトして504になりました。Railsの処理に2秒かかった場合と同じ504ですが、エラーログの最後が違います。
            <code>while connecting to upstream</code> なら、Pumaに接続できていません。
            <code>while reading response header from upstream</code>{' '}
            なら、接続した後でレスポンスを待っていました。
          </p>
          <h3>処理の途中で接続が切れる場合</h3>
          <p>
            次の例では予約の処理が始まった直後に、Pumaのワーカーを強制終了しました。Pumaでも、リクエストを処理するプロセスをワーカーと呼びます。
          </p>
          {show('処理中にワーカーを強制終了した場合を見る', () => setTrouble('closed'))}
          <p>
            レスポンスを受け取る前に接続が切れたので、Nginxは502を返しました。Railsのログには{' '}
            <code>Started</code> の行がありますが、<code>Completed</code>{' '}
            の行がありません。処理が最後まで終わらなかったことが分かります。
          </p>
          {show('ユーザーが先に画面を閉じた場合を見る', () => setTrouble('client'))}
          <p>
            ユーザーが待ちきれずに画面を閉じると、Nginxのアクセスログには499が記録されます。これはユーザーに返したステータスコードではありません。レスポンスを返す前に、接続元が接続を閉じたことを表します。この場合も予約は保存されました。
          </p>
          <Decision
            label="もう一度送ってよいか"
            hint="会議室の予約で、ユーザーの画面に504が表示されました。ユーザーから「もう一度ボタンを押してもよいか」と聞かれました。どう答えますか。"
            options={[
              [
                'エラーなので、もう一度押してもらう',
                '1回目の予約が保存されていれば、二重予約になります。第57章のように同じリクエストの再送を判定する仕組みがあれば、もう一度押しても予約は増えません。',
                false,
              ],
              [
                '予約の一覧を確認してから、押すかどうかを決めてもらう',
                '1回目の予約が保存されていれば、もう一度押す必要はありません。処理が続いている間は一覧に表示されないので、少し待ってから再読み込みします。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>502を返したのはどこか</h2>
          <p>
            障害の報告には「502が出ました」としか書かれていませんでした。502と504は、リクエストを転送するプロキシが使うステータスコードです。転送先に接続できないときや、転送先のレスポンスが不正なときは502を、時間内にレスポンスがないときは504を返します。
          </p>
          <p>
            この構成ではロードバランサーとNginxの両方がリクエストを転送しています。Railsでも、外部のAPIの呼び出しに失敗したときに502を返すコードを書けます。そのため、ステータスコードを見ただけでは、どこが返したかを判断できません。
          </p>
          <h3>ユーザーに近いほうから順番にログを読む</h3>
          <p>
            実習には失敗した申し込みのサンプルが5つあります。ログを読み、502や504を返したと考える場所を選んでください。選んだ場所がログの内容と一致するかが表示されます。
          </p>
          {show('サンプル1のログを読む', () => setSource({ incident: 'refused', source: 'nginx' }))}
          <p>
            ロードバランサーのログには、ステータスコードが2つ並んでいます。1つ目がユーザーに返したもの、2つ目がNginxから受け取ったものです。両方とも502なので、ロードバランサーはNginxが返した502をそのまま返しています。次にNginxのログを見ると、エラーログにPumaへの接続エラーが出力されていました。
          </p>
          {show('サンプル2のログを読む', () => setSource({ incident: 'app', source: 'rails' }))}
          <p>
            ロードバランサーとNginxのアクセスログは、サンプル1と同じ形です。違うのはNginxのエラーログとRailsのログです。ここでは決済サービスに接続できず、Railsが502を返していました。
          </p>
          <Hint>
            <code>upstream_status=502</code>{' '}
            だけを見て「Railsが502を返した」と判断しないでください。サンプル1のように、Pumaに接続できなかったときも、Nginxはこの項目に502を出力します。
          </Hint>
          <h3>ロードバランサーがレスポンスを受け取っていない場合</h3>
          <p>
            サンプル4とサンプル5は、ロードバランサーのログの2つ目が <code>-</code> です。
          </p>
          {show('サンプル4のログを読む', () => setSource({ incident: 'client', source: 'lb' }))}
          <p>
            2つ目が <code>-</code>{' '}
            なら、ロードバランサーはNginxからレスポンスを受け取っていません。サンプル4ではNginxのアクセスログが499なので、待っていたロードバランサーが先に接続を閉じています。Nginxのタイムアウトをロードバランサーより短くすると、Nginxが先に504を返し、エラーログに原因も残ります。
          </p>
          <p>
            サンプル5ではNginxのログにも行がないので、リクエストはNginxに届いていません。Nginxが停止していて接続を拒否されると、ロードバランサーはこのように502を返します。第61章のセキュリティグループで接続が遮断されている場合は、接続がタイムアウトするので504になります。
          </p>
          <Rows
            label="502と504の発生元を調べるログ"
            columns={['ログの内容', '分かること', '次に調べること']}
            rows={[
              [
                'ロードバランサーの2つ目が - で、Nginxに行がない',
                'Nginxに届いていない',
                'サーバーとNginxの状態、セキュリティグループ。ときどき起きるなら、次の節の接続の再利用',
              ],
              [
                'ロードバランサーの2つ目が - で、Nginxが499',
                'ロードバランサーが先にタイムアウトした',
                'Railsの処理時間、タイムアウトの長さ',
              ],
              [
                'Nginxのエラーログに while connecting',
                'Pumaに接続できない',
                'Pumaの状態、待ち受けているポート',
              ],
              [
                'Nginxのエラーログに timed out と while reading',
                '接続した後、レスポンスがない',
                'Railsの処理時間、空いているスレッド',
              ],
              ['Nginxにエラーがなく、Railsが Completed 502', 'Railsが返した', '呼び出した外部サービス'],
            ]}
          />
          <h3>転送先がソケットのファイルの場合</h3>
          <p>
            引き継いだアプリのNginxの設定には、転送先がファイルのパスで書かれていることもあります。第69章で扱うcapistrano3-pumaというgemも、デフォルトではこの形の設定を作ります。
          </p>
          <CodeBlock
            title="Nginxの設定（転送先の部分）"
            lang="nginx"
            code={extractRegion(socketConf, 'upstream').replace('SHARED', '/srv/events/shared')}
          />
          <CodeBlock
            title="config/puma.rb（待ち受ける場所の行）"
            lang="rb"
            code={'bind "unix:///srv/events/shared/tmp/sockets/puma.sock"'}
          />
          <p>
            これはUNIXドメインソケットというファイルで、Pumaが起動時に作ります。Nginxはポートの代わりに、このファイルに接続します。使えるのは、NginxとPumaが同じサーバーで動いているときだけです。
          </p>
          <p>
            Pumaに接続できなければ、原因が何であってもユーザーには502が返ります。Pumaを停止して募集ページを開くと、エラーログに次の行が残りました。
          </p>
          <CodeBlock
            title="Nginxのエラーログ（日時などを省略し、1行を折り返した）"
            lang="txt"
            code={socketError('stopped').replace(' failed', '\n  failed')}
          />
          <p>
            <code>failed</code> の後ろの番号とメッセージから、原因を区別できます。
          </p>
          <Rows
            label="ソケットのファイルに接続できないときのエラーログ"
            columns={['番号とメッセージ', '原因', '次に調べること']}
            rows={[
              [
                reason(socketError('stopped')),
                'ソケットのファイルがない。Pumaが停止しているか、パスが違う',
                'Pumaの状態。ss -lx で表示したパスと、Nginxの設定が同じか',
              ],
              [
                reason(socketError('killed')),
                'ファイルは残っているが、Pumaが待ち受けていない。Pumaが強制終了すると、この状態になる',
                'Pumaのログ。強制終了した理由は第65章の方法で調べる',
              ],
              [
                reason(socketError('denied')),
                'Nginxを動かすユーザーに、ファイルのあるディレクトリに入る権限がない',
                '途中のディレクトリの権限',
              ],
              [
                reason(Object.keys(socketRecord.full[0].errors)[0]),
                'Pumaがまだ受け付けていない接続の数が、上限に達した',
                '処理中のリクエスト、CPUの使用率',
              ],
            ]}
          />
          <p>
            接続の数が上限に達したときの動きは、ポートに転送する構成と違います。ポートなら空きができるまで待ってから接続しますが、ソケットのファイルでは待たずに502を返します。
          </p>
          <Decision
            label="夜だけ増える504"
            hint="図書館の予約サイトで、夜だけ504が増えます。Nginxのエラーログには reading response header とあります。Railsのログを同じリクエストIDで検索すると、処理が始まったのは504を返した後でした。どこを調べますか。"
            options={[
              [
                'Pumaに空いているスレッドがあったかを調べる',
                'Pumaは接続を受け付けていますが、Railsの処理は後から始まっています。すべてのスレッドが別のリクエストを処理していると、このようなログになります。',
                true,
              ],
              [
                'RailsのSQLが遅くないかを調べる',
                'SQLが遅いだけなら、Railsの処理は504を返す前に始まっているはずです。このログでは、処理が始まる前に待っています。',
                false,
              ],
            ]}
          />
        </>
        <>
          <h2>Nginxは動いているのに、1日に数件だけ502が返る</h2>
          <p>
            申し込みの途中で502になったという問い合わせが、数日おきに届いています。ロードバランサーのログを調べると、502は1日に数件あり、2つ目のステータスコードは{' '}
            <code>-</code>{' '}
            でした。サンプル5と同じ形です。ところが、Nginxが停止した記録はなく、セキュリティグループも変わっていません。
          </p>
          <p>
            変わっていたのはNginxの設定です。先週、使っていない接続を早く閉じるために、<code>keepalive_timeout 5s;</code>{' '}
            という行を追加していました。
          </p>
          <h3>接続は次のリクエストでも使われる</h3>
          <p>
            ロードバランサーはレスポンスを受け取った後もNginxとの接続を閉じず、次のリクエストを同じ接続で送ります。この仕組みをキープアライブと呼びます。TCPの接続を毎回作り直さずに済むので、その分だけ早くレスポンスが返ります。
          </p>
          {show('3秒後に2件目を送る', () => setReuse({ timeout: '5s', gap: '3' }))}
          <p>
            アクセスログの1つ目の数字は、Nginxが接続ごとに付けた番号です。2件とも同じ番号なので、1本の接続で送られたことが分かります。
          </p>
          <p>
            次のリクエストが来ない接続を何秒で閉じるかは、ロードバランサーとNginxがそれぞれ決めています。この設定のNginxは5秒たつと接続を閉じます。
          </p>
          {show('ちょうど5秒後に2件目を送る', () => setReuse({ timeout: '5s', gap: '5' }))}
          <p>
            ロードバランサーが確認したときは、まだ接続が開いていました。その直後にNginxが接続を閉じ、2件目は閉じた接続に届きました。Nginxはこのリクエストを処理しないので、アクセスログにも残りません。
          </p>
          {show('8秒後に2件目を送る', () => setReuse({ timeout: '5s', gap: '8' }))}
          <p>
            閉じられてから時間がたっていれば、ロードバランサーは新しい接続を作って送ります。失敗するのは、Nginxが接続を閉じるのと、ロードバランサーがリクエストを送るのがほぼ同時になったときだけです。どの画面でも起きるので、アプリのコードをいくら調べても原因は見つかりません。
          </p>
          <h3>リクエストを受ける側のタイムアウトを長くする</h3>
          <p>
            先に閉じるのがロードバランサーなら、閉じた接続にリクエストを送ることはありません。ALBのidle timeoutは60秒なので、Nginxの{' '}
            <code>keepalive_timeout</code> をそれより長くします。追加した行を消し、デフォルトの75秒に戻しました。
          </p>
          {show('75秒に戻して、5秒後に2件目を送る', () => setReuse({ timeout: '75s', gap: '5' }))}
          <p>同じ関係はリクエストを転送するすべての区間にあります。</p>
          <Rows
            label="接続を閉じるまでの時間のデフォルト"
            columns={['区間', 'リクエストを送る側', 'リクエストを受ける側']}
            rows={[
              ['ALBからNginx', '60秒（idle timeout）', '75秒（keepalive_timeout）'],
              [
                'NginxからPuma',
                '60秒（upstreamのkeepalive_timeout）',
                '65秒（persistent_timeout）。Puma 6までは20秒',
              ],
              ['ALBからPuma（Nginxを使わない構成）', '60秒（idle timeout）', '65秒（persistent_timeout）'],
            ]}
          />
          <p>
            Nginxは1.29.7から、<code>upstream</code>{' '}
            に書いた転送先との接続もデフォルトで使い回すようになりました。それより前のバージョンは設定を追加しない限り、リクエストごとに接続を閉じます。
            <code>proxy_pass</code>{' '}
            にアドレスを直接書いた設定では、新しいバージョンでもリクエストごとに閉じます。Nginxを更新するときは、Pumaの{' '}
            <code>persistent_timeout</code> が60秒より長いことも確認してください。
          </p>
          <h3>Nginxが同時に開ける接続の数</h3>
          <p>
            なぜ接続を早く閉じようとしたのでしょうか。作業の記録には「先月の受付開始のときに、Nginxのエラーログに次の行が続いたため」と書いてありました。
          </p>
          <CodeBlock
            title="/var/log/nginx/error.log"
            lang="txt"
            code={Object.keys(reuseData.burst[1].errors)[1].replace('20', '1024')}
          />
          <p>
            <code>worker_connections</code>{' '}
            はNginxのワーカー1つが同時に開ける接続の数です。Pumaへの接続も数えるので、転送中のリクエスト1件で2本使います。上限を20に下げたNginxと1,024のNginxで、1秒かかるリクエストを同時に送りました。
          </p>
          <Rows
            label="接続の上限と結果"
            columns={['worker_connections', '同時に送った件数', '200が返った件数', 'レスポンスなし']}
            rows={reuseData.burst.map((b) => [
              b.limit.toLocaleString('ja-JP'),
              `${b.count}件`,
              `${b['200']}件`,
              `${b.closed ?? 0}件`,
            ])}
          />
          <p>
            上限に達したNginxはレスポンスを返さずに接続を閉じました。アクセスログには残らず、エラーログにだけ出力されます。Railsの処理が遅いほど1件が接続を使う時間も長くなるので、件数が同じでも上限に達しやすくなります。
          </p>
          <p>
            対策として上限を増やし、同時に転送する件数の2倍より多く設定します。Nginxは接続の空きが少なくなると、リクエストを処理していない接続を自動で閉じるので、<code>keepalive_timeout</code>{' '}
            を短くする必要はありません。
          </p>
          <h3>プロセスが開けるファイルの数</h3>
          <p>
            Linuxは通信の接続も、開いているファイルとして数えます。1つのプロセスが開ける数には上限があり、開いているファイルごとに付く番号をファイルディスクリプタと呼びます。上限が1,024の環境で{' '}
            <code>worker_connections</code> を4,096にすると、Nginxは起動するときに警告を出しました。
          </p>
          <CodeBlock title="起動したときのエラーログ" lang="txt" code={reuseData.warning} />
          <p>
            この場合は <code>worker_rlimit_nofile</code> で、ワーカーの上限も増やします。今の上限は{' '}
            <code>/proc/PID/limits</code> の <code>Max open files</code>{' '}
            で確認できます。
          </p>
          <p>
            Pumaも上限に達すると、新しい接続を受け付けられません。上限を40に下げたPumaに接続を45本開くと、次の行が1秒で約
            {Math.round(reuseData.limited.lines / 10000)}万行も出力されました。この状態が続くと、ログがディスクを使い切ります。
          </p>
          <CodeBlock title="Pumaのログ（日時を省略）" lang="txt" code={reuseData.limited.message} />
          <p>
            Pumaの上限は第23章のユニットファイルに書く <code>LimitNOFILE</code>{' '}
            で変えられます。ただし、上限が小さすぎるとは限りません。外部サービスへの接続やファイルを開いたまま閉じないコードがあると、上限を増やしてもまた足りなくなります。
            <code>ls -l /proc/PID/fd</code> で、何を開いているかを確認してください。
          </p>
          <h3>接続元のポート番号の数</h3>
          <p>
            接続を作る側にも上限があります。TCPの接続では先に閉じた側に <code>TIME_WAIT</code>{' '}
            という状態の接続が60秒間残り、その間は同じ接続先への接続に、そのポート番号を使えません。使える番号を約100個に減らしたコンテナから、同じサーバーに300回リクエストを送りました。
          </p>
          <Rows
            label="接続の使い方と、リクエストの結果"
            columns={['接続の使い方', '成功したリクエスト', '残ったTIME_WAIT']}
            rows={ports.runs.map((r) => [
              r.way === 'each' ? 'リクエストごとに作り直す' : '1本の接続を使い回す',
              `${r.done}件`,
              `${r.waiting}本`,
            ])}
          />
          <CodeBlock title="接続を作り直したときに発生した例外" lang="txt" code={ports.runs[0].error!} />
          <p>
            Linuxのデフォルトでは{ports.usual[0]}番から{ports.usual[1]}番までの{usable.toLocaleString('ja-JP')}
            個の番号を使えます。60秒間に作れる接続がこの数までなので、1つの接続先に毎秒{Math.floor(usable / 60)}
            本を超える接続を作り続けると足りなくなります。外部のAPIをリクエストのたびに呼び出すアプリでは、アクセスが急増したときに起こることがあります。今の数は <code>ss -s</code>{' '}
            の <code>timewait</code> で確認し、番号の範囲を広げる前に、接続を使い回せないかを検討します。
          </p>
          <h3>ブラウザとの接続で使うHTTP/2</h3>
          <p>
            ここまでの接続はHTTP/1.1で、1本の接続で送れるリクエストは一度に1件です。HTTP/2では1本の接続で何件ものリクエストを並行してやり取りできます。CSSや画像の多いページを開くとき、ブラウザは接続を何本も作らずに済みます。
          </p>
          <p>
            ALBはHTTPSのリクエストをHTTP/2でも受け付け、サーバーにはHTTP/1.1で転送します。どちらもデフォルトの動作なので、この構成ではNginxの設定は要りません。Nginxがブラウザと直接通信する構成では、<code>http2 on;</code>{' '}
            を追加します。1.25.1より前のNginxでは <code>listen</code> の行に <code>http2</code> と書きます。
          </p>
          <Decision
            label="idle timeoutを変えた翌日からの502"
            hint="社内の勤怠アプリではNginxを使わず、ALBからPumaに直接転送しています。時間のかかる集計のために、ALBのidle timeoutを60秒から300秒に変えました。その翌日から、集計と関係のない画面で1日に数件の502が返ります。どう直しますか。"
            options={[
              [
                'Pumaのスレッドを増やす',
                '空いているスレッドがあっても、閉じた接続に届いたリクエストは処理されません。メモリの使用量とDBのコネクションが増え、502は残ります。',
                false,
              ],
              [
                'Pumaのpersistent_timeoutを300秒より長くする',
                'Pumaは65秒で接続を閉じるので、ALBがまだ使えると考えている接続を、Pumaが先に閉じていました。受ける側を長くすれば502はなくなります。集計をジョブに変え、idle timeoutを60秒に戻せば、どちらの設定も変えずに済みます。',
                true,
              ],
            ]}
          />
          <p>
            まだ調べていないのは、リクエストがPumaに届いてからRailsの処理が始まるまでの待ち時間です。次の章では、Pumaがリクエストを受け取ってからスレッドに渡すまでを調べます。
          </p>
        </>
      </Reading>
    </>
  )
}
