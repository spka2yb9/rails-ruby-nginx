import { useState } from 'react'
import type { ChapterProps } from '../../desk'
import { Hint, Reading } from '../../components/Lesson'
import { CodeBlock, extractRegion } from '../../components/code'
import { Panel, usePanel } from '../../components/Lab'
import { Decision, Rows } from '../../components/Workshop'
import { rosterData, type Arrival, type Url } from '../../labs/windows/roster'
import {
  AgainLab,
  CheckLab,
  DownloadLab,
  ImportLab,
  ReadLab,
  type AgainView,
  type ImportView,
  type ReadView,
} from './RosterLab'
import gemfile from '../../../examples/roster_import/Gemfile?raw'
import reading from '../../../examples/roster_import/reading.rb?raw'
import model from '../../../examples/roster_import/roster_import.rb?raw'
import row from '../../../examples/roster_import/roster_import_row.rb?raw'
import controller from '../../../examples/roster_import/host_roster_imports_controller.rb?raw'
import large from '../../../examples/large_csv/records.json'
import largeCode from '../../../examples/large_csv/open.rb?raw'

const { saved } = rosterData

export function Roster({ tab }: ChapterProps) {
  const { panel, show } = usePanel()
  const [read, setRead] = useState<ReadView>({ sheet: 'quoted', way: 'split' })
  const [url, setUrl] = useState<Url>('standard')
  const [file, setFile] = useState<Arrival>('image')
  const [done, setDone] = useState<ImportView>({ way: 'each', scene: 'wrong' })
  const [again, setAgain] = useState<AgainView>({ way: 'each', file: 'fixed' })
  return (
    <>
      <Panel ref={panel}>
        {tab === 0 ? (
          <ReadLab view={read} select={setRead} />
        ) : tab === 1 ? (
          <DownloadLab url={url} select={setUrl} />
        ) : tab === 2 ? (
          <CheckLab file={file} select={setFile} />
        ) : tab === 3 ? (
          <ImportLab view={done} select={setDone} />
        ) : (
          <AgainLab view={again} select={setAgain} />
        )}
      </Panel>
      <Reading id="48" tab={tab}>
        <>
          <h2>名簿の名前が途中で切れた</h2>
          <p>
            写真教室（イベントID 8）の主催者から、参加者をまとめて登録したいという依頼が届きました。受け取ったのは、表計算ソフトで作った{' '}
            <code>roster.csv</code> です。
          </p>
          <p>
            CSVは表形式のデータを保存するテキストファイルの形式です。表の1行をテキストの1行に書き、項目の間をコンマで区切ります。この名簿では、1行目に列の名前を、2行目からは1行に1人分を書いています。担当者は2行目から1行ずつ読み、コンマで分割する処理を書きました。
          </p>
          <CodeBlock title="コンマで分割するコード" lang="rb" code={extractRegion(reading, 'split')} />
          <p>
            <code>lines</code> は文字列を1行ずつに分けた配列を返し、<code>drop(1)</code> は先頭の1行を除きます。
            <code>chomp</code> は行末の改行を取り除くメソッドです。
          </p>
          {show('名前にコンマを含む名簿を、コンマで分割する', () => setRead({ sheet: 'quoted', way: 'split' }))}
          <p>
            「伊藤, 星の会」という名前が2つに分かれ、前後に <code>"</code>{' '}
            も残りました。CSVでは、値の中にコンマや改行があるとき、値の全体を <code>"</code> で囲みます。<code>split</code> は{' '}
            <code>"</code> で囲まれているかを調べないので、値の中のコンマでも分割します。
          </p>
          <CodeBlock title="CSVライブラリで読むコード" lang="rb" code={extractRegion(reading, 'csv')} />
          {show('同じ名簿をCSVライブラリで読む', () => setRead({ sheet: 'quoted', way: 'csv' }))}
          <p>
            今度は1つの名前として読み取れました。<code>headers: true</code>{' '}
            を付けると、1行目を列名（ヘッダー）として扱います。<code>row["email"]</code>{' '}
            のように列名で値を取り出すので、主催者が列の順番を入れ替えても読み取れます。
          </p>
          <p>
            <code>csv</code> はRuby 3.4から、<code>Gemfile</code> に書いて追加するgemになりました。
          </p>
          <CodeBlock title="Gemfile（一部）" lang="rb" code={extractRegion(gemfile, 'csv')} />
          <h3>文字コードとBOM</h3>
          <p>
            文字をファイルに保存するとき、どの文字をどのバイト列で表すかを決めたルールを文字コードと呼びます。Railsが使うのはUTF-8です。表計算ソフトの保存形式によっては、日本語用の別の文字コードであるCP932を使ったり、UTF-8で保存したことを示すBOMというデータを、ファイルの先頭に付けたりします。
          </p>
          {show('先頭にBOMがある名簿をCSVライブラリで読む', () => setRead({ sheet: 'bom', way: 'csv' }))}
          <p>
            メールアドレスを読み取れませんでした。BOMは画面に表示されませんが、最初の列名は <code>email</code>{' '}
            の前にBOMが付いた文字列になっています。<code>row["email"]</code> では見つからず、<code>nil</code>{' '}
            が返ります。
          </p>
          {show('CP932で保存した名簿をCSVライブラリで読む', () => setRead({ sheet: 'cp932', way: 'csv' }))}
          <p>
            こちらは例外が発生しました。同じ「伊藤」でも、CP932とUTF-8では保存されるバイト列が違います。2行目をUTF-8として読めなかったので、名簿を読む前に文字コードをUTF-8にそろえます。
          </p>
          <CodeBlock title="app/models/roster_import.rb" lang="rb" code={extractRegion(model, 'text')} />
          <p>
            <code>file</code> はアップロードされた名簿で、<code>download</code>{' '}
            で中身を読み込みます。保存方法は次の節で扱います。
          </p>
          <p>
            <code>force_encoding</code>{' '}
            はバイト列を変えずに、どの文字コードとして読むかを指定するメソッドです。UTF-8として正しく読めるかを{' '}
            <code>valid_encoding?</code> で確認し、読めなければCP932として読み直してから、<code>encode</code>{' '}
            でUTF-8に変換します。最後の行の <code>{'"\\uFEFF"'}</code> がBOMです。<code>delete_prefix</code>{' '}
            は文字列の先頭にある場合だけBOMを取り除きます。
          </p>
          {show('文字コードをそろえてから読む', () => setRead({ sheet: 'cp932', way: 'text' }))}
          <p>「届いた名簿」を切り替えると、どの名簿からも2人分のメールアドレスと名前を読み取れます。</p>
          <Decision
            label="商品番号の先頭の0"
            hint="倉庫に、商品の一覧がCSVで届きました。商品番号は「00128」のように0から始まります。担当者はインポートする前に、商品名を1か所だけ修正することにしました。どの方法で修正しますか。"
            options={[
              [
                '表計算ソフトで開き、修正して上書き保存する',
                '商品番号が数値として読み込まれ、「128」と保存されることがあります。インポートすると、修正していない行まで「商品が見つからない」というエラーになります。',
                false,
              ],
              [
                '元のファイルを残し、コピーをテキストエディターで修正する',
                '「00128」のまま保存できます。元のファイルとの差分を見れば、修正した1行のほかに変わった行がないことも確認できます。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>名簿のURLを、ほかの人も開けた</h2>
          <p>
            アップロードされた名簿を保存しておくと、インポートした内容を後から元のファイルと比べられます。保存にはRailsのActive Storageを使います。モデルにファイルを添付する機能です。初めて使うときは、
            <code>bin/rails active_storage:install</code> と <code>bin/rails db:migrate</code>{' '}
            を実行し、ファイルの情報を保存するテーブルを作成します。
          </p>
          <CodeBlock title="app/models/roster_import.rb" lang="rb" code={extractRegion(model, 'attached')} />
          <p>
            <code>RosterImport</code> は名簿のインポート1回分を表すモデルです。この1行を書くと、名簿のファイルを{' '}
            <code>import.file</code> で扱えます。写真教室の名簿を1回アップロードすると、次のデータが保存されました。
          </p>
          <Rows
            label="名簿をアップロードした後に保存されたデータ"
            columns={['保存先', '内容', '実行記録の値']}
            rows={[
              ['roster_imports', '誰が、どのイベントの名簿をアップロードしたか', `イベントID ${saved.import.event_id}、会員ID ${saved.import.uploaded_by_id}`],
              ['roster_import_rows', '読み取った行', `${saved.rows.length}行`],
              ['active_storage_blobs', 'ファイルの名前、種類、サイズ', `${saved.blob.filename}、${saved.blob.content_type}、${saved.blob.byte_size}バイト`],
              ['active_storage_attachments', 'どのレコードに添付したか', `${saved.attachment.record_type} のID ${saved.attachment.record_id}`],
              ['ストレージのディレクトリ', 'ファイルの中身', `ファイル名は英数字${saved.key_length}文字`],
            ]}
          />
          <p>
            データベースに保存されるのは、ファイル名やサイズなどの情報です。ファイルの中身の保存先はストレージと呼びます。新しく作成したRailsアプリの開発環境では、
            <code>storage</code> ディレクトリをストレージとして使います。
          </p>
          <h3>ファイルを開ける人を制限する</h3>
          <p>
            Active Storageは保存したファイルを開くURLも用意します。このURLをインポートの画面に載せ、開く人を変えて試しました。
          </p>
          {show('Active StorageのURLを開く', () => setUrl('standard'))}
          <p>
            写真教室と関係のない人も、ログインしていない人も名簿を開けました。このURLは推測しにくい長い文字列ですが、有効期限がなく、開く人の権限も確認しません。主催者がURLをメールに貼れば、受け取った人は誰でも参加者のメールアドレスと名前を読めます。
          </p>
          <p>そこで、名簿を返す処理を自分のコントローラーに書きます。</p>
          <CodeBlock
            title="app/controllers/host/roster_imports_controller.rb"
            lang="rb"
            code={extractRegion(controller, 'file')}
          />
          <p>
            第14章の名簿と同じように、ログイン中の会員が担当するイベントの中から検索します。名簿のインポートもそのイベントの中から検索するので、URLのIDを書き換えても、ほかのイベントの名簿は開けません。
            <code>send_data</code> は渡したデータをファイルとしてダウンロードさせるRailsのメソッドです。
          </p>
          {show('権限を確認するURLを開く', () => setUrl('own'))}
          <p>
            開けたのは写真教室の主催者だけです。ただし、Active StorageのURLもまだ使えます。このアプリでは使わないので、
            <code>config/application.rb</code> に <code>config.active_storage.draw_routes = false</code>{' '}
            と書き、URLを作らないようにします。
          </p>
          {show('Active StorageのURLを作らない', () => setUrl('off'))}
          <p>主催者を含めて全員が404になりました。名簿を開けるのは、権限を確認するURLだけです。</p>
          <Hint>
            イベントの写真のように、誰に見せてもよいファイルもActive Storageで扱うアプリでは、この設定にすると写真を返す処理も自分で書くことになります。URLを残すなら、名簿のURLを画面やメールに出していないかを確認してください。
          </Hint>
          <h3>CarrierWaveで保存したファイル</h3>
          <p>
            引き継いだアプリではActive Storageの代わりにCarrierWaveというgemを使っていることがあります。モデルのカラムにはファイル名だけを保存し、保存先はアップローダーと呼ぶクラスに書きます。ジェネレーターで作ったままのアップローダーを使って名簿を保存すると、URLは{' '}
            <code>/uploads/roster_import/file/1/roster.csv</code> になりました。
          </p>
          <p>
            保存先は <code>public</code>{' '}
            の下なので、誰でもこのURLから名簿を開けます。途中の数字はインポートのIDです。同じ名前のファイルがほかにもあれば、数字を変えるだけで開けます。人に見せないファイルはアップローダーの{' '}
            <code>store_dir</code> で <code>public</code>{' '}
            の外に保存し、この節のように権限を確認するコントローラーから返します。保存する前のファイルを一時的に置く{' '}
            <code>cache_dir</code> も、デフォルトは <code>public</code>{' '}
            の下なので、一緒に変更します。Amazon S3に保存しているアプリでは、<code>fog_public</code>{' '}
            が <code>false</code> になっているかを確認してください。デフォルトは <code>true</code>{' '}
            で、誰でも読める設定です。
          </p>
          <p>
            <code>false</code> に変えても、前に保存したファイルは公開されたままです。<code>fog_public</code>{' '}
            で決まるのは、ファイルを保存するときに付ける公開の設定（ACL）だからです。<code>false</code>{' '}
            をデプロイすると、画面に載るURLは10分間だけ使える署名付きURL（第60章）に変わります。その後で、S3のバケットの「パブリックアクセスをすべてブロック」を有効にします。前に保存したファイルのACLも無視され、前のURLでは開けなくなります。公開してよい写真が同じバケットにあれば、先に別のバケットへ移します。
          </p>
          <p>
            この順番を逆にすると、<code>true</code>{' '}
            のまま動いているアプリからのアップロードが失敗します。名簿を見られたおそれがあってデプロイを待てないときは、ACLを無視する設定の <code>IgnorePublicAcls</code>{' '}
            だけを先に有効にします。この設定だけなら、アップロードは止まりません。ただし、デプロイが終わるまで画面には前のURLが載るので、主催者も名簿を開けなくなります。CloudFrontのようなCDN（第82章）から配信していた場合は、そこに残ったコピーも削除します。最後に、ログインしていないブラウザで前のURLを開き、403が返ることを確認してください。
          </p>
          <h3>ファイルの保存先と削除する時期</h3>
          <p>
            本番環境でリリースのディレクトリの中に保存すると、次のデプロイの後にファイルが見つからなくなります。サーバーが1台なら、第25章の{' '}
            <code>shared</code>{' '}
            のように、デプロイしても変わらない場所を使います。2台あると、1台目に保存した名簿を2台目から読めません。その場合はAmazon S3のように、どちらのサーバーからも使えるストレージを{' '}
            <code>config/storage.yml</code> に設定します。
          </p>
          <p>
            インポートが終わって元のファイルが不要になったら、<code>import.file.purge</code>{' '}
            で削除します。実行すると、ストレージのファイルも、データベースに保存したファイルの情報も0件になりました。読み取った5行は残っています。この行にもメールアドレスと名前が入っているので、第17章のメモと同じように、いつ削除するかを主催者と決めておきます。
          </p>
          <Decision
            label="病院の紹介状"
            hint="病院の予約サイトで、患者が紹介状のPDFを送れるようにします。受付の担当者の画面に載せるのは、どちらのURLですか。"
            options={[
              [
                '担当者かどうかを確認するコントローラーのURL',
                '担当を外れた人には404を返します。誰がいつ開いたかを監査ログに残す処理も、同じ場所に書けます。',
                true,
              ],
              [
                'Active Storageが用意するURL',
                'すぐに開けます。担当を外れた人も、保存しておいたURLから紹介状を読み続けられます。',
                false,
              ],
            ]}
          />
        </>
        <>
          <h2>拡張子が .csv の画像が届いた</h2>
          <p>
            <code>roster.csv</code>{' '}
            という名前でも、中身がCSVとは限りません。画像やExcelのブックの名前だけを変えたファイルかもしれません。画面のファイル選択で候補をCSVに絞っても、別の種類のファイルは送信できます。受け取ったサーバーで、サイズと種類をチェックします。
          </p>
          <CodeBlock title="app/models/roster_import.rb" lang="rb" code={extractRegion(model, 'check')} />
          <p>
            <code>on: :create</code>{' '}
            を付けたバリデーションは、新しいレコードを保存するときだけ実行されます。<code>1.megabyte</code>{' '}
            は1MBをバイト数で表した値です。許可する形式の配列には、第34章と同じように <code>freeze</code>{' '}
            を付けました。
          </p>
          {show('拡張子が .csv の画像をアップロードする', () => setFile('image'))}
          <p>
            ブラウザは <code>Content-Type</code> に <code>text/csv</code>{' '}
            を指定しましたが、バリデーションエラーになりました。<code>file.content_type</code>{' '}
            は、ブラウザが指定した値そのものではありません。Active Storageがファイルの先頭も調べ、画像と判定しました。PNGの画像やExcelのブックは、種類ごとに決まったバイト列で始まります。
          </p>
          <p>
            CSVはただのテキストなので、先頭に決まったバイト列がありません。この場合は、ファイル名とブラウザが指定した値から種類が決まります。
          </p>
          {show('Content-Typeが違うCSVをアップロードする', () => setFile('excel_type'))}
          <p>
            パソコンの設定によっては、ブラウザがCSVの <code>Content-Type</code> に{' '}
            <code>application/vnd.ms-excel</code> を指定します。中身は正しいCSVなので、<code>TYPES</code>{' '}
            に追加して受け付けました。ただし、種類をチェックしただけでは、名簿として読めるかまで分かりません。
          </p>
          <h3>列名と行番号</h3>
          <p>種類のチェックを通ったファイルを、1行ずつ読みます。</p>
          <CodeBlock title="app/models/roster_import.rb" lang="rb" code={extractRegion(model, 'read')} />
          <p>
            <code>%w[email name] - csv.headers</code>{' '}
            は必要な列名のうち、1行目になかったものです。足りない列があれば、独自に定義した <code>Unreadable</code>{' '}
            という例外を発生させます。<code>compact</code> は配列から <code>nil</code>{' '}
            を除くメソッドで、値が1つもない行を飛ばすために使いました。途中でエラーになったときに前半の行だけが残らないように、すべての行を1つのトランザクションで保存します。
          </p>
          {show('列名が違うCSVをアップロードする', () => setFile('header'))}
          <p>
            1行目が「メール,名前」になっていたので、エラーになりました。レスポンスには必要な列名を書きます。「インポートできませんでした」だけでは、主催者が次に何を直せばよいか分かりません。
          </p>
          <p>
            <code>csv.lineno</code>{' '}
            は読み終えた行の番号です。行と一緒に保存しておくと「4行目のメールアドレスを確認してください」と伝えられます。名前の中に改行がなければ、表計算ソフトに表示される行番号と同じです。
          </p>
          <h3>大きなファイルはNginxでも拒否する</h3>
          <p>1.4MBのCSVも試します。</p>
          {show('大きなCSVをアップロードする', () => setFile('big'))}
          <p>
            Railsがこのバリデーションを実行するのは、ファイルをすべて受け取った後です。本番環境では、大きすぎるファイルをRailsに転送する前にNginxで拒否します。Nginxの{' '}
            <code>client_max_body_size</code>{' '}
            のデフォルトは1MBで、超えたリクエストには413を返します。この実習ではNginxを通さずに送信したので、Railsのエラーメッセージが返りました。
          </p>
          <p>
            上限を5MBに上げるなら、Nginxとモデルの両方の設定を変更してください。リクエストの本文にはファイル以外のデータも含まれるので、Nginxの上限はモデルの上限より少し大きくします。
          </p>
          <h3>数十万行のファイルを読む</h3>
          <p>
            この名簿は1MBまでなので、<code>download</code>{' '}
            でファイル全体をメモリに読み込みました。仕入れ先から届く商品の一覧のように大きなCSVでは、書き方によって使うメモリが大きく変わります。{large.rows / 10000}万行、{large.megabytes}
            MBのファイルを3つの書き方で読みました。
          </p>
          <Rows
            label="読み方ごとの時間とメモリ"
            columns={['書き方', '読み終わるまでの時間', 'プロセスが使ったメモリの最大値']}
            rows={(
              [
                ['CSV.parse（全部の行を読み込んでから処理する）', 'parse'],
                ['CSV.new（読み込んだ文字列から1行ずつ取り出す）', 'new'],
                ['CSV.foreach（ファイルから1行ずつ読む）', 'foreach'],
              ] as const
            ).map(([name, way]) => [name, `${large.readers[way].seconds.toFixed(1)}秒`, `${large.readers[way].peak}MB`])}
          />
          <p>
            <code>CSV.foreach</code>{' '}
            は時間が長くなりますが、行数が増えてもメモリの使用量はほとんど変わりません。Active Storageの <code>open</code>{' '}
            は、保存したファイルをサーバーの一時ファイルに書き出してブロックに渡します。
          </p>
          <CodeBlock title="保存したファイルを1行ずつ読む" lang="rb" code={largeCode} />
          <p>
            <code>BOM|UTF-8</code> は、先頭にBOMがあれば取り除く指定です。CP932のファイルには <code>CP932:UTF-8</code>{' '}
            と指定します。{large.rows / 10000}
            万行の登録はリクエストの中では終わらないので、ファイルを保存したらレスポンスを返し、第55章で扱うジョブで続きを処理します。
          </p>
          <h3>エラーになったファイルを残さない</h3>
          <p>バリデーションとファイルの読み取りは、名簿を受け取るコントローラーから呼び出します。</p>
          <CodeBlock
            title="app/controllers/host/roster_imports_controller.rb"
            lang="rb"
            code={extractRegion(controller, 'create')}
          />
          <p>
            ファイルを選ばずに送信すると、届いたデータに <code>roster_import</code> がありません。<code>params.expect</code>{' '}
            では400になるので、<code>fetch</code> で空のハッシュに置き換え、「ファイルを選んでください」と表示します。
          </p>
          <p>
            <code>**input</code> はハッシュの中身を引数として渡す書き方です。ここでは <code>file:</code>{' '}
            にアップロードされたファイルが入ります。<code>e.record</code>{' '}
            はバリデーションでエラーになったレコードで、そのエラーメッセージをレスポンスに書きます。
          </p>
          <p>
            サイズと種類は <code>create!</code>{' '}
            のバリデーションでエラーになるので、ファイルはストレージに保存されません。列名をチェックするのは保存した後です。エラーになったら、ファイルを{' '}
            <code>purge</code>{' '}
            で削除し、インポートのレコードも削除します。実習でエラーになるファイルを順に選ぶと、残ったデータはどれも0件です。
          </p>
          <p>
            この名簿を読み取るのはRailsだけです。応募書類のように、受け取ったファイルをほかの人がダウンロードして開くサービスでは、ウイルスの検査が終わるまで公開しないようにします。
          </p>
          <Decision
            label="会議室のレイアウト図"
            hint="会議室の予約サイトで、机の並べ方をPNGの画像で受け取ります。画面のファイル選択ではPNGだけを選べるようにしました。サーバーでは何を調べますか。"
            options={[
              [
                'ファイル名の拡張子が .png かどうか',
                '名前だけを .png に変えた動画も保存されます。準備の当日に図を開けず、予約した人に問い合わせることになります。',
                false,
              ],
              [
                'Active Storageが判定した種類と、ファイルのサイズ',
                'PNGの画像は決まったバイト列で始まるので、名前だけを変えた動画はエラーになります。アップロードの直後に理由を返せば、予約する人はその場で別の画像を選び直せます。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>5行のうち2行に誤りがある</h2>
          <p>
            インポートの画面には、読み取った行が並びます。主催者が「登録する」を押したら、予約を追加します。ところが、この名簿には誤りが2か所ありました。4行目はメールアドレスの{' '}
            <code>mori</code> を <code>mroi</code>{' '}
            と打ち間違え、5行目は名前が空です。残りの3人は問題なく登録できます。
          </p>
          <p>
            1行分の処理では、第47章で作成した予約の受付処理を呼び出します。第47章で試作した <code>RosterRegistration</code>{' '}
            は、予約できない行を飛ばすだけでした。ここでは、予約できなかった理由も行ごとに記録します。
          </p>
          <CodeBlock title="app/models/roster_import_row.rb" lang="rb" code={extractRegion(row, 'book')} />
          <p>
            <code>e.message</code> には、受付処理が例外と一緒に渡した <code>full</code> や{' '}
            <code>already_booked</code> が入っています。名前が空の行では、モデルに書いたバリデーションが失敗して{' '}
            <code>ActiveRecord::RecordInvalid</code> が発生するので、理由を <code>blank_name</code>{' '}
            としました。<code>book</code> が返したハッシュは、その行の{' '}
            <code>state</code> や <code>reason</code> に保存します。
          </p>
          <p>この処理を5行分繰り返します。どこでコミットするかは2通り考えられます。</p>
          <h3>1行ずつコミットする</h3>
          <p>1つ目の書き方では、1行分の予約と結果をコミットしてから次の行に進みます。</p>
          <CodeBlock title="app/models/roster_import.rb" lang="rb" code={extractRegion(model, 'each')} />
          {show('1行ずつコミットする', () => setDone({ way: 'each', scene: 'wrong' }))}
          <p>
            3人の予約が登録され、エラーになった2行には理由が残りました。主催者への報告は保存した行の結果から作成しています。
          </p>
          <p>
            4行目の理由は <code>no_account</code>{' '}
            で、このメールアドレスの会員はいないという意味です。主催者は、名簿に書いた人が会員かどうかを知ることになります。ここでは、参加者から直接受け取った名簿の誤りを直してもらうために表示しました。誰でも主催者になれるサービスに変えるなら、他人のメールアドレスを並べて会員かどうかを調べる人が現れます。第45章の会員登録と同じように、本人へのメールだけで知らせる方法に変えます。
          </p>
          <p>
            予約と行の結果は、同じトランザクションでコミットします。別々にコミットすると、その間に処理が止まったとき、予約があるのに「未登録」と記録された行が残ります。
          </p>
          <p>
            「登録する」が続けて2回押されると、2つの処理が同じ行を登録しようとします。ロックした後に <code>reload</code>{' '}
            で行を読み直さないと、先に登録できた行の結果まで「すでに予約があります」に書き換わります。
          </p>
          <h3>1行でもエラーなら全体をロールバックする</h3>
          <p>2つ目の書き方では、名簿全体を1つのトランザクションに入れます。</p>
          <CodeBlock title="app/models/roster_import.rb" lang="rb" code={extractRegion(model, 'all')} />
          {show('1行でもエラーなら全体をロールバックする', () => setDone({ way: 'all', scene: 'wrong' }))}
          <p>
            予約は0件になりました。最初のエラーで処理をやめず、5行すべてを試してからロールバックするので、2か所の誤りを一度に伝えられます。コードの{' '}
            <code>|_, result|</code> の <code>_</code> は、受け取っても使わない値に付ける名前です。
          </p>
          <p>
            エラーの理由は <code>with_lock</code> の外で保存します。中で保存すると、<code>ROLLBACK</code>{' '}
            によって理由も一緒に消えるからです。第39章で使った <code>ActiveRecord::Rollback</code>{' '}
            は呼び出し元に伝わらないので、<code>with_lock</code> の後に書いたコードも続けて実行されます。
          </p>
          <p>
            先頭で <code>finished</code>{' '}
            を調べるのも、2回押されたときのためです。登録が済んだ名簿をもう一度処理すると、全員が「すでに予約があります」になり、結果が{' '}
            <code>failed</code> に書き換わります。
          </p>
          {show('空席が1つ足りない場合を見る', () => setDone({ way: 'all', scene: 'short' }))}
          <p>
            名簿に誤りがなくても、空席が4人分しかなければ誰も登録されません。「トランザクションの範囲」を「1行ずつコミットする」に切り替えると、先頭から4人が登録されます。
          </p>
          <h3>主催者の業務に合わせて選ぶ</h3>
          <p>2つの方法を、主催者の次の作業と、ほかの申し込みへの影響で比べます。</p>
          <Rows
            label="トランザクションの範囲の比較"
            columns={['比べること', '1行ずつコミットする', '全体をロールバックする']}
            rows={[
              ['誤りがあったとき', '正しい行は登録される', '1人も登録されない'],
              ['主催者が次に送る名簿', 'エラーになった行だけでよい', '修正した名簿全体'],
              ['ほかの申し込みを待たせる時間', '1行を処理する間', '名簿全体を処理する間'],
              ['向いている例', '早く席を確保したい参加者', '全員そろって参加する班'],
            ]}
          />
          <p>
            どちらの方法もイベントの行をロックするので、処理している間は本人の画面からの申し込みが待たされます。全体をロールバックする方法では、名簿が長いほど待ち時間も長くなります。
          </p>
          <p>
            写真教室の主催者に聞くと、参加者はそれぞれ別に申し込んだ人たちでした。誤りのない人の席を先に確保したいという希望だったので、1行ずつコミットする方法を選びます。
          </p>
          <Decision
            label="倉庫の入荷"
            hint="仕入れ先から届いた1枚の伝票に、20種類の商品が載っています。伝票のファイルをインポートすると、1種類だけ商品番号が見つかりませんでした。伝票の合計金額は経理の記録にも使います。どうしますか。"
            options={[
              [
                '伝票全体をロールバックし、商品番号を修正してインポートし直す',
                '修正するまで20種類とも出荷できません。インポートした後は、商品の合計と伝票の合計が一致します。',
                true,
              ],
              [
                '見つかった19種類を先に登録する',
                '19種類はすぐに出荷できますが、残りの1種類を登録するまで、商品の合計が伝票の合計と一致しません。伝票の合計は経理の記録にも使うので、金額の合わない記録が残ります。',
                false,
              ],
            ]}
          />
        </>
        <>
          <h2>修正した名簿をもう一度送る</h2>
          <p>
            主催者は報告を読み、4行目のメールアドレスと5行目の名前を修正しました。ファイルには、登録が済んだ3人の行も残っています。
          </p>
          {show('修正した名簿を全員分送る', () => setAgain({ way: 'each', file: 'fixed' }))}
          <p>
            登録が済んだ3人は「すでに予約があります」というエラーになり、修正した2人だけが登録されました。予約の受付処理が1人1件のルールを確認しているので、同じ行をもう一度送っても予約は増えません。
          </p>
          {show('同じファイルを送る', () => setAgain({ way: 'each', file: 'roster' }))}
          <p>
            同じファイルをもう一度送っても、予約は3件のままです。ただし、5行とも「エラー」と並ぶ報告を見ると、主催者は失敗したと思うかもしれません。
            <code>already_booked</code> の行を「登録済み」として分けて数えると、修正が必要な行だけが残ります。
          </p>
          <h3>修正した行だけを送ると足りなくなる場合</h3>
          <p>1行でもエラーなら全体をロールバックする方法でも試します。</p>
          {show('全体をロールバックした後、修正した2行だけを送る', () => setAgain({ way: 'all', file: 'rest' }))}
          <p>
            1回目に登録された人はいないので、2人分だけを送ると残りの3人の予約がないままになります。報告に「ほかの行も登録していません」と書いてあれば、主催者は名簿全体を再送できます。
          </p>
          <h3>途中で止まったインポートを再開する</h3>
          <p>
            名簿を処理している間に、サーバーが再起動することもあります。2人分を処理したところでプロセスを止め、同じインポートをもう一度実行しました。
          </p>
          {show('1行ずつコミットするインポートを再開する', () => setAgain({ way: 'each', file: 'resume' }))}
          <p>
            止まった時点で、2行が「登録済み」、3行が「未登録」と記録されています。<code>register_each!</code> は{' '}
            <code>state</code> が <code>pending</code> の行だけを選ぶので、続きの3人から始まります。
          </p>
          {show('全体をロールバックするインポートを再開する', () => setAgain({ way: 'all', file: 'resume' }))}
          <p>
            こちらはコミットする前に止まったので、2人分の予約も残っていません。もう一度実行すると、最初の行からやり直します。
          </p>
          <p>
            数十行の名簿なら、アップロードした画面で結果を待てます。数千行になるとレスポンスまでに時間がかかり、途中で接続が切れるおそれもあります。先にレスポンスを返し、残りの処理を別のプロセスで続ける方法は第55章で扱います。
          </p>
          <Decision
            label="結果が表示されなかったインポート"
            hint="図書館で、購入した本の一覧をCSVでインポートしました。送信した後に通信が切れ、結果の画面が表示されません。最初に何をしますか。"
            options={[
              [
                'インポートの一覧を開き、前回の状態を確認する',
                '終わっていれば、再送せずに済みます。途中で止まっていれば、残りの行から再開できます。',
                true,
              ],
              [
                '同じファイルをもう一度送る',
                '1回目の登録が済んでいて、同じ本かどうかを判定する処理がなければ、どの本も2冊ずつ登録されます。',
                false,
              ],
            ]}
          />
          <p>
            名簿のインポートは主催者の画面から始めました。次の章では、画面を使わない相手から申し込みを受け付けます。相手は市民講座の案内サイトです。案内サイトのプログラムが送信したリクエストを受け取り、同じ受付処理で予約を登録します。
          </p>
        </>
      </Reading>
    </>
  )
}
