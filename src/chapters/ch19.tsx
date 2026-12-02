import type { Chapter } from '../content/types'
import { withExplanations } from '../explanations/shared'
import { explanation19 } from '../explanations/features'
import { Callout, ChapterLink, Code, Figure, Ref, Term } from '../components/content'
import { Arrow, Box, Svg, T } from '../components/diagram'

const GH = 'https://github.com/rails/rails/blob/v8.1.4.1'

/* ---------- 図 29-1 メールが届くまで ---------- */
function MailFlowFigure() {
  const cmds: [string, string][] = [
    ['EHLO localhost', '250'],
    ['MAIL FROM:<app@example.com>', '250'],
    ['RCPT TO:<reader@example.com>', '250'],
    ['DATA', '354（本文を送ってよい）'],
    ['ヘッダー・空行・本文、最後に「.」の行', '250（受け付けた）'],
    ['QUIT', '221（接続を閉じる）'],
  ]
  return (
    <Svg
      id="29-1"
      w={780}
      h={330}
      label="アプリケーションは送信用の SMTP サーバーに接続し、SMTP の手順でメールを渡す。送信用のサーバーは、宛先のアドレスのドメインのメールを受け取るサーバーを調べ、そこへ SMTP で渡す。受信者はメールソフトや Web メールで、そのサーバーに届いたメールを読む。下段は、アプリケーションと SMTP サーバーのやり取りで、EHLO、MAIL FROM、RCPT TO、DATA、メールの文字列と「.」の行、QUIT を順に送り、サーバーはそれぞれに 250・354・221 などの番号で応答する"
    >
      <Box x={20} y={30} w={150} h={56} lines={['アプリケーション', 'Rails・Net::SMTP']} fs={12} fill="box5" subTone="muted" />
      <Arrow x1={170} y1={58} x2={226} y2={58} />
      <T x={198} y={48} anchor="middle" fs={10.5} tone="muted" mono>
        SMTP
      </T>
      <Box x={228} y={30} w={170} h={56} lines={['送信用の SMTP サーバー', '送信サービスなど']} fs={12} fill="box" subTone="muted" />
      <Arrow x1={398} y1={58} x2={454} y2={58} />
      <T x={426} y={48} anchor="middle" fs={10.5} tone="muted" mono>
        SMTP
      </T>
      <Box x={456} y={30} w={170} h={56} lines={['宛先のメールサーバー', 'example.com 用']} fs={12} fill="box" subTone="muted" />
      <Arrow x1={626} y1={58} x2={658} y2={58} />
      <Box x={660} y={30} w={100} h={56} lines={['受信者', 'メールソフト']} fs={12} fill="bg" subTone="muted" />
      <T x={20} y={112} fs={11} tone="muted">
        アプリケーションの処理は送信用のサーバーが 250 を返した時点で終わる。受信者に届いたかどうかはここではわからない
      </T>
      <rect x={20} y={130} width={740} height={186} rx={8} fill="var(--fig-bg)" stroke="var(--fig-line)" />
      <T x={36} y={150} bold fs={12}>
        アプリケーションが送る行
      </T>
      <T x={470} y={150} bold fs={12}>
        SMTP サーバーの応答
      </T>
      {cmds.map(([c, r], i) => (
        <g key={c}>
          <T x={36} y={176 + i * 22} fs={11.5} mono={i !== 4}>
            {c}
          </T>
          <Arrow x1={330} y1={176 + i * 22} x2={460} y2={176 + i * 22} dashed />
          <T x={470} y={176 + i * 22} fs={11.5} mono={false}>
            {r}
          </T>
        </g>
      ))}
    </Svg>
  )
}

/* ---------- 図 29-2 メーラーがメールを作って送るまで ---------- */
function MailerFlowFigure() {
  return (
    <Svg
      id="29-2"
      w={780}
      h={250}
      label="ArticleMailer.with(article: 記事).published.deliver_now を呼ぶと、published アクションが @article を用意して mail で宛先と件名を決める。アクションと同じ名前のテキスト用と HTML 用のテンプレートから本文が作られ、2つの部分を持つ1通のメールになる。配送方法が smtp なら SMTP サーバーに送り、test ならテスト環境で ActionMailer::Base.deliveries の配列に入れる"
    >
      <Box x={20} y={20} w={250} h={44} lines={['ArticleMailer.with(article: 記事)', '.published.deliver_now']} mono fs={11} fill="box5" />
      <Arrow x1={145} y1={64} x2={145} y2={92} />
      <Box x={20} y={94} w={250} h={56} lines={['published アクション', '@article を用意', 'mail(to: …, subject: …)']} fs={11} fill="box" subTone="muted" />
      <Arrow x1={270} y1={122} x2={318} y2={122} />
      <Box x={320} y={86} w={200} h={72} lines={['テンプレート', 'published.text.erb', 'published.html.erb', '（レイアウト mailer）']} fs={11} fill="box" subTone="muted" />
      <Arrow x1={520} y1={122} x2={568} y2={122} />
      <Box x={570} y={86} w={190} h={72} lines={['1通のメール', 'ヘッダー（From・To・Subject）', 'text/plain の部分', 'text/html の部分']} fs={11} fill="box4" subTone="muted" />
      <Arrow d="M665,158 L665,180 L535,180 L535,192" />
      <Arrow d="M665,180 L700,180 L700,192" />
      <Box x={440} y={194} w={190} h={40} lines={[':smtp（既定）', 'SMTP サーバーへ送る']} fs={11} fill="bg" subTone="muted" />
      <Box x={640} y={194} w={120} h={40} lines={[':test', 'deliveries に入れる']} fs={11} fill="bg" subTone="muted" />
      <T x={20} y={190} fs={11} tone="muted">
        配送方法は config.action_mailer.delivery_method で決まる
      </T>
      <T x={20} y={210} fs={11} tone="muted">
        （rails new が作るテスト環境の設定は :test）
      </T>
    </Svg>
  )
}

/* ---------- MessageDelivery の2つの状態と deliver_later ---------- */
function DeliveryStateFigure() {
  return (
    <Svg
      id="ch19-delivery-state"
      w={780}
      h={244}
      label="ArticleMailer.with(article: a).published が返した MessageDelivery は、作った直後は未処理で、@processed_mailer と @mail_message が nil、processed? は nil を返す。subject や message などを呼ぶか deliver_now を呼ぶと、アクションが1回実行されて処理済みになり、@processed_mailer にメーラーのインスタンス、@mail_message に Mail::Message が入り、processed? はメーラーのインスタンスを返す。未処理のときに deliver_later を呼ぶと MailDeliveryJob が投入され、メールはジョブの実行時に作られる。処理済みのときに deliver_later を呼ぶと enqueue_delivery が例外を発生させる"
    >
      <T x={20} y={22} fs={11.5} tone="muted">
        ArticleMailer.with(article: a).published が返した直後
      </T>
      <Box
        x={20}
        y={40}
        w={280}
        h={92}
        lines={['MessageDelivery（未処理）', '@processed_mailer = nil', '@mail_message = nil', 'processed? → nil']}
        fs={12.5}
        bold
        fill="box"
        subTone="muted"
      />
      <Arrow x1={300} y1={86} x2={478} y2={86} />
      <T x={389} y={56} anchor="middle" fs={11.5} mono>
        subject・message など
      </T>
      <T x={389} y={73} anchor="middle" fs={11.5} mono>
        deliver_now
      </T>
      <T x={389} y={102} anchor="middle" fs={11.5} tone="muted">
        アクションを1回実行
      </T>
      <Box
        x={480}
        y={40}
        w={280}
        h={92}
        lines={['MessageDelivery（処理済み）', '@processed_mailer = メーラーのインスタンス', '@mail_message = Mail::Message', 'processed? → メーラーのインスタンス（真）']}
        fs={12.5}
        bold
        fill="box"
        subTone="muted"
      />
      <Arrow x1={160} y1={132} x2={160} y2={178} />
      <T x={170} y={155} fs={11.5} mono>
        deliver_later
      </T>
      <Box x={20} y={180} w={280} h={48} lines={['MailDeliveryJob を投入', 'メールはジョブの実行時に作る']} fs={12.5} fill="bg" subTone="muted" />
      <Arrow x1={620} y1={132} x2={620} y2={178} />
      <T x={630} y={155} fs={11.5} mono>
        deliver_later
      </T>
      <Box x={480} y={180} w={280} h={48} fill="bg" />
      <T x={620} y={196} anchor="middle" fs={12} tone="danger">
        例外（enqueue_delivery）
      </T>
      <T x={620} y={214} anchor="middle" fs={11.5} tone="muted">
        メールに加えた変更はジョブに渡らない
      </T>
    </Svg>
  )
}

/* ---------- バリアントを変換する時点 ---------- */
function VariantTimingFigure() {
  const cols = [
    { x: 245, t: '添付の COMMIT の後' },
    { x: 390, t: 'ビューで URL を出力' },
    { x: 540, t: '1回目の GET' },
    { x: 700, t: '2回目の GET' },
  ]
  return (
    <Svg
      id="ch19-variant-timing"
      w={780}
      h={280}
      label="既定の設定では、添付の COMMIT の後とビューで URL を出力した時点では変換されず、1回目の GET で、要求を処理している Puma のスレッドが元の画像を読み、変換して blob を保存し、variant_records に記録してから 302 を返す。デモでは 58ms だった。2回目の GET は記録を見つけてすぐに 302 を返し、8ms だった。preprocessed: true では、添付の COMMIT の後に TransformJob がワーカーで変換して blob を保存し、variant_records に記録するので、1回目の GET も2回目の GET も記録を見つけてすぐに 302 を返す"
    >
      {cols.map((c) => (
        <T key={c.t} x={c.x} y={16} anchor="middle" bold fs={12}>
          {c.t}
        </T>
      ))}
      <T x={20} y={34} fs={11.5} tone="muted">
        時間
      </T>
      <Arrow x1={160} y1={34} x2={760} y2={34} />
      <T x={20} y={96} bold fs={12}>
        既定
      </T>
      <T x={20} y={114} fs={11.5} tone="muted">
        初回の要求で変換
      </T>
      <T x={245} y={106} anchor="middle" fs={11.5} tone="muted">
        変換しない
      </T>
      <T x={390} y={106} anchor="middle" fs={11.5} tone="muted">
        変換しない
      </T>
      <Box
        x={450}
        y={48}
        w={180}
        h={116}
        lines={['Puma のスレッドで', '元の画像を読む', '変換して blob を保存', 'variant_records に記録', '302（デモで 58ms）']}
        fs={12.5}
        bold
        fill="box5"
        subTone="muted"
      />
      <Box x={640} y={76} w={120} h={60} lines={['記録を見つけて', 'すぐに 302', '（8ms）']} fs={12.5} fill="box" subTone="muted" />
      <line x1={20} y1={178} x2={760} y2={178} stroke="var(--fig-line)" strokeDasharray="3 4" />
      <T x={20} y={220} bold fs={11.5} mono>
        preprocessed: true
      </T>
      <T x={20} y={238} fs={11.5} tone="muted">
        COMMIT の後に変換
      </T>
      <Box
        x={155}
        y={190}
        w={180}
        h={76}
        lines={['TransformJob（ワーカー）', '変換して blob を保存', 'variant_records に記録']}
        fs={12.5}
        bold
        fill="box"
        subTone="muted"
      />
      <T x={390} y={228} anchor="middle" fs={11.5} tone="muted">
        変換しない
      </T>
      <Box x={450} y={202} w={180} h={52} lines={['記録を見つけて', 'すぐに 302']} fs={12.5} fill="box" subTone="muted" />
      <Box x={640} y={202} w={120} h={52} lines={['記録を見つけて', 'すぐに 302']} fs={12.5} fill="box" subTone="muted" />
    </Svg>
  )
}

/* ---------- 図 29-4 ファイルのアップロードと保存先 ---------- */
function UploadFigure() {
  return (
    <Svg
      id="29-4"
      w={780}
      h={290}
      label="ブラウザーは、file_field を含むフォームの値を multipart/form-data の形式で POST する。要求の本文は boundary の文字列で区切られ、title の値と、photo.png のファイル名・種類・中身のバイト列が入る。Rails の params では、ファイルは ActionDispatch::Http::UploadedFile になり、中身は一時ファイルに書かれている。一時ファイルは応答の後に消されるので、要求を処理している間に、サーバーのディスクかクラウドのストレージに保存し、どのファイルがどの記事のものかをデータベースに記録する"
    >
      <Box x={20} y={30} w={170} h={70} lines={['ブラウザー', 'form（enctype=', 'multipart/form-data）']} fs={11.5} fill="bg" subTone="muted" />
      <Arrow x1={190} y1={65} x2={268} y2={65} />
      <T x={229} y={55} anchor="middle" fs={10.5} tone="muted" mono>
        POST
      </T>
      <Box x={270} y={14} w={230} h={104} lines={['要求の本文', '--boundary', 'name="article[title]" … 写真の記事', '--boundary', 'filename="photo.png" … バイト列']} fs={10.5} fill="box4" subTone="muted" />
      <Arrow x1={500} y1={65} x2={548} y2={65} />
      <Box x={550} y={14} w={210} h={104} lines={['Rails（Puma）', 'params の cover は', 'UploadedFile', '中身は一時ファイル', '（応答の後に消される）']} fs={11.5} fill="box5" subTone="muted" />
      <Arrow d="M655,118 L655,150" plain />
      <Arrow d="M170,150 L680,150" plain />
      <Arrow x1={170} y1={150} x2={170} y2={178} />
      <Arrow x1={460} y1={150} x2={460} y2={178} />
      <Arrow x1={680} y1={150} x2={680} y2={178} />
      <T x={190} y={138} fs={10.5} tone="muted">
        要求を処理している間に保存する
      </T>
      <Box x={20} y={180} w={300} h={58} lines={['サーバーのディスク（storage/ など）', 'そのサーバーからしか読めない']} fs={11.5} fill="box" subTone="muted" />
      <Box x={340} y={180} w={240} h={58} lines={['クラウドのストレージ（S3 など）', 'どのサーバーからも読める']} fs={11.5} fill="box" subTone="muted" />
      <Box x={600} y={180} w={160} h={58} lines={['データベース', 'どの記事のファイルか']} fs={11.5} fill="box4" subTone="muted" />
      <T x={20} y={266} fs={11} tone="muted">
        ActiveStorage は、保存先への保存とデータベースへの記録をまとめて行う（保存先は config/storage.yml に書く）
      </T>
    </Svg>
  )
}

