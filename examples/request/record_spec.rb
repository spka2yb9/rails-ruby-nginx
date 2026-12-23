require_relative "app"

password = SecureRandom.hex(20)
%w[ito aoki host other].each_with_index do |name, i|
  Account.create!(id: i+1, email: "#{name}@example.test", password: password)
end
[7, 8].each { |id| Event.create!(id: id, organizer_id: id-4, capacity: 2, closes_at: 1.day.from_now) }
[[7, 2, "青木 葵", "cancelled"], [7, 1, "伊藤", "confirmed"],
 [7, 2, "青木 葵", "confirmed"], [8, 1, "伊藤", "confirmed"]].each_with_index do |(event, account, name, status), i|
  Reservation.create!(id: i+1, event_id: event, account_id: account, name: name, status: status)
end

# ミドルウェアスタックは変えずに、ミドルウェアの call とコントローラーの処理の呼び出しをTracePointで記録する。
class Journey
  STEPS = %i[verify_authenticity_token require_account show update note_view rescue_with_handler].freeze
  ERRORS = [KeyError, ActiveRecord::RecordNotFound, ActionController::RoutingError,
            ActionController::InvalidAuthenticityToken].freeze
  attr_reader :events, :frames

  def initialize(stack)
    @events, @depth, @flying = [], [], nil
    @trace = TracePoint.new(:call, :return, :raise) do |tp|
      if tp.event == :raise
        note_error(tp.raised_exception)
        next
      end
      name = layer(tp, stack)
      next unless name
      tp.event == :call ? enter(name) : leave(name, tp)
    end
  end

  def watch(&) = @trace.enable(&)

  private

  def layer(tp, stack)
    receiver = tp.self
    if tp.method_id == :call && stack.include?(receiver.class.name)
      name = receiver.class.name
      # Rack::Files の内部でも Rack::Head を使う。スタックの次のミドルウェアに当たる呼び出しだけを記録する。
      inner = tp.event == :call ? stack[@depth.size] : @depth.last
      name if name == inner
    elsif tp.method_id == :call && receiver.instance_of?(ActionDispatch::PublicExceptions)
      "ActionDispatch::PublicExceptions"
    elsif tp.method_id == :serve && receiver.instance_of?(ActionDispatch::Journey::Router)
      "router"
    elsif STEPS.include?(tp.method_id) && receiver.is_a?(ActionController::Base)
      # 同じ名前のメソッドを親クラスでも定義している場合は、最初に呼び出された定義だけを記録する。
      tp.method_id.to_s
    end
  end

  def note_error(error)
    return if !ERRORS.include?(error.class) || error.equal?(@flying)
    @flying = error
    @events << {at: "raise", layer: @depth.last, error: error.class.name, log: scrub(RAILS_LOG.string).size}
    @frames = error.backtrace_locations&.map(&:label)
  end

  def enter(name)
    @flying = nil if name == "ActionDispatch::PublicExceptions"
    @depth << name
    @events << {at: "enter", layer: name, log: scrub(RAILS_LOG.string).size}
  end

  def leave(name, tp)
    raise "呼び出しと終了の順番が一致しません" unless @depth.pop == name
    value = tp.return_value
    event = {at: "leave", layer: name}
    if name == "rescue_with_handler"
      event[:handled] = !!value
      @flying = nil if value
      event[:status] = tp.self.response.status if value
    elsif value.is_a?(Array) && value.first.is_a?(Integer)
      event[:status] = value.first
      @flying = nil
    elsif @flying
      event[:error] = @flying.class.name
    elsif tp.self.is_a?(ActionController::Base) && tp.self.performed?
      event[:status] = tp.self.response.status
    end
    @events << event.merge(log: scrub(RAILS_LOG.string).size)
  end
end

STACK = MemberApp.middleware.map { |m| m.klass.name }
# Flash.new は受け取ったアプリをそのまま返すので、call を呼び出すミドルウェアには含めない。
CALLED = STACK - ["ActionDispatch::Flash"]

# 時刻と所要時間、gemのパスは実行のたびに変わるので取り除く。
def scrub(log)
  log.lines.map(&:chomp).reject { |line| line.match?(/\A(\[req-\d+\])?\s*\z/) }.map do |line|
    line.gsub(/ at \d{4}-\d\d-\d\d \d\d:\d\d:\d\d [+-]\d{4}/, "")
        .gsub(/ in \d+ms( \(.*\))?$/, "")
        .gsub(%r{\S*/gems/(?=\S)}, "")
  end
end

requests = [
  {id: "ok", as: "host", path: "/events/7/roster", status: 200},
  {id: "file", path: "/guide.txt", status: 200},
  {id: "host", host: "other.test", path: "/events/7/roster", status: 403},
  {id: "route", as: "host", path: "/event/7/roster", status: 404},
  {id: "login", path: "/events/7/roster", status: 401},
  {id: "owner", as: "other", path: "/events/7/roster", status: 404},
  {id: "token", as: "aoki", verb: :patch, path: "/reservations/3", status: 422},
  {id: "error", as: "host", path: "/events/7/roster?number=2", status: 500}
]

data = {ruby: RUBY_VERSION, rails: Rails.version, rack: Rack.release,
        mysql: ActiveRecord::Base.lease_connection.select_value("SELECT VERSION()"),
        rspec: RSpec::Core::Version::STRING, stack: STACK, called: CALLED, cases: [], routes: []}

