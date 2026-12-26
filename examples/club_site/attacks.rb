# frozen_string_literal: true

# 2種類の攻撃を試し、攻撃する人が会員の画面を開けたかを記録する。引数は出力先のファイル。環境変数 OPTION で対策を1つ選ぶ。
require_relative "app"
require_relative "browser"
require "socket"

# すべて教材のために作った会員とパスワード。shop はカメラの通販サイトから漏れたもの、club は会員サイトに登録しようとするもの。
MEMBERS = {
  "青木" => {email: "aoki@example.com", shop: "ilovephotography", club: "ilovephotography"},
  "伊藤" => {email: "ito@example.com", shop: "photo2019", club: "photo2019"},
  "小林" => {email: "kobayashi@example.com", shop: "asagiri-kogen-0815", club: "asagiri-kogen-0815"},
  "佐藤" => {email: "sato@example.com", shop: nil, club: "camera123"},
  "田中" => {email: "tanaka@example.com", shop: "tanaka-camera-2020", club: "sorairo-tegami-to-kasa"}
}.freeze
COMMON = %w[
  123456 password 12345678 qwerty 123456789 111111 123123 abc123 iloveyou sunshine
  qwerty123 camera123 password1 sakura welcome1 princess hanabi2019 photo2019 dragon123 football
].freeze

# ログインを1回試す。会員の画面を開けたら in、再設定のメールを送ったら mailed、ロックされていたら locked、間違いなら wrong。
def attempt(email, password)
  sent = ActionMailer::Base.deliveries.size
  http = browser
  sign_in(http, email, password, remember_me: "1")
  http.get "/reservations"
  return "in" if http.response.status == 200 && http.response.body == email
  return "locked" if User.find_by!(email:).try(:access_locked?)
  (ActionMailer::Base.deliveries.size > sent) ? "mailed" : "wrong"
end

# 5人を登録し直す。断られた会員は、会員サイトだけで使うパスワードで登録する。
def prepare
  User.delete_all
  MEMBERS.transform_values do |member|
    http = browser
    register(http, member[:email], member[:club])
    next {refused: false, own: member[:club]} if http.response.status == 303
    own = "#{SecureRandom.alphanumeric(20)}-1"
    register(browser.tap { |other| http = other }, member[:email], own)
    raise "登録できません: #{member[:email]}" unless http.response.status == 303
    {refused: true, own:}
  end
end

# 決めたパスワードを順に試す。会員の画面を開けるか、再設定のメールが本人に届いたところで終わる。
def attack(email, passwords)
  passwords.each.with_index(1) do |password, tried|
    result = attempt(email, password)
    return {tried:, result:} if %w[in mailed].include?(result)
  end
  {tried: passwords.size, result: User.find_by!(email:).try(:access_locked?) ? "locked" : "refused"}
end

rows = prepare.to_h do |name, member|
  email = MEMBERS[name][:email]
  guess = attack(email, COMMON)
  # 攻撃の直後に、本人が正しいパスワードを入力する。
  [name, {refused: member[:refused], guess:, owner: attempt(email, member[:own])}]
end
prepare.each_key do |name|
  shop = MEMBERS[name][:shop]
  rows[name][:list] = attack(MEMBERS[name][:email], [shop]) if shop
end
result = {rows:}

if OPTION == "leaked"
  # gemが送るリクエストと、返ってくる行。
  asked = []
  Net::HTTP.prepend(Module.new do
    define_method(:request) do |req, *args, &block|
      asked << {host: address, path: req.path}
      super(req, *args, &block)
    end
  end)
  result[:lookups] = MEMBERS.values.to_h do |member|
    asked.clear
    count = Pwned::Password.new(member[:club]).pwned_count
    sent = asked.first
    digest = Digest::SHA1.hexdigest(member[:club]).upcase
    lines = Net::HTTP.get(URI("https://#{sent[:host]}#{sent[:path]}")).lines(chomp: true)
    at = lines.index { |line| line.start_with?(digest[5..]) }
    [member[:club], {digest:, **sent, lines: lines.size, count:, near: at ? lines[at - 1, 3] : []}]
  end

  # APIが応答しないときの会員登録。接続だけを受け付けて、何も返さないサーバーに向ける。
  silent = TCPServer.new("127.0.0.1", 0)
  Pwned::PasswordBase.send(:remove_const, :API_URL)
  Pwned::PasswordBase.const_set(:API_URL, "https://127.0.0.1:#{silent.addr[1]}/range/")
  started = Process.clock_gettime(Process::CLOCK_MONOTONIC)
  register(http = browser, "new@example.com", "photo2019")
  seconds = (Process.clock_gettime(Process::CLOCK_MONOTONIC) - started).round(1)
  result[:silent] = {status: http.response.status, seconds:, saved: User.exists?(email: "new@example.com")}
end

if OPTION == "login"
  # 本人がログインしたときに、画面に表示される通知と、届くメール。
  sign_in(http = browser, "aoki@example.com", MEMBERS["青木"][:club])
  http.follow_redirect!
  mail = ActionMailer::Base.deliveries.last
  result[:notice] = {path: http.request.path, flash: http.request.flash.to_hash, to: mail.to, subject: mail.subject}
end
result[:lock] = {maximum: User.maximum_attempts, hours: User.unlock_in.in_hours.to_i} if OPTION == "lock"
File.write(ARGV.fetch(0), JSON.generate(result))
