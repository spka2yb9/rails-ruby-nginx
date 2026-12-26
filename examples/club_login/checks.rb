# frozen_string_literal: true

# 7つの確認を付けたり外したりしたログインの処理に、本人のログインと6種類の不正なログインを試す。
# 不正なログインはすべて、この記録のために起動した2つのサーバーの中だけで行う。
module Checks
  NAMES = %i[state pkce nonce signature iss aud exp].freeze
  SOURCE = File.read(File.join(Rails.root, "app/models/club_login.rb"))
  # 確認を外すときに取り除く行。
  LINES = {
    state: [/^ *raise Refused, "state" unless .*\n/],
    pkce: [/,\n *code_challenge: .*\n *code_challenge_method: "S256"/, /,\n *code_verifier: values\["verifier"\]/],
    nonce: [/^ *raise Refused, "nonce" unless .*\n/],
    signature: [/^ *token\.verify_signature!\(algorithm: "RS256", key_finder: keys\)\n/],
    iss: [/^ *token\.verify_claims!\(iss: ISSUER\)\n/],
    aud: [/^ *token\.verify_claims!\(aud: CLIENT_ID\)\n/],
    exp: [/^ *token\.verify_claims!\(:exp, required: \["exp"\]\)\n/]
  }.freeze

  module_function

  # names の確認だけを残したクラスに置き換える。
  def keep(names)
    code = SOURCE.dup
    # jwtは、確認していないトークンの payload を読ませない。確認を外したコードでは、確認なしで読むメソッドに変える。
    code.gsub!("token.payload", "token.unverified_payload")
    (NAMES - names).each { |name| LINES.fetch(name).each { |line| code.sub!(line, "") or raise "#{name} の行がない" } }
    Object.send(:remove_const, :ClubLogin)
    Object.class_eval(code, "club_login.rb")
  end

  def member(sub) = TSUDOI.find(CLUB, sub.to_s)

  # 予約サービスに届いた callback や、IDトークンのリクエストの結果。
  def result(browser)
    reason = LOG.string[/club_login refused: (.*)/, 1]
    LOG.truncate(0)
    LOG.rewind
    {account: browser.account_id, reason:}.compact
  end

  # 本人（会員ID 5）が、最初から最後まで自分のブラウザで操作する。
  def owner
    browser = Browser.new
    params = browser.start
    browser.get("/club_login/callback", code: TSUDOI.issue(CLUB, member(5), params), state: params["state"])
  end

  # 会員ID 9が自分のアカウントで作ったcallbackのURLを、会員ID 5のブラウザで開かせる。
  def swap
    params = Browser.new.start
    Browser.new.get("/club_login/callback", code: TSUDOI.issue(CLUB, member(9), params), state: params["state"])
  end

  # 会員ID 5の未使用の認可コードを、会員ID 9が自分のブラウザで始めたログインに使う。
  def code
    stolen = TSUDOI.issue(CLUB, member(5), Browser.new.start)
    browser = Browser.new
    params = browser.start
    browser.get("/club_login/callback", code: stolen, state: params["state"])
  end

  # 会員ID 9が用意したIDトークンを、自分のブラウザで始めたログインに使う。
  def send_token
    browser = Browser.new
    nonce = browser.start["nonce"]
    browser.post("/club_login/token", id_token: yield(nonce))
  end

  # 自分の鍵で署名した。
  def forged = send_token { |nonce| TSUDOI.id_token(CLUB, member(5), nonce:, key: OWN_KEY) }
  # 会員ID 5が、別のサービスにログインしたときに発行された。
  def other_service = send_token { |nonce| TSUDOI.id_token(CLUB, member(5), nonce:, client_id: "prints") }
  # 別の団体の、subが同じ5の会員に発行された。
  def other_club = send_token { |nonce| TSUDOI.id_token("hiking", TSUDOI.add("hiking", sub: "5", email: "other@example.test"), nonce:) }
  # 会員ID 5が1週間前にログインしたときに発行された。
  def old = send_token { TSUDOI.id_token(CLUB, member(5), nonce: SecureRandom.urlsafe_base64(32), at: 1.week.ago) }

  TRIALS = %i[owner swap code forged other_service other_club old].freeze
  OWN_KEY = OpenSSL::PKey::RSA.new(2048)

  # 確認の組み合わせ128通りの結果。添え字は、NAMES の順に1ビットずつ並べた番号。
  # 連携した会員は sub だけで探す。発行者も条件に加えるのは、この後の「アカウントの連携」の節から。
  def run
    results = TRIALS.index_with { [] }
    by_subject = Module.new do
      def enter(claims) = start_login(Identity.find_by!(subject: claims["sub"]).account)
    end
    ClubLoginsController.prepend(by_subject)
    (0...2**NAMES.size).each do |bits|
      keep(NAMES.select.with_index { |_, i| bits[i] == 1 })
      TRIALS.each { |trial| results[trial] << result(public_send(trial)) }
      Login.delete_all
    end
    results
  ensure
    keep(NAMES)
    by_subject.remove_method(:enter)
  end
end