RSpec.describe "リクエストがアクションに届くまで", order: :defined do
  def client_for(role, password)
    client = ActionDispatch::Integration::Session.new(MemberApp)
    client.host! "events.test"
    client.https!
    return client unless role
    client.get "/form"
    client.post "/login", params: {email: "#{role}@example.test", password:, authenticity_token: client.response.body}
    expect(client.response.status).to eq(204)
    client
  end

  requests.each_with_index do |sample, i|
    it "#{sample[:id]} は #{sample[:status]} を返す" do
      client = client_for(sample[:as], password)
      client.host! sample[:host] if sample[:host]
      verb = sample.fetch(:verb, :get)
      options = {headers: {"X-Request-Id" => "req-#{i+1}"}}
      options[:params] = {reservation: {name: "青木"}} if verb == :patch
      RAILS_LOG.truncate(0)
      RAILS_LOG.rewind
      journey = Journey.new(CALLED)
      journey.watch { client.public_send(verb, sample[:path], **options) }
      response = client.response
      expect(response.status).to eq(sample[:status])
      log = scrub(RAILS_LOG.string)
      record = {id: sample[:id], as: sample[:as], host: sample[:host] || "events.test",
                verb: verb.to_s.upcase, path: sample[:path], status: response.status,
                body: response.body.force_encoding("UTF-8").strip, requestId: response.headers["X-Request-Id"],
                log:, events: journey.events}
      if sample[:id] == "error"
        # バックトレースから、アプリ、ルーター、ミドルウェアの行だけを並び順のまま取り出す。
        passed = ["ActionDispatch::Journey::Router#serve", "Rack::Session::Abstract::Persisted#call", *CALLED.map { |name| "#{name}#call" }]
        record[:frames] = journey.frames.select { |label| label.match?(/\A(Hash#fetch|Roster)/) || passed.include?(label) }
      end

      if %w[route error].include?(sample[:id])
        # 開発環境と同じ詳細なエラー画面を返す設定にすると、レスポンスを作るミドルウェアが変わる。
        MemberApp.env_config["action_dispatch.show_detailed_exceptions"] = true
        detailed = Journey.new(CALLED)
        detailed.watch { client.get sample[:path], headers: {"X-Request-Id" => "req-#{i+1}"} }
        record[:detailed] = {status: client.response.status,
                             heading: client.response.body[/<h1[^>]*>(.*?)<\/h1>/m, 1]&.gsub(/<[^>]+>/, "")&.squish,
                             by: detailed.events.select { |e| e[:status] == sample[:status] }
                                         .find { |e| e[:layer] != "router" && CALLED.index(e[:layer]).to_i < CALLED.index("ActionDispatch::Reloader") }[:layer]}
        expect(record[:detailed][:by]).to eq("ActionDispatch::DebugExceptions")
        MemberApp.env_config["action_dispatch.show_detailed_exceptions"] = false
      end
      data[:cases] << record
    end
  end

  it "Rackに渡す値と、ルートとコールバックの一覧を記録する" do
    client = client_for("host", password)
    client.get "/events/7/roster"
    env = client.request.env
    data[:env] = %w[REQUEST_METHOD HTTP_HOST PATH_INFO].to_h { |key| [key, env.fetch(key)] }
    data[:callable] = Rails.application.respond_to?(:call)
    data[:pathParameters] = env["action_dispatch.request.path_parameters"]
    inspector = ActionDispatch::Routing::RoutesInspector.new(MemberApp.routes.routes)
    data[:routesCommand] = inspector.format(ActionDispatch::Routing::ConsoleFormatter::Sheet.new, {grep: "roster"}).lines.map(&:rstrip).join("\n")
    data[:callbacks] = RosterController._process_action_callbacks.map { |c| [c.kind, c.filter] }
    data[:rescued] = MemberController.rescue_handlers.map(&:first)
    expect(data[:callbacks].map(&:last)).to include(:verify_authenticity_token, :require_account, :note_view)
  end

  # 2つのルートの順番と制約だけを変え、同じリクエストで呼び出されるアクションを比べる。
  show = 'get "/events/:id", to: "events#show"'
  past = 'get "/events/past", to: "events#past"'
  number = 'get "/events/:id", to: "events#show", constraints: { id: /\d+/ }'
  {show_first: [show, past], past_first: [past, show], number: [number, past]}.each do |order, lines|
    it "#{order} の書き方で、呼び出されるアクションを調べる" do
      routes = ActionDispatch::Routing::RouteSet.new
      routes.draw { lines.each { |line| instance_eval(line) } }
      results = [["GET", "/events/7"], ["GET", "/events/past"], ["POST", "/events/7"], ["GET", "/event/7"]].map do |verb, path|
        request = ActionDispatch::Request.new(Rack::MockRequest.env_for(path, method: verb))
        checks = routes.routes.map { |r| {path: r.path.match?(path), verb: r.matches?(request)} }
        found = begin
          routes.recognize_path(path, method: verb)
        rescue ActionController::RoutingError
          nil
        end
        line = checks.index { |c| c[:path] && c[:verb] }
        expect(found.nil?).to eq(line.nil?)
        {verb:, path:, checks:, line:, params: found}
      end
      data[:routes] << {order:, lines:, results:}
    end
  end

  after(:context) do
    next unless self.class.examples.all? { |e| e.execution_result.status == :passed }
    next unless data[:cases].size == requests.size && data[:routes].size == 3
    File.write(File.join(__dir__, "records.json"), JSON.pretty_generate(data)+"\n")
  end
end
