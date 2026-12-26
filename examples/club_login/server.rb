# frozen_string_literal: true

# 予約サービスとツドイを1つのPumaで動かし、2つのサーバーに届いたリクエストを、届いた順に記録する。
class Trace
  # 記録に残すパラメーター。長い値は、名前の頭文字と番号に置き換える。
  LABELS = {"state" => "S", "nonce" => "N", "code" => "C", "code_challenge" => "H", "code_verifier" => "V"}.freeze
  SHOWN = %w[response_type client_id redirect_uri scope code_challenge_method grant_type error error_description choice email username].freeze
  attr_reader :entries

  def initialize = clear

  def clear
    @entries = []
    @names = {}
  end

  # server という名前のサーバーに届いたリクエストを記録するRackのアプリを返す。
  def wrap(server, app)
    lambda do |env|
      request = Rack::Request.new(env)
      next app.call(env) if request.path_info.match?(%r{\A/(_test|favicon)})

      entry = {server:, method: request.request_method, path: request.path_info, params: shorten(request.params),
               cookies: request.cookies.keys, basic: env.key?("HTTP_AUTHORIZATION") || nil}
      @entries << entry
      status, headers, body = app.call(env)
      entry.merge!(status:, location: headers["location"] && short_url(headers["location"]), set_cookie: cookie_names(headers["set-cookie"]))
      entry[:error] = JSON.parse(body.first)["error"] if server == "tsudoi" && status >= 400 && headers["content-type"] == "application/json"
      [status, headers, body]
    end
  end

  def shorten(params)
    params.filter_map do |name, value|
      if LABELS.key?(name) then [name, label(name, value)]
      elsif name == "password" then [name, value.empty? ? "" : "（パスワード）"]
      elsif SHOWN.include?(name) then [name, value]
      end
    end.to_h
  end

  # 同じ値には同じ名前を付ける。
  def label(name, value)
    @names[value] ||= "#{LABELS[name]}#{@names.values.count { |n| n.start_with?(LABELS[name]) } + 1}"
  end

  def short_url(url)
    uri = URI(url)
    params = shorten(Rack::Utils.parse_query(uri.query))
    query = params.map { |name, value| "#{name}=#{value}" }.join("&")
    "#{uri.scheme}://#{uri.host}#{uri.path}#{"?#{query}" unless query.empty?}"
  end

  def cookie_names(value) = Array(value).map { |line| line[/\A[^=]+/] }.presence
end

TRACE = Trace.new
# Chromeの操作の区切りを受け取る。操作の前に条件を変え、操作の後に記録を取り出す。
CONTROL = Hash.new { |all, name| all[name] = -> {} }
RESULTS = {}
control = lambda do |env|
  request = Rack::Request.new(env)
  name = request.params["name"]
  if request.path_info.end_with?("/begin")
    CONTROL[name].call
    TRACE.clear
  else
    RESULTS[name] = {requests: TRACE.entries.dup, reason: LOG.string[/club_login refused: (.*)/, 1]}.compact
  end
  LOG.truncate(0)
  LOG.rewind
  [200, {"content-type" => "text/plain"}, ["ok"]]
end
APP = Rack::URLMap.new(
  "https://id.tsudoi.example/" => TRACE.wrap("tsudoi", TSUDOI),
  "https://events.example.com/_test" => control,
  # 予約サービスに似せた、別のサイトの画面。
  "https://events.example.net/" => ->(_) { [200, {"content-type" => "text/html; charset=utf-8"}, ["<h1>予約サービスのログイン</h1>"]] },
  "https://events.example.com/" => TRACE.wrap("events", Rails.application)
)

context = Puma::MiniSSL::Context.new
context.key = ENV.fetch("TLS_KEY")
context.cert = ENV.fetch("TLS_CERT")
context.verify_mode = Puma::MiniSSL::VERIFY_NONE
PUMA = Puma::Server.new(APP, nil, min_threads: 0, max_threads: 8, log_writer: Puma::LogWriter.strings)
LocalOnly.port = PUMA.add_ssl_listener("127.0.0.1", 0, context).addr[1]
PUMA.run
at_exit { PUMA.stop(true) }

# 予約サービスの画面を操作するブラウザの代わり。Cookieを持ち続ける。
class Browser
  delegate :response, to: :@session

  def initialize
    @session = ActionDispatch::Integration::Session.new(Rails.application)
    @session.https!
    @session.host! "events.example.com"
  end

  def get(path, **params)
    @session.get(path, params:)
    self
  end

  def post(path, **params)
    unless @token
      @session.get("/login")
      @token = response.body[/csrf-token" content="([^"]+)/, 1]
    end
    @session.post(path, params: {authenticity_token: @token, **params})
    @token = nil
    self
  end

  # クラブのアカウントでのログインを始め、ツドイへ送る値を返す。
  def start
    post("/club_login")
    Rack::Utils.parse_query(URI(response.location).query)
  end

  # この画面でログインしている会員のID。
  def account_id = Login.find_by(id: @session.session[:login_id])&.account_id
end
