import { useState } from 'react'
import type { ChapterProps } from '../../desk'
import { Hint, Reading } from '../../components/Lesson'
import { CodeBlock, extractRegion } from '../../components/code'
import { Panel, usePanel } from '../../components/Lab'
import { Decision, Rows } from '../../components/Workshop'
import { brokenRows, exportData, type Outcome, type Writer } from '../../labs/schedule/export'
import {
  AccessLab,
  CostLab,
  JobLab,
  ResumeLab,
  SheetLab,
  WriterLab,
  type AccessView,
  type ResumeView,
  type SheetView,
} from './ExportLab'
import job from '../../../examples/booking_export/app/app/jobs/booking_export_job.rb?raw'
import controller from '../../../examples/booking_export/app/app/controllers/host/booking_exports_controller.rb?raw'
import bookingCsv from '../../../examples/booking_export/app/app/models/booking_csv.rb?raw'
import bookingExport from '../../../examples/booking_export/app/app/models/booking_export.rb?raw'
import routes from '../../../examples/booking_export/app/config/routes.rb?raw'
import tasks from '../../../examples/booking_export/app/lib/tasks/booking_exports.rake?raw'
import tables from '../../../examples/booking_export/boot.rb?raw'
import all from '../../../examples/booking_export/ways/all.rb?raw'
import batches from '../../../examples/booking_export/ways/batches.rb?raw'
import chunks from '../../../examples/booking_export/ways/chunks.rb?raw'
import first from '../../../examples/booking_export/ways/first/booking_csv.rb?raw'
import scratch from '../../../examples/booking_export/ways/scratch.rb?raw'
import stream from '../../../examples/booking_export/ways/stream.rb?raw'

const { value: formula } = exportData.cells.plain[3]
const { text: quoted } = exportData.small.generated

