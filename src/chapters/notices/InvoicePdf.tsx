import type { ReactNode } from 'react'
import { CodeBlock, Shell, extractRegion } from '../../components/code'
import { Decision, Rows } from '../../components/Workshop'
import { pdfData as data, type PdfView } from '../../labs/notices/pdf'
import config from '../../../examples/invoice_pdf/config/ferrum_pdf.rb?raw'
import file from '../../../examples/invoice_pdf/app/models/invoice_file.rb?raw'
import job from '../../../examples/invoice_pdf/app/jobs/invoice_pdf_job.rb?raw'
import noteHtml from '../../../examples/invoice_pdf/variants/note.html.erb?raw'
import setup from '../../../examples/invoice_pdf/setup.rb?raw'
import template from '../../../examples/invoice_pdf/app/views/invoices/pdf.html.erb?raw'

const installed = data.ubuntu.after.filter((name) => name.endsWith('JP'))
const note = template.split('\n').find((line) => line.includes('invoice_note'))!

export function InvoicePdf({ show, select }: { show: (label: string, action: () => void) => ReactNode; select: (view: PdfView) => void }) {
  return (
    <>
      <h2>サーバーで作った請求書の日本語が□になった</h2>
      <p>
        経理の担当者は表計算ソフトで作った請求書をPDFにし、メールで湖畔ホテルへ送っていました。予約サービスで発行した請求書もPDFにします。請求書の内容をERBでHTMLにし、サーバーに入れたChromeでPDFに変換することにしました。
      </p>
      <p>開発に使うPCで作ったPDFは正しく表示されました。同じ請求書をステージングサーバーで作ると、表示が違います。</p>
      {show('ステージングサーバーで作ったPDFを見る', () => select({ topic: 'font', font: 'none', note: 'html' }))}
      <p>
        数字と記号だけが読め、日本語の字はすべて□になりました。ChromeはPDFを作るときに、使った字の形をフォントから取り出してPDFの中に保存します。ステージングサーバーには日本語のフォントがなく、代わりに□の形が保存されました。受け取った人のPCに日本語のフォントがあっても、表示は変わりません。
      </p>
      <p>
        サーバーで使えるフォントは <code>fc-list</code> で調べます。<code>:lang=ja</code>{' '}
        を付けると、日本語を表示できるフォントだけが出力されます。
      </p>
      <Shell
        title="ステージングサーバーで日本語のフォントを調べる"
        code={`$ fc-list :lang=ja family\n$ sudo apt-get install -y fonts-noto-cjk\n$ fc-list :lang=ja family | grep JP | sort -u\n${installed.join('\n')}`}
      />
      <p>
        1行目のコマンドは何も出力していません。<code>fonts-noto-cjk</code>{' '}
        は日本語、中国語、韓国語のフォントを入れるパッケージです。
      </p>
      {show('日本語のフォントを入れて作ったPDFを見る', () => select({ topic: 'font', font: 'noto', note: 'html' }))}
      <p>
        日本語も表示されました。コマンドを手で実行しただけでは、サーバーを増やしたときに同じことが起こります。Chromeとフォントのパッケージは、サーバーを準備する手順に書き足してください。コンテナで動かすアプリならDockerfileに書きます。
      </p>
      <h3>文字を調べるテストでは気づけない</h3>
      <p>
        実習の下の欄は、PDFから取り出した文字です。□になったPDFでは先頭の字が抜けた行もありますが、「{data.none.total}
        」はそのまま取り出せました。PDFには字の形とは別に、検索やコピーに使う文字も入っているからです。金額が載っていることを確かめるテストは、日本語がすべて□でも成功します。最初のデプロイの後や、サーバーを新しくした後は、そのサーバーで作ったPDFを開いて見た目を確かめてください。社名が一番長い会社と、明細が2ページになる会社の請求書も開きます。
      </p>
      <h3>PDFを作る方法を選ぶ</h3>
      <p>PDFを作る方法は4つに分かれます。予約サービスでは、画面と同じHTMLとCSSで書ける2つ目の方法を選びました。</p>
      <Rows
        label="PDFを作る方法"
        columns={['方法', '選ぶ場面', '注意すること']}
        rows={[
          ['ブラウザで印刷する', '画面を開いた人が「PDFに保存」を選べば足りる', 'サーバーにファイルが残らないので、アプリからメールに添付することも、控えを保存することもできない'],
          [
            <span key="n">
              Chromeで変換する（<code>ferrum_pdf</code>、<code>grover</code>）
            </span>,
            '画面と同じHTMLとCSSで作りたい',
            'サーバーにChromeとフォントを入れる。Chromeは約300MBのメモリを使った',
          ],
          [
            <span key="n">
              Rubyで描く（<code>prawn</code>）
            </span>,
            'レイアウトが決まっていて、Chromeを入れられない',
            '文字と線の位置をRubyで指定する。日本語のフォントのファイルを指定しないとエラーになる',
          ],
          [
            <span key="n">
              wkhtmltopdfで変換する（<code>wicked_pdf</code>、<code>pdfkit</code>）
            </span>,
            '引き継いだアプリがすでに使っている',
            '開発が終わっていて、脆弱性が見つかっても修正されない。別の方法への移行を計画する',
          ],
        ]}
      />
      <h3>PDFをジョブで作って保存する</h3>
      <p>
        <code>grover</code> を使うにはNode.jsも必要なので、<code>ferrum_pdf</code>{' '}
        を選びました。PDFを作る時間は、Chromeを起動する1回目が{data.noto.times[0]}秒、2回目からは約0.1秒でした。起動したChromeは終了せず、次のPDFにも使います。Rubyのプロセスごとに1つのChromeが動くので、PumaとSidekiqの両方でPDFを作ると、約300MBのChromeが2つになります。PDFを作る処理は第55章と同じようにジョブで実行します。
      </p>
      <p>
        できたPDFは第48章のActive Storageで保存します。発行した請求書は変更できないようにしたので、<code>Invoice</code>{' '}
        に後からPDFを添付すると <code>{data.direct.error}</code> が発生します。そこで、PDFを保存するモデルを別に作りました。
      </p>
      <CodeBlock title="db/migrate/20270617100000_create_invoice_files.rb（テーブル定義の部分）" lang="rb" code={extractRegion(setup, 'files')} />
      <CodeBlock title="app/models/invoice_file.rb" lang="rb" code={extractRegion(file, 'model')} />
      <CodeBlock title="app/jobs/invoice_pdf_job.rb" lang="rb" code={extractRegion(job, 'job')} />
      <ul>
        <li>
          <code>ApplicationController.render</code>{' '}
          はコントローラーの外でERBのテンプレートを表示し、HTMLの文字列を返すメソッドです。<code>layout: false</code>{' '}
          を付けると、画面に共通のヘッダーやメニューは入りません。<code>assigns:</code> に渡した請求書は、テンプレートで <code>@invoice</code>{' '}
          として使えます。
        </li>
        <li>
          <code>format: :A4</code> は用紙の大きさです。指定しないと、アメリカで使われるレターサイズになりました。
        </li>
        <li>
          <code>create_and_upload!</code>{' '}
          はPDFをストレージにアップロードし、ファイルの名前やサイズをデータベースに保存するメソッドです。
        </li>
        <li>
          <code>invoice_id</code>{' '}
          にはユニークインデックスがあります。同じ請求書のジョブが2つ同時に動いても、保存される行は1つです。後のジョブは例外で終わり、リトライすると最初の確認で終わります。
        </li>
      </ul>
      <p>
        <code>InvoiceFile.create!</code>{' '}
        にPDFの中身を直接渡せば、アップロードの行を省けます。ただし、その書き方では行をコミットした後でアップロードします。アップロードを1回だけ失敗させ、リトライした結果を比べました。
      </p>
      <Rows
        label="アップロードに失敗したジョブのリトライ"
        columns={['順番', '失敗した直後', 'リトライした後']}
        rows={[
          ['行を作ってからアップロードする', '行はあるが、PDFは開けない', '行があるので何もせずに終わる。PDFは開けないまま'],
          ['アップロードしてから行を作る', '行はない', 'PDFを作り直し、開けるようになった'],
        ]}
      />
      <p>
        アップロードした後にジョブが止まると、どの請求書にも添付されていないファイルが残ります。第60章で、残ったファイルを削除するタスクを作ります。
      </p>
      <p>
        発行のボタンを押したら、請求書を保存した後に <code>InvoicePdfJob.perform_later</code>{' '}
        を呼び、できるまでは画面に「作成中」と表示します。ダウンロードは第48章の名簿と同じように、権限を確認するコントローラーから返し、同じ請求書をもう一度求められても作り直しません。テンプレートを変えた後に作り直すと、前に渡したものと違うPDFになるからです。
      </p>
      <p>
        取引先が多いときは、できたPDFを1つのZIPファイルにまとめるジョブも作ります。rubyzipというgemの <code>Zip::OutputStream</code>{' '}
        は、1枚ずつ一時ファイルに書き足せるので、すべてのPDFをメモリに読み込まずに済みます。
      </p>
      <h3>備考に入力されたCSSで合計が変わった</h3>
      <p>
        湖畔ホテルから、請求書に注文番号と担当の部署を載せてほしいと頼まれました。取引先が自分で入力できる備考のカラム <code>invoice_note</code> を{' '}
        <code>customers</code> に追加し、入力された改行を <code>{'<br>'}</code> に変えて表示しました。
      </p>
      <CodeBlock title="app/views/invoices/pdf.html.erb（修正前の備考）" lang="erb" code={noteHtml.trim()} />
      {show('備考にCSSを入力された請求書を見る', () => select({ topic: 'note', font: 'noto', note: 'html' }))}
      <p>
        PDFの合計が10,608円に変わりました。<code>html_safe</code> を付けた文字列はエスケープされないので、入力された{' '}
        <code>{'<style>'}</code>{' '}
        がCSSとして使われました。気づかずに渡すと、請求額と違う金額のPDFが取引先に残ります。入力された文字はエスケープし、改行はCSSで表示します。
      </p>
      <CodeBlock title="app/views/invoices/pdf.html.erb（修正後の備考）" lang="erb" code={note.trim()} />
      {show('備考を文字として表示した請求書を見る', () => select({ topic: 'note', font: 'noto', note: 'text' }))}
      <p>
        <code>white-space: pre-line</code> は、文字の中の改行をそのまま改行として表示するCSSです。
      </p>
      <p>
        備考にはURLも書けます。PDFを作るChromeはサーバーで動くので、HTMLの中のURLにはサーバーから接続します。<code>html_safe</code>{' '}
        を付けたまま、社内の管理画面を開く <code>{'<iframe>'}</code>{' '}
        を入力すると、会員の名前とメールアドレスがPDFに載りました。第53章のSSRFと同じ問題です。
      </p>
      <p>
        この結果は、社内のアドレスへの接続を確認する機能を無効にしたChromeで試したものです。Chrome 142で追加された機能で、有効なままなら社内のアドレスには接続しませんでした。外部のサイトの内容は、有効にしていてもPDFに載ります。請求書の表示に外部のファイルは要らないので、どこにも接続しないように設定しました。
      </p>
      <CodeBlock title="config/initializers/ferrum_pdf.rb" lang="rb" code={extractRegion(config, 'config')} />
      <p>
        <code>host-resolver-rules</code> はホスト名の調べ方を変えるChromeの起動オプションです。<code>MAP * ~NOTFOUND</code>{' '}
        を指定すると、すべてのホスト名を見つからないものとして扱います。IPアドレスで書いたURLにも接続しませんでした。画面用のCSSも読み込めなくなるので、請求書のCSSはテンプレートの{' '}
        <code>{'<style>'}</code> に書きます。会社のロゴは、画像のデータを <code>data:image/png;base64,…</code>{' '}
        の形でHTMLに直接書けば表示できます。
      </p>
      <Decision
        label="もう一度求められた領収書"
        hint="通販サイトの会社が10月に引っ越し、領収書のテンプレートの住所とロゴも新しくしました。8月に買った会社から「領収書をなくしたので、もう一度送ってほしい」と連絡がありました。8月に作ったPDFはS3に残っています。どちらを送りますか。"
        options={[
          [
            '新しいテンプレートで作り直して送る',
            '8月の日付の領収書に、8月にはまだなかった住所が載ります。なくした領収書が見つかると、同じ注文の領収書が2種類になり、受け取った会社の経理の担当者は、どちらが正しいかを問い合わせることになります。',
            false,
          ],
          [
            '保存してある8月のPDFを送る',
            '8月に渡したものと同じ内容なので、2枚目が見つかっても食い違いません。同じ領収書が2回使われないように「再発行」と書き加えるかどうかは、経理の担当者と決めておきます。',
            true,
          ],
        ]}
      />
      <p>
        湖畔ホテルへの請求書は、月末に担当者がボタンを押して発行し、できたPDFを渡します。次の節では、会員に毎月の会費を自動で請求する方法を決めます。
      </p>
    </>
  )
}
