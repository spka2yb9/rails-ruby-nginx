import type { Chapter } from '../content/types'
import { ChapterLink, Code, Figure, Term } from '../components/content'

const chapter: Chapter = {
  number: 118,
  part: 8,
  title: "公開する操作と名前：カプセル化・POLA・Tell, Don't Ask",
  summary:
    'カプセル化・POLA・Tell, Don\'t Ask を、公開する操作・名前・状態の持ち方という3つの観点から整理します。ウォレット、退会、サブスクリプションの Rails のコードを代表例に、何を隠し、どう名付け、どこに判断を置くかの基準と、当てはめすぎたときの注意を確かめます。',
  goals: [
    'カプセル化の定義と、不変条件を持つ列の書き込みを操作に絞る判断基準を説明できる',
    'POLA の定義と「誰の予想か」を決める必要性、名前と動作を一致させる基準を説明できる',
    'Tell, Don\'t Ask の定義と、問い合わせと命令を分けて判断をデータの持ち主に移す基準を説明できる',
    'Active Record の属性公開、private、ストロングパラメーター、CHECK 制約がそれぞれ何を守るかを説明できる',
    'すべての属性を隠す、対のメソッドをそろえる、見せ方までモデルに頼む、といった当てはめすぎを見分けられる',
    '公開範囲・名前・状態の持ち方が衝突する場面で、何を優先するかを判断できる',
  ],
  prerequisites: [11, 14, 15, 10],
  sections: [
    {
      id: 'intro',
      title: '公開するものを決める3つの原則',
      body: (
        <>
          <p>
            Rails のアプリでは、モデルの列がそのまま読み書きのメソッドになり、コントローラーやジョブから自由に呼べます。そのため、何を公開し、どんな名前を付け、どのオブジェクトに判断を置くかによって、コードの壊れやすさが変わります。この章では、<Term en="Encapsulation">カプセル化</Term>、POLA、<Term>Tell, Don&apos;t Ask</Term> の3つを、公開する操作と名前という共通の観点から整理します。
          </p>
          <p>
            カプセル化は、内部状態や実装の詳細を隠し、外部には必要な操作だけを公開する原則です。POLA は、名前や API の振る舞いを、使う人が予想する形にそろえる原則です。Tell, Don&apos;t Ask は、相手の状態を問い合わせて外で判断するのではなく、相手自身に振る舞いを実行させる原則です。
          </p>
          <p>
            3つは重なりますが、確かめる点は違います。カプセル化は「何を隠すか」、POLA は「何という名前で、どんな動作を見せるか」、Tell, Don&apos;t Ask は「判断をどこに置くか」を問います。以下ではそれぞれの定義と判断基準、Rails の代表例、当てはめすぎの注意を確認し、最後に3つのトレードオフをまとめます。
          </p>
          <Figure title="公開する操作・名前・判断の置き場所" caption="3つの原則は、同じ「公開する範囲」を違う角度から決める。">
            <div className="table-wrap">
              <table>
                <thead><tr><th scope="col">原則</th><th scope="col">問い</th><th scope="col">隠すもの</th><th scope="col">公開するもの</th></tr></thead>
                <tbody>
                  <tr><th scope="row">カプセル化</th><td>何を隠すか</td><td>内部状態・実装の詳細</td><td>不変条件を守る操作</td></tr>
                  <tr><th scope="row">POLA</th><td>何と名付け、どう動くか</td><td>名前から予想できない副作用</td><td>名前どおりの動作</td></tr>
                  <tr><th scope="row">Tell, Don&apos;t Ask</th><td>判断をどこに置くか</td><td>外で読む状態</td><td>判断するメソッド</td></tr>
                </tbody>
              </table>
            </div>
          </Figure>
        </>
      ),
    },
    {
      id: 'encapsulation',
      title: 'カプセル化：状態を隠し、必要な操作だけを公開する',
      body: (
        <>
          <h3>定義</h3>
          <p>
            <Term en="Encapsulation">カプセル化</Term>は、オブジェクトの内部状態や実装の詳細を外から見えないようにし、外部には必要な操作だけを公開する原則です。ウォレットの例では、内部状態は残高（balance 列）と履歴（wallet_entries）です。公開する操作は「チャージする」「支払う」「返金する」「チャージを取り消す」「理由を付けて調整する」の5つと、残高を読むことだけです。残高を任意の値にする操作は公開しません。
          </p>
          <p>
            状態を隠す目的は、状態についての規則をオブジェクト自身が守れるようにすることです。常に成り立っていなければならない規則を<Term en="invariant">不変条件</Term>と呼びます。ウォレットの不変条件は「残高は0円以上10万円以下」「履歴の合計は残高と等しい」の2つです。状態を変える方法が公開した操作だけなら、その操作の中で不変条件を確かめれば、ほかのどこからも不変条件を破れなくなります。反対に、状態を外から直接書き換えられると、不変条件を守る責任が、書き換えるすべてのコードに広がります。
          </p>
          <p>
            カプセル化には、1人の提唱者と1つの最初の資料があるわけではありません。由来の1つは、1970年代前半に Barbara Liskov らが研究したデータ抽象（抽象データ型）です。Liskov は1992年の「A History of CLU」で、データ抽象を「オブジェクトと操作の集まり」と説明し、使うプログラムは操作を通してしか状態を扱えず、表現は使う側から見えないと書いています。使う側を変えずに実装を変えられることが、カプセル化の利点です。
          </p>
          <h3>判断基準</h3>
          <p>どの属性の書き込みを操作に絞るかは、次の3つで判断します。</p>
          <ul>
            <li>その値だけを変えると、ほかの値や履歴と矛盾するか。守るべき不変条件があるか。</li>
            <li>書き換える場所が複数あり、今後も増えるか。ジョブ・管理画面・API のそれぞれが書き込んでいないか。</li>
            <li>同時に書き換えられる可能性があり、行のロックが必要か。</li>
          </ul>
          <p>
            どれかに当てはまるなら、状態を変える操作をモデルのメソッドにまとめ、書き込みのメソッドを private にし、必要なら DB の制約も足します。名前・メモ・表示の設定のように、単独で正しさを判断でき、validates で形式を確かめれば十分な属性は、属性のまま公開してかまいません。作るときに一度だけ入れ、その後は変えない列には attr_readonly が使えます。テストのデータも、残高を直接書くのではなく charge! のような公開した操作で用意します。
          </p>
          <p>
            Rails では、private にした書き込みは update や一括代入を止めますが、send や <code>[]=</code> で迂回できます。validates は save を通る書き込みを止めますが、update_column や update_all は通りません。CHECK 制約は条件に反する書き込みを SQL まで含めて止めますが、条件を満たす不正な書き込みは止められません。どの層も守る範囲が違うので、1つで全部を守ろうとせず、組み合わせます。
          </p>
          <h3>Rails の代表例</h3>
          <p>
            Wallet の直した後のコードです。残高を変える操作を公開し、書き込みと規則を private に集めています。
          </p>
          <Code
            lang="ruby"
            title="app/models/wallet.rb（直した後）"
            code={`
class Wallet < ApplicationRecord
  class InsufficientBalance < StandardError; end
  class LimitExceeded < StandardError; end

  MAX_BALANCE = 100_000 # 残高の上限（円）

  has_many :entries, -> { order(:id) }, class_name: "WalletEntry", inverse_of: :wallet

  validates :balance, numericality: { greater_than_or_equal_to: 0, less_than_or_equal_to: MAX_BALANCE }

  # ---- 外に公開する操作 ----
  def charge!(amount)
    change_balance!(positive(amount), reason: "charge")
  end

  def pay!(amount)
    change_balance!(-positive(amount), reason: "payment")
  end

  def refund!(amount)
    change_balance!(positive(amount), reason: "refund")
  end

  def cancel_charge!(amount)
    change_balance!(-positive(amount), reason: "charge_cancellation")
  end

  # 管理画面からの調整。増やすときは正、減らすときは負の金額と、理由を受け取る
  def adjust!(amount, note:)
    raise ArgumentError, "調整の理由を入力してください" if note.blank?
    raise ArgumentError, "0円の調整はできません" if amount.zero?

    change_balance!(amount, reason: "adjustment", note: note)
  end

  private

  # 残高の書き込みは、このクラスの中からだけ行う
  def balance=(value)
    super
  end

  def positive(amount)
    raise ArgumentError, "金額は1円以上の整数にしてください: #{amount.inspect}" unless amount.is_a?(Integer) && amount.positive?

    amount
  end

  def change_balance!(delta, reason:, note: nil)
    with_lock do # SELECT ... FOR UPDATE で読み直してから計算する
      new_balance = balance + delta
      raise InsufficientBalance, "残高が足りません（残高 #{balance}円、#{-delta}円を引こうとした）" if new_balance.negative?
      raise LimitExceeded, "残高の上限 #{MAX_BALANCE}円を超えます" if new_balance > MAX_BALANCE

      self.balance = new_balance
      save!
      entries.create!(reason: reason, amount: delta, balance_after: new_balance, note: note)
    end
    self
  end
end
`}
          />
          <p>
            公開しているのは業務の操作で、引数は「1円以上の整数」に限っています。残高の上限の確認、行のロック、履歴の追加は <code>change_balance!</code> の1か所にあります。残高の更新と履歴の追加を同じトランザクションで行うので、どちらかが失敗すれば両方とも取り消されます。<code>balance=</code> を private にしたことで、<code>update(balance: …)</code> や代入による書き換えは通りません。validates と CHECK 制約は、private を迂回する書き込みに対する層として残しています。
          </p>
          <h3>当てはめすぎの注意</h3>
          <p>
            残高の書き込みを隠してうまくいったので、すべての属性で同じことをしようとすると行き過ぎになります。名前（owner_name）には「残高と矛盾しない」のような規則がありません。それでも書き込みを private にすると、<code>create!(owner_name: …)</code> も、ストロングパラメーターを使ったフォームの更新も UnknownAttributeError になります。form_with model: とストロングパラメーターで画面を作る Rails の書き方が使えなくなり、名前を変える画面のために専用のメソッドとコントローラーの処理を書くことになります。守る規則がない属性を隠しても、防げる不具合はなく、書くコードだけが増えます。
          </p>
          <p>
            テストのためだけに <code>send(:balance=, 5000)</code> で内部を開けるのも避けます。残高は5,000円になりますが履歴は0件で、「履歴の合計と残高が等しい」という不変条件を破った、本番では起きない状態でテストすることになります。テストが private のメソッドの名前に依存するので、残高の持ち方を変えると、振る舞いが同じでもテストが失敗します。読み取りまで隠すのも粗い方法です。残高は画面の表示や API の応答に必要なので、読み取りは公開し、隠すのは「残高を読んで外で判断し、外から書き込む流れ」にします。
          </p>
          <p>
            さらに、条件を満たす値を <code>update_column(:balance, 9999)</code> で書き込むことは、private でも validates でも CHECK 制約でも止められません。履歴の合計と残高が等しいという不変条件は、CHECK 制約では表せないからです。ここから先は、検証を通らないメソッドを使っている場所を、レビューや <code>Rails/SkipsModelValidations</code> のような静的な検査で見つけます。<ChapterLink n={14} section="skip" /> と <ChapterLink n={15} section="pessimistic" /> も参照してください。
          </p>
        </>
      ),
    },
    {
      id: 'pola',
      title: 'POLA：名前と振る舞いを予想どおりにそろえる',
      body: (
        <>
          <h3>定義</h3>
          <p>
            POLA は<Term en="Principle of Least Astonishment">驚き最小の原則</Term>の略です。この章では、利用者や開発者の予想を裏切らない設計にし、命名や API の振る舞いに一貫性を持たせる原則として扱います。ここでの利用者は、画面を操作する会員だけではありません。メソッドを呼ぶ開発者、API を呼ぶモバイルアプリの開発者、ステータスコードを数える監視の仕組みも、名前や応答から動作を予想して使います。予想を裏切らないとは、名前・引数・戻り値・副作用・失敗したときの知らせ方が、使う人の知っている規約と一致していることです。
          </p>
          <p>
            「驚き」は読む人の経験によって変わります。Ruby の作者のまつもとゆきひろ（Matz）は、2003年9月のインタビュー「The Philosophy of Ruby」で、Ruby が驚き最小の原則に従っていると自分から言ったことはなく、Ruby を使った人たちが言い始めたと答えています。経歴が違えば驚く点も違うとして、この原則を「Matz 自身の驚きが最小」「Ruby をよく学んだ後の驚きが最小」という意味だと説明しています。The Rails Doctrine も、この原則は主観的で「誰にとって驚きが最小なのか」という問いが残ると書いています。
          </p>
          <p>
            そこで POLA を当てはめるときは、まず、使う人が共有している規約が何かを決めます。Rails のアプリで予想を作る規約は、Ruby、Rails、HTTP、アプリとチームの4つです。? で終わるメソッドは真偽値を返し、! で終わるメソッドは「危険」とみなされます。save! は失敗したら例外を投げ、find は見つからなければ例外を投げ、find_by は nil を返します。delete はコールバックを通らずに行を消し、destroy はコールバックを通します。これらの名前を使うなら、規約の意味どおりに動かします。違う動作をさせたいときは、規約の名前を上書きせず、業務の言葉で別の名前を付けます。
          </p>
          <h3>判断基準</h3>
          <p>名前と振る舞いを決めるときは、次の順で考えます。</p>
          <ul>
            <li>誰の予想に合わせるか（Ruby・Rails・HTTP・チームの規約）を先に決める。</li>
            <li>規約にある名前を使うなら、その名前の意味どおりに動かす。同じ名前で別の動作に上書きしない。</li>
            <li>規約と違う動作が必要なら、業務の言葉で別の名前にする。退会なら delete の上書きではなく withdraw! とする。</li>
            <li>! 付きと ! なしの対や別名は、両方を必要とする呼び出し元があるときに足す。名前をそろえること自体を目的にしない。</li>
            <li>API は HTTP のメソッドとステータスコードの意味に合わせる。公開済みの API を変えるときは、利用者のアプリが残る期間を考えてバージョンを分ける。</li>
          </ul>
          <p>
            適用前のコードが本番で動いているなら、呼び出し元を探し、新しい名前に移し、直し漏れを例外で見つけてから古い定義を消します。名前だけを先に変えると、古い名前の呼び出しが別の動作に変わってしまいます。
          </p>
          <h3>Rails の代表例</h3>
          <p>
            退会の処理を、Active Record の delete の上書きではなく、業務の言葉の withdraw! に分けたコードです。
          </p>
          <Code
            lang="ruby"
            title="app/models/user.rb（適用後）"
            code={`
class User < ApplicationRecord
  class WithdrawalNotAllowed < StandardError; end

  has_many :invoices

  validates :name, :email, presence: true

  scope :active, -> { where(withdrawn_at: nil) }

  # 退会する。行は残し、withdrawn_at に日時を入れる。退会できないときは例外を投げる
  def withdraw!
    raise WithdrawalNotAllowed, "未払いの請求があります" if invoices.unpaid.exists?

    update!(withdrawn_at: Time.current)
  end

  def withdrawn?
    withdrawn_at.present?
  end

  # メールアドレスを変える。変更前のアドレスに、変更したことを知らせる
  def change_email!(new_email)
    old_email = email
    update!(email: new_email)
    UserMailer.with(user: self, old_email:).email_changed.deliver_later
  end
end
`}
          />
          <p>
            withdraw! は Active Record のどのメソッドとも名前が重ならないので、読む人は Rails の知識から動作を推測せず、定義を読みに行きます。末尾の ! は、失敗したら例外を投げることを表します。withdrawn? は ? の規約どおりに真偽値を返し、状態を変えません。change_email! はメールアドレスを変える操作で、変更前のアドレスにお知らせを送ります。update の上書きは消したので、update は Active Record のとおり、属性を代入して保存するだけです。
          </p>
          <p>
            API も HTTP の意味に合わせます。退会できたら 204、会員が見つからないときと退会済みのときは 404、未払いの請求があるときは 409 を返します。退会の後の GET も 404 にします。200 そのものが誤りなのではなく、失敗したときにも 200 を返していたことが問題でした。<ChapterLink n={10} section="exceptions" /> で例外と rescue_from の仕組みを扱っています。
          </p>
          <h3>当てはめすぎの注意</h3>
          <p>
            規約に合わせるために、! 付きの操作には ! なしのメソッドと、できるかどうかを返す ? のメソッドも用意する、という決まりを作るとします。withdraw! に対して withdraw と withdrawable? を足すと、withdraw は失敗すると false を返します。しかし、API を書いた人が「! なしのほうが普通の名前」に見えて withdraw を使い、戻り値を見なければ、退会できていないのに 204 を返します。この章の初めに直した「失敗しても成功の応答を返す」問題が、規約に合わせるために足したメソッドから、もう一度起きます。
          </p>
          <p>
            Rails の save が false を返すのは、それを処理する呼び出し元があるからです。フォームの保存に失敗したら、コントローラーは false を受けて、エラーの内容と一緒に入力の画面を表示し直します。退会には、false を受けて何かを表示し直す呼び出し元がありません。呼び出し元のない ! なしのメソッドは、失敗を見落とす書き方を用意しただけになります。withdrawable? も「退会済みなら false」を条件に含めていますが、withdraw! は退会済みかどうかを確かめていません。退会できる条件が2か所に分かれて書かれ、足した時点で食い違っています。名前をそろえても、動作がそろうとは限りません。
          </p>
          <p>
            起きることをすべて名前に入れる方法もあります。change_email! を change_email_and_notify_old_address! のようにすると、呼び出し側からメールの送信が読めます。一方で、変更の記録（監査ログ）を残す処理を足すたびに名前が長くなり、呼び出し元をすべて書き換えることになります。操作の目的は業務の言葉で名前にし、その操作で必ず起きる業務の決まりはメソッドの説明のコメントとテストに書きます。呼び出し元によって起こすかどうかを選ぶ処理は、名前に含めず、引数や別のメソッドにして呼び出し側に書かせます。
          </p>
          <p>
            チームの慣習と HTTP の規約が食い違う場合もあります。社内の既存の API がすべて「200 と本文の ok」で返しているなら、公開済みのバージョンの中では既存の慣習に合わせるほうが利用者は驚きません。HTTP の規約に合わせるのは、新しいバージョンを作るときにまとめて行い、古いバージョンを残す期間を決めます。社内だけで使い、すべての呼び出し元を同時に直せる API なら、すぐに規約に合わせても構いません。同じ操作に複数の名前があると、grep で呼び出し元を探すときに名前の数だけ探すことになるので、アプリのコードでは1つの操作に1つの名前を付けます。
          </p>
        </>
      ),
    },
    {
      id: 'tell-dont-ask',
      title: "Tell, Don't Ask：状態を聞いて外で判断しない",
      body: (
        <>
          <h3>定義</h3>
          <p>
            <Term>Tell, Don&apos;t Ask</Term> は、オブジェクトの状態を問い合わせて呼び出し側で判断するより、オブジェクト自身に振る舞いを実行させる原則です。そのために、データとそれを使う振る舞いを同じオブジェクトにまとめます。サブスクリプションの例に当てはめると、「この契約は今日見られるか」「この契約を終了にしてよいか」「この契約をどう延ばすか」は、status と ends_on を持つ Subscription が決めることになります。
          </p>
          <p>
            Andy Hunt と Dave Thomas は、IEEE Software の2003年1・2月号のコラム「The Art of Enbugging」で、この原則を「Tell, don&apos;t ask」という見出しで説明しています。コラムは、オブジェクトに状態を問い合わせ、判断し、それからそのオブジェクトに何をするかを命じる書き方ははっきり避けたい、と書いています。呼び出し側は、呼んだオブジェクトの状態に基づいて判断し、そのオブジェクトの状態を変えるべきではない、という説明です。実装しようとしているロジックは、たぶん呼び出し側ではなく、呼ばれたオブジェクトの責任であり、オブジェクトの外で判断することはカプセル化を破り、バグが入り込みやすくなります。
          </p>
          <p>
            同じコラムは、この原則を守りやすくする方法として、メソッドを<Term en="command">命令</Term>と<Term en="query">問い合わせ</Term>のどちらかに分け、ソースコードにもそう書いておくことを勧めています。命令はオブジェクトの状態を変えるメソッドで、便利のために値を返してもかまいません。問い合わせはオブジェクトの状態についての情報を返すだけで、外から見える状態を変えません。問い合わせには副作用がないので、テストやデバッガーから自由に呼べます。この分け方を command-query separation（命令と問い合わせの分離）と呼びます。
          </p>
          <p>
            つまり Tell, Don&apos;t Ask は、問い合わせのメソッドを禁止する原則ではありません。避けるのは、相手の状態を取り出して呼び出し側で判断し、その結果で相手の状態を変えることです。動画の画面が「見られるか」を問い合わせて、自分の仕事である HTTP の応答を決めるのは、この原則に反しません。ただし、「見られるか」を決める規則そのものは、問い合わせのメソッドの中、つまりデータの持ち主の側に置きます。
          </p>
          <p>
            Martin Fowler は2013年9月の bliki の記事「TellDontAsk」で、この原則は、オブジェクト指向がデータとそれを扱う関数をまとめるものだと思い出させる原則だと説明しています。一方で Fowler は自分ではこの原則を使わないとも書いています。問い合わせのメソッドをすべてなくそうとする人（記事では GetterEradicator と呼んでいます）を生むのを見てきたからです。オブジェクトが情報を提供して協力するほうがうまくいく場面もあり、適切な問い合わせがあれば単純になるところを、命じることだけで書いて入り組んだコードも見たと述べています。
          </p>
          <h3>判断基準</h3>
          <p>判断をどこに置くかは、次の順で考えます。</p>
          <ul>
            <li>その判断に必要なデータを、どのオブジェクトが持っているか。契約のデータだけで決まる業務の規則なら Subscription に置く。</li>
            <li>問い合わせた値で、相手の状態を書き換えているか。書き換えているなら、判断と更新を相手の命令のメソッドに移す。</li>
            <li>画面ごとに変わる見せ方か、どの呼び出し元でも同じであるべき業務の規則か。見せ方はヘルパーやビューに置く。</li>
            <li>複数のオブジェクトにまたがる判断か。契約・会員・動画の情報が要るなら、Policy やサービスのクラスに置く。</li>
            <li>値を表示するだけか。その場合は属性を読んでかまわない。問い合わせの結果で自分の応答を選ぶのもかまわない。</li>
          </ul>
          <p>
            業務の規則を問い合わせのメソッドにするときは、実行のたびに変わる値を引数で受け取ります。今日の日付をメソッドの中で Date.current で取ると、結果が実行した時刻で変わり、テストで時刻を固定する必要が出るからです。命令のメソッドは、規則に合わない依頼を何もしないか例外で断ります。終了にする条件を別に書かず、見られるかどうかの問い合わせを再利用すると、境界の日を2か所で逆に扱う事故を防げます。
          </p>
          <h3>Rails の代表例</h3>
          <p>
            Subscription に、視聴できるかを答える問い合わせと、状態を変える命令を置いたコードです。
          </p>
          <Code
            lang="ruby"
            title="app/models/subscription.rb（直した後）"
            code={`
class Subscription < ApplicationRecord
  class NotExtendable < StandardError; end

  belongs_to :member
  # active：継続中、canceled：解約予約（最終日まで視聴できる）、expired：終了
  enum :status, { active: "active", canceled: "canceled", expired: "expired" }

  # --- 問い合わせ（状態を変えない）

  # date に視聴できるか。解約予約でも、最終日までは見られる
  def usable_on?(date) = !expired? && date <= ends_on

  # --- 命令（状態を変える）

  # 視聴できなくなった解約予約を終了にする。対象でなければ何もせず false を返す
  def expire!(date)
    return false if !canceled? || usable_on?(date)

    update!(status: :expired)
  end

  # お詫びとして期間を延ばす。解約予約は解約予約のまま延ばす
  def extend_period!(days)
    raise NotExtendable, "終了した契約は延長できません" if expired?

    update!(ends_on: ends_on + days)
  end
end
`}
          />
          <p>
            usable_on? は「終了していなければ、最終日までは見られる」という1つの規則を表します。expire! は終了にする条件を別に書かず、usable_on? を使って「解約予約で、もう見られない」場合だけ終了にします。extend_period! は status を変えずに最終日を延ばし、終了した契約の延長は例外で断ります。動画の画面は usable_on? を問い合わせて自分の HTTP の応答を選び、ジョブと管理画面は expire! と extend_period! を頼みます。判断と更新がデータの持ち主にあり、呼び出し側は結果に応じた自分の仕事だけをします。
          </p>
          <h3>当てはめすぎの注意</h3>
          <p>
            「状態を聞かずに頼む」を徹底すると、画面・メール・CSV の見せ方までモデルに頼むことになります。管理画面のバッジ、解約を受け付けたメールの件名、経理に渡す CSV の1行を Subscription のメソッドにすると、出力は正しく、呼び出し側は1つ頼むだけになります。それでも、Subscription が定義した公開メソッドは3つから6つになり、増えた3つは業務の規則ではなく見せ方です。HTML を作るために TagHelper を読み込むと、content_tag・raw・safe_join など、契約と関係のない14個のメソッドも公開されます。バッジの色、メールの件名、CSV の日付の書式のどれを変えるときも subscription.rb を直すことになります。
          </p>
          <p>
            見せ方はヘルパーに置き、Subscription には「解約予約か」「見られるか」「最終日はいつか」を問い合わせて、文言と色だけを決めます。ヘルパーは状態を問い合わせていますが、その値で Subscription の状態を変えてはいません。メールの件名はメーラーに、CSV の1行は CSV を作るクラスに置きます。表示だけなら ends_on を読んでかまいません。この原則で確かめるのは、読んだ値で業務の規則を判断し、その結果で相手の状態を変えていないかです。
          </p>
          <p>
            問い合わせのメソッドをなくそうとするのも行き過ぎです。結果ごとの処理をブロックで受け取り、Subscription の中で呼ぶ形にすると、読む人は処理の流れを追うために、Subscription の中と呼び出し側を行き来することになります。最終日を CSV に書くだけのために書き出し先を渡す <code>write_ends_on(to:)</code> は、日付の書式を Subscription に決めさせているので、前と同じ問題も持っています。値を返すだけの問い合わせは、この原則に反しません。
          </p>
          <p>
            複数のオブジェクトにまたがる判断も、モデルに引数を足して済ませるものではありません。年齢制限のある動画で「契約が有効で、会員が18歳以上なら見られる」という規則ができたとき、Subscription に <code>usable_for?(video, member, date)</code> を足すと、Subscription が動画と会員の構造を知ることになります。このような判断は Policy に置き、その中で <code>subscription.usable_on?(date)</code> を問い合わせます。契約の規則は Subscription に、組み合わせの規則は Policy に分けておけば、どちらの規則を変えるときも直す場所は1か所です。
          </p>
          <p>
            Rails の enum が作る ! のメソッドや update_all は、モデルの命令のメソッドを通らずに状態を変えます。enum の ! を private にする、<code>instance_methods: false</code> を付ける、といった方法で外からの変更を狭められますが、<code>update!(status: …)</code> や update_all は使えるままです。状態の列を直接書き換える行がモデルの外にないかを、レビューや grep で確かめる運用を合わせて使います。<ChapterLink n={11} section="accessors" /> と <ChapterLink n={10} section="params" /> も参照してください。
          </p>
        </>
      ),
    },
    {
      id: 'tradeoffs',
      title: '公開範囲・名前・状態の持ち方のバランス',
      body: (
        <>
          <p>
            3つの原則は、公開するものを「増やす」「隠す」こと自体を目的にしていません。何を契約として公開し、何を内部に残すかを明示することが目的です。カプセル化は、不変条件を持つ列だけを操作の内側に置きます。すべての属性を隠すと、フォームもストロングパラメーターも使えなくなり、守る規則のない属性まで専用のメソッドで包むことになります。反対に、残高のように履歴や上限と矛盾してはいけない列を公開したままにすると、規則を書き忘れた場所で不変条件が破れます。
          </p>
          <p>
            POLA は、使う人が共有している規約に名前を合わせます。規約にある名前を使うなら、その名前の意味どおりに動かします。違う動作が必要なら、delete の上書きではなく withdraw! のように業務の言葉で別の名前を付けます。ただし、起きることをすべて名前に入れると名前が長くなり、変更のたびに呼び出し元を書き換えることになります。操作の目的は名前にし、必ず起きる業務の決まりはコメントとテストに、呼び出し元が選ぶ処理は引数や別のメソッドに分けます。公開済みの API では、HTTP の規約に合わせる時期と、既存の利用者の慣習を残す期間のバランスも必要です。
          </p>
          <p>
            Tell, Don&apos;t Ask は、判断をデータの持ち主に移します。契約のデータだけで決まる業務の規則はモデルに置き、画面ごとの見せ方はヘルパーやビューに、複数のオブジェクトにまたがる判断は Policy やサービスに置きます。表示のために属性を読むことや、問い合わせの結果で自分の応答を選ぶことは問題ありません。すべての判断をモデルに集めると、モデルが画面や帳票の都合まで知ることになり、変更する理由が増えます。反対に、状態を読んで外で判断し、その結果で相手を書き換えると、同じ規則が呼び出し側に散らばります。
          </p>
          <p>
            迷ったときは、次の4つを確かめます。その値には不変条件があるか。その名前は、誰が共有している規約の上で予想できるか。その判断に必要なデータを、どのオブジェクトが持っているか。画面ごとに変わる見せ方か、どの呼び出し元でも同じであるべき業務の規則か。公開範囲・名前・状態の持ち方は、この4つの答えがそろったところで決まります。
          </p>
          <Figure title="公開するか隠すかの判断" caption="不変条件、共有している規約、判断に必要なデータの持ち主で決める。">
            <div className="table-wrap">
              <table>
                <thead><tr><th scope="col">対象</th><th scope="col">公開する</th><th scope="col">隠す</th></tr></thead>
                <tbody>
                  <tr><td>残高を任意の値にする操作</td><td>しない</td><td>履歴や上限と矛盾しない操作だけを公開する</td></tr>
                  <tr><td>チャージ・支払い・返金</td><td>業務の操作として公開する</td><td>履歴の更新は操作の内側に隠す</td></tr>
                  <tr><td>状態を読むだけの getter</td><td>画面が必要とする分だけ</td><td>内部の都合だけの列は隠す</td></tr>
                  <tr><td>外で状態を読んで判断するコード</td><td>相手の判断メソッドに移す</td><td>状態の読み取りを公開しない</td></tr>
                </tbody>
              </table>
            </div>
          </Figure>
        </>
      ),
    },
  ],
  sources: [
    { title: 'A History of CLU（MIT/LCS/TR-561）', publisher: 'Barbara Liskov / MIT Laboratory for Computer Science', url: 'https://publications.csail.mit.edu/lcs/pubs/pdf/MIT-LCS-TR-561.pdf', accessed: '2026-11-21', version: '1992年4月', note: 'データ抽象の定義（オブジェクトは操作を通してだけ扱え、表現はカプセル化される）、カプセル化の利点（使う側を変えずに実装を変えられる）、Simula 67 のクラスはカプセル化を強制しなかったこと、Liskov・Zilles の1974年の論文、Parnas の主張との違い。' },
    { title: 'GetterEradicator', publisher: 'martinfowler.com / Martin Fowler', url: 'https://martinfowler.com/bliki/GetterEradicator.html', accessed: '2026-11-21', version: '2006年2月22日', note: 'カプセル化の要点はデータではなく変わりうる設計判断を隠すことだという説明。getter をなくすことだけを目標にするのは粗い方法だという指摘。' },
    { title: 'The Philosophy of Ruby: A Conversation with Yukihiro Matsumoto, Part I', publisher: 'Artima / Bill Venners', url: 'https://www.artima.com/articles/the-philosophy-of-ruby', accessed: '2026-11-21', version: '2003年9月29日', note: 'Matz が驚き最小の原則を自分から主張したのではないこと、「Matz 自身の驚きが最小」「Ruby をよく学んだ後の驚きが最小」という意味であること、人の経歴によって驚く点が違うこと。Perl から同じことを複数の方法で書ける考え方を受け継いだこと。' },
    { title: 'The Rails Doctrine', publisher: 'Ruby on Rails / David Heinemeier Hansson', url: 'https://rubyonrails.org/doctrine', accessed: '2026-11-21', note: 'Optimize for programmer happiness の柱で、驚き最小の原則が主観的で「誰にとって」が問題になり使われなくなったこと、Principle of The Bigger Smile。Convention over Configuration の柱の Person と people の例、Provide sharp knives の柱の String#capitalize の上書きの例、No one paradigm でモデルをオブジェクト指向の中心に置くこと。' },
    { title: 'Methods（Method Names）', publisher: 'Ruby 4.0 Documentation', url: 'https://docs.ruby-lang.org/en/4.0/syntax/methods_rdoc.html', accessed: '2026-11-21', note: '? で終わるメソッドは慣習として真偽値を返すこと、! で終わるメソッドは危険とみなされ、コアライブラリではレシーバーを書き換える版を表すこと、ほかのライブラリでは成り立つとは限らないこと。' },
    { title: 'The Art of Enbugging', publisher: 'Andy Hunt, Dave Thomas / IEEE Software（The Pragmatic Programmers のサイトに置かれた複製）', url: 'https://media.pragprog.com/articles/jan_03_enbug.pdf', accessed: '2026-11-21', version: '2003年1・2月号', note: '「Tell, don\'t ask」の節で、手続き型のコードは情報を取り出して判断し、オブジェクト指向のコードはオブジェクトに命じると Alec Sharp の『Smalltalk by Example』（1997）を挙げて述べたこと。状態を問い合わせて判断し、その結果で相手の状態を変える書き方を避けること、外で判断することはカプセル化を破ること。メソッドを命令と問い合わせに分け、問い合わせは副作用を持たないこと（command-query separation）。続く節でデメテルの法則を扱うこと。' },
    { title: 'TellDontAsk', publisher: 'martinfowler.com / Martin Fowler', url: 'https://martinfowler.com/bliki/TellDontAsk.html', accessed: '2026-11-21', version: '2013年9月5日', note: 'データとそれを扱う関数をまとめることを思い出させる原則であること、データと振る舞いを同じ場所に置く理由。Fowler 自身はこの原則を使わず、問い合わせのメソッドをすべてなくそうとする GetterEradicator を生むことを懸念していること。層に分けるなどの理由で同じ場所に置くことを手放す場合があること。Hunt と Thomas の IEEE Software のコラムと結びつけていること。' },
    { title: 'ActiveRecord::Enum', publisher: 'Rails API', url: 'https://api.rubyonrails.org/v8.1/classes/ActiveRecord/Enum.html', accessed: '2026-11-21', version: 'Rails 8.1', note: 'enum が状態ごとの「?」「!」のメソッドと scope（not_ 付きを含む）を作ること、instance_methods: false で自動で作るメソッドを止められること、validate オプション。' },
  ],
}

export default chapter
