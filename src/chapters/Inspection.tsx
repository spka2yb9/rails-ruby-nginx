import { useState } from 'react'
import { Hint, Reading } from '../components/Lesson'
import { Decision, Rows } from '../components/Workshop'
import { CodeBlock } from '../components/code'
import { Panel, usePanel } from '../components/Lab'
import type { ChapterProps } from '../desk'
import { rollback } from '../labs/deploy'
import { checkRelease, eventResponse, linkHistory } from '../labs/release'
import { startInspection, type Inspection, type Phase, type Trial } from '../labs/inspection'
import { InspectionLab } from './InspectionLab'
import record from '../../examples/release_records.json'
import spec from '../../examples/release/receipt_spec.rb?raw'

const version = `revision = Rails.root.join("REVISION")
Rails.configuration.x.release = revision.exist? ? revision.read.strip : "-"`
const header = 'response.set_header("X-Events-Release", Rails.configuration.x.release)'
const dump =
  'mysqldump -h web01 -u recorder -p --default-character-set=utf8mb4 \\\n  --single-transaction --no-tablespaces --set-gtid-purged=OFF \\\n  events_staging > backup.sql'
const restore =
  'mysql -h restore01 -u recorder -p --default-character-set=utf8mb4 \\\n  events_restore < backup.sql'
const showRows = 'SELECT id, event_id FROM reservations ORDER BY id;'