/* ---------- 図 29-3 deliver_later の処理経路 ---------- */
function DeliverFigure() {
  return (
    <Svg
      id="29-3"
      w={780}
      h={250}
      label="ArticleMailer.with(article: a).published は MessageDelivery を返すだけで、メールはまだ作られない。deliver_now ならその場でメーラーのアクションを実行してテンプレートを描画し、Mail::Message を SMTP などで送る。deliver_later なら、メーラー名・アクション名・params を ActionMailer::MailDeliveryJob の引数にしてキューに入れる。ジョブの実行時に、Sidekiq などのプロセスで同じ順に描画と送信が行われる。記事は GlobalID で渡るので、実行時のデータでメールが作られる"
    >
      <Box x={20} y={20} w={230} h={50} lines={['ArticleMailer.with(…).published', 'MessageDelivery（未処理）']} mono fs={11} fill="box" subTone="muted" />
      <Arrow x1={250} y1={36} x2={328} y2={36} />
      <T x={289} y={26} anchor="middle" fs={10.5} tone="muted" mono>
        deliver_now
      </T>
      <Box x={330} y={14} w={200} h={44} lines={['published アクションを実行', 'テンプレートを描画']} fs={11} fill="box" subTone="muted" />
      <Arrow x1={530} y1={36} x2={558} y2={36} />
      <Box x={560} y={14} w={200} h={44} lines={['Mail::Message', 'SMTP などで送信']} fs={11.5} fill="box4" subTone="muted" />
      <Arrow d="M135,70 L135,140 L298,140" />
      <T x={142} y={110} fs={10.5} tone="muted" mono>
        deliver_later
      </T>
      <Box x={300} y={116} w={220} h={50} lines={['MailDeliveryJob を投入', '("ArticleMailer", "published", …)']} fs={11} fill="box2" subTone="muted" />
      <Arrow x1={520} y1={141} x2={548} y2={141} />
      <Box x={550} y={120} w={210} h={44} lines={['キュー（Redis など）', '実行を待つジョブの列']} fs={11.5} fill="box4" subTone="muted" />
      <Arrow d="M655,164 L655,196 L520,196" />
      <Box x={300} y={176} w={220} h={44} lines={['ジョブの実行（別のプロセス）', 'deliver_now と同じ処理（上段）']} fs={11} fill="box" subTone="muted" />
      <T x={20} y={240} fs={11} tone="muted">
        params の ActiveRecord は GlobalID で渡るので、ジョブの実行時に読み直したデータでメールが作られる
      </T>
    </Svg>
  )
}

/* ---------- 図 29-5 ActiveStorage のテーブル ---------- */
function TablesFigure() {
  const cols = (x: number, y: number, title: string, rows: string[], fill: 'box' | 'box4' | 'box5', w = 220) => (
    <g>
      <rect x={x} y={y} width={w} height={26 + rows.length * 19} rx={6} fill={`var(--fig-${fill})`} stroke="var(--fig-line)" />
      <T x={x + 10} y={y + 14} bold fs={12} mono>
        {title}
      </T>
      <line x1={x} y1={y + 26} x2={x + w} y2={y + 26} stroke="var(--fig-line)" />
      {rows.map((r, i) => (
        <T key={r} x={x + 10} y={y + 37 + i * 19} fs={11} mono>
          {r}
        </T>
      ))}
    </g>
  )
  return (
    <Svg
      id="29-5"
      w={780}
      h={300}
      label="articles の行は、active_storage_attachments の record_type と record_id で参照される。attachments は name（cover）と blob_id を持ち、active_storage_blobs の行を指す。blobs はファイルの key、filename、content_type、byte_size、checksum、service_name、metadata を持ち、ファイルの本体はストレージのサービスに key の名前で保存される。variant を作ると、active_storage_variant_records に元の blob_id と変換内容のダイジェストが記録され、変換後のファイルは別の blob として、record_type が ActiveStorage::VariantRecord の attachment でつながる"
    >
      {cols(20, 30, 'articles', ['id = 1', 'title …'], 'box')}
      {cols(280, 20, 'active_storage_attachments', ['name = "cover"', 'record_type = "Article"', 'record_id = 1', 'blob_id = 1'], 'box', 240)}
      {cols(560, 20, 'active_storage_blobs', ['id = 1', 'key = "ov8aaow7…"', 'filename = "cover.png"', 'byte_size・checksum', 'service_name = "local"', 'metadata（解析結果）'], 'box4')}
      {cols(280, 190, 'active_storage_variant_records', ['blob_id = 1', 'variation_digest'], 'box5', 240)}
      <Arrow x1={278} y1={78} x2={242} y2={56} />
      <T x={252} y={98} fs={10} tone="muted">
        record
      </T>
      <Arrow x1={520} y1={110} x2={558} y2={80} />
      <Arrow d="M520,220 L540,220 L540,140 L558,140" dashed />
      <Box x={560} y={200} w={200} h={56} lines={['ストレージのサービス', 'storage/ov/8a/ov8aaow7…']} fs={11} fill="bg" subTone="muted" />
      <Arrow x1={660} y1={160} x2={660} y2={198} />
      <T x={20} y={280} fs={11} tone="muted">
        変換後のファイルは別の blob になり、record_type が "ActiveStorage::VariantRecord" の attachment で variant_records とつながる
      </T>
    </Svg>
  )
}

/* ---------- 図 29-6 リダイレクトとプロキシ ---------- */
function ModeFigure() {
  return (
    <Svg
      id="29-6"
      w={780}
      h={250}
      label="リダイレクト方式では、ブラウザーが /rails/active_storage/blobs/redirect/署名付きID/cover.png を要求すると、Rails は 5 分で期限が切れるストレージの URL に 302 でリダイレクトし、ブラウザーはストレージからファイルを直接取得する。プロキシ方式では、Rails がストレージからファイルを読んでブラウザーに返すので、転送の間 Puma のスレッドを使うが、CDN でキャッシュできる"
    >
      <T x={20} y={20} bold>
        リダイレクト方式（既定）
      </T>
      <Box x={20} y={36} w={120} h={40} lines="ブラウザー" fill="bg" />
      <Arrow x1={140} y1={50} x2={276} y2={50} />
      <T x={208} y={40} anchor="middle" fs={10} tone="muted" mono>
        GET …/redirect/…
      </T>
      <Box x={278} y={36} w={170} h={40} lines="Rails（Puma）" fill="box" />
      <Arrow x1={278} y1={66} x2={142} y2={66} dashed />
      <T x={208} y={80} anchor="middle" fs={10} tone="muted">
        302（期限 5 分の URL）
      </T>
      <Box x={560} y={36} w={200} h={40} lines="ストレージ（S3 など）" fill="box4" />
      <Arrow d="M80,76 L80,100 L660,100 L660,78" />
      <T x={370} y={112} anchor="middle" fs={10.5} tone="muted">
        ブラウザーが直接取得（Puma を通らない）
      </T>
      <T x={20} y={150} bold>
        プロキシ方式（rails_storage_proxy_path）
      </T>
      <Box x={20} y={166} w={120} h={40} lines="ブラウザー" fill="bg" />
      <Arrow x1={140} y1={186} x2={276} y2={186} both />
      <Box x={278} y={166} w={170} h={40} lines="Rails（Puma）" fill="box" />
      <Arrow x1={448} y1={186} x2={558} y2={186} both />
      <Box x={560} y={166} w={200} h={40} lines="ストレージ（S3 など）" fill="box4" />
      <T x={370} y={226} anchor="middle" fs={10.5} tone="muted">
        転送の間 Puma のスレッドを使う。CDN を前に置いてキャッシュさせる用途
      </T>
    </Svg>
  )
}

/* ---------- 図 29-7 直接アップロード ---------- */
function DirectFigure() {
  const lanes = [
    { x: 50, t: 'ブラウザー' },
    { x: 540, t: 'Rails' },
    { x: 730, t: 'S3' },
  ]
  const msgs = [
    { a: 0, b: 1, y: 64, t: '① POST direct_uploads（ファイル名・サイズ・チェックサム）' },
    { a: 1, b: 0, y: 104, t: '② blob の行を作成。アップロード先の URL と signed_id を返す', dashed: true },
    { a: 0, b: 2, y: 144, t: '③ PUT でファイル本体を直接送る' },
    { a: 0, b: 1, y: 184, t: '④ フォームを送信（ファイルの代わりに signed_id）' },
  ]
  return (
    <Svg
      id="29-7"
      w={780}
      h={220}
      label="S3 を使った直接アップロードの例。ブラウザーがまず Rails にファイル名・サイズ・チェックサムを POST する。Rails は blob の行を作り、アップロード先の URL と signed_id を返す。ブラウザーがその URL で S3 にファイルを PUT してから、signed_id を記事のフォームで Rails に送る"
    >
      {lanes.map((l) => (
        <g key={l.t}>
          <T x={l.x} y={20} anchor="middle" bold fs={12.5}>
            {l.t}
          </T>
          <line x1={l.x} y1={32} x2={l.x} y2={206} stroke="var(--fig-line)" strokeDasharray="3 4" />
        </g>
      ))}
      {msgs.map((m) => {
        const x1 = lanes[m.a].x
        const x2 = lanes[m.b].x
        return (
          <g key={m.t}>
            <Arrow x1={x1} y1={m.y} x2={x2 + (x2 > x1 ? -4 : 4)} y2={m.y} dashed={m.dashed} accent={m.a === 0 && m.b === 2} />
            <T x={62} y={m.y - 10} fs={12} tone={m.a === 0 && m.b === 2 ? 'acc' : undefined}>
              {m.t}
            </T>
          </g>
        )
      })}
    </Svg>
  )
}

/* ---------- Action Cable の接続・購読・配信 ---------- */
function CableFigure() {
  return (
    <Svg
      id="ch19-cable-parts"
      w={640}
      h={250}
      label="ブラウザーのページ1つは、Puma で動く Rails のプロセスと1本の WebSocket の接続を張る。サーバー側の接続（Connection）は current_user に利用者1を結び付けている。ブラウザーは同じ接続で CommentsChannel に2つの購読を要求する。記事1の購読は許可され、stream_for で配信先を登録する。記事2は下書きなので、購読の要求は拒否される。別のプロセスが broadcast_to(記事1) を実行すると、メッセージは Redis に PUBLISH され、その配信先を SUBSCRIBE している Rails のプロセスに届き、記事1の購読を通ってブラウザーに通知として送られる"
    >
      <Box x={10} y={45} w={100} h={150} lines={['ブラウザー', '（ページ1つ）']} fs={12} fill="bg" subTone="muted" />
      <rect x={180} y={14} width={262} height={222} rx={8} fill="var(--fig-bg)" stroke="var(--fig-line)" />
      <T x={192} y={32} bold fs={12}>
        Puma で動く Rails のプロセス
      </T>
      <Box x={195} y={48} w={232} h={44} lines={['接続（Connection）', 'current_user = 利用者1']} fs={12} fill="box" subTone="muted" />
      <Box x={195} y={108} w={232} h={44} lines={['記事1の購読を許可', 'stream_for で配信先を登録']} fs={12} fill="box5" subTone="muted" />
      <Box x={195} y={168} w={232} h={44} lines={['記事2の購読要求を拒否', '記事2は下書き']} fs={12} fill="box" subTone="muted" />
      <Arrow x1={112} y1={70} x2={193} y2={70} both />
      <T x={152} y={58} anchor="middle" fs={11} tone="muted">
        WebSocket
      </T>
      <T x={152} y={82} anchor="middle" fs={11} tone="muted">
        1本の接続
      </T>
      <Arrow x1={195} y1={130} x2={112} y2={130} />
      <T x={152} y={142} anchor="middle" fs={11} tone="muted">
        通知
      </T>
      <Box x={500} y={108} w={130} h={44} lines={['Redis が中継', 'PUBLISH / SUBSCRIBE']} fs={12} fill="box4" subTone="muted" />
      <Arrow x1={500} y1={130} x2={429} y2={130} />
      <Box x={500} y={186} w={130} h={44} lines={['別のプロセス', 'broadcast_to(記事1)']} fs={12} fill="box" subTone="muted" />
      <Arrow x1={565} y1={186} x2={565} y2={154} />
    </Svg>
  )
}

