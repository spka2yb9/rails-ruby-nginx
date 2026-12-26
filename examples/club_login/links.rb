# frozen_string_literal: true

# ツドイで確認できた人を、予約サービスのどの会員としてログインさせるか。3つの探し方を、同じ5人で試す。
module Links
  WAYS = {
    email: ->(claims) { Account.find_by(email: claims["email"]) },
    verified: ->(claims) { claims["email_verified"] ? Account.find_by(email: claims["email"]) : nil },
    pair: ->(claims) { Identity.find_by(issuer: claims["iss"], subject: claims["sub"])&.account }
  }.freeze

  module_function

  # ログインした人のIDトークンを受け取り、その探し方で決まる会員IDと、開ける団体の名簿を返す。
  def try(way, member)
    values = ClubLogin.start.values
    claims = ClubLogin.new(values).verify(TSUDOI.id_token(CLUB, member, nonce: values["nonce"]))
    account = WAYS.fetch(way).call(claims)
    {account: account&.id, organizations: account&.organizations&.order(:id)&.pluck(:name)}.compact
  end

  # 5つの場面。データを作り直してから、その場面のツドイの会員を返す。
  SCENES = {
    # 写真クラブの担当者が、連携する前に初めてログインする。
    first: -> { restore(linked: []); TSUDOI.find(CLUB, "5") },
    # 連携した後に、ツドイのメールアドレスを変えた。
    changed: -> { restore; TSUDOI.find(CLUB, "5").tap { |m| m.email = "photo-new@example.test" } },
    # 別の会員が、星空クラブの主催者のメールアドレスを自分のアドレスとして入力した。ツドイは確認していない。
    claimed: -> { restore; TSUDOI.find(CLUB, "9").tap { |m| m.email = "host@example.test"; m.verified = false } },
    # 退会した担当者のメールアドレスを、クラブが次の担当者に割り当てた。
    reused: -> { restore; TSUDOI.clubs[CLUB].delete(TSUDOI.find(CLUB, "8")); TSUDOI.add(CLUB, sub: "31", email: "left@example.test") },
    # 写真クラブの管理者が、星空クラブの主催者のメールアドレスを、確認済みとして会員に登録した。
    registered: -> { restore; TSUDOI.add(CLUB, sub: "32", email: "host@example.test") }
  }.freeze

  def run
    WAYS.keys.index_with { |way| SCENES.transform_values { |scene| try(way, scene.call) } }
  end

  # sub の大文字と小文字だけが違う会員を、照合順序を変えて探す。
  def collations
    db = ActiveRecord::Base.lease_connection
    default = db.select_value("SELECT @@collation_database")
    [default, "utf8mb4_bin"].index_with do |collation|
      db.create_table(:subjects, force: true) { |t| t.string :subject, null: false, collation: }
      db.execute("INSERT INTO subjects (subject) VALUES ('Ab9X')")
      %w[Ab9X aB9x].index_with { |subject| db.select_value("SELECT COUNT(*) FROM subjects WHERE subject = '#{subject}'") }
    end
  ensure
    db.drop_table(:subjects, if_exists: true)
  end
end

# 退会した担当者（会員ID 8）が、いつまで名簿を開けるか。4つの対策の組み合わせ16通りで試す。
module Stops
  NAMES = %i[required short removed notified].freeze
  DAY = Time.zone.local(2027, 7, 21)
  TIMES = {"10:01" => DAY + 10.hours + 1.minute, "10:10" => DAY + 10.hours + 10.minutes, "11:40" => DAY + 11.hours + 40.minutes,
           "12:30" => DAY + 12.hours + 30.minutes, "next" => DAY + 33.hours}.freeze
  ROSTER = "/organizations/2/events/8/roster"

  module_function

  def run
    (0...2**NAMES.size).map { |bits| timeline(NAMES.select.with_index { |_, i| bits[i] == 1 }) }
  ensure
    travel_back
    travel_to START
  end

  def timeline(names)
    restore
    Organization.find(2).update!(login_issuer: ISSUER) if names.include?(:required)
    browser = Browser.new
    travel_back
    travel_to DAY + 9.hours + 50.minutes
    login(browser)
    extend_login unless names.include?(:short)
    travel_back
    travel_to DAY + 10.hours
    TSUDOI.suspend(CLUB, "8")
    notify if names.include?(:notified)
    removed = names.include?(:removed)
    TIMES.transform_values do |time|
      travel_back
      travel_to time
      Membership.find_by(organization_id: 2, account_id: 8)&.destroy! if removed && time >= DAY + 10.hours + 5.minutes
      open_roster(browser)
    end
  end

  def login(browser)
    params = browser.start
    code = TSUDOI.issue(CLUB, TSUDOI.find(CLUB, "8"), params)
    browser.get("/club_login/callback", code:, state: params["state"])
    raise "ログインできていない" unless browser.account_id == 8
  end

  # 期限を短くしない場合は、これまでと同じ2時間にする。
  def extend_login = Login.update_all(expires_at: 2.hours.from_now)

  # ツドイから予約サービスへ、停止の通知を送る。
  def notify
    session = ActionDispatch::Integration::Session.new(Rails.application).tap(&:https!)
    session.host! "events.example.com"
    session.post "/club_logout", params: {logout_token: TSUDOI.logout_token(CLUB, "8")}
    raise "通知を受け取っていない" unless session.response.status == 200
  end

  # 名簿を開く。ログインの画面へ移動したら、ツドイ、予約サービスのパスワードの順にログインし直す。
  def open_roster(browser)
    return "opened" if browser.get(ROSTER).response.status == 200
    return "not_found" if browser.response.status == 404
    raise "ツドイでログインできた" if signed_in_at_tsudoi?(browser)

    browser.post("/login", email: "left@example.test", password: PASSWORD)
    {200 => "password", 404 => "not_found", 302 => "refused"}.fetch(browser.get(ROSTER).response.status)
  end

  def signed_in_at_tsudoi?(browser)
    params = browser.start
    login = Rack::MockRequest.new(TSUDOI).post("/#{CLUB}/login", params: {**params, "email" => "left@example.test", "password" => PASSWORD})
    login.status != 401
  end
end