export function Export({ tab }: ChapterProps) {
  const { panel, show } = usePanel()
  const [writer, setWriter] = useState<Writer>('joined')
  const [sheet, setSheet] = useState<SheetView>({ mark: 'without', guard: 'plain', open: 'click' })
  const [size, setSize] = useState('1000')
  const [outcome, setOutcome] = useState<Outcome>('finished')
  const [resume, setResume] = useState<ResumeView>({ make: 'scratch', halt: 'TERM' })
  const [access, setAccess] = useState<AccessView>({ delivery: 'mail', opener: 'host' })
  return (
    <>
      <Panel ref={panel}>
        {tab === 0 ? (
          <WriterLab writer={writer} select={setWriter} />
        ) : tab === 1 ? (
          <SheetLab view={sheet} select={setSheet} />
        ) : tab === 2 ? (
          <CostLab size={size} select={setSize} />
        ) : tab === 3 ? (
          <JobLab outcome={outcome} select={setOutcome} />
        ) : tab === 4 ? (
          <ResumeLab view={resume} select={setResume} />
        ) : (
          <AccessLab view={access} select={setAccess} />
        )}
      </Panel>
      <Reading id="60" tab={tab}>
        <>
          <h2>予約の一覧を表計算ソフトで開けるファイルにする</h2>
          <p>
            各地で天体観測会を開いている主催者から「昨年度の予約を1年分、表計算ソフトで見たい」と依頼されました。イベントは250件、予約は前のシステムからインポートした分も含めて10万件あります。表計算ソフトで開けて、プログラムでも読み取れるように、CSVのファイルに出力します。Excelの1枚のシートに入るのは1,048,576行までなので、10万件なら1つのファイルで渡せます。1枚に収まらない件数のときは、期間で分けます。
          </p>
          <p>
            最初に、何のために使うのかを主催者に聞きました。参加者が多いイベントと、備考に書かれた要望を調べたいそうです。そこで、予約番号、イベント名、開催日時、名前、ステータス、備考の6列を出力することにしました。メールアドレスは使わないので出力しません。ダウンロードしたファイルはコピーされて残るため、必要のない個人情報は入れないようにします。
          </p>
          <p>
            いきなり10万件を作らず、8月21日の「夜の天体観測会」の4件でサンプルを作ります。主催者に開いてもらい、列や表示を直してから件数を増やします。
          </p>
          <h3>値をコンマでつなぐ</h3>
          <p>1件の予約を6つの値の配列にするメソッドを作りました。</p>
          <CodeBlock title="app/models/booking_csv.rb" lang="rb" code={extractRegion(first, 'row')} />
          <p>
            <code>strftime</code> は日時を文字列に変換するメソッドで、引数に形を書きます。<code>%Y</code> は年、<code>%m</code> は月、<code>%d</code> は日、
            <code>%H:%M</code> は時刻に置き換わります。この配列の値をコンマでつなぎ、1行にします。
          </p>
          <CodeBlock title="app/models/booking_csv.rb（1行を作る処理）" lang="rb" code={extractRegion(first, 'join')} />
          <p>先頭に列名の行を付け、4件分を書き出しました。このファイルを第48章で使ったCSVライブラリで読み直します。</p>
          {show('コンマでつないだファイルを読み直す', () => setWriter('joined'))}
          <p>
            予約番号2の名前は「星の会, 青木 葵」です。値の中のコンマで2つに分かれたので、その後の値が1列ずつ右にずれました。予約番号3の備考は <code>"</code>{' '}
            で始まるため、値を囲む記号として解釈され、エラーになりました。予約番号4は備考に改行があるので、1件の予約が2行に分かれています。参加者が入力する値にはこうした文字も入ります。
          </p>
          <h3>CSVライブラリで1行を作る</h3>
          <p>
            CSVライブラリの <code>CSV.generate_line</code> は配列から1行分の文字列を作ります。
          </p>
          <CodeBlock title="app/models/booking_csv.rb（1行を作る処理）" lang="rb" code={extractRegion(first, 'generate')} />
          {show('CSV.generate_lineで作ったファイルを読み直す', () => setWriter('generated'))}
          <p>
            4件とも元の値のまま読み直せました。コンマ、改行、<code>"</code> を含む値は、全体が <code>"</code> で囲まれています。値の中の <code>"</code>{' '}
            は2つ続けて書くので、予約番号3の行は次のようになりました。
          </p>
          <CodeBlock title="予約番号3の行" lang="txt" code={quoted.split('\n')[3]} />
          <p>
            この書き方はRFC 4180という文書にまとめられています。CSVを作る処理でも読み取る処理でも、自分で文字列をつないだり <code>split</code>{' '}
            で分けたりせず、ライブラリを使います。作った文字列を第48章の <code>send_data</code> で返せば、主催者がブラウザからダウンロードできます。
          </p>
          <h3>列の名前と順番を後から変えない</h3>
          <p>
            主催者が表計算ソフトで集計の式を作ると、その式は「F列が備考」のような列の位置を使います。プログラムで読み取る場合も、列名か列の位置を指定します。第49章のAPIと同じように、後から列名を変えたり、途中に列を入れたりすると、読み取る側が別の値を使ってしまいます。列を増やすときは最後に追加し、変更する前に使っている人へ伝えます。
          </p>
          <Decision
            label="配送会社に渡す出荷の一覧"
            hint="倉庫では出荷の一覧をCSVにして、毎朝配送会社に渡しています。配送会社のプログラムは左から3番目の列を住所として読み取ります。「重さ」の列を追加することになりました。どこに追加しますか。"
            options={[
              [
                '住所の左に追加する',
                '住所は4番目に移りますが、配送会社のプログラムは3番目の重さを住所として読み取ります。エラーにならなければ、間違った伝票が印刷されるまで気づけません。',
                false,
              ],
              [
                '最後の列として追加する',
                '住所の位置は変わりません。それでも、列の数が増えるとエラーにするプログラムもあります。サンプルのファイルと追加する日を先に伝え、読み取れることを確認してもらいます。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>サンプルを開くと、電話番号の先頭の0が消えていた</h2>
          <p>
            サンプルを開いた主催者から連絡がありました。日本語が読めない文字になり、備考に書かれた電話番号からは先頭の0が消えているそうです。ファイルの中身を調べると、値はデータベースと同じでした。値を変えたのはCSVを開いた表計算ソフトです。
          </p>
          <p>
            実習の「表計算ソフトの画面」はMicrosoftの資料をもとにExcelの表示を再現したものです。備考には参加者が書きそうな値を3つと、悪意のある値を1つ入れました。
          </p>
          <h3>BOMで文字コードを伝える</h3>
          <p>最初に、日本語が読めなくなった理由を調べます。主催者と同じように、ファイルをダブルクリックで開きます。</p>
          {show('BOMのないファイルをダブルクリックで開く', () => setSheet({ mark: 'without', guard: 'plain', open: 'click' }))}
          <p>
            CSVのファイルにはどの文字コードで保存したかを書く場所がありません。UTF-8で保存した日本語を、日本語版のWindowsで使われてきたCP932として読むと、このような文字になります。
          </p>
          <p>
            第48章では名簿を読み取るときに、ファイルの先頭のBOMを取り除きました。今度は反対に、書き出すファイルの先頭にBOMを表す <code>"\uFEFF"</code> を付けます。ExcelはBOMのあるCSVをUTF-8として開きます。
          </p>
          <CodeBlock title="app/models/booking_csv.rb（ファイルの先頭）" lang="rb" code={extractRegion(bookingCsv, 'head')} />
          {show('BOMを付けてダブルクリックで開く', () => setSheet({ mark: 'with', guard: 'plain', open: 'click' }))}
          <p>
            日本語を読めるようになりました。プログラムだけが読み取るCSVには、ふつうBOMを付けません。第48章で見たように、最初の列名の前にBOMが残り、列を見つけられないことがあるからです。
          </p>
          <p>
            CP932に変換して渡す方法もありますが、CP932にない文字があると例外が発生します。「星が好き🔭」を変換すると、
            <code>U+1F52D from UTF-8 to Windows-31J</code> というエラーになりました。<code>U+1F52D</code>{' '}
            は🔭を表すUnicodeの番号、<code>Windows-31J</code> はRubyでのCP932の名前です。
          </p>
          <h3>数値や日付に変わる値</h3>
          <p>
            日本語が読めても、備考の値は変わったままです。「09012345678」は数値として扱われ、先頭の0が消えました。「2-3」は2人か3人で参加するという意味ですが、2月3日という日付になっています。「+819012345678」は桁数が多いので、指数の形で表示されました。消えた0は後から表示形式を変えても戻りません。
          </p>
          {show('備考をテキストとして取り込む', () => setSheet({ mark: 'with', guard: 'plain', open: 'import' }))}
          <p>
            どの値も元のまま表示されました。これはダブルクリックで開く代わりに、Excelの「データ」タブから「テキストまたはCSVから」を選び、備考の列をテキストとして取り込んだ場合です。この手順はダウンロードの画面に書いておきます。毎回の操作が負担になるときは、列ごとに値の種類を指定できる
            .xlsx のファイルを作る方法も検討します。
          </p>
          <h3>数式として計算される値</h3>
          <p>ダブルクリックで開いたときは、4件目の備考が「地図はこちら」というリンクになっていました。データベースに保存されている値は次のとおりです。</p>
          <CodeBlock title="予約番号4の備考" lang="txt" code={formula} />
          {show('ダブルクリックで開き、4件目の備考を見る', () => setSheet({ mark: 'with', guard: 'plain', open: 'click' }))}
          <p>
            Excelは <code>=</code> で始まる値を数式として計算します。<code>HYPERLINK</code> はリンクを表示する関数です。数式の中の <code>D2</code>{' '}
            は2行目の名前のセルを指しています。主催者がリンクを開くと、伊藤さんの名前がURLに入り、外部のサイトに送信されます。
          </p>
          <p>
            CSVの値に数式を入れておく攻撃をCSVインジェクションと呼びます。数式を書いたのは参加者で、ファイルを開くのは主催者です。いつも使っているサイトからダウンロードしたファイルなので、警告が表示されても開いてしまうかもしれません。
          </p>
          <p>そこで、数式として扱われる文字で始まる値の先頭に、タブ文字を付けます。</p>
          <CodeBlock title="app/models/booking_csv.rb（値の行）" lang="rb" code={extractRegion(bookingCsv, 'safe')} />
          <p>
            <code>FORMULA</code> は値の1文字目を調べる正規表現です。<code>\A</code> は文字列の先頭を、<code>[ ]</code>{' '}
            は中に書いたどれか1文字を表します。<code>\-</code> は <code>-</code> の文字、<code>\t</code> はタブ、<code>\r</code> と{' '}
            <code>\n</code> は改行の文字です。日本語の環境では全角の <code>＝</code> や <code>＋</code>{' '}
            も数式として扱われることがあるので、対象に加えました。<code>safe</code> を使うのは参加者が自由に入力できる名前と備考だけです。
          </p>
          <p>
            <code>force_quotes: true</code> はコンマや改行を含まない値も <code>"</code>{' '}
            で囲む指定です。Webアプリの安全対策を公開している団体OWASPの資料では、タブを <code>"</code> の内側に入れています。
          </p>
          {show('タブを付けてダブルクリックで開く', () => setSheet({ mark: 'with', guard: 'safe', open: 'click' }))}
          <p>4件目の備考はリンクにならず、書かれた文字列がそのまま表示されました。</p>
          <h3>タブを付けると元の値と一致しなくなる</h3>
          <p>
            「+819012345678」は正しい電話番号ですが、<code>+</code>{' '}
            で始まるのでタブが付きました。Rubyで読み直すと、元の値と一致しません。このCSVを読み取って別のシステムに登録すると、タブの入った電話番号が保存されます。
          </p>
          <p>
            タブを付けるのは、人が表計算ソフトで開くCSVだけにします。データベースの値は変えず、CSVに書き出すときに付けます。プログラムに渡すCSVはBOMもタブも付けず、別のファイルとして用意します。OWASPの資料もすべての用途で安全な方法はないとしています。
          </p>
          <Hint>
            値の先頭に <code>'</code> を付け、全体を <code>"</code>{' '}
            で囲む方法もあります。同じ資料によると、Excelで保存して開き直すと、この対策は効かなくなることがあります。
          </Hint>
          <h3>ほかの会社のシステムに渡すファイル</h3>
          <p>
            銀行への振込の依頼や、配送会社への出荷の指示を、ファイルで受け渡すこともあります。このときは相手の仕様書のとおりに作ります。CSVのほかに、1行の長さと、それぞれの値を書く位置を決めた固定長のファイルもよく使われます。たとえば、多くの相手への振込をまとめて銀行に依頼する総合振込では、1行を120バイトにそろえ、最後から2行目に件数と金額の合計を書きます。
          </p>
          <p>
            受け取った側は読み取った行の件数と金額を合計し、この行の値と比べます。途中で切れたファイルや、行が抜けたファイルに気づけるからです。渡す側も送る前に、データベースで計算した件数と合計に一致するかを確認します。
          </p>
          <p>
            ファイルの送信にはSSHの接続を使うSFTPがよく使われます。書き込みの途中で相手が読み取らないように、別の名前で送り、終わってから決めた名前に変えます。同じファイルを2回処理すると、同じ相手に2回振り込むことになります。ファイル名に日付と番号を入れ、送った記録と、相手が返した結果を残しておきます。
          </p>
          <Decision
            label="会計ソフトに読み込ませる返金の一覧"
            hint="通販サイトの返金の一覧をCSVにして、会計ソフトに読み込ませています。返金額の列には「-500」のような値が入ります。セキュリティの確認で、- で始まる値にもタブを付けるように指摘されました。どうしますか。"
            options={[
              [
                '返金額には付けず、整数だけが入る列だと説明する',
                '返金額のカラムは整数型で、数式の文字列は保存できません。購入者が自由に書ける備考があれば、会計ソフト用のCSVに必要かを確認し、使わないなら出力しません。人が表計算ソフトで開くCSVは別に作り、そちらで対策します。',
                true,
              ],
              [
                '指摘のとおり、返金額にもタブを付ける',
                '会計ソフトはタブの入った値を数値として読み取れません。返金額はアプリが計算した整数なので、誰かが数式を書き込むこともできません。',
                false,
              ],
            ]}
          />
        </>
        <>
          <h2>10万件をダウンロードすると、3秒近く待たされた</h2>
          <p>サンプルで列と表示が決まったので、昨年度の10万件をダウンロードできるようにします。最初に書いたのは次のコードです。</p>
          <CodeBlock title="app/controllers/host/booking_csvs_controller.rb" lang="rb" code={extractRegion(all, 'action')} />
          <p>
            <code>in_fiscal_year(2026)</code>{' '}
            は2026年4月から翌年3月までのイベントに絞り込むスコープです。年度は2026に固定して試しています。<code>ids</code>{' '}
            で取得したイベントIDを条件に予約を探し、<code>includes(:event)</code> でイベントもまとめて読み込みます。
          </p>
          {show('1,000件をダウンロードする', () => setSize('1000'))}
          <p>1,000件なら0.1秒で終わります。RSSはプロセスが使っている物理メモリの量で、Pumaの値はほとんど変わりません。</p>
          {show('10万件に増やす', () => setSize('100000'))}
          <p>
            10万件では2.88秒かかり、PumaのRSSは130MBから389MBに増えました。<code>each</code>{' '}
            は条件に合う予約をすべて読み込み、10万個の <code>Reservation</code>{' '}
            をメモリに置いてから、1件目の処理を始めます。件数が増えるほど、使うメモリも増えます。
          </p>
          <h3>1,000件ずつ読み込む</h3>
          <p>
            <code>each</code> を <code>find_each</code> に変えます。
          </p>
          <CodeBlock title="booking_csvs_controller.rb（変更した行）" lang="rb" code={extractRegion(batches, 'line')} />
          <p>
            <code>find_each</code>{' '}
            は第58章の返金のジョブでも使ったメソッドです。1回のSQLで1,000件だけを読み込み、ブロックの処理が終わると次の1,000件を読み込みます。メモリの最大値は150MBになりました。SQLは5回から204回に増えましたが、かかった時間は3.23秒で、大きくは変わりません。予約は主キーの順に処理されます。
          </p>
          <p>
            イベントIDを先に取得したことにも理由があります。<code>Reservation.where(event: events)</code>{' '}
            のようにイベントの条件を渡すと、予約を読み込むSQLの中にサブクエリが入ります。この書き方では12.72秒かかりました。1,000件ごとに残りの予約をすべて読み、並べ替えていたからです。<code>find_each</code>{' '}
            に変えて遅くなったときは、1回分のSQLの実行計画を調べます。読み方は第80章で扱います。
          </p>
          <h3>作りながら送信する</h3>
          <p>
            <code>find_each</code> に変えても、主催者が待つ時間は変わりません。<code>send_data</code>{' '}
            はCSVの文字列が完成してから渡すので、それまでブラウザには何も届かないからです。作った行から順に送信するには <code>send_stream</code> を使います。
          </p>
          <CodeBlock title="app/controllers/host/booking_csvs_controller.rb" lang="rb" code={extractRegion(stream, 'action')} />
          <p>
            <code>ActionController::Live</code> は第50章でSSEに使ったモジュールです。ブロックの <code>stream.write</code>{' '}
            に渡した文字列は、完成を待たずにブラウザへ送信されます。10万件でも、最初の1行は0.04秒で届きました。完成したCSVをメモリに置かないので、メモリの増え方も3つの中で最も小さくなっています。
          </p>
          <p>
            一方で、最後の行が届くまでの時間は4.32秒に延びました。1行ごとに送信の処理を行うからです。1,000件分をつなげてから渡すと、2.92秒まで短くなり、メモリの最大値は138MBで、ほとんど変わりません。
          </p>
          <CodeBlock title="booking_csvs_controller.rb（変更した行）" lang="rb" code={extractRegion(chunks, 'lines')} />
          <p>
            <code>find_in_batches</code> は <code>find_each</code> と同じ順に予約を読み込み、1,000件の配列をまとめてブロックに渡します。
          </p>
          <p>
            <code>ActionController::Live</code>{' '}
            を追加したコントローラーでは、すべてのアクションが別のスレッドで実行されます。ほかの画面に影響しないように、CSVを返すアクションだけのコントローラーを作ります。
          </p>
          <h3>途中で例外が発生した場合</h3>
          <p>4万件を書いたところで、データベースとの接続が切れた場合を試しました。</p>
          <Rows
            label="4万件を書いた後に例外が発生したとき"
            columns={['書き方', 'ステータスコード', '届いたCSV', 'curlの終了ステータス']}
            rows={brokenRows}
          />
          <p>
            <code>each</code> と <code>find_each</code> では500になり、CSVは届きません。curlの終了ステータスが0なのは、500のレスポンスを最後まで受け取れたからです。
          </p>
          <p>
            <code>send_stream</code>{' '}
            のステータスコードは200です。1行目より先に送信しているので、後から変えられません。Railsは例外をログに書き、レスポンスを正常に終えます。curlの終了ステータスも0なので、主催者にもプログラムにも、4万件のファイルが完成したように見えます。画面に「10万件」と書いておけば行数と比べられますが、毎回確認してもらうのは現実的ではありません。
          </p>
          <h3>書き方の選び方</h3>
          <p>件数だけでなく、同時に使う人数と、途中で止まったときに何が困るかも考えて選びます。</p>
          <Rows
            label="CSVを出力する方法の選び方"
            columns={['場面', '方法']}
            rows={[
              ['数秒で終わり、ときどき使う', 'find_eachで読み込み、send_dataで返す'],
              ['届いた行から処理でき、途中で終わったことに受け取る側が気づける', 'send_streamで順に送信する'],
              ['時間がかかる、同時に使う人が多い、後から結果を確認したい', 'ジョブでファイルを作成し、完成した後に渡す'],
            ]}
          />
          <p>
            10万件でも数秒で終わるので、使う人が1人なら <code>find_each</code>{' '}
            で足ります。しかし、年度末には各地の主催者が同じ時期に使います。5人が同時にダウンロードすると、全員が終わるまでに29.14秒かかり、その間に別の画面を開いた人は28.05秒待たされました。Pumaの5つのスレッドがすべてCSVの作成に使われていたからです。CSVを作る処理はCPUを使い続けるので、スレッドを増やしても早く終わりません。その理由はPumaの並行処理を扱う第64章で説明します。
          </p>
          <p>
            主催者は作成に失敗したことを後から確認し、同じファイルをもう一度ダウンロードしたいとも考えています。そこで、CSVはジョブで作成することにしました。
          </p>
          <Decision
            label="病院の1日分の予約"
            hint="病院の受付で、その日の予約200件をCSVにする画面を作ります。使うのは受付の担当者で、1日に2、3回です。コードレビューで「CSVの出力はジョブにするべきではないか」と質問されました。どうしますか。"
            options={[
              [
                'ジョブで作成し、完成したらメールで知らせる',
                '200件の出力は1秒もかかりません。ジョブにすると、依頼のテーブル、進捗の画面、ファイルの保存先、削除の処理が増え、担当者はメールが届くまで待つことになります。',
                false,
              ],
              [
                'find_eachで読み込み、send_dataで返す',
                '待つ時間は短く、失敗すればその場で画面に表示されます。1日の件数が増えるか、数秒かかるようになったら、ジョブを検討します。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>画面を閉じてもファイルの作成が続くようにする</h2>
          <p>
            CSVの作成を画面のリクエストからジョブに移します。主催者がボタンを押したら依頼をデータベースに保存し、ジョブがファイルを作成して、完成したことをメールで通知します。
          </p>
          <h3>依頼を保存するテーブル</h3>
          <p>依頼を1件ずつ保存する <code>booking_exports</code> テーブルを作ります。</p>
          <CodeBlock title="CreateBookingExportsのマイグレーション（一部）" lang="rb" code={extractRegion(tables, 'table')} />
          <p>
            <code>state</code> は <code>requested</code>（受付済み）、<code>running</code>（作成中）、<code>finished</code>（完成）、<code>failed</code>
            （失敗）の4つです。<code>total</code> は出力する件数、<code>written</code> は書き終えた件数を表します。<code>event_ids</code>{' '}
            は第44章のJSONのカラムで、出力するイベントのIDを配列で保存します。
          </p>
          <CodeBlock title="app/models/booking_export.rb（一部）" lang="rb" code={extractRegion(bookingExport, 'request')} />
          <p>
            <code>request!</code> は年度のイベントと予約の件数を調べ、依頼を1行保存します。<code>reservations</code>{' '}
            は保存したイベントIDから出力する予約を探すので、依頼した後に担当するイベントが増えても、出力する範囲は変わりません。
          </p>
          <p>
            予約の内容はジョブが読み込んだ時点のものです。作成中にキャンセルされた予約が、予約中のまま出力されることもあります。昨年度の予約ならもう変わりませんが、受付中のイベントも出力するときは、作成した日時を画面に表示します。
          </p>
          <CodeBlock title="app/controllers/host/booking_exports_controller.rb" lang="rb" code={extractRegion(controller, 'create')} />
          <p>
            作成中の依頼があれば新しく作らず、その依頼の画面を表示します。待っている間に何度ボタンを押しても、ジョブは増えません。別の年度を選んだときも、先の依頼が終わるまでは新しく作りません。
          </p>
          <p>
            対象の予約が1件もない年度では、依頼を保存せずに「この年度の予約はありません」と表示します。列の名前しかないファイルを渡すより、年度を選び間違えたことに早く気づけるからです。この処理はコードでは省略しました。
          </p>
          <p>
            2つのリクエストがほぼ同時に届けば依頼が2件できますが、ファイルが2つできるだけなので、ユニークインデックスまでは付けませんでした。重複を防ぐ仕組みは重複したときの被害に合わせて選びます。
          </p>
          <h3>書き終えた件数を保存しながら作る</h3>
          <p>
            CSVを書く <code>write</code> と、それを呼び出すジョブを作ります。
          </p>
          <CodeBlock title="app/models/booking_export.rb（一部）" lang="rb" code={extractRegion(scratch, 'write')} />
          <CodeBlock title="app/jobs/booking_export_job.rb" lang="rb" code={extractRegion(scratch, 'job')} />
          <p>
            <code>Tempfile.create</code> は一時ファイルを作り、ブロックが終わると削除します。1行ずつファイルに書くので、CSV全体をメモリに置きません。<code>with_index(1)</code>{' '}
            は1から数えた番号をブロックに渡します。1件ごとに <code>written</code>{' '}
            を更新するとUPDATEが10万回になるため、1万件ごとに更新しています。書き終えたら <code>rewind</code> で読み取る位置を先頭に戻し、<code>attach</code> でActive Storageに保存します。
          </p>
          <p>
            ジョブは <code>job01</code> で、画面は <code>app01</code> と <code>app02</code>{' '}
            で動きます。ファイルの保存先にはどのサーバーからも読み取れるS3を使います。
          </p>
          {show('最後まで動いた場合を見る', () => setOutcome('finished'))}
          <p>
            「最初から」を押し、「次へ」で順に進めてください。主催者の画面では第50章のポーリングで <code>state</code> と <code>written</code>{' '}
            を読み取り、進み具合を表示します。完成のメールにはファイルを添付せず、画面のURLだけを書きました。メールが届かなくても画面で完成を確認できるので、第56章の <code>outbound_messages</code> は使わず、
            <code>deliver_later</code> で送ります。
          </p>
          <h3>失敗と強制終了</h3>
          <p>ジョブが途中で終わったときに、主催者の画面に何が表示されるかを確認します。</p>
          {show('例外が3回続いた場合を見る', () => setOutcome('failed'))}
          <p>
            保存先に書き込めない状態で実行すると、10万件を書き終えた後の <code>attach</code>{' '}
            で例外が発生しました。リトライも2回とも失敗したので <code>retry_on</code> のブロックが実行され、<code>state</code> は{' '}
            <code>failed</code> になりました。<code>job.arguments.first</code>{' '}
            はエンキューしたときに渡した依頼のIDです。主催者の画面には作成できなかったことが表示され、例外の内容はログに残ります。
          </p>
          <p>
            <code>retry_on</code>{' '}
            にブロックを書くと、リトライを使い切ってもジョブは正常に終わった扱いになり、第57章のデッドセットには移りません。開発者が気づけるように、<code>failed</code>{' '}
            の依頼の件数も第59章の監視に加えます。
          </p>
          {show('強制終了された場合を見る', () => setOutcome('killed'))}
          <p>
            表示は「作成しています（100,000件のうち40,000件）」から変わりません。第56章で調べたとおり、実行中のジョブは強制終了で失われます。例外も発生しないので、<code>failed</code>{' '}
            に更新する処理は実行されません。そこで、10分間更新されていない依頼を探し、もう一度エンキューするタスクを作ります。
          </p>
          <CodeBlock title="app/models/booking_export.rb（一部）" lang="rb" code={extractRegion(bookingExport, 'stalled')} />
          <CodeBlock title="lib/tasks/booking_exports.rake（一部）" lang="rb" code={extractRegion(tasks, 'resume')} />
          {show('タスクが再開した場合を見る', () => setOutcome('resumed'))}
          <p>
            第59章のリマインドと同じように、このタスクの処理をジョブに書き、sidekiq-cronで5分ごとに実行します。<code>requested</code>{' '}
            の依頼も探すのは、依頼を保存した直後にサーバーが停止し、エンキューできなかった場合に備えるためです。待つ時間を10分にしたのは、1万件を書く時間や、リトライまでの1分より長くするためです。短すぎると、動いているジョブと同じ依頼をもう一度エンキューします。
          </p>
          <p>
            メモリ不足などで毎回強制終了される依頼があると、このタスクは同じ依頼を何度でもエンキューします。運用するときは再開した回数も保存し、上限に達したら{' '}
            <code>failed</code> にします。
          </p>
          <Decision
            label="健康診断の結果"
            hint="健康診断の会社で、契約先の企業の担当者が社員の受診の結果をCSVで受け取ります。担当者から「完成したファイルをメールに添付してほしい」と頼まれました。どうしますか。"
            options={[
              [
                'パスワードを付けたファイルを添付する',
                'メールは転送され、受信箱にも残ります。担当者が別の部署に移っても、渡したファイルは取り消せません。誰が開いたかも分かりません。',
                false,
              ],
              [
                'ログインして開く画面のURLを送る',
                'ダウンロードするときに、今もその企業の担当者かを確認できます。宛先を間違えても、受け取った人はファイルを開けません。誰がいつダウンロードしたかも記録できます。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>時間のかかる作成を途中から再開する</h2>
          <p>
            10万件なら数秒で作成できるので、途中で止まっても最初から作り直せば済みます。予約ごとに外部のAPIからデータを取得する処理を加え、40分かかるようになったらどうでしょうか。デプロイでSidekiqを停止すると、25秒待っても終わらないジョブはキューに戻り、最初から実行されます。何度もデプロイする日にはいつまでも完成しません。
          </p>
          {show('最初から作るジョブをデプロイで止める', () => setResume({ make: 'scratch', halt: 'TERM' }))}
          <p>4万件を書いたところで止めると、2回目はその4万件も読み直しました。読み込んだ予約は合わせて14万件です。</p>
          <h3>1万件ごとのファイルに分ける</h3>
          <p>
            書き終えた分を残すために、1万件ごとに別のファイルとして保存し、最後の予約番号を <code>last_id</code> に記録します。
          </p>
          <CodeBlock title="AddLastIdToBookingExportsのマイグレーション（一部）" lang="rb" code={extractRegion(tables, 'resume')} />
          <CodeBlock title="app/models/booking_export.rb（一部）" lang="rb" code={extractRegion(bookingExport, 'const') + '\n\n' + extractRegion(bookingExport, 'parts')} />
          <p>
            <code>find_in_batches</code> の <code>batch_size:</code> は1回に読み込む件数、<code>start:</code> は読み込みを始めるIDです。<code>last_id</code> の次から始めるので、保存済みの部分は読み直しません。
          </p>
          <p>
            <code>create_and_upload!</code>{' '}
            はレコードに添付する前のファイルをストレージに保存するメソッドです。<code>io:</code>{' '}
            にはファイルと同じように読み取れるオブジェクトを渡すので、CSVの文字列を <code>StringIO</code> に変えています。<code>parts</code> はモデルに{' '}
            <code>has_many_attached :parts</code> と書いて定義しました。1件の依頼に複数のファイルを添付できます。<code>with_lock</code> と <code>AlreadySaved</code> は後で説明します。
          </p>
          <CodeBlock title="app/jobs/booking_export_job.rb（一部）" lang="rb" code={extractRegion(job, 'perform')} />
          <p>
            すべての部分を保存したら、<code>join_parts</code> で1つのファイルにします。<code>compose</code>{' '}
            は保存済みのファイルを順番につなげるメソッドです。BOMと列名は最初の部分にだけ入れています。完成を通知した後、不要になった部分のファイルを <code>purge</code> で削除します。
          </p>
          {show('続きから作るジョブをデプロイで止める', () => setResume({ make: 'parts', halt: 'TERM' }))}
          <p>2回目は5つ目の部分から始まりました。読み込んだ予約は合わせて10万件です。</p>
          <h3>ファイルを保存してから位置を記録する</h3>
          <p>
            ストレージへの保存とデータベースの更新は1つのトランザクションにまとめられません。<code>last_id</code>{' '}
            を先に更新すると、ファイルを保存する前に止まったときに、その1万件が抜けます。そこで <code>save_part</code> ではファイルを保存してから <code>last_id</code> を更新します。
          </p>
          {show('4つ目の部分を保存した直後に強制終了する', () => setResume({ make: 'parts', halt: 'KILL' }))}
          <p>
            <code>last_id</code> は3つ目の部分を指したままなので、再開すると4つ目を作り直します。完成したファイルに重複や抜けはありません。最初に保存した4つ目のファイルは使われずに残りました。どのレコードにも添付されていないファイルは{' '}
            <code>unattached</code> で探せるので、次の節で作るタスクで削除します。
          </p>
          <h3>同じ依頼のジョブが2つ動く場合</h3>
          <p>
            キューが混んで開始まで10分以上待つと、定期実行のタスクが同じ依頼をもう一度エンキューします。2つのジョブが同じ部分を保存すれば、1万件が2回出力されます。そこで <code>with_lock</code> で依頼の行をロックし、読み直した{' '}
            <code>last_id</code> が先に進んでいたら <code>AlreadySaved</code> を発生させます。ジョブのクラスには次の指定を加えます。
          </p>
          <CodeBlock title="app/jobs/booking_export_job.rb（一部）" lang="rb" code={extractRegion(job, 'discard')} />
          <p>
            <code>discard_on</code> は指定した例外が発生したときに、リトライせずにジョブを終える指定です。先に進んでいるジョブに続きを任せます。Active Jobは下に書いた指定から順に調べるので、
            <code>StandardError</code> の <code>retry_on</code> より下に書きます。
          </p>
          <h3>再開の処理を作る前に考えること</h3>
          <p>
            続きから作るには、位置の記録、部分の結合、同時に動いた場合の確認が必要です。テストする組み合わせも増えます。数秒で終わるうちは最初から作り直し、1回の時間がデプロイの間隔や、待てる時間に近づいたときに検討します。
          </p>
          <p>
            Rails 8.1には中断したジョブを続きから実行する <code>ActiveJob::Continuable</code>{' '}
            が加わりました。Sidekiqで使うには8.0.5以降が必要で、このアプリの7.3.10では使えません。続きの位置はジョブのデータに保存されるため、強制終了でジョブが失われると、位置も失われます。ここでは進み具合を画面に表示し、強制終了からも再開したいので、位置を自分のテーブルに保存しました。
          </p>
          <Decision
            label="視聴記録の集計"
            hint="動画の配信サービスで、1日の視聴記録を集計するジョブは20秒で終わります。1日に3回デプロイするので、途中で止まることもあります。コードレビューで「途中から再開できるようにするべきではないか」と質問されました。どうしますか。"
            options={[
              [
                '最初から集計し直す',
                '20秒のやり直しなら、困る人はいません。確認するのは、途中までの集計結果が残らず、もう一度実行しても同じ結果になることです。数分かかるようになったら、もう一度検討します。',
                true,
              ],
              [
                '1,000件ごとに位置を保存し、続きから集計する',
                '減らせる時間は最大でも20秒です。その代わりに、位置の保存、同時に動いた場合の確認、それらのテストを保守し続けることになります。',
                false,
              ],
            ]}
          />
        </>
        <>
          <h2>期限付きのURLを転送された人もファイルを開けた</h2>
          <p>
            完成のメールには画面のURLだけを書いていました。主催者から「メールのURLを押したら、すぐにダウンロードできるようにしてほしい」と頼まれました。Active Storageの <code>url</code>{' '}
            を使うと、ファイルを直接ダウンロードできる期限付きのURLを作れます。
          </p>
          <CodeBlock title="7日間有効なURLを作るコード" lang="rb" code="export.file.url(expires_in: 7.days)" />
          <p>
            このURLにはファイルの場所と期限に加えて署名が入っています。期限を1年後に書き換えたURLを開くと、署名と合わないので404になりました。S3では403になります。このようなURLを署名付きURLと呼びます。
          </p>
          {show('メールのURLを担当の主催者が開く', () => setAccess({ delivery: 'mail', opener: 'host' }))}
          <p>URLを開くだけでダウンロードできました。次に、このメールを転送された人が同じURLを開きます。</p>
          {show('メールを転送された人が開く', () => setAccess({ delivery: 'mail', opener: 'nobody' }))}
          <p>
            ログインしていない人もCSVをダウンロードできました。署名から分かるのは、アプリが作ったURLで、期限内であることだけです。誰が開いたかは確認しません。
          </p>
          {show('担当を外れた主催者が開く', () => setAccess({ delivery: 'mail', opener: 'left' }))}
          <p>
            URLを送った翌日にイベントの担当を別の人に変えても、前の担当者はCSVをダウンロードできました。渡したURLは期限が切れるまで使えます。S3が作る署名付きURLも同じ性質です。Active Storageの <code>signed_id</code>{' '}
            はファイルのIDに署名と期限を付けた文字列で、これも開く人の権限までは確認しません。
          </p>
          <h3>ダウンロードのたびに権限を確認する</h3>
          <p>メールには画面のURLを書き、画面の「ダウンロード」を押したときに、次のアクションで権限を確認します。</p>
          <CodeBlock
            title="app/controllers/host/booking_exports_controller.rb（一部）"
            lang="rb"
            code={extractRegion(controller, 'file')}
          />
          <CodeBlock title="app/models/booking_export.rb（一部）" lang="rb" code={extractRegion(bookingExport, 'viewable')} />
          <p>
            ログイン中の会員が依頼したCSVの中から探し、出力したイベントを今もすべて担当しているかを <code>viewable?</code>{' '}
            で調べます。<code>event_ids - account.hosted_events.ids</code>{' '}
            は、出力したイベントのIDから、今担当しているイベントのIDを除いた配列です。1つも残らなければ、すべて担当しています。
          </p>
          <p>
            確認できたら、1分間だけ有効なURLへリダイレクトします。<code>disposition: :attachment</code>{' '}
            はブラウザで表示せずに、ファイルとして保存させる指定です。<code>allow_other_host: true</code>{' '}
            は別のドメインへのリダイレクトを許可する指定で、S3のURLへ移動するために書いています。
          </p>
          {show('担当を外れた主催者が画面のボタンから開く', () => setAccess({ delivery: 'page', opener: 'left' }))}
          <p>
            今度は404になりました。ログインしていても、ほかの会員が開いた場合は404です。ログインしていない人には、実習のアプリが401を返しました。予約サービスでは、第50章で変更したとおりログイン画面へリダイレクトします。どの場合もCSVの中身は届きません。
          </p>
          <p>
            <code>send_data</code>{' '}
            で返さずにリダイレクトするのは、ファイルの中身をストレージから直接届けるためです。権限の確認が終われば、Pumaのスレッドはほかのリクエストを処理できます。リダイレクト先のURLも1分間は誰でも開けますが、主催者がすぐに使うだけなので短くしました。S3はリクエストを受けたときに期限を調べるので、ダウンロードの途中で1分を過ぎても中断されません。
          </p>
          <Hint>
            開発環境のディスクに保存したファイルの署名付きURLは、Railsが処理します。このアプリでは第48章で <code>draw_routes = false</code>{' '}
            にしたので、<code>config/routes.rb</code> に <code>{extractRegion(routes, 'disk').split('\n')[1].replace(/,$/, '')}</code>{' '}
            から始まるルートを追加しました。URLにはリクエストのホスト名も必要なので、コントローラーに{' '}
            <code>include ActiveStorage::SetCurrent</code> と書きます。どちらもS3を使う本番環境では必要ありません。
          </Hint>
          <h3>ファイルを削除する</h3>
          <p>ファイルは依頼から7日を過ぎたら削除します。</p>
          <CodeBlock title="lib/tasks/booking_exports.rake（一部）" lang="rb" code={extractRegion(tasks, 'purge')} />
          <p>
            この処理もsidekiq-cronで、1日に1回実行します。<code>parts</code>{' '}
            も削除するのは、ジョブの最後の <code>purge</code> の前に止まると、部分のファイルが残るからです。
          </p>
          <p>
            最後の行ではどのレコードにも添付されていないファイルを削除します。1日以上前のものだけを探すのは、ジョブが保存した直後で、まだ添付していないファイルを消さないためです。
          </p>
          {show('8日後に画面のボタンから開く', () => setAccess({ delivery: 'page', opener: 'late' }))}
          <p>
            画面には保存期間が過ぎたことを表示します。必要になったら、もう一度作成してもらいます。ダウンロードされた後のファイルは削除できません。誰がいつダウンロードしたかをログに残し、最初の節で決めたように、出力する列も必要なものだけにします。第17章で作った保存場所の一覧には、7日後に削除するS3のファイルと、主催者がダウンロードしたファイルを書き足します。
          </p>
          <p>
            S3には、上書きや削除をする前のファイルを残すバージョニングという設定があります。有効にしたバケットでは、<code>purge</code>{' '}
            で削除したファイルも前のバージョンとして残ります。決めた日数が過ぎたファイルを自動で削除するライフサイクルルールで、前のバージョンも削除してください。この日数は依頼した日ではなく、<code>purge</code>{' '}
            で削除した日から数えます。保存場所の一覧にはこの日数を足した期間を書きます。
          </p>
          <h3>CSVの出力をレビューするとき</h3>
          <p>実装を始める前の相談やコードレビューでは、次の順に確認します。</p>
          <ol>
            <li>何に使うCSVか。使わない個人情報の列が入っていないか</li>
            <li>人が表計算ソフトで開くのか、プログラムが読み取るのか。BOMとタブの有無が用途に合っているか</li>
            <li>本番で最も多い件数と、同時に使う人数はどのくらいか。その条件で時間とメモリを測ったか</li>
            <li>途中で止まったことに、使う人が気づけるか。もう一度作成できるか</li>
            <li>URLを知っているだけの人が開けないか。ファイルを削除する日を決めたか</li>
          </ol>
          <Decision
            label="間違った取引先に送ったURL"
            hint="旅行会社で、参加者の名簿をダウンロードできる7日間有効なURLを、間違えて別の取引先に送りました。送信してから10分たっています。最初に何をしますか。"
            options={[
              [
                'ストレージのファイルを削除する',
                '作ったURLの期限は後から変えられませんが、ファイルを削除すれば、期限内でもダウンロードできません。続けてアクセスのログを調べ、開かれていたかどうかを確認して、社内の個人情報の担当者に報告します。',
                true,
              ],
              [
                '相手に、URLを開かずにメールを削除するよう頼む',
                '頼むことも必要ですが、返事を待つ間もURLは有効です。転送されていれば、頼んだ相手以外の人も開けます。先に、開けない状態にします。',
                false,
              ],
            ]}
          />
          <p>
            天体観測会の受付を始めて1週間後、「支払った後、完了画面が表示されるまで長く待った」という問い合わせが届きました。ミナト決済の記録では、請求はすぐに終わっています。受付を始めた直後には募集ページの表示にも数秒かかっていました。どこで待っていたのかを調べるために、次の章ではブラウザからデータベースまでの経路をたどります。
          </p>
        </>
      </Reading>
    </>
  )
}
