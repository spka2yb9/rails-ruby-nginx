# frozen_string_literal: true

# Chromeでの操作の間に、2つのサーバーに届いたリクエストを記録する。
module Flows
  module_function

  CONTROL["password"] = CONTROL["club"] = CONTROL["cancel"] = -> { restore }
  # ツドイにはログイン済みで、予約サービスのログイン記録だけが期限切れになった。
  CONTROL["sso"] = -> { Login.delete_all; Rails.cache.clear }
  CONTROL["unregistered"] = -> { restore; TSUDOI.redirect_uris["events"] = ["https://staging.example.com/club_login/callback"] }
  CONTROL["strict"] = -> { restore; SAME_SITE[:value] = :strict }
  CONTROL["link"] = -> { restore(linked: []); SAME_SITE[:value] = :lax }

  def run
    challenge = SecureRandom.urlsafe_base64(32)
    env = {"PUMA_PORT" => LocalOnly.port.to_s, "LAB_LOGIN" => PASSWORD, "CHALLENGE" => challenge}
    screens = JSON.parse(IO.popen(env, ["node", File.join(__dir__, "chrome.mjs")], &:read), symbolize_names: true)
    raise "Chromeの操作に失敗した" unless $?.success?
    broken = RESULTS.flat_map { |name, r| r[:requests].select { |e| e[:status] >= 500 }.map { |e| "#{name} #{e[:path]}" } }
    raise "500番台が返った #{broken}" if broken.any?

    linked = Identity.where(account_id: 5).pluck(:issuer, :subject)
    passkey = check(screens.delete(:passkey), challenge)
    chrome = screens.delete(:chrome).split(".").first
    {chrome:, flows: screens.to_h { |name, screen| [name, {**screen, **RESULTS.fetch(name.to_s)}] }, linked:, passkey:}
  end

  # パスキーの署名を、登録したときの公開鍵で確かめる。
  def check(passkey, challenge)
    real = passkey[:real].transform_values { |value| value.unpack1("m") }
    client = JSON.parse(real[:client])
    key = OpenSSL::PKey.read(passkey[:publicKey].unpack1("m"))
    signed = real[:authenticator] + OpenSSL::Digest::SHA256.digest(real[:client])
    # Chromeは、決まった形で比べないように知らせる項目を、ときどき加える。使う項目だけを残す。
    shown = client.slice("type", "challenge", "origin").merge("challenge" => client["challenge"] == challenge ? "R1" : "違う値")
    {client: shown, signature: key.verify("SHA256", real[:signature], signed),
     site: real[:authenticator].byteslice(0, 32) == OpenSSL::Digest::SHA256.digest("events.example.com"), fake: passkey[:fake]}
  end
end

# IDトークンを3つに分けて読む。確認に使った値は、短い名前に置き換える。
module Tokens
  module_function

  def read
    restore
    token = TSUDOI.id_token(CLUB, TSUDOI.find(CLUB, "5"), nonce: "N1")
    header, payload, signature = token.split(".")
    {parts: {header: header.first(10), payload: payload.first(10), signature: signature.size, whole: token.size},
     header: JSON.parse(Base64.urlsafe_decode64(header)).merge("kid" => "K1"), payload: JSON.parse(Base64.urlsafe_decode64(payload)),
     issued: Time.zone.at(JSON.parse(Base64.urlsafe_decode64(payload))["iat"]).strftime("%-m月%-d日 %-H:%M")}
  end
end

# 認可コードを1つ発行し、条件を変えてツドイへ送る。
module Exchanges
  module_function

  def run
    {first: send_code, again: send_code(times: 2), late: send_code(after: 61), stranger: send_code(secret: SecureRandom.urlsafe_base64(32))}
  end

  # 最後に送ったリクエストと、ツドイが返した結果。
  def send_code(times: 1, after: 0, secret: Rails.configuration.x.tsudoi_secret)
    restore
    kept = Rails.configuration.x.tsudoi_secret
    login = ClubLogin.start
    code = TSUDOI.issue(CLUB, TSUDOI.find(CLUB, "5"), Rack::Utils.parse_query(URI(login.url).query))
    TRACE.clear
    travel_to START + after
    Rails.configuration.x.tsudoi_secret = secret
    times.times do
      login.exchange(code)
    rescue ClubLogin::Refused
      nil
    end
    TRACE.entries.last.slice(:method, :path, :params, :basic, :status, :error)
  ensure
    Rails.configuration.x.tsudoi_secret = kept
    travel_to START
  end
end

# 正しいログインまで止まる場合。
module Mistakes
  module_function

  def callback(browser, params, sub: "5")
    code = TSUDOI.issue(CLUB, TSUDOI.find(CLUB, sub), params)
    Checks.result(browser.get("/club_login/callback", code:, state: params["state"]))
  end

  # 2つのタブでログインを始め、先に開いたタブから戻る。
  def tabs
    restore
    browser = Browser.new
    first = browser.start
    second = browser.start
    [callback(browser, first), callback(browser, second)]
  end

  # サーバーの時計を、発行された時刻から seconds 秒後にする。IDトークンの期限は10分。
  def clock
    restore
    [540, 600, 660].index_with do |seconds|
      values = ClubLogin.start.values
      token = TSUDOI.id_token(CLUB, TSUDOI.find(CLUB, "5"), nonce: values["nonce"], at: Time.current - seconds)
      ClubLogin.new(values).verify(token) && "ok"
    rescue ClubLogin::Refused => e
      e.message
    end
  end

  # ツドイが署名の鍵を入れ替える。鍵を取得した回数も数える。
  def rotation
    restore
    TRACE.clear
    [false, false, true, false].map do |rotate|
      TSUDOI.rotate if rotate
      before = keys
      browser = Browser.new
      {rotated: rotate, **callback(browser, browser.start), fetched: keys - before}
    end
  end

  def keys = TRACE.entries.count { |e| e[:path].end_with?("/jwks") }

  # 停止の通知の代わりに、IDトークンや、別の宛先の通知を送る。
  def notices
    restore
    member = TSUDOI.find(CLUB, "8")
    {logout: TSUDOI.logout_token(CLUB, "8"), id_token: TSUDOI.id_token(CLUB, member, nonce: "N1"), text: "abc"}.transform_values do |logout_token|
      session = ActionDispatch::Integration::Session.new(Rails.application).tap(&:https!)
      session.host! "events.example.com"
      session.post "/club_logout", params: {logout_token:}
      session.response.status
    end
  end
end