export function InspectRelease({ tab }: ChapterProps) {
  const [state, select] = useState<Inspection>(() => startInspection('A'))
  const { panel, show } = usePanel()
  const replay = (trial: Trial, phase: Phase, label: string) => show(label, () => select({ trial, phase }))

  return (
    <>
      <Panel ref={panel} shared>
        <InspectionLab state={state} select={select} />
      </Panel>
      <Reading id="26" tab={tab}>
        <>
          <h2>レスポンスを返したアプリのバージョンを調べる</h2>
          <p>
            主催者から「完了画面の『予約番号』を『受付番号』に変えたい」と依頼がありました。完了画面は申し込みの後に予約番号を表示する画面です。第9章では確認画面と呼びました。
          </p>
          <p>
            これまでのアプリをv1、見出しを変えたアプリをv2と呼びます。今回はテーブルの構造も予約番号の付け方も変えません。
          </p>
          <p>
            第25章でデプロイしたステージングサーバーには、すでに予約が1件あります。v2をデプロイする前に、データベースの内容をファイルに保存しました。このように保存したデータをバックアップと呼びます。「別のDBへの復元」の節で、保存した内容を別の環境に読み込みます。
          </p>
          <p>
            デプロイの担当者はサーバーに置いたアプリのバージョンを確認し、動作確認の担当者は募集ページを開いてレスポンスに入っているバージョンを調べます。実習では条件の違う3つの実行記録をAからCのボタンで切り替えられます。最初に記録Aを最後まで進めてから、記録Bで2つのバージョンを比べてください。
          </p>
          {replay('B', 'version', '記録Bでバージョンを比べる')}
          <CodeBlock title="web01 にデプロイしたバージョンを調べる" lang="sh" code={checkRelease} />
          <CodeBlock
            title="記録Bでイベント7の募集ページを開いたときのレスポンス（抜粋）"
            lang="txt"
            code={eventResponse(record.stale)}
          />
          <p>
            <code>current</code> のリンク先はv2です。ところが、レスポンスの <code>X-Events-Release</code>{' '}
            はv1です。Pumaが起動したときに読み込んだv1のアプリが、そのままリクエストを処理し続けていました。
          </p>
          <h3>レスポンスにバージョンを入れる仕組み</h3>
          <p>
            次のファイルを追加し、Railsの起動時にバージョンを読み込みます。<code>Rails.root</code>{' '}
            はこのアプリのディレクトリです。<code>join</code> でファイル名をつなげ、<code>read</code>{' '}
            で内容を読み込み、<code>strip</code> で末尾の改行などを取り除きます。<code>REVISION</code>{' '}
            はデプロイしたときに作られるので、ローカルやCIにはありません。<code>exist?</code>{' '}
            で調べ、なければ <code>-</code> を入れます。
          </p>
          <CodeBlock title="config/initializers/release.rb" lang="rb" code={version} />
          <p>
            <code>config/initializers</code>{' '}
            に置いたRubyのファイルは、Railsが起動時に実行します。ここではアプリ独自の設定{' '}
            <code>x.release</code>{' '}
            にバージョンを保存し、コントローラーがその値をレスポンスヘッダーに設定します。
          </p>
          <CodeBlock title="ApplicationController でレスポンスヘッダーを設定する行" lang="rb" code={header} />
          <p>
            もしリクエストのたびに <code>current/REVISION</code>{' '}
            を読み込んでいたら、v1が動いたままでも、リンク先が切り替わった直後からレスポンスにv2と表示されてしまいます。そのため、起動したときに読み込んだ値と、現在のリンク先を別々に調べます。
          </p>
          <Hint>
            今回のステージング環境はサーバーが1台だけです。ほかに操作中の人がいないことを確認してから、
            <code>sudo systemctl restart puma.service</code>{' '}
            でPumaを再起動します。再起動が終わるまでは一時的に接続できません。再起動した後に同じリクエストを送り、v2と表示されるかを確認してください。
          </Hint>
        </>
        <>
          <h2>予約は保存できたのに完了画面が開かない原因を調べる</h2>
          <p>
            第9章では申し込みを送信するPOSTと完了画面を開くGETを分けました。ここでも架空の名前で1件だけ申し込み、2つのレスポンスを順に読みます。
          </p>
          {replay('C', 'saved', '記録Cで申し込みの直後から始める')}
          <CodeBlock
            title="申し込みを送信したときと、完了画面を開いたときのレスポンス"
            lang="txt"
            code={
              'POST /events/7/reservations\n' +
              record.save.status +
              '\nLocation: ' +
              record.save.location +
              '\n\nGET ' +
              record.save.location +
              '\n' +
              record.failed.status
            }
          />
          <p>
            ステータスコードが303のレスポンスでは、<code>Location</code>{' '}
            ヘッダーが次に開くURLを表します。今回は <code>/reservations/2</code>{' '}
            です。このURLを開くと500が返りました。500はサーバーでエラーが発生し、リクエストの処理を完了できなかったことを表します。予約が保存されたかどうかは、データベースを見れば分かります。
            <code>web01</code> の <code>/srv/events/current</code> で <code>bin/rails dbconsole</code>{' '}
            を実行すると、アプリの設定と同じデータベースに接続し、次のようなSQLを入力できます。
          </p>
          <CodeBlock title="申し込みを再送する前に、events_staging の行を調べる" lang="sql" code={showRows} />
          <Rows
            label="記録Cで申し込みを送信した直後の予約"
            columns={['id（予約番号）', 'event_id（イベントID）']}
            rows={record.saved.map((row) => row.map(String))}
          />
          <p>
            予約番号1に加えて、イベント7に対する予約番号2の行が保存されています。POSTを再送すると、同じ人の予約がもう1件作成されるおそれがあります。先に完了画面の処理を調べます。
          </p>
          <h3>2つのリクエストをログで見分ける</h3>
          <p>
            500になった原因は、第25章で共有のディレクトリに置いたRailsのログで調べます。申し込みと完了画面のリクエストIDで検索すると、次の行が見つかりました。
          </p>
          <CodeBlock
            title="shared/log/staging.log から抜粋"
            lang="txt"
            code={record.save.log + '\n' + record.failed.log + '\n[failed] ' + record.detail}
          />
          <p>
            第20章で使ったリクエストIDを、ここでは <code>save</code> と <code>failed</code> にしました。
            <code>failed</code> の行にある <code>key not found</code> は、環境変数 <code>RECEIPT_LABEL</code>{' '}
            が見つからないという意味です。v2はこの環境変数の値を使って見出しを作ります。
          </p>
          <CodeBlock
            title="v2で完了画面の見出しを決める行"
            lang="rb"
            code={'label = ENV.fetch("RECEIPT_LABEL")'}
          />
          <p>
            第21章ではデータベースの設定が足りず、起動の途中でエラーになりました。今回の{' '}
            <code>ENV.fetch</code>{' '}
            の行が初めて実行されるのは、完了画面を開いたときです。Pumaが起動して募集ページを開けても、完了画面まで確認しないと環境変数の不足を見落とします。
          </p>
          <h3>環境変数があるときとないときを同じテストで比べる</h3>
          <p>
            実行記録では予約を1回だけ保存しました。その後、<code>RECEIPT_LABEL</code>{' '}
            を設定したv2と、設定せずに起動したv2で、同じ予約番号2の完了画面を開きました。記録AとCはこの結果を使っています。受け取ったレスポンスは第5章で扱ったRSpecで検査しました。
          </p>
          <Rows
            label="完了画面を開いたときの結果"
            columns={['RECEIPT_LABEL', 'GETの結果', 'RSpecの結果', 'curlの所要時間']}
            rows={[
              ['設定あり', '200　受付番号 2', record.passed, record.receipt.ms + ' ms'],
              ['設定なし', '500', record.rejected, record.failed.ms + ' ms'],
            ]}
          />
          <details className="release-details">
            <summary>保存と表示を別々に確認するRSpecのコードを読む</summary>
            <p>
              1つ目のテストで、申し込みの前後で増えた件数とリダイレクト先を確認します。2つ目のテストで、GETのステータスコードと本文を確認します。
              <code>LAB_RECEIPT</code> は、検査するレスポンスのファイルを選ぶための環境変数です。
              <code>RECEIPT_LABEL</code> はアプリが見出しに使います。
            </p>
            <CodeBlock title="レスポンスを検査する receipt_spec.rb" lang="rb" code={spec} />
          </details>
          <p>
            <code>ms</code> はミリ秒で、1秒の1000分の1です。<code>curl</code>{' '}
            の所要時間には接続やレスポンスの受信にかかった時間も含まれます。Railsの <code>Completed</code>{' '}
            に出る時間とは、計測する範囲が違います。どちらも1回だけ計測した値です。速さを比較するときは、条件をそろえて何度も計測します。
          </p>
        </>
        <>
          <h2>バックアップに含まれる予約を調べる</h2>
          <p>
            バックアップのファイルから、データベースを使える状態に戻すことを復元と呼びます。今回のバックアップはv2をデプロイする直前に作成しました。予約番号2が保存されたのは、その後です。
          </p>
          {replay('C', 'restore', '復元先を選んで予約を比べる')}
          <p>
            動作確認に使っている <code>events_staging</code>{' '}
            には、予約番号1と2があります。バックアップには、テーブルを削除して作り直すSQLが入っています。ここに読み込むと、後から増えた予約番号2が消えます。そのため、別のMySQLを用意し、空のデータベース{' '}
            <code>events_restore</code> に復元しました。
          </p>
          <h3>バックアップを作成するコマンドと復元するコマンド</h3>
          <p>
            実行記録ではv2をデプロイする前に復元を済ませ、予約が増えた後にも復元先の内容を確認しました。実習では復元先を選ぶところから試せます。次の例ではステージング環境のMySQLを{' '}
            <code>web01</code>、復元先のMySQLを <code>restore01</code>{' '}
            と呼びます。実際に試すときは、両方のMySQLに接続できるマシンで実行します。バックアップのファイルは、コマンドを実行したディレクトリに作られます。この章では自分のデータベースに接続したり、パスワードを入力したりする必要はありません。
          </p>
          <CodeBlock
            title="デプロイの前に、events_staging の内容をSQLのファイルに書き出す例"
            lang="sh"
            code={dump}
          />
          <p>
            <code>mysqldump</code> はテーブルの定義やデータをSQLとして書き出すコマンドです。<code>-h</code>{' '}
            には接続先、<code>-u</code> にはユーザーを指定します。<code>-p</code>{' '}
            はパスワードを入力するためのオプションです。<code>&gt;</code>{' '}
            の右には保存先のファイルを書きます。同じ名前のファイルがすでにあると上書きされます。
          </p>
          <details className="release-details">
            <summary>mysqldumpのオプションを1つずつ確認する</summary>
            <Rows
              label="この例で指定したmysqldumpのオプション"
              columns={['オプション', 'この例での意味']}
              rows={[
                [
                  '--default-character-set=utf8mb4',
                  '接続に使う文字コードを指定する。書き出すときと読み込むときでそろえ、日本語の文字化けを防ぐ',
                ],
                ['--single-transaction', 'InnoDBのテーブルを、ある1つの時点のデータとして読み取る'],
                ['--no-tablespaces', 'データを格納する領域を作成するSQLを含めない'],
                [
                  '--set-gtid-purged=OFF',
                  'トランザクションの識別子（GTID）に関する設定を、復元先に持ち込まない',
                ],
              ]}
            />
            <p>
              InnoDBはMySQLでデータの読み書きを担当するストレージエンジンです。書き出している間は、テーブルの構造を変更しません。変更を別のデータベースに複製するレプリケーションを使っている環境では、その構成に合ったバックアップの方法を選びます。
            </p>
          </details>
          <CodeBlock
            title="別の環境に用意した空のデータベースで、ファイルのSQLを実行する例"
            lang="sh"
            code={restore}
          />
          <p>
            <code>&lt;</code>{' '}
            は右に書いたファイルの内容をコマンドに渡す記号です。今回のファイルにはデータベースを切り替える{' '}
            <code>USE</code>{' '}
            文を含めていません。そのため、復元先のデータベース名をコマンドで指定できます。読み込む前に、接続先とファイルの内容を確認します。
          </p>
          <CodeBlock
            title="復元したデータベースで、イベント名と予約を確認する"
            lang="sql"
            code={'SELECT name FROM events WHERE id = 7;\n' + showRows}
          />
          <p>
            復元先からは「{record.restoredEvent}
            」と、イベント7の予約番号1が返りました。バックアップを作成したのは、予約番号2を受け付ける前です。復元には成功しましたが、アプリの接続先をこのデータベースに切り替えると、参加者は予約番号2を開けなくなります。
          </p>
        </>
        <>
          <h2>v2の動作確認を続けるかを判断する</h2>
          <p>
            デプロイの前に、動作確認を続ける条件をチームで決めておきます。今回の条件は、v2がレスポンスを返すこと、予約が1件だけ増えること、完了画面にその予約番号が表示されることです。別の環境でバックアップを復元した結果も確認します。
          </p>
          {replay('C', 'decide', '記録Cの結果を見て対応を決める')}
          <p>
            記録Cでエラーになったのは完了画面です。環境変数を設定し、Pumaを再起動して直す方法もあります。今回は担当者と相談し、動作を確認済みのv1へ先に戻して、チームの動作確認を再開することにしました。このように、前のバージョンに戻す操作をロールバックと呼びます。
          </p>
          <h3>v1でも新しい予約を読み込めるかを確認する</h3>
          <p>
            今回はテーブルの構造とデータの形式を変えていません。v1のコードも残っています。そのため、v2を使っている間に増えた予約を残したまま、アプリだけを戻せます。
          </p>
          <Hint>
            たとえば、v1が使うカラムをv2のデプロイで削除していたら、コードを戻してもデータの読み込みに失敗します。その場合はv1でも読み込めるようにテーブルを直してからv1を起動するか、現在のテーブルで動くように修正したアプリをデプロイするかを検討します。
          </Hint>
          <h3>サーバーが1台のときのロールバックの手順</h3>
          <p>
            動作確認の担当者に一時停止を伝え、処理中の申し込みがないことを確認します。実行記録ではロールバックの終盤に、Capistranoがv2のディレクトリを圧縮してから削除しました。削除された後は、Pumaがv2のファイルを開こうとしても読み込めません。そのため、今回はPumaを先に停止します。
          </p>
          <CodeBlock title="web01 でPumaを停止する" lang="sh" code="sudo systemctl stop puma.service" />
          <CodeBlock title="ローカルでロールバックを実行する" lang="sh" code={rollback} />
          <p>
            この構成で <code>deploy:rollback</code> を実行すると、Capistranoは1つ前のバージョンを選び、
            <code>current</code>{' '}
            のリンク先を戻します。データベースに保存した予約は変わりません。Pumaも起動しないので、後で別に起動します。
          </p>
          <p>
            次の表は初回のデプロイからロールバックまでの <code>current</code> のリンク先を順に並べたものです。
          </p>
          <Rows
            label="初回のデプロイからロールバックまでのリンク先"
            columns={['直前に終わったタスク', '対象のバージョン', 'current のリンク先']}
            rows={linkHistory}
          />
          <p>
            下から2行目の <code>deploy:reverting</code> で、戻す先がv1に決まりました。この時点の{' '}
            <code>current</code> はまだv2を指しています。最後の <code>deploy:publishing</code>{' '}
            で、リンク先がv1に戻りました。リンク先を調べただけでは、Pumaがどのバージョンを動かしているかは分かりません。
          </p>
          <details className="release-details">
            <summary>Capistranoのソースコードで、リンクを切り替える処理を探す</summary>
            <p>
              実行に使ったCapistrano {record.capistrano}の <code>lib/capistrano/tasks/deploy.rake</code> で{' '}
              <code>task :publishing</code> を検索すると、次の定義があります。
            </p>
            <CodeBlock
              title="namespace :deploy の中の publishing"
              lang="rb"
              code={'task :publishing do\n  invoke "deploy:symlink:release"\nend'}
            />
            <p>
              <code>invoke</code> は別のタスクを呼び出します。同じファイルの <code>namespace :symlink</code>{' '}
              の中で <code>task :release</code> を探すと、<code>ln -s</code> で一時的なリンクを作り、
              <code>mv</code> で <code>current</code>{' '}
              の場所に移動する処理が見つかります。ロールバックした後にv2のディレクトリを削除するのは{' '}
              <code>task :cleanup_rollback</code> です。
            </p>
          </details>
          <CodeBlock
            title="web01 でv1に戻ったことを確認してからPumaを起動する"
            lang="sh"
            code={
              checkRelease + '\nsudo systemctl start puma.service\nsystemctl status puma.service --no-pager'
            }
          />
          <p>
            イベント7の募集ページがv1から200を返したら、申し込んだときと同じブラウザで、500になった{' '}
            <code>GET /reservations/2</code> をもう一度試します。表示が「予約番号
            2」に戻り、データベースに予約が2件あることまで確認します。
          </p>
          <blockquote>
            v2では予約を保存できましたが、完了画面の見出しに使う環境変数が見つからず500になりました。v1に戻し、停止前に受け付けた予約番号2を開けることを確認しました。停止前の予約は2件とも残っています。次のデプロイの前に環境変数の設定を確認し、完了画面までテストします。
          </blockquote>
          <h3>別の業務で試す　通販サイトの納品書</h3>
          <p>
            注文を受け付けた後、納品書を表示すると500が返りました。注文の受付は一時停止しています。今回のデプロイでは、旧バージョンのアプリが納品書を作るときに使うカラムを削除しました。デプロイ前のバックアップには、最後の注文が入っていません。
          </p>
          <Decision
            label="注文を残して納品書を直す方法"
            hint="予約の例とは、旧バージョンのアプリが現在のテーブルを読み込めるかどうかが違います。チームにどの対応を提案しますか。"
            options={[
              [
                '注文を残し、現在のテーブルで納品書を作れるように修正したアプリを試す',
                '注文を失わずに納品書の表示を直す方針です。最後の注文も含めて金額と宛名を照合し、受付を再開できるかを判断します。',
                true,
              ],
              [
                '予約のときと同じ手順で、すぐに旧バージョンのアプリを起動する',
                '旧バージョンのアプリが使うカラムはすでに削除されています。コードだけを戻しても、納品書を作れません。',
                false,
              ],
              [
                'デプロイ前のバックアップで現在のデータベースを上書きする',
                '最後の注文を失うおそれがあります。バックアップの内容は別のデータベースに復元して確認します。',
                false,
              ],
            ]}
          />
        </>
      </Reading>
    </>
  )
}
