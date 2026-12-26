# frozen_string_literal: true

require "action_dispatch/testing/integration"
require "active_support/testing/time_helpers"

# 発行されたSQLと、認証の処理で呼び出されたメソッドを記録する。
module Watch
  # 画面に載せるメソッド。記録に残すのは、実際に呼び出されたものだけ。
  METHODS = %w[
    LoginsController#create LoginsController#destroy MemberController#require_account MemberController#current_login Account#replace_password!
    SessionsController#create SessionsController#destroy PasswordsController#update
    Authentication#require_authentication Authentication#resume_session Authentication#request_authentication
    Authentication#start_new_session_for Authentication#terminate_session
    Devise::SessionsController#create Devise::SessionsController#destroy Devise::PasswordsController#update
    Devise::Controllers::Helpers#authenticate_user! Devise::FailureApp#respond Devise::Controllers::SignInOut#sign_out
    Devise::Models::DatabaseAuthenticatable#valid_password? Devise::Strategies::Rememberable#authenticate!
    Devise::Models::Authenticatable::ClassMethods#serialize_into_session Devise::Models::Authenticatable::ClassMethods#serialize_from_session
    Devise::Models::Authenticatable#active_for_authentication? User#active_for_authentication?
  ].freeze

  def self.run
    sql, calls = [], []
    listener = ActiveSupport::Notifications.subscribe("sql.active_record") do |event|
      sql << clean(event.payload[:sql]) unless event.payload[:name] == "SCHEMA"
    end
    trace = TracePoint.new(:call) do |tp|
      name = "#{tp.defined_class.to_s.sub(/\(.*\)/, "")}##{tp.method_id}"
      calls << [name, place(tp.path)] if METHODS.include?(name)
    end
    trace.enable { yield }
    {sql:, calls: calls.uniq}
  ensure
    ActiveSupport::Notifications.unsubscribe(listener)
  end

  # アプリかgemの中のパスだけを残す。
  def self.place(path) = path[%r{(?:devise|warden)-[\d.]+/.*}] || path[%r{app/(?:controllers|models)/.*}] || File.basename(path)

  # 実行するたびに変わる値を、何が入るかが分かる言葉に置き換える。
  def self.clean(sql)
    sql.gsub(%r{ /\*.*?\*/}, "").gsub(/'\$2a\$[^']{56}'/, "'（ダイジェスト）'").gsub(/'[0-9a-f]{64}'/, "'（トークンのハッシュ値）'")
       .gsub(/'20\d\d-\d\d-\d\d \d\d:\d\d:\d\d(\.\d+)?'/, "'（日時）'")
  end
end

# 1台の端末のブラウザ。Cookieを保存し、次のリクエストに付けて送る。
class Browser
  # CSRF対策や通知のための項目は、ログイン状態の保存に関係しないので省く。
  IGNORED = %w[session_id _csrf_token flash].freeze

  def initialize(host: "localhost")
    @host = host
    @http = ActionDispatch::Integration::Session.new(Rails.application)
    @http.host! host
    @http.https!
  end

  # 画面を開いて、フォームかレイアウトに入っているCSRFトークンを取得する。値は記録しない。
  def form_token(path) = body(path)[/name="authenticity_token" value="([^"]+)"/, 1]
  def page_token(path) = body(path)[/name="csrf-token" content="([^"]+)"/, 1]
  def body(path)
    @http.get(path)
    @http.response.body
  end

  # 直前のリクエストの後に画面へ表示されるメッセージ。
  def message = @http.request.flash.to_hash.values.first || @http.response.body[%r{<li>([^<]*token[^<]*)</li>}, 1]

  # ブラウザを閉じる。期限のないCookieは消え、期限のあるCookieは残る。
  def close = @http.cookies.instance_variable_get(:@cookies).reject! { |cookie| cookie.expires.nil? }

  def request(verb, path, params: {}, headers: {})
    watched = Watch.run { @http.public_send(verb, path, params:, headers:) }
    response = @http.response
    {
      request: "#{verb.to_s.upcase} #{path}", status: response.status, location: response.location&.delete_prefix("https://#{@host}"),
      json: response.media_type == "application/json" ? response.body : nil, session:, cookies:, kept:, **watched
    }.compact
  end

  private

  def session = @http.request.session.to_hash.except(*IGNORED).transform_values { |value| mask(value) }

  # レスポンスで保存や削除を指示されたCookieの名前と、保存される日数。値は記録しない。
  def cookies
    Array(@http.response.headers["set-cookie"]).flat_map { |line| line.split("\n") }.map do |line|
      expires = line[/expires=([^;]+)/i, 1]
      days = expires && ((Time.httpdate(expires) - Time.now) / 1.day).round
      {name: line.split("=").first, days: days&.positive? ? days : nil, deleted: days&.negative? || nil}.compact
    end
  end

  # 次のリクエストで送るCookieの名前。期限が過ぎたものと、削除されたものは除く。
  def kept = @http.cookies.instance_variable_get(:@cookies).reject(&:expired?).map(&:name).sort

  def mask(value)
    return value.map { |v| mask(v) } if value.is_a?(Array)
    value.to_s.match?(/\A\$2a\$\d+\$.{22}\z/) ? "#{value[0, 7]}（ソルトの22文字）" : value
  end
end

# 再設定用のリンクを、新しいブラウザで指定した時刻に使う。ブロックで、リンクを開くリクエストと、新しいパスワードを送るリクエストを順に送信する。
# トークンの値は記録せず、レスポンスと、パスワードが変わったかどうかを残す。
include ActiveSupport::Testing::TimeHelpers
def use_link(user, at:)
  digest = -> { user.reload.attributes.values_at("password_digest", "encrypted_password") }
  before = digest.call
  travel_to(at) do
    browser = Browser.new
    opened, sent = yield(browser, SecureRandom.hex(12)).map { |response| response.slice(:status, :location) }
    {opened:, sent:, message: browser.message, changed: digest.call != before}
  end
end