const ch19: Chapter = {
  number: 19,
  part: 4,
  title: 'メールとファイル添付',
  summary:
    '記事のお知らせメールと、記事に添付する画像を例にします。メールが作られて配送に渡るまでと、画像ファイルが保存されて次の閲覧で表示されるまでを、それぞれ追います。',
  goals: [
    'メールを組み立てるタイミングと、今すぐ送る場合・ジョブで送る場合の違いを説明できる',
    'どの記事の添付かを記録する DB の行と、画像本体の保存先を対応付けられる',
    'ブラウザーが画像を送る経路と受け取る経路を比べ、リンクがどこを指すかを読み取れる',
  ],
  prerequisites: [10, 16, 18],
  sections: [
    {
      id: 'mail-flow',
      title: 'メールが届くまで',
      body: (
        <>
          <p>
            Web アプリケーションは会員登録の確認、パスワードの再設定、新しい記事のお知らせなどでメールを送ります。メールは宛先（To）・差出人（From）・件名（Subject）などのヘッダーと、本文からなる文字列です。アプリケーションはこの文字列を作り、SMTP
            サーバーに渡します。<Term en="Simple Mail Transfer Protocol">SMTP</Term> はメールを送るときの通信の手順で、SMTP サーバーはこの手順でメールを受け取って宛先へ届けるプログラムです
            <Ref n={8} />。
          </p>
          <p>
            Rails でメールを送ると、この受け渡しは Rails の中で行われ、画面には現れません。そこで、まず Rails を使わずに、Ruby に付属する Net::SMTP（SMTP でメールを送るためのライブラリ）でメールを送り、アプリケーションと SMTP サーバーの間で実際に何が送られるかを見ます
            <Ref n={18} />。送り先には受け取った内容を表示するだけの検証用の SMTP サーバーを用意しました。このサーバーは smtp19 という名前のコンテナ（1台のコンピューターの中で、ほかのプログラムと分けて動かす実行環境）で、ポート 2525 で待ち受けています。
          </p>
          <Code
            lang="ruby"
            title="send_mail.rb"
            code={`
require "net/smtp"

message = <<~MAIL
  From: app@example.com
  To: reader@example.com
  Subject: Hello

  This is the body.
MAIL

Net::SMTP.start("smtp19", 2525) do |smtp|
  smtp.send_message(message, "app@example.com", "reader@example.com")
end
puts "送信しました"
`}
          />
          <p>
            <code>{'<<~MAIL'}</code> から <code>MAIL</code> までは複数行の文字列で、これが送るメールです。<code>Net::SMTP.start</code> の引数は接続先のサーバーの名前とポート番号です。ポート番号は1台のサーバーの中で通信の相手のプログラムを区別する番号です（
            <ChapterLink n={25} section="ip-port" />
            ）。<code>send_message</code> にはメールの文字列、差出人、宛先の順に渡します。実行すると、検証用のサーバーは次のやり取りを表示しました。
          </p>
          <Code
            lang="text"
            title="検証用の SMTP サーバーの表示（C: はアプリケーションが送った行、S: はサーバーの応答。Ruby 4.0.9）"
            code={`
S: 220 smtp19 ready
C: EHLO localhost
S: 250 smtp19
C: MAIL FROM:<app@example.com>
S: 250 OK
C: RCPT TO:<reader@example.com>
S: 250 OK
C: DATA
S: 354 End data with <CR><LF>.<CR><LF>
C: From: app@example.com
C: To: reader@example.com
C: Subject: Hello
C:
C: This is the body.
C: .
S: 250 OK: queued
C: QUIT
S: 221 Bye
`}
          />
          <p>
            接続すると、サーバーが最初に 220 を送り、受け付けの準備ができたことを知らせます。アプリケーションは EHLO で名乗り、MAIL FROM で差出人を、RCPT TO で宛先を伝えます。DATA の後にメールの文字列そのものを送り、「.」だけの行で終わりを示します。サーバーは、アプリケーションが送ったコマンドごとに番号で応答します。DATA の後のメールの行には1行ずつは応答せず、「.」の行を受け取ってから応答します。250
            は受け付けたこと、354 は本文を送ってよいこと、221 は接続を閉じることを表します
            <Ref n={8} />。送ったメールの文字列はヘッダーの行、空の行、本文の順に並んでいます
            <Ref n={9} />。
          </p>
          <p>
            実際の運用では、メールはいくつかのサーバーを経由して届きます（図 29-1）。アプリケーションが接続するのは、送信に使う SMTP サーバーです。メールの送信を請け負うサービスや、会社のメールサーバーを使います。送信用のサーバーは、宛先のアドレスの
            @ より後ろ（example.com）から、そのドメインのメールを受け取るサーバーを DNS（ドメイン名からサーバーの場所を調べる仕組み）で探し、そのサーバーへ同じく SMTP で渡します
            <Ref n={8} />。受信者はメールソフトや Web メールで、そのサーバーに届いたメールを読みます。アプリケーションの処理は、送信用のサーバーが 250
            を返した時点で終わります。受信者に届いたかどうかは、この時点ではわかりません。
          </p>
          <p>
            「メールが届かない」という問い合わせを調べるときは、250 が返る前と後に分けます。250 が返る前の失敗（SMTP サーバーに接続できない、ログインに失敗したなど）は、アプリケーションの例外やログに出ます。250
            が返った後の失敗（宛先のアドレスが存在しない、迷惑メールに分類されたなど）はアプリケーションのログに出ないので、送信用のサーバーやサービスの記録で調べます（
            <ChapterLink n={19} section="mail-review">
              本番メールの接続設定を分ける
            </ChapterLink>
            の節）。
          </p>
          <Figure n="29-1" title="メールが届くまで" caption="Net::SMTP と検証用の SMTP サーバーでの実測と、RFC 5321 をもとにした模式図。送信用のサーバーから先は実測していない。">
            <MailFlowFigure />
          </Figure>
        </>
      ),
    },
    {
      id: 'mailer-basics',
      title: 'メーラーでメールを作って送る',
      body: (
        <>
          <p>
            Rails では、メールを作って送る処理を ActionMailer の機能で書きます。送るメールの種類ごとに作るクラスを<Term en="mailer">メーラー</Term>と呼び、app/mailers に置きます。メーラーは generate
            コマンドで作れます。ここでは <code>--pretend</code>（ファイルを作らずに、作るファイルの一覧だけを表示する指定）を付けて実行しました。
          </p>
          <Code
            lang="text"
            title="bin/rails generate mailer Notice greeting --pretend の出力"
            code={`
      create  app/mailers/notice_mailer.rb
      invoke  erb
      create    app/views/notice_mailer
      create    app/views/notice_mailer/greeting.text.erb
      create    app/views/notice_mailer/greeting.html.erb
      invoke  rspec
      create    spec/mailers/notice_mailer_spec.rb
      create    spec/fixtures/notice/greeting
      create    spec/mailers/previews/notice_mailer_preview.rb
`}
          />
          <p>
            NoticeMailer というクラスと、greeting というメールの本文のテンプレートが2つ作られます。.text.erb は文字だけの本文、.html.erb は HTML の本文のテンプレートです。rspec の後の3行はテストのライブラリ RSpec（<ChapterLink n={20} />）用のファイルで、テストのファイルと、ブラウザーでメールの表示を確かめるプレビューのファイルです
            <Ref n={1} />。
          </p>
          <p>デモのアプリケーションには、記事の公開を知らせる ArticleMailer があります。メーラーのクラスと、本文のテンプレートは次のとおりです。</p>
          <Code
            lang="ruby"
            title="app/mailers/application_mailer.rb と article_mailer.rb（デモ）"
            code={`
class ApplicationMailer < ActionMailer::Base
  default from: "from@example.com"
  layout "mailer"
end

class ArticleMailer < ApplicationMailer
  def published
    @article = params[:article]
    mail(to: "reader@example.com", subject: "記事「#{@article.title}」を公開しました")
  end
end
`}
          />
          <Code
            lang="erb"
            title="app/views/article_mailer/published.text.erb と published.html.erb（デモ）"
            code={`
<%= @article.title %> を公開しました。
記事を読む: <%= article_url(@article) %>

<p><%= @article.title %> を公開しました。</p>
<p><%= link_to "記事を読む", article_url(@article) %></p>
`}
          />
          <p>
            <code>default from:</code> は、このクラスを継承したメーラーが送るすべてのメールの差出人です。<code>published</code> がメールを作るメソッドで、メーラーのアクションと呼びます。
            <code>params[:article]</code> には、呼び出すときに <code>with</code> で渡した値が入ります。<code>mail</code> は宛先と件名を決め、アクションと同じ名前のテンプレートから本文を作ります。テンプレートの{' '}
            <code>@article</code> はアクションで代入したインスタンス変数です。
          </p>
          <p>
            送るときは、<code>ArticleMailer.with(article: article)</code> のように <code>with</code> で値を渡し、その戻り値に対してアクションと同じ名前のメソッド（<code>published</code>）を呼び、最後に <code>deliver_now</code> を呼びます。
            <code>published</code> はインスタンスメソッドとして定義しましたが、メーラーのインスタンスを <code>new</code> で作る必要はありません。インスタンスを作ってアクションを実行するのは ActionMailer です。前の節の検証用の SMTP サーバーに送るように設定を変えて、rails
            runner（アプリケーションを読み込んで Ruby のコードを実行するコマンド）で実行しました。
          </p>
          <Code
            lang="ruby"
            title="bin/rails runner で実行したコード（ログを画面にも出す行などを省略）"
            code={`
ActionMailer::Base.smtp_settings = { address: "smtp19", port: 2525, enable_starttls_auto: false }
article = Article.find(1)
ArticleMailer.with(article: article).published.deliver_now
`}
          />
          <Code
            lang="text"
            title="ログ（一部を省略）"
            code={`
  Rendered article_mailer/published.html.erb within layouts/mailer (Duration: 2.9ms | GC: 0.0ms)
  Rendered article_mailer/published.text.erb within layouts/mailer (Duration: 1.4ms | GC: 0.0ms)
ArticleMailer#published: processed outbound mail in 447.7ms
Delivered mail 6afaab59bc979_1911ad894591@ce972af5af78.mail (187.5ms)
`}
          />
          <p>
            Rendered の2行は、テキスト用と HTML 用のテンプレートを描画した記録です。processed outbound mail はメールを作るのにかかった時間、Delivered mail は SMTP サーバーとのやり取りにかかった時間です。<code>deliver_now</code>{' '}
            は、この両方が終わるまで戻りません。検証用の SMTP サーバーは次の内容を受け取りました。
          </p>
          <Code
            lang="text"
            title="検証用の SMTP サーバーが受け取った内容（一部を省略）"
            code={`
C: MAIL FROM:<from@example.com>
C: RCPT TO:<reader@example.com>
C: DATA
C: Date: Mon, 16 Nov 2026 07:06:01 +0000
C: From: from@example.com
C: To: reader@example.com
C: Subject: =?UTF-8?Q?=E8=A8=98=E4=BA=8B=E3=80=8C=E5=A4=89=E6=9B=B4=E5=BE=8C=E3=81=AE=E3=82=BF=E3=82=A4=E3=83=88=E3=83=AB=E3=80=8D=E3=82=92=E5=85=AC=E9=96=8B=E3=81=97=E3=81=BE=E3=81=97=E3=81=9F?=
C: MIME-Version: 1.0
C: Content-Type: multipart/alternative;
C:  boundary="--==_mimepart_6afaab59ae3e3_1911ad8944d9";
C:
C: ----==_mimepart_6afaab59ae3e3_1911ad8944d9
C: Content-Type: text/plain;
C: Content-Transfer-Encoding: base64
C:
C: 5aSJ5pu05b6M44Gu44K/44Kk44OI44OrIOOCkuWFrOmWi+OBl+OBvuOBl+OB
C: …
C: ----==_mimepart_6afaab59ae3e3_1911ad8944d9
C: Content-Type: text/html;
C: Content-Transfer-Encoding: quoted-printable
C: …
C: <p><a href=3D"http://localhost:3000/articles/1">=E8=A8=98=E4=BA=8B=E3=82=92=
C: …
C: ----==_mimepart_6afaab59ae3e3_1911ad8944d9--
C: .
`}
          />
          <p>
            From には <code>default</code> の値が、To と Subject には <code>mail</code> に渡した値が入りました。最初の Net::SMTP の例と比べると、MIME-Version・Content-Type・Content-Transfer-Encoding の行が増え、件名と本文は英数字と記号の並びになっています。
          </p>
          <p>
            増えた行は<Term en="Multipurpose Internet Mail Extensions">MIME</Term>{' '}
            という規格で決められたヘッダーです。メールの元の形式は、英数字と記号だけの本文を1つ持つものでした。MIME は、その形式のまま日本語、HTML、複数の部分、添付ファイルを送るための決まりです。
          </p>
          <p>
            日本語の件名と本文は、MIME の決まりに従って、英数字と記号だけで表す形式に変換されています。本文の base64 はバイト列を主に英字・数字と「+」「/」の64種類の文字で書き表す形式です。quoted-printable は、英数字はそのまま残し、それ以外のバイトを「=」と2桁の16進数で表す形式です。HTML の部分の{' '}
            <code>href=3D</code> の <code>=3D</code> は「=」そのものを表しています。件名の <code>=?UTF-8?Q?…?=</code> は、UTF-8 の文字のバイトを quoted-printable に似た形で表したものです。受信者のメールソフトはこれらを元の文字に戻して表示します
            <Ref n={10} />
            <Ref n={11} />。本文の base64 を元に戻すと「変更後のタイトル を公開しました。」と記事の URL になります（記事1のタイトルは「変更後のタイトル」です）。
          </p>
          <p>
            <code>Content-Type: multipart/alternative</code> は、同じ内容を別の形式で表した部分を並べたメールであることを表します。boundary
            の文字列で区切られた text/plain（文字だけの本文）と text/html（HTML の本文）の部分があり、受信者のメールソフトはどちらか一方を選んで表示します
            <Ref n={12} />（図 29-2）。このように複数の部分からなるメールをマルチパートのメールと呼びます。文字化けしたメールや、HTML
            のタグがそのまま表示されるメールを調べるときは、受信したメールの Content-Type と Content-Transfer-Encoding を見ます。
          </p>
          <p>
            メールをどこへ送るかは <code>config.action_mailer.delivery_method</code> で決まり、既定値は SMTP で送る <code>:smtp</code> です
            <Ref n={13} />。rails new が作るテスト環境の設定ファイルでは <code>:test</code> になっていて、メールを送らずに <code>ActionMailer::Base.deliveries</code>{' '}
            という配列に入れます
            <Ref n={14} />（<ChapterLink n={20} section="jobs-mail" />）。
          </p>
          <p>
            メーラーはアクションでインスタンス変数を用意し、アクションと同じ名前のテンプレートで本文を作ります。これはコントローラーが HTML の応答を作るときと同じ書き方です（
            <ChapterLink n={16} />
            ）。次の節では、メーラーとコントローラーが実際に同じクラスを継承していることを確かめます。
          </p>
          <Figure n="29-2" title="メーラーがメールを作って送るまで" caption="デモの ArticleMailer を検証用の SMTP サーバーに送った実測と、Rails 8.1.4.1 の設定の既定値をもとにした模式図。">
            <MailerFlowFigure />
          </Figure>
        </>
      ),
    },
    {
      id: 'mailer',
      title: 'メーラーの構造',
      body: (
        <>
          <p>前の節の ArticleMailer をもう一度示します。</p>
          <Code
            lang="ruby"
            title="app/mailers/article_mailer.rb（デモ）"
            code={`
class ArticleMailer < ApplicationMailer
  def published
    @article = params[:article]
    mail(to: "reader@example.com", subject: "記事「#{@article.title}」を公開しました")
  end
end
`}
          />
          <p>
            このクラスの親のクラスを順にたどった結果（1行目）と、テンプレートの描画を受け持つ2つのモジュールを ArticleMailer が取り込んでいるかを調べた結果（2行目）です。
          </p>
          <Code
            lang="text"
            code={`
ArticleMailer < ApplicationMailer < ActionMailer::Base < AbstractController::Base
AbstractController::Rendering? true  ActionView::Layouts? true
`}
          />
          <p>
            1行目の <code>{'<'}</code> は、左のクラスが右のクラスを継承していることを表します。2行目の AbstractController::Rendering は <code>render</code>{' '}
            でテンプレートを描画する処理、ActionView::Layouts はレイアウトを適用する処理を持つモジュールで、どちらも true（取り込んでいる）でした。
          </p>
          <p>
            ActionMailer::Base は、コントローラーと同じ AbstractController::Base を継承しています（<ChapterLink n={10} section="hierarchy" />
            ）。AbstractController::Base は名前を指定してアクションを実行する処理を持つクラスで、コントローラーとメーラーの両方の祖先です。このため、アクションの中のインスタンス変数がテンプレートで使えること、テンプレートの探索、レイアウト（layouts/mailer）は<ChapterLink n={16} />
            で見た仕組みのままです。違いは、<code>mail</code> がアクション名のテンプレートを形式ごとにすべて探し、見つかった分を1通のメールの部分（パート）にすることです。デモでは published.text.erb と published.html.erb
            を置いたので、マルチパートのメールになりました。作られたメールの件名、メール全体の Content-Type（mime）、部分ごとの Content-Type（parts）を表示した結果です。
          </p>
          <Code
            lang="text"
            code={`
subject=記事「変更後のタイトル」を公開しました mime=multipart/alternative parts=["text/plain; charset=UTF-8", "text/html; charset=UTF-8"]
`}
          />
          <p>
            テンプレートが published.html.erb の1つだけなら、部分に分かれていない text/html のメールになります。HTML を表示しない設定のメールソフトでも本文を読めるようにするには、text.erb
            も置きます。メールの見た目を全体で変えるときは、コントローラーのビューと同じく、レイアウトの app/views/layouts/mailer.html.erb と mailer.text.erb を直します。
          </p>
          <p>
            メールの中のリンクには <code>http://localhost:3000/articles/1</code> のような、ホスト名から始まる完全な URL が必要です。ブラウザーで開いたページなら、<code>/articles/1</code>{' '}
            のようなパスだけのリンクでも、ブラウザーが開いているサイトのホスト名を補います。メールソフトで開いたメールにはそのようなサイトが無いので、パスだけではどのサイトを開くか決まりません
            <Ref n={19} />。
          </p>
          <p>
            そこで、メールのテンプレートでは <code>article_url(@article)</code> のように <code>_url</code> のヘルパーで完全な URL を書きます。コントローラーではホスト名をブラウザーからの要求（リクエスト）から取れます。メーラーにはその要求が無いので、ホスト名は{' '}
            <code>config.action_mailer.default_url_options</code> から取られます。設定が無いと、描画のときに <code>ActionView::Template::Error: Missing host to link to!</code> になりました。
          </p>
          <Code
            lang="ruby"
            title="config/environments/production.rb（rails new が作る行）"
            code={`
config.action_mailer.default_url_options = { host: "example.com" }
`}
          />
          <p>
            rails new が作る production.rb には上の行があり、host は example.com です。本番のドメインに書き換えないと、本番から送ったメールのリンクが example.com を指します。テンプレートに{' '}
            <code>article_path</code> と書いた場合は例外にならず、パスだけのリンクがメールに入ります。メーラーのテンプレートをレビューするときは、<code>_path</code> が残っていないかを確かめます。
          </p>
          <p>
            テンプレートを直すたびにメールを実際に送って確かめるのは手間がかかり、宛先を誤ると利用者に届いてしまいます。開発環境では、<code>ActionMailer::Preview</code> を継承したクラスを置くと、メールを送らずに <code>/rails/mailers</code> でメールの表示を確かめられます
            <Ref n={1} />。デモでは rspec-rails（RSpec は<ChapterLink n={20} />）の既定の置き場所である spec/mailers/previews に置きました。
          </p>
          <Code
            lang="ruby"
            title="プレビューのクラスの例（spec/mailers/previews/article_mailer_preview.rb）"
            code={`
class ArticleMailerPreview < ActionMailer::Preview
  def published
    ArticleMailer.with(article: Article.first).published
  end
end
`}
          />
          <p>
            プレビューのメソッドは、<code>deliver_now</code> を呼ばずに、メーラーのアクションを呼んだ結果を返します。<code>/rails/mailers/article_mailer/published</code>{' '}
            を開くと、Rails はこのメールを SMTP サーバーに送らずに作り、ヘッダーと本文をブラウザーに表示します。
          </p>
        </>
      ),
    },
    {
      id: 'deliver',
      title: 'deliver_now と deliver_later',
      body: (
        <>
          <p>
            <code>deliver_later</code> がジョブに何を渡すかを見る前に、メーラーのメソッドを呼んだときに何が返るかを確かめます。ActionMailer は内部で mail という gem を使ってメールを組み立てます。その gem の Mail::Message クラスのオブジェクトが1通のメールを表し、ヘッダーと本文を持ちます。
          </p>
          <p>
            ところが、<code>ArticleMailer.with(article: a).published</code>（a は記事のオブジェクト）は、Mail::Message を作らずに ActionMailer::MessageDelivery を返します。MessageDelivery は Mail::Message の代わりをするオブジェクトで、メッセージが必要になったときに初めてメーラーのアクションを実行します
            <Ref n={5} />。メールを作るのを後に回しているので、呼び出す側はその場で作って送る <code>deliver_now</code> と、ジョブに任せる <code>deliver_later</code> のどちらかを後から選べます。
          </p>
          <p>
            <code>deliver_now</code> も <code>deliver_later</code> も呼ばなければ、アクションは実行されず、メールは送られません。アクションがいつ実行されるかを、MessageDelivery のソースで確かめます。
          </p>
          <Code
            lang="ruby"
            title="actionmailer/lib/action_mailer/message_delivery.rb（33〜35行目、48〜50行目、104〜106行目）"
            href={`${GH}/actionmailer/lib/action_mailer/message_delivery.rb#L33-L50`}
            code={`
    def __getobj__ # :nodoc:
      @mail_message ||= processed_mailer.message
    end

    def processed?
      @processed_mailer || @mail_message
    end

    def deliver_later(options = {})
      enqueue_delivery :deliver_now, options
    end
`}
          />
          <ul>
            <li>
              MessageDelivery は Ruby の標準ライブラリの Delegator を継承しています（19行目）。Delegator は、自分に定義されていないメソッドが呼ばれると、<code>__getobj__</code>{' '}
              が返すオブジェクトにその呼び出しを渡します。たとえば <code>subject</code> を呼ぶと、<code>__getobj__</code> が返す Mail::Message の <code>subject</code> が呼ばれます。
            </li>
            <li>
              <code>processed_mailer</code>（136〜140行目）は、メーラーのインスタンスを作り、アクション（published）を実行して返すメソッドです。<code>.message</code>{' '}
              はそのメーラーが作った Mail::Message です。<code>@mail_message ||= …</code> は、<code>@mail_message</code> が nil のときだけ右辺を実行して代入する書き方で、2回目からは代入済みの値を返します。このため、アクションの実行は1回だけです。
            </li>
            <li>
              <code>processed?</code> は、2つのインスタンス変数のどちらかに値があればその値を、どちらも nil なら nil を返します。
            </li>
            <li>
              <code>deliver_later</code> は <code>enqueue_delivery</code> を呼ぶだけで、<code>__getobj__</code> を呼びません。<code>enqueue_delivery</code>（142〜156行目）は、メーラーのクラス名、アクション名、
              <code>"deliver_now"</code>、引数を渡してジョブを投入します。
            </li>
          </ul>
          <p>
            デモで <code>processed?</code> を見ると、作った直後は nil で、<code>message</code> を呼んだ後はメーラーのインスタンス（真）になりました。<code>deliver_now</code>{' '}
            はその場でアクションを実行し、設定された配送方法（本番では SMTP など）で送ります。コントローラーの中で呼ぶと、SMTP サーバーの応答を待つ間、要求を処理している Puma のスレッドはほかの要求を処理できません（<ChapterLink n={18} section="why-async" />）。
          </p>
          <p>
            <code>deliver_later</code> はメールを作らず、ActionMailer::MailDeliveryJob を投入します。Redis に入ったジョブの引数は次のとおりです。
          </p>
          <Code
            lang="json"
            code={`
{
  "job_class": "ActionMailer::MailDeliveryJob",
  "queue_name": "default",
  "arguments": [
    "ArticleMailer",
    "published",
    "deliver_now",
    {
      "params": { "article": { "_aj_globalid": "gid://demo/Article/1" }, "_aj_symbol_keys": ["article"] },
      "args": [],
      "_aj_ruby2_keywords": ["params", "args"]
    }
  ]
}
`}
          />
          <p>
            <code>arguments</code> の1〜3番目は、メーラーのクラス名、アクション名、ジョブの実行時に呼ぶメソッド名です。4番目のハッシュの <code>params</code> が <code>with</code>{' '}
            で渡した値で、記事は <code>gid://demo/Article/1</code> という GlobalID になっています。<code>_aj_</code> で始まるキーは、ActiveJob が値を元の型に戻すために付けたものです（
            <ChapterLink n={18} section="serialize" />
            ）。ジョブを実行するプロセスは、この引数から <code>ArticleMailer.with(article: 記事).published.deliver_now</code> に相当する呼び出しをします。
          </p>
          <p>
            保存されるのはメーラーの名前、アクションの名前、params と引数だけです。記事は GlobalID で渡るので、ジョブが実行されたときに記事を読み直して、その時点のデータでメールを描画します（図
            29-3）。投入の後で記事を変更すれば、変更後の内容が送られます。
          </p>
          <p>
            記事を読み直すことには注意点もあります。トランザクション（複数の SQL の変更をまとめて COMMIT で確定する仕組み。<ChapterLink n={38} section="transaction" />
            ）の中で記事を作り、COMMIT の前に <code>deliver_later</code> を呼んだとします。COMMIT するまでは、ほかのデータベースの接続からその記事は見えません。ジョブを実行するプロセスは別の接続を使うので、COMMIT の前にジョブが実行されると、記事を見つけられずに失敗します（
            <ChapterLink n={18} section="transaction" />
            ）。
          </p>
          <p>
            ジョブに渡るのは引数だけです。<code>deliver_later</code> の前に <code>message</code> や <code>subject</code> を呼んでアクションを実行済みにすると、<code>enqueue_delivery</code>{' '}
            は例外を発生させます。実行済みのメールにその場で加えた変更（件名の書き換えなど）は、ジョブには渡らずに失われるので、黙って投入せずに例外で知らせます。
          </p>
          <p>
            次の図は MessageDelivery を作った直後の状態と、アクションを実行した後の状態を左右に並べたものです。上の段の矢印に書いたメソッドを呼ぶと、左の状態から右の状態に移ります。下の段はそれぞれの状態で <code>deliver_later</code>{' '}
            を呼んだときの結果です。
          </p>
          <Figure
            title="MessageDelivery の2つの状態と deliver_later"
            caption="上に引用した message_delivery.rb と、デモで processed? を表示した結果をもとにした模式図。実線の矢印はメソッドの呼び出し。右の状態で subject などをもう一度呼んでも、アクションは実行されない。"
          >
            <DeliveryStateFigure />
          </Figure>
          <p>
            <code>deliver_later</code> を呼んだのにメールが送られないときは、次の順に確かめます。メールを作って送る処理はジョブを実行するプロセスの中で動くので、失敗の記録も Web
            の要求のログではなく、そのプロセスのログに出ます。
          </p>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>確かめること</th>
                  <th>当てはまるときに起きること</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>ジョブがキューに入ったか</td>
                  <td>
                    <code>deliver_later</code> の行まで処理が進んでいなければ、ジョブは入らない。開発環境のログには、投入のときに Enqueued ActionMailer::MailDeliveryJob の行が出る
                  </td>
                </tr>
                <tr>
                  <td>ジョブを実行するプロセス（Sidekiq など）が動いていて、そのキューからジョブを取り出しているか</td>
                  <td>動いていない、または別のキューだけを見ていると、ジョブはキューに残ったままになる</td>
                </tr>
                <tr>
                  <td>ジョブが例外で失敗していないか</td>
                  <td>
                    記事が削除されていたり、COMMIT 前に実行されたりすると、GlobalID から記事を読み直せずに ActiveJob::DeserializationError になる（
                    <ChapterLink n={18} section="serialize" />
                    ）。テンプレートの例外や SMTP の接続の失敗も、ここで起きる
                  </td>
                </tr>
                <tr>
                  <td>ジョブを実行するプロセスの配送方法の設定</td>
                  <td>
                    <code>delivery_method</code> と <code>smtp_settings</code> は、ジョブを実行するプロセスが読み込んだ環境の値が使われる
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <p>
            上のジョブのキューの名前（<code>queue_name</code>）は default でした。メールのジョブを入れるキューは ActionMailer の <code>deliver_later_queue_name</code> で決まります。この設定の既定値は :mailers ですが、<code>load_defaults 6.1</code> 以降では nil
            になり、ActiveJob の既定のキュー（default）が使われます
            <Ref n={2} />。<code>load_defaults</code> は config/application.rb に書く設定で、指定したバージョンの Rails の既定値をまとめて適用します（
            <ChapterLink n={7} section="app-class" />
            ）。
          </p>
          <p>
            この違いで困るのは、Sidekiq を <code>-q mailers</code> のように起動している既存のアプリケーションです。<code>-q</code> は、Sidekiq がジョブを取り出すキューの名前の指定です。load_defaults
            を上げるとメールのジョブが default のキューに入るので、default を見ているプロセスが無いと、メールのジョブだけが実行されずに残ります。
          </p>
          <Figure n="29-3" title="deliver_later の処理経路" caption="Rails 8.1.4.1 の message_delivery.rb・mail_delivery_job.rb と、デモで投入されたジョブをもとにした模式図。">
            <DeliverFigure />
          </Figure>
        </>
      ),
    },
    {
      id: 'mail-review',
      title: "本番メールの接続設定を分ける",
      body: (
        <>
          <p>
            メーラーで本文と URL を確認したら、本番のサーバーから送信できるようにします。本番では送信サービスや会社のメールサーバーを使い、開発環境では利用者に届かない送り先を使うので、接続の設定は環境ごとの設定ファイルに分けて書きます。
          </p>
          <p>
            SMTP で送る場合は、<code>config.action_mailer.smtp_settings</code> に Hash で書きます。この章のデモでは接続先のホスト名（address）とポート番号（port）だけを書きましたが、本番の送信サービスでは、ログインに使うユーザー名とパスワード（user_name・password）や、通信を TLS で暗号化するかどうかも指定します。パスワードのような秘密の値は設定ファイルに直接書かず、暗号化した秘密情報の置き場所（credentials など）から読み込みます。開発環境やテスト環境から実在の利用者にメールが届かないように、環境ごとの <code>delivery_method</code> と送り先も確かめます。<Ref n={19} />
          </p>
          <p>
            送信サービスが送信を受け付けた（250 を返した）後も、受信側のメールサーバーで迷惑メールに分類されることがあります。受信側は差出人のドメインから本当に送られたメールかを、次の2つの仕組みで確かめます。どちらも送信サービスの指示に従って、差出人のドメインの DNS に設定を書きます。
          </p>
          <ul>
            <li>SPF：そのドメインのメールを送ってよいサーバーを DNS に書いておき、受信側は、送ってきたサーバーがその中にあるかを確かめます。</li>
            <li>DKIM：送信側がメールに署名（途中で書き換えられていないことを確かめるための文字列）を付け、受信側は、DNS に公開された鍵で署名を確かめます。</li>
          </ul>
          <p>
            確かめた結果は受信したメールのヘッダー（Authentication-Results など）に記録されるので、実際に届いたメールで確認します。「メールが届かない」ときは、プレビューの表示、ジョブが SMTP サーバーに渡し終えたか、受信箱に届いたか、の3つを分けて調べます。
          </p>
        </>
      ),
    },
    {
      id: 'upload',
      title: 'ファイルのアップロードと保存先',
      body: (
        <>
          <p>
            記事に表紙の画像を付けるような機能では、利用者が自分のコンピューターにあるファイルを、ブラウザーからサーバーへ送ります。これをファイルのアップロードと呼びます。Rails のフォームでは <code>file_field</code> でファイルを選ぶ欄を作ります。次のフォームを描画しました。
          </p>
          <Code
            lang="erb"
            title="描画したフォーム"
            code={`
<%= form_with model: Article.new, url: "/articles" do |f| %>
  <%= f.text_field :title %>
  <%= f.file_field :cover %>
  <%= f.submit "保存" %>
<% end %>
`}
          />
          <Code
            lang="html"
            title="出力された HTML（改行を加えた）"
            code={`
<form enctype="multipart/form-data" action="/articles" accept-charset="UTF-8" method="post">
<input type="text" name="article[title]" id="article_title" />
<input type="file" name="article[cover]" id="article_cover" />
<input type="submit" name="commit" value="保存" data-disable-with="保存" />
</form>
`}
          />
          <p>
            <code>{'<input type="file">'}</code> がファイルを選ぶ欄です。<code>form_with</code> は、中に <code>file_field</code> があると、form タグに{' '}
            <code>enctype="multipart/form-data"</code> を付けます。enctype は、フォームの値を要求の本文にどんな形式で入れるかの指定です。指定の無いフォームは値を <code>title=…&amp;cover=…</code> のような1つの文字列にして送り、ファイルの欄からはファイル名しか送りません。ファイルの中身を送るには、フォームの送り方を multipart/form-data にする必要があります
            <Ref n={15} />。
          </p>
          <p>
            この形式でどんな要求が送られるかを確かめるため、届いた要求をそのまま表示する検証用のサーバーに、curl で同じ形式の要求を送りました。curl の <code>-F</code> はフォームの欄の名前と値を multipart/form-data
            で送る指定で、<code>@photo.png</code> はファイルの中身を送ることを表します。
          </p>
          <Code
            lang="text"
            title="curl -F 'article[title]=写真の記事' -F 'article[cover]=@photo.png' で送った要求（ファイルの中身は長さだけを表示）"
            code={`
POST /articles HTTP/1.1
Host: 127.0.0.1:8019
User-Agent: curl/8.23.0
Accept: */*
Content-Length: 651
Content-Type: multipart/form-data; boundary=------------------------fh9i1HGRnGthBaMrn7B3Zt

--------------------------fh9i1HGRnGthBaMrn7B3Zt
Content-Disposition: form-data; name="article[title]"

写真の記事
--------------------------fh9i1HGRnGthBaMrn7B3Zt
Content-Disposition: form-data; name="article[cover]"; filename="photo.png"
Content-Type: image/png

（ファイルの中身のバイト列 319 バイト）
--------------------------fh9i1HGRnGthBaMrn7B3Zt--
`}
          />
          <p>
            要求の本文は、Content-Type ヘッダーの boundary に書かれた文字列で部分ごとに区切られています。boundary は送る側がファイルの中身に現れない文字列を選んで決めます。1つ目の部分は title の値、2つ目の部分は photo.png で、元のファイル名、ファイルの種類（image/png）、ファイルの中身のバイト列が入っています
            <Ref n={16} />。ファイルの種類は送る側が付けた値なので、利用者が書き換えて送ることもできます。
          </p>
          <p>
            同じ要求をデモのアプリケーションに送ると、開発環境のログに次の行が出ました（送られた値をそのまま返すだけの検証用のアクションに送りました）。
          </p>
          <Code
            lang="text"
            title="開発環境のログ（Rails 8.1.4.1）"
            code={`
Started POST "/probe/echo/upload" for 172.29.0.1 at 2026-11-16 07:06:24 +0000
Processing by ProbeController#echo as */*
  Parameters: {"article" => {"title" => "写真の記事", "cover" => #<ActionDispatch::Http::UploadedFile:0x00007f7f24be0b90 @tempfile=#<Tempfile:/tmp/RackMultipart20261116-1-mzuh6u.png>, @content_type="image/png", @original_filename="photo.png", @headers="Content-Disposition: form-data; name=\\"article[cover]\\"; filename=\\"photo.png\\"\\r\\nContent-Type: image/png\\r\\n">}, "title" => "upload"}
`}
          />
          <p>
            <code>params[:article][:cover]</code> は ActionDispatch::Http::UploadedFile のオブジェクトになりました。<code>original_filename</code> は元のファイル名、
            <code>content_type</code> はファイルの種類で、ファイルの中身は一時ファイル（/tmp/RackMultipart…png）に書き出されています。一時ファイルは、応答を返し終えた後に Rack::TempfileReaper
            というミドルウェア（コントローラーが呼ばれる前後に、すべての要求に対して実行される処理）が削除します
            <Ref n={17} />。ファイルを残すには、要求を処理している間に、別の場所へ保存します。
          </p>
          <p>
            保存先にはサーバーのディスクとクラウドのストレージがあります（図 29-4）。ディスクに保存すると手軽ですが、ファイルはそのサーバーの中にしかないので、サーバーが複数台あると、ほかのサーバーからは読めません。クラウドのストレージは Amazon
            S3 のように、ファイルを保存して後から取り出せるサービスで、どのサーバーからも同じファイルを読み書きできます。どちらに保存しても、どのファイルがどの記事のものかを、データベースに記録しておく必要があります。
          </p>
          <p>
            Rails の ActiveStorage は、保存先へのファイルの保存と、データベースへの記録をまとめて行う機能です。保存先は config/storage.yml に書きます。保存先1つ分の設定に名前を付けたものを、ActiveStorage ではサービスと呼びます
            <Ref n={4} />。
          </p>
          <Code
            lang="yaml"
            title="config/storage.yml（デモ。一部を省略）"
            code={`
local:
  service: Disk
  root: <%= Rails.root.join("storage") %>

# amazon:
#   service: S3
#   access_key_id: <%= Rails.application.credentials.dig(:aws, :access_key_id) %>
#   secret_access_key: <%= Rails.application.credentials.dig(:aws, :secret_access_key) %>
#   region: us-east-1
#   bucket: your_own_bucket-<%= Rails.env %>
`}
          />
          <p>
            <code>local</code> は Disk（サーバーのディスク）のサービスで、storage ディレクトリに保存します。<code>amazon</code> は S3 のサービスで、rails new
            が作るファイルではコメントになっています。どのサービスを使うかは環境ごとの設定ファイルで選び、デモの開発環境は <code>config.active_storage.service = :local</code> です。次の節では、ActiveStorage
            がファイルを添付したときに、データベースのどのテーブルに何を記録するかを確かめます。
          </p>
          <Figure n="29-4" title="ファイルのアップロードと保存先" caption="Rails 8.1.4.1 のデモでの実測（フォームの HTML、要求の本文、ログ）と、Rack 3.2.8 の tempfile_reaper.rb をもとにした模式図。">
            <UploadFigure />
          </Figure>
        </>
      ),
    },
    {
      id: 'tables',
      title: 'ActiveStorage のテーブル',
      body: (
        <>
          <p>
            ActiveStorage はファイルの情報をデータベースの3つのテーブルに、ファイルの本体をストレージのサービス（ローカルのディスク、S3 など）に保存します。上で説明した blobs と attachments のほかの1つ、active_storage_variant_records は、縮小した画像の記録に使います。<code>bin/rails active_storage:install</code>{' '}
            はこれらのテーブルを作るマイグレーションのファイルを、アプリケーションの db/migrate にコピーします。デモでは Article に表紙の画像を付けられるようにしました。
          </p>
          <Code
            lang="ruby"
            title="app/models/article.rb（デモ、抜粋）"
            code={`
class Article < ApplicationRecord
  has_one_attached :cover do |attachable|
    attachable.variant :thumb, resize_to_limit: [100, 100]
  end
end
`}
          />
          <p>
            <code>has_one_attached :cover</code> は記事1件に cover という名前のファイルを1つ付けられるようにする宣言です。ブロックの中の <code>variant</code> の行は縮小した画像の定義で、「バリアントの生成」の節で使います。
          </p>
          <p>
            この宣言は <code>cover_attachment</code>（has_one、ActiveStorage::Attachment）と <code>cover_blob</code>（has_one through）の関連を定義します
            <Ref n={3} />。<code>cover_blob</code> は <code>cover_attachment</code> の行を経由して blob の行をたどる関連です。どの記事にどのファイルが付いているかは attachments の行に書くので、記事のテーブルに列は追加されません。次の出力は記事1に cover.png を添付したときの SQL と、投入されたジョブ、作られた blob の値です。
          </p>
          <Code
            lang="text"
            code={`
BEGIN
SELECT active_storage_blobs.* … INNER JOIN active_storage_attachments …   （既存の添付を確認）
SELECT active_storage_attachments.* … WHERE record_id = 1 AND record_type = 'Article' …
INSERT INTO active_storage_blobs (key, filename, content_type, metadata, service_name, byte_size, checksum, created_at) VALUES ('ov8aaow7e2mjrsfdyd1vgfw…
INSERT INTO active_storage_attachments (name, record_type, record_id, blob_id, created_at) VALUES ('cover', 'Article', 1, 1, …)
UPDATE articles SET updated_at = …, lock_version = 10 WHERE id = 1 AND lock_version = 9
COMMIT
enqueued: ["ActiveStorage::AnalyzeJob(gid://demo/ActiveStorage::Blob/1)"]
blob: {"key" => "ov8aaow7e2mjrsfdyd1vgfwb9bzr", "filename" => "cover.png", "content_type" => "image/png", "byte_size" => 17983,
       "checksum" => "It6Gda/qwhqLa3B3Vbi/Ow==", "service_name" => "local", "metadata" => {"identified" => true}}
path: storage/ov/8a/ov8aaow7e2mjrsfdyd1vgfwb9bzr
`}
          />
          <p>
            2つ目の INSERT の値は、列の順に「<code>cover</code> という添付」「<code>Article</code> の 1 番」「blob の 1 番」を表します。
            <code>record_id</code> と <code>blob_id</code> が今回はどちらも 1 ですが、前者は記事を、後者はファイルの情報を指します。
          </p>
          <p>
            blob の行には元の名前 <code>cover.png</code> と大きさ 17,983 バイトがあります。画像本体の置き場所を決めるのは <code>key</code> です。
            このディスクサービスでは、先頭4文字の <code>ov8a</code> を2文字ずつ使い、出力の最後にある <code>storage/ov/8a/…</code> に保存します。記事の行では更新日時と <code>lock_version</code> が更新されています。
          </p>
          <p>
            COMMIT の後、Attachment の <code>after_create_commit</code> が ActiveStorage::AnalyzeJob を投入しました。このジョブが画像の幅と高さなどを調べて metadata に書き込みます。解析と、後で述べる事前のバリアントの生成は ActiveJob
            で行われるので、Sidekiq などのワーカーが動いていないと metadata は埋まりません。
          </p>
          <Figure n="29-5" title="ActiveStorage のテーブル" caption="activestorage 8.1.4.1 のマイグレーションと、デモで添付・バリアントの生成をしたときに作られた行をもとにした図。">
            <TablesFigure />
          </Figure>
          <p>
            記事の一覧で記事ごとに添付の有無を調べると、関連の N+1（記事の件数に比例して SQL の回数が増えること）になります（<ChapterLink n={13} section="n-plus-one" />
            ）。3件と30件の記事で確かめると、そのままでは記事ごとに attachments を読み、<code>with_attached_cover</code> を付けると、添付をまとめて先に読むので件数を変えても同じ回数でした。3件では with_attached_cover のほうが回数は多いですが、件数が増えても 7 回のままです。
          </p>
          <Code
            lang="text"
            code={`
Article.where(id: ids).each { |x| x.cover.attached? }
Article.where(id: ids).with_attached_cover.each { |x| x.cover.attached? }

3件: そのまま 4 queries / with_attached_cover 7 queries
30件: そのまま 31 queries / with_attached_cover 7 queries
`}
          />
        </>
      ),
    },
    {
      id: 'serving',
      title: 'ファイルの配信方式',
      body: (
        <>
          <p>
            ビューで <code>url_for(article.cover)</code> や <code>rails_blob_path</code> を使うと、ストレージの URL ではなく、Rails の URL が出力されます。ページに書く URL と、ファイルが実際にある場所の URL を分けておくと、保存先を変えてもページの URL は変わりません
            <Ref n={4} />。記事1の表紙の画像で、ビューに出力される URL から画像が返るまでの要求をたどりました。
          </p>
          <Code
            lang="text"
            code={`
rails_blob_path: /rails/active_storage/blobs/redirect/eyJfcmFpbHMiOnsiZGF0YSI6MSwicHVyIjoiYmxvYl9pZCJ9fQ==--7410df37…/cover.png
GET => 302 location=http://localhost/rails/active_storage/disk/eyJfcmFpbHMiOnsiZGF0YSI6eyJrZXkiOiJvdjhh…（"exp":"2026-11-11T10:19:49.276Z"）…/cover.png
GET location => 200 {"content-type" => "image/png", "content-disposition" => "inline; filename=\\"cover.png\\"; …"} 17983B
`}
          />
          <p>
            1行目がビューに出力される URL です。2行目はその URL を GET したときの応答で、302 と移動先の URL（location）が返りました。3行目は移動先を GET した結果で、画像（17,983 バイト）が返りました。デモの保存先はローカルのディスクなので、移動先も Rails の{' '}
            <code>/rails/active_storage/disk/…</code> で、ディスクのファイルは Rails が返します。保存先が S3 なら、移動先は S3 の URL になります。
          </p>
          <p>
            1行目の URL の中の <code>eyJ…--7410…</code> は、blob の id に署名を付けたもの（<Term en="signed_id">署名付き ID</Term>）です。この URL は期限が無く、HTML に埋め込んでキャッシュできます。RedirectController
            はこれを、期限付きのストレージの URL に 302 でリダイレクトします
            <Ref n={4} />。期限は <code>service_urls_expire_in</code> の既定値の5分で、デモの URL の exp も要求の5分後でした。次のコードの <code>expires_in</code> は、この 302 の応答を、ブラウザーなどが同じ5分の間は保存して使い回してよいことを伝えるヘッダー（Cache-Control）を付けます。
          </p>
          <Code
            lang="ruby"
            title="activestorage/app/controllers/active_storage/blobs/redirect_controller.rb（25〜32行目）"
            href={`${GH}/activestorage/app/controllers/active_storage/blobs/redirect_controller.rb#L25-L32`}
            code={`
class ActiveStorage::Blobs::RedirectController < ActiveStorage::BaseController
  include ActiveStorage::SetBlob

  def show
    expires_in ActiveStorage.service_urls_expire_in
    redirect_to @blob.url(disposition: params[:disposition]), allow_other_host: true
  end
end
`}
          />
          <p>
            S3 を使う場合、移動先への2回目の要求はブラウザーから S3 に直接送られ、Puma を通りません。一方、<code>rails_storage_proxy_path</code> を使うプロキシ方式では、Rails がストレージからファイルを読んでブラウザーに返します（図 29-6）。
            プロキシ方式は Rails の前に CDN を置く用途に使います。CDN は配信するファイルの複製を利用者に近い多数のサーバーに置いて返すサービスで、同じファイルへの要求を Rails まで届けずに返せます。ただし、CDN にまだ複製が無い間は、ファイルの転送が終わるまで Puma のスレッドを使います。
          </p>
          <Figure n="29-6" title="リダイレクト方式とプロキシ方式" caption="Active Storage Overview と activestorage 8.1.4.1 の blobs/redirect_controller.rb・proxy_controller.rb をもとにした模式図。">
            <ModeFigure />
          </Figure>
          <Callout kind="warn" title="URL を知っていれば誰でも取得できる">
            <p>
              ActiveStorage のコントローラーは、既定ではログインなどの確認をしません。8.1.4.1 の redirect_controller.rb のコメントにも、URL を知っていれば、アプリケーションの他の部分が認証を求めていてもファイルにアクセスできると書かれています
              <Ref n={6} />。利用者ごとに見せるファイルを制限する場合は、自分で確認をするコントローラーを書き、その中からファイルを返します。
            </p>
          </Callout>
        </>
      ),
    },
    {
      id: 'direct-upload',
      title: '直接アップロード',
      body: (
        <>
          <p>
            <code>form.file_field :cover, direct_upload: true</code> と Active Storage の JavaScript を使うと、ブラウザーはまずファイル名やサイズを Rails に送り、アップロード先を問い合わせます。
            図 29-7 は保存先が S3 の場合です。画像本体はブラウザーから S3 に届くので、Rails が画像を転送する間、Puma のスレッドを使うこともありません。<Ref n={4} />
            下のログは、保存先にローカルディスクを使ったデモで、最初の問い合わせに返った応答です。
          </p>
          <Code
            lang="text"
            code={`
POST /rails/active_storage/direct_uploads  {"blob":{"filename":"photo.png","byte_size":17983,"checksum":"It6Gda/qwhqLa3B3Vbi/Ow==","content_type":"image/png"}}
=> 200 keys=["id", "key", "filename", "content_type", "metadata", "service_name", "byte_size", "checksum", "created_at", "signed_id", "direct_upload"]
   direct_upload: {"url" => "http://localhost/rails/active_storage/disk/eyJfcmFpbHMiOnsiZGF0YSI6eyJrZXkiOiJneGRu…", "headers" => {…}}
`}
          />
          <p>
            応答のうち、次の PUT に使うのが <code>direct_upload.url</code> です。デモでは <code>/rails/active_storage/disk/…</code> を指し、Rails が受け取ってディスクに保存します。
            S3 を使うと、ここに S3 の URL が入ります。ブラウザーは、あるサイトのページの JavaScript が別のドメインのサーバーへ要求を送ることを制限しています。送り先のサーバーが許可していれば、その要求を送れます。この許可の仕組みを{' '}
            <Term en="Cross-Origin Resource Sharing">CORS</Term> と呼びます。アプリのページから S3 に PUT できるよう、S3 側で、許可する送信元（アプリのドメイン）とメソッド（PUT）を設定します。<Ref n={4} /><Ref n={22} />
          </p>
          <p>
            もう1つの <code>signed_id</code> は、最後に記事フォームで Rails に送る値です。これでどの blob を記事の表紙にするかが決まります。
            PUT が成功しても、その後に利用者がフォームを閉じたら、保存されたファイルと blob の行は記事に結び付かずに残ります。
          </p>
          <Figure n="29-7" title="直接アップロードの流れ" caption="S3 に画像を置く場合。②で受け取る URL は③のファイル転送に、signed_id は④の記事の保存に使う。">
            <DirectFigure />
          </Figure>
        </>
      ),
    },
    {
      id: 'variants',
      title: 'バリアントの生成',
      body: (
        <>
          <p>
            <code>article.cover.variant(:thumb)</code> は、縮小などの変換をした画像（バリアント）を表します。ビューで URL を出力した時点では変換されず、ブラウザーがその URL
            を初めて要求したときに、Representations::RedirectController が変換してからリダイレクトします
            <Ref n={4} />。デモで同じバリアントの URL を2回要求しました（変換には ImageMagick を使用。下の補足を参照）。
          </p>
          <Code
            lang="text"
            code={`
1回目 GET => 302 (58ms)
  SQL SELECT active_storage_variant_records.* … WHERE blob_id = 1 AND variation_digest = …
  SQL INSERT INTO active_storage_variant_records (blob_id, variation_digest) VALUES (1, 'uyx6Kcit1Aa78Mrn7bVgZ7OZn0Y=')
  SQL INSERT INTO active_storage_blobs (key, filename, content_type, …) VALUES ('t240hzi51g85e5s0n29mirq…
  SQL INSERT INTO active_storage_attachments (name, record_type, record_id, blob_id, …) VALUES ('image', 'ActiveStorage::VariantRecord', 1, 2, …)
2回目 GET => 302 (8ms)
variant_records: 1 blobs: 2
`}
          />
          <p>
            1回目は、元の画像をストレージから読み、変換し、結果を新しい blob としてストレージに書き込み、variant_records に記録しました。2回目は記録を見つけてすぐにリダイレクトしています。デモは 800×600
            の小さな画像なので 58ms でしたが、大きな写真をクラウドのストレージから読んで変換すると、その間 Puma のスレッドがふさがります。一覧のページに新しい画像が多数並ぶと、変換の要求が同時に来ます。
          </p>
          <p>次の方法で、要求の処理の中での変換を避けられます。</p>
          <ul>
            <li>
              <code>attachable.variant :thumb, resize_to_limit: [100, 100], preprocessed: true</code> とすると、添付の COMMIT の後に ActiveJob（ActiveStorage::TransformJob）で変換する
            </li>
            <li>変換に libvips を使う。ガイドによると、ImageMagick より最大で10倍速く、メモリーの使用量は10分の1程度です</li>
          </ul>
          <p>
            次の図は既定の設定と <code>preprocessed: true</code> で、変換が行われる時点を比べたものです。上の段が既定、下の段が <code>preprocessed: true</code>{' '}
            で、左から右へ時間が進みます。紫の箱が、要求を処理している Puma のスレッドで変換する所です。
          </p>
          <Figure
            title="バリアントを変換する時点"
            caption="上の段はこの節のデモの実測、下の段は activestorage 8.1.4.1 の attachment.rb（after_create_commit）をもとにした模式図。下の段は、TransformJob が1回目の GET より先に終わった場合。58ms と 8ms は 800×600 の画像での値。attachments の行の作成は省略した。"
          >
            <VariantTimingFigure />
          </Figure>
          <p>
            また、ガイドは、利用者が入力した値を変換のパラメーターに渡すことは安全でないとしています。変換の内容は、上の <code>:thumb</code> のように名前を付けてモデルに定義しておきます。
          </p>
          <Callout kind="note" title="デモの変換処理">
            <p>
              Rails 7.0 以降の既定の変換処理は libvips（<code>:vips</code>）ですが、デモの Docker イメージ（ruby:4.0）には libvips が無く ImageMagick があったので、
              <code>config.active_storage.variant_processor = :mini_magick</code> にしました。本番環境のイメージにどちらのライブラリが入っているかで、この設定を決めます。
            </p>
          </Callout>
          <Callout kind="v72">
            <p>
              テーブル構造、配信方式、直接アップロード、バリアントの仕組みは Rails 7.2.4 でも同じです。8.1 の系列では、MiniMagick が起動する ImageMagick に、扱える形式を制限するセキュリティの設定を Rails
              が適用するようになりました
              <Ref n={7} />。ImageMagick で独自の形式を扱っている場合は、8.1 に上げた後に変換が失敗しないか確かめます。メールについては、ActionMailer の主な処理（MessageDelivery・MailDeliveryJob）は 7.2.4 と同じです。
            </p>
          </Callout>
        </>
      ),
    },
    {
      id: 'attachment-lifecycle',
      title: "添付の追加・削除とオブジェクトストレージ",
      body: (
        <>
          <p>
            <code>has_one_attached :cover</code> は1つ、<code>has_many_attached :photos</code> は複数のファイルを記事に関連付けます。<code>article.cover.attach(upload)</code>（upload はフォームから届いた UploadedFile）で添付し、<code>article.cover.attached?</code> で有無を調べ、<code>image_tag article.cover</code> などで表示できます。リンクを出力するコードとは別に、そのリンクを誰が開けるかも確かめます（URL を知っていれば誰でも取得できることは「ファイルの配信方式」の節）。<Ref n={20} />
          </p>
          <p>添付を外すメソッドは何を消すかで使い分けます。<Ref n={20} /></p>
          <ul>
            <li><code>purge</code>：添付（attachments の行）と、不要になった blob の行、保存先のファイルを削除します。</li>
            <li><code>purge_later</code>：<code>purge</code> と同じ削除をジョブで後から行います。要求の処理は削除の完了を待ちません。</li>
            <li><code>detach</code>：添付の行だけを削除し、blob の行と保存先のファイルは残します。</li>
          </ul>
          <p>
            1つの blob を複数の添付が指していることもあるので、削除する対象を確かめます。また、直接アップロードの後にフォームが送られなかった blob は、どの記事にも結び付かずに残ります。こうした blob を定期的に探して削除する処理も用意します。
          </p>
          <h3>S3 などを使う場合</h3>
          <p>
            <code>config/storage.yml</code> に S3 のサービスを書き、本番環境の設定ファイルで <code>config.active_storage.service</code> にそのサービスの名前を指定します。S3 に接続するには <code>aws-sdk-s3</code> の gem が必要です。
            storage.yml の例にある bucket は S3 でファイルを入れる入れ物（バケット）の名前、region はそのバケットを置く地域（リージョン）です。S3 の側では、アプリケーションがそのバケットのファイルを読み書き・削除できる権限を設定します。接続に使うアクセスキーは例のように credentials から読むか、AWS のサーバーに割り当てた権限を使います。直接アップロードを使う場合は、アプリのページから PUT できるように S3 の CORS も設定します（
            <ChapterLink n={19} section="direct-upload">直接アップロードの経路</ChapterLink>）。<Ref n={20} />
          </p>
          <p>
            添付するファイルの形式や大きさは、サーバー側でも検証します。Active Storage 用の検証の gem を使うか、自分でバリデーションを書きます。「ファイルのアップロードと保存先」の節で見たとおり、要求の中のファイルの種類（Content-Type）は送る側が書き換えられるので、それだけで公開してよいかを決めません。
            特定の利用者にだけ見せるファイルでは、その利用者が見てよいかを確かめてからファイルを返すコントローラーを自分で書きます。そのうえで、既定の ActiveStorage のルートを無効にするなど、URL を知っているだけで開ける経路が残らないようにします。<Ref n={20} /><Ref n={21} />
          </p>
        </>
      ),
    },
    {
      id: 'cable-and-text',
      title: 'Action Cable の通知と Action Text の本文',
      body: (
        <>
          <h3>Action Cable でコメントの追加を通知する</h3>
          <p>
            記事を開いている間に、ほかの利用者がその記事にコメントを書いたとします。HTTP では、サーバーはブラウザーから届いた要求に応答を返すだけなので、ブラウザーが次の要求を送るまで、新しいコメントを知らせる方法がありません。利用者がページを再読み込みするまで、コメントは表示されません。
          </p>
          <p>
            <Term>WebSocket</Term> は、ブラウザーとサーバーの間の接続を開いたままにして、どちらからでもメッセージを送れるようにする通信の方式です（<ChapterLink n={24} section="websocket" />）。Action Cable は Rails で WebSocket を扱う機能です。ブラウザーが Action Cable に接続してチャンネルを購読しておくと、サーバー側の処理から、そのブラウザーへ通知を送れます。<Ref n={23} />
          </p>
          <p>Action Cable の部品は次の4つです。<Ref n={23} /></p>
          <ul>
            <li>接続（connection）：ブラウザーのページ1つが張る1本の WebSocket です。<code>/cable</code> への HTTP の要求を Upgrade で WebSocket に切り替えて作ります。サーバー側では ApplicationCable::Connection の <code>connect</code> が利用者を確かめ、<code>identified_by</code> で接続に利用者を結び付けます。</li>
            <li>チャンネル（channel）：通知の種類ごとのクラスです。ここではコメントの通知を CommentsChannel にまとめます。</li>
            <li>サブスクリプション（subscription）：1本の接続の上で、ブラウザーがチャンネルを購読したものです。1本の接続で複数の購読を持てます。チャンネルの <code>subscribed</code> が購読を受け入れるかを決め、<code>stream_for</code> で受け取る配信先（broadcasting）を登録します。</li>
            <li>broadcast：サーバー側のコードが配信先の名前を指定して送るメッセージです。その配信先を登録した購読すべてに届きます。</li>
          </ul>
          <p>
            この節のデモでは、記事を閲覧できる利用者にだけ購読を許可し、コメントの保存を確定した後に記事のチャンネルへ通知を送ります。接続するときに利用者が誰かを確かめ（認証）、購読するときに、その利用者がその記事を見てよいかを記事ごとに確かめます（認可）。次の図はデモでの4つの部品の関係です。
          </p>
          <Figure title="Action Cable の接続・購読・配信" caption="模式図。この節のデモ（cable_app.rb）の構成をもとにした。通知は記事1の配信先を登録した購読1にだけ届き、ブラウザーへは同じ WebSocket の接続を通って送られる。Redis の役割は後の段落で説明する。">
            <CableFigure />
          </Figure>
          <p>Turbo などの JavaScript のライブラリを使わずに、1ファイルの Rails 8.1.4.1 のアプリで確かめました。接続の確認と、公開済みの記事だけを購読できるチャンネルの部分です。</p>
          <Code
            lang="ruby"
            title="cable_app.rb（抜粋）"
            code={`
config.action_cable.cable = { "adapter" => "redis", "url" => "redis://ag-19-r:6379/1" }
config.action_cable.allowed_request_origins = ["http://app.example"]

module ApplicationCable
  class Connection < ActionCable::Connection::Base
    identified_by :current_user

    def connect
      self.current_user = User.find_signed(request.params[:token], purpose: :cable) || reject_unauthorized_connection
    end
  end
end

class CommentsChannel < ActionCable::Channel::Base
  def subscribed
    article = Article.find_by(id: params[:article_id])
    return reject unless article&.readable_by?(current_user)   # 公開済みか、自分の記事
    stream_for article
  end
end

# broadcast.rb（サーバーとは別のプロセスで実行する）
CommentsChannel.broadcast_to(Article.find(1), { comment_id: 5, body: "新しいコメント" })
`}
          />
          <p>
            このデモでは、利用者の署名付き ID（<code>signed_id</code>）を URL の token に入れて接続します。ブラウザーから使う実際のアプリでは、ログインの Cookie で利用者を確かめるのが一般的です。Puma で動かしたサーバーに、Ruby で書いた WebSocket のクライアント（websocket-driver を使用）から接続しました。→ はクライアントが送ったメッセージ、← はサーバーから届いたメッセージで、3秒ごとに届く ping は省いています。
          </p>
          <Code
            lang="text"
            code={`
== トークンなしで接続
open（HTTP 101 で WebSocket に切り替わった）
← {"type":"disconnect","reason":"unauthorized","reconnect":false}
close code=1000
== トークン付きで接続
open（HTTP 101 で WebSocket に切り替わった）
← {"type":"welcome"}
→ {"command":"subscribe","identifier":"{\\"channel\\":\\"CommentsChannel\\",\\"article_id\\":1}"}
← {"identifier":"{\\"channel\\":\\"CommentsChannel\\",\\"article_id\\":1}","type":"confirm_subscription"}
→ {"command":"subscribe","identifier":"{\\"channel\\":\\"CommentsChannel\\",\\"article_id\\":2}"}
← {"identifier":"{\\"channel\\":\\"CommentsChannel\\",\\"article_id\\":2}","type":"reject_subscription"}
== 別のプロセスで broadcast_to を実行
broadcasting_for: comments:Z2lkOi8vY2FibGUtZGVtby9BcnRpY2xlLzE
← {"identifier":"{\\"channel\\":\\"CommentsChannel\\",\\"article_id\\":1}","message":{"comment_id":5,"body":"新しいコメント"}}
`}
          />
          <Code
            lang="text"
            title="サーバーのログ（抜粋。token の値は省略）"
            code={`
Started GET "/cable" [WebSocket] for 172.29.0.4 at 2026-11-27 17:16:47 +0000
Successfully upgraded to WebSocket (REQUEST_METHOD: GET, HTTP_CONNECTION: Upgrade, HTTP_UPGRADE: websocket)
An unauthorized connection attempt was rejected
Started GET "/cable?token=…" [WebSocket] for 172.29.0.4 at 2026-11-27 17:16:47 +0000
Successfully upgraded to WebSocket (REQUEST_METHOD: GET, HTTP_CONNECTION: Upgrade, HTTP_UPGRADE: websocket)
Registered connection (Z2lkOi8vY2FibGUtZGVtby9Vc2VyLzE)
CommentsChannel is transmitting the subscription confirmation
CommentsChannel is streaming from comments:Z2lkOi8vY2FibGUtZGVtby9BcnRpY2xlLzE
CommentsChannel is transmitting the subscription rejection
CommentsChannel transmitting {"comment_id" => 5, "body" => "新しいコメント"} (via streamed from comments:Z2lkOi8vY2FibGUtZGVtby9BcnRpY2xlLzE)
`}
          />
          <ol>
            <li>token の無い接続も WebSocket への切り替えまでは進みました。その後 connect の <code>reject_unauthorized_connection</code> により、サーバーが <code>disconnect</code>（reason は unauthorized、再接続しない指示）を送って接続を閉じました。</li>
            <li>token のある接続には <code>welcome</code> が届き、購読を待つ状態になりました。購読の要求はチャンネル名と記事の ID を JSON の文字列にした identifier で送ります。</li>
            <li>公開済みの記事1の購読は <code>confirm_subscription</code>、下書きの記事2の購読は subscribed の <code>reject</code> により <code>reject_subscription</code> になりました。同じ接続の上で、購読ごとに許可と拒否が分かれています。</li>
            <li>broadcast_to の配信先の名前はチャンネル名の comments と、記事の GlobalID（<code>gid://cable-demo/Article/1</code> を Base64 にした文字列）をつないだものです。別のプロセスから送ったメッセージが、記事1の購読にだけ届きました。</li>
          </ol>
          <p>
            WebSocket の接続を持っているのは Puma のプロセスなので、別のプロセスで broadcast を実行しても、そのままでは接続に届きません。デモで届いたのは、アダプター（プロセスの間でメッセージを受け渡す部品）が Redis を中継したためです。
            Redis には、ある名前に PUBLISH したメッセージを、その名前を SUBSCRIBE している接続すべてに届ける機能があります。broadcast は配信先の名前で Redis に PUBLISH し、サーバーのプロセスは購読中の配信先を Redis で SUBSCRIBE しています。デモの途中で Redis（8.10.3）の <code>PUBSUB CHANNELS</code> を見ると、<code>comments:Z2lk…</code> と、接続ごとの <code>action_cable/Z2lk…</code>、内部用の <code>_action_cable_internal</code> がありました。
          </p>
          <p>
            開発環境の既定の <code>async</code> アダプターは同じプロセスの中だけで配信します。そのため、Puma を複数のプロセスで動かすときや、ジョブのプロセスから送るときには届きません。サーバーが複数台ある場合も、あるサーバーで発行した通知を別のサーバーの接続へ届けられる、Redis のような共有のアダプターを使います。また、接続が切れている間の通知は届かないので、再接続したときに HTTP で最新のコメントを読み直す設計にできます。
          </p>
          <p>
            rails new が作る config/cable.yml の雛形は、本番環境のアダプターが redis です。Solid の gem を省かずに作ったアプリでは、続けて <code>bin/rails solid_cable:install</code> が実行され、本番環境のアダプターが <code>solid_cable</code> に書き換わります。Solid Cable はメッセージを DB のテーブルに書き、各サーバーがテーブルを定期的に読み出して（既定は 0.1 秒ごと）、購読している接続に送ります。Redis を別に用意しなくてよい代わりに、DB に読み書きが増えます。<Ref n={25} />
          </p>
          <p>
            Nginx を前に置く場合は、<code>/cable</code> への要求に Upgrade と Connection のヘッダーを付けて Puma に渡す設定が要ります。設定が無いと、Action Cable は WebSocket の要求と判断できずに 404 を返します（<ChapterLink n={24} section="websocket" />
            ）。切り替えた後の WebSocket の読み書きは Puma のスレッドを使いません。多数の接続のどれにデータが届いたかをまとめて待つ Action Cable のイベントループ（nio4r を使用）と、channel の処理用のスレッド（既定で4本）が受け持ちます。
          </p>
          <h3>Action Text で書式付きの本文と添付を扱う</h3>
          <p>
            ブログの記事では、見出し、太字、リスト、本文の途中に置いた画像を含む本文を書きたいことがあります。通常の入力欄（textarea）では文字しか入力できません。Action Text はこうした書式付きの本文を入力する欄と、それを保存して表示する仕組みをまとめた機能です。
          </p>
          <p>記事モデルに <code>has_rich_text :body</code> を宣言し、フォームに <code>form.rich_textarea :body</code> を置くと、太字やリストを含む本文を入力できます。Action Text は記事と関連付けた <code>action_text_rich_texts</code> の行に本文を HTML で保存し、添付ファイルの保存には Active Storage を使います。導入時は <code>bin/rails action_text:install</code> で生成される変更を確認します。articles テーブルにすでに body の列があるアプリのように、同名の属性を使っている場合は、既存データの移行方法も決めます。<Ref n={24} /></p>
          <p>
            <code>has_rich_text :body</code> は、<code>rich_text_body</code> という has_one の関連と、<code>body</code>・<code>body=</code> のメソッドを定義します。この関連は <code>as: :record</code> のポリモーフィック関連です。ポリモーフィック関連は ActiveStorage の attachments と同じく、record_type と record_id の2つの列で、いろいろなモデルの行を指せる関連です。<code>dependent: :destroy</code> も付いているので、記事を削除すると本文の行も削除されます。本文は articles テーブルの列ではなく action_text_rich_texts の行に入ります。1ファイルのアプリ（SQLite）で、危ない属性とタグを含む HTML とファイル1つを添付した本文を保存しました。<Ref n={26} />
          </p>
          <Code
            lang="ruby"
            title="text.rb（抜粋）"
            code={`
class Article < ActiveRecord::Base
  has_rich_text :body
end

blob = ActiveStorage::Blob.create_and_upload!(io: StringIO.new("メモの本文\\n"), filename: "memo.txt", content_type: "text/plain")
html = %(<h1>見出し</h1><p onclick="alert(1)">本文と<strong>太字</strong></p><script>alert(1)</script>) +
  %(<action-text-attachment sgid="#{blob.attachable_sgid}"></action-text-attachment>)
article = Article.create!(title: "記事", body: html)
`}
          />
          <Code
            lang="text"
            title="実行結果（抜粋）"
            code={`
ActionText::RichText.first.attributes.slice("id", "name", "record_type", "record_id")
# => {"id" => 1, "name" => "body", "record_type" => "Article", "record_id" => 1}

（body の列に保存された値）
<h1>見出し</h1><p onclick="alert(1)">本文と<strong>太字</strong></p><script>alert(1)</script><action-text-attachment sgid="eyJfcmFpbHMi…"></action-text-attachment>

ActiveStorage::Attachment の行
# => [{"name" => "embeds", "record_type" => "ActionText::RichText", "record_id" => 1, "blob_id" => 1}]

Article.find(1).body.to_s
<div class="trix-content">
  <h1>見出し</h1><p>本文と<strong>太字</strong></p>alert(1)<action-text-attachment sgid="eyJfcmFpbHMi…" content-type="text/plain" filename="memo.txt" filesize="16"><figure class="attachment attachment--file attachment--txt">
  …（ファイル名と大きさの figcaption）
</figure></action-text-attachment>
</div>

Article.find(1).body.to_plain_text
# => "見出し\\n\\n本文と太字\\n\\n[memo.txt]"
`}
          />
          <ul>
            <li>保存先：action_text_rich_texts の行は、name（属性の名前の body）、record_type と record_id（どのモデルのどの行の本文か）、body（HTML）の列を持ちます。1つのモデルに has_rich_text を2つ書いても、name で区別して同じテーブルに入ります。</li>
            <li>添付：HTML の中の添付は blob を指す署名付きの ID（sgid）を持つ <code>action-text-attachment</code> の要素で表します。RichText は <code>has_many_attached :embeds</code> を持ち、保存の前に本文から blob を集めて embeds に入れます。そのため、active_storage_attachments には record_type が ActionText::RichText、name が embeds の行ができました。ファイルの本体と blob の行は Active Storage の仕組みのまま保存されます。</li>
            <li>サニタイズ：onclick の属性や script のタグは、ページを開いた人のブラウザーで JavaScript を実行させるのに使えるので、ページに出す HTML から取り除きます。この処理をサニタイズと呼びます。body の列には onclick と script を含む HTML がそのまま保存されました。危ない属性とタグを取り除くのは表示のときで、<code>to_s</code>（ビューの <code>&lt;%= @article.body %&gt;</code>）は許可したタグと属性だけを残します。結果の HTML では onclick と script の要素が消え、script の中身の <code>alert(1)</code> は文字として残りました。<code>raw</code> や <code>html_safe</code> で body の HTML を直接出力すると、この処理を通りません。</li>
          </ul>
          <p>
            表示の処理は、ActionText::ContentHelper の <code>render_action_text_content</code> が添付の部分を描画してから、<code>sanitize_action_text_content</code> で Rails::HTML4 の SafeListSanitizer に通します。許可するタグはサニタイザーの既定のタグに、<code>action-text-attachment</code>・figure・figcaption を加えたものです。<Ref n={27} />
          </p>
          <p>
            複数の記事を一覧に並べる画面では、記事ごとに本文や添付を読み込むと N+1 になることがあります。デモで3件の記事の本文を読むと、<code>Article.all</code> では action_text_rich_texts への SELECT が3回、<code>Article.with_rich_text_body</code> では <code>record_id IN (?, ?, ?)</code> の1回でした。添付も表示するなら <code>with_rich_text_body_and_embeds</code> を使います。書式が不要なら、本文は文字列の列と通常の入力欄で扱えます。
          </p>
        </>
      ),
    },
    {
      id: 'summary',
      title: 'まとめ',
      body: (
        <ul>
          <li>アプリケーションは SMTP の手順（EHLO・MAIL FROM・RCPT TO・DATA・QUIT）で送信用の SMTP サーバーにメールを渡し、そのサーバーが宛先のドメインのメールサーバーへ届けます。</li>
          <li>メーラーはアクションでインスタンス変数を用意し、同じ名前のテキスト用と HTML 用のテンプレートから、2つの部分を持つ1通のメールを作ります。deliver_now はメールを作って送り終えるまで戻りません。</li>
          <li>メーラーはコントローラーと同じ AbstractController::Base を継承し、テンプレートの形式ごとのパートからマルチパートのメールを作ります。</li>
          <li>メーラーのメソッドは MessageDelivery を返すだけで、メッセージが必要になったときにアクションを実行します。</li>
          <li>deliver_later は、メーラー名・アクション名・params（GlobalID）を MailDeliveryJob に入れ、実行時に描画して送ります。キューは load_defaults 6.1 以降は ActiveJob の既定のキューです。</li>
          <li>file_field を含むフォームは multipart/form-data で送られ、ファイルは一時ファイルを持つ UploadedFile として届きます。一時ファイルは応答の後に消されるので、ディスクかクラウドのストレージに保存し、データベースに記録します。</li>
          <li>ActiveStorage は blobs・attachments・variant_records の3つのテーブルを使い、添付の COMMIT の後に AnalyzeJob で解析します。一覧では with_attached_* で N+1 を避けます。</li>
          <li>既定のリダイレクト方式では、期限の無い Rails の URL から、期限5分のストレージの URL にリダイレクトします。URL を知っていれば誰でも取得できます。</li>
          <li>直接アップロードでは、先に画像を指定された URL に送り、あとで記事のフォームに signed_id を付けて送ります。S3 を使う場合、画像本体はブラウザーから S3 に届きます。</li>
          <li>バリアントは最初の要求で変換され、その間 Puma のスレッドを使います。preprocessed: true で事前に変換できます。</li>
        </ul>
      ),
    },
  ],
  sources: [
    { title: 'Action Mailer Basics', publisher: 'Ruby on Rails Guides', url: 'https://guides.rubyonrails.org/action_mailer_basics.html', accessed: '2026-11-11', version: 'Rails 8.1.4.1', note: 'MessageDelivery、deliver_now と deliver_later、メールのプレビュー（/rails/mailers）。' },
    { title: 'railties/lib/rails/application/configuration.rb', publisher: 'rails/rails（GitHub）', url: `${GH}/railties/lib/rails/application/configuration.rb`, accessed: '2026-11-11', version: 'Rails 8.1.4.1', note: 'load_defaults 6.1 で action_mailer.deliver_later_queue_name = nil にすること（既定値 :mailers は queued_delivery.rb）。' },
    { title: 'activestorage/lib/active_storage/attached/model.rb・app/models/active_storage/attachment.rb', publisher: 'rails/rails（GitHub）', url: `${GH}/activestorage/lib/active_storage/attached/model.rb#L128-L129`, accessed: '2026-11-11', version: 'Rails 8.1.4.1', note: 'has_one_attached が定義する関連と、Attachment の after_create_commit（解析・事前の変換のジョブ）。' },
    { title: 'Active Storage Overview', publisher: 'Ruby on Rails Guides', url: 'https://guides.rubyonrails.org/active_storage_overview.html', accessed: '2026-11-11', version: 'Rails 8.1.4.1', note: 'リダイレクト方式（期限5分）とプロキシ方式、直接アップロードと CORS、バリアントの遅延生成、libvips と ImageMagick の比較、利用者の入力を変換に渡さないこと。' },
    { title: 'actionmailer/lib/action_mailer/message_delivery.rb', publisher: 'rails/rails（GitHub）', url: `${GH}/actionmailer/lib/action_mailer/message_delivery.rb`, accessed: '2026-11-11', version: 'Rails 8.1.4.1', note: '__getobj__ での遅延処理、processed?、deliver_later と enqueue_delivery。' },
    { title: 'activestorage/app/controllers/active_storage/blobs/redirect_controller.rb', publisher: 'rails/rails（GitHub）', url: `${GH}/activestorage/app/controllers/active_storage/blobs/redirect_controller.rb`, accessed: '2026-11-11', version: 'Rails 8.1.4.1', note: 'service_urls_expire_in（既定5分）でのリダイレクトと、URL を知っていれば認証なしでアクセスできるという注意書き。' },
    { title: 'activestorage CHANGELOG', publisher: 'rails/rails（GitHub）', url: `${GH}/activestorage/CHANGELOG.md`, accessed: '2026-11-11', version: 'Rails 8.1.4.1', note: 'MiniMagick が起動する ImageMagick にセキュリティの設定を適用するようにした変更。' },
    { title: 'RFC 5321: Simple Mail Transfer Protocol', publisher: 'IETF', url: 'https://www.rfc-editor.org/rfc/rfc5321', accessed: '2026-11-16', version: 'RFC 5321', note: 'EHLO・MAIL・RCPT・DATA・QUIT の手順と応答の番号（250・354・221）、宛先のドメインのメールサーバーを DNS で探すこと。Net::SMTP と検証用の SMTP サーバーで実測。' },
    { title: 'RFC 5322: Internet Message Format', publisher: 'IETF', url: 'https://www.rfc-editor.org/rfc/rfc5322', accessed: '2026-11-16', version: 'RFC 5322', note: 'メールはヘッダーの行、空の行、本文の順に並ぶこと。' },
    { title: 'RFC 2045: MIME Part One', publisher: 'IETF', url: 'https://www.rfc-editor.org/rfc/rfc2045', accessed: '2026-11-16', version: 'RFC 2045', note: '本文を base64・quoted-printable の形式に変換して送ること（Content-Transfer-Encoding）。' },
    { title: 'RFC 2047: MIME Part Three（ヘッダーの英数字以外の文字）', publisher: 'IETF', url: 'https://www.rfc-editor.org/rfc/rfc2047', accessed: '2026-11-16', version: 'RFC 2047', note: '件名などのヘッダーの文字を =?UTF-8?Q?…?= の形式で表すこと。' },
    { title: 'RFC 2046: MIME Part Two（multipart/alternative）', publisher: 'IETF', url: 'https://www.rfc-editor.org/rfc/rfc2046', accessed: '2026-11-16', version: 'RFC 2046', note: 'multipart/alternative の各部分は同じ内容の別の表し方で、受け取った側はどれか1つを表示すること。boundary による区切り。' },
    { title: 'Configuring Rails Applications（config.action_mailer.delivery_method）', publisher: 'Ruby on Rails Guides', url: 'https://guides.rubyonrails.org/configuring.html', accessed: '2026-11-16', version: 'Rails 8.1', note: 'delivery_method の既定値が :smtp であること。デモの開発環境でも :smtp（localhost の 25 番ポート）だった。' },
    { title: 'railties/lib/rails/generators/rails/app/templates/config/environments/test.rb.tt', publisher: 'rails/rails（GitHub）', url: `${GH}/railties/lib/rails/generators/rails/app/templates/config/environments/test.rb.tt`, accessed: '2026-11-16', version: 'Rails 8.1.4.1', note: 'rails new が作るテスト環境の設定で delivery_method = :test になること。' },
    { title: 'Action View Form Helpers（Uploading Files）', publisher: 'Ruby on Rails Guides', url: 'https://guides.rubyonrails.org/form_helpers.html', accessed: '2026-11-16', version: 'Rails 8.1', note: 'ファイルを送るフォームは enctype を multipart/form-data にする必要があり、form_with の中で file_field を使うと自動で付くこと。デモで出力を確認。' },
    { title: 'RFC 7578: Returning Values from Forms: multipart/form-data', publisher: 'IETF', url: 'https://www.rfc-editor.org/rfc/rfc7578', accessed: '2026-11-16', version: 'RFC 7578', note: 'boundary で区切った部分ごとに、欄の名前・ファイル名・種類・中身を入れること。curl -F で送った要求を実測。' },
    { title: 'rack: lib/rack/tempfile_reaper.rb', publisher: 'rack/rack（GitHub）', url: 'https://github.com/rack/rack/blob/v3.2.8/lib/rack/tempfile_reaper.rb', accessed: '2026-11-16', version: 'Rack 3.2.8', note: 'multipart の解析で作った一時ファイルを、応答の本文を閉じたときに削除すること。デモのミドルウェアの一覧にも Rack::TempfileReaper がある。' },
    { title: 'ruby/net-smtp', publisher: 'ruby/net-smtp（GitHub）', url: 'https://github.com/ruby/net-smtp', accessed: '2026-11-16', version: 'net-smtp 0.5.1（Ruby 4.0.9 に同梱）', note: 'Net::SMTP.start と send_message。' },
    { title: "Action Mailer Basics", publisher: "Ruby on Rails Guides", url: "https://guides.rubyonrails.org/v8.1/action_mailer_basics.html", accessed: "2026-11-20", version: "Rails 8.1", note: "メールの設定、プレビュー、送信時の URL。" },
    { title: "Active Storage Overview", publisher: "Ruby on Rails Guides", url: "https://guides.rubyonrails.org/v8.1/active_storage_overview.html", accessed: "2026-11-20", version: "Rails 8.1", note: "添付ファイル、配信、サービス設定、直接アップロード。" },
    { title: "File Upload Cheat Sheet", publisher: "OWASP Cheat Sheet Series", url: "https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html", accessed: "2026-11-20", note: "ファイル形式・サイズと配信の認可。" },
    { title: 'ActiveStorage::Service::DiskService#url_for_direct_upload', publisher: 'Ruby on Rails API', url: 'https://api.rubyonrails.org/classes/ActiveStorage/Service/DiskService.html#method-i-url_for_direct_upload', accessed: '2026-11-23', note: 'ローカルディスクに直接アップロードする場合、Rails のディスクサービスへの URL を返す。' },
    { title: 'Action Cable Overview', publisher: 'Ruby on Rails Guides', url: 'https://guides.rubyonrails.org/v8.1/action_cable_overview.html', accessed: '2026-11-27', version: 'Rails 8.1', note: '接続の認証、チャンネルの購読と配信、アダプター。' },
    { title: 'Action Text Overview', publisher: 'Ruby on Rails Guides', url: 'https://guides.rubyonrails.org/v8.1/action_text_overview.html', accessed: '2026-11-27', version: 'Rails 8.1', note: 'has_rich_text、フォーム、書式付き本文と Active Storage の関連。' },
    { title: 'rails/solid_cable README', publisher: 'rails/solid_cable（GitHub）', url: 'https://github.com/rails/solid_cable/blob/main/README.md', accessed: '2026-11-27', version: 'main ブランチ', note: 'メッセージを DB のテーブルに保存してポーリングするアダプターであること、solid_cable:install が本番環境の cable.yml を書き換えること、polling_interval の既定値 0.1 秒。rails new の run_solid は railties 8.1.4.1 の app_base.rb で確認。' },
    { title: 'actiontext/lib/action_text/attribute.rb・app/models/action_text/rich_text.rb', publisher: 'rails/rails（GitHub）', url: `${GH}/actiontext/lib/action_text/attribute.rb#L53-L92`, accessed: '2026-11-27', version: 'Rails 8.1.4.1', note: 'has_rich_text が定義する has_one の関連と body・body= のメソッド、RichText の has_many_attached :embeds と before_validation。' },
    { title: 'actiontext/app/helpers/action_text/content_helper.rb', publisher: 'rails/rails（GitHub）', url: `${GH}/actiontext/app/helpers/action_text/content_helper.rb`, accessed: '2026-11-27', version: 'Rails 8.1.4.1', note: 'render_action_text_content と sanitize_action_text_content。SafeListSanitizer の既定のタグに action-text-attachment・figure・figcaption を加えること。' },
  ],
}

export default withExplanations(ch19, explanation19)
