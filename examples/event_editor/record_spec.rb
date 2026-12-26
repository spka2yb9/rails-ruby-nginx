# frozen_string_literal: true

# 第12章。小さなRailsアプリ（app/）を一時フォルダにコピーし、画面を順番に操作して記録する。
ENV["RAILS_ENV"] = "development"
require "tmpdir"
require "fileutils"
require "json"
require "nokogiri"
require "open3"

ROOT = Pathname(Dir.mktmpdir("event-editor-"))
FileUtils.cp_r("#{__dir__}/app/.", ROOT)
at_exit { FileUtils.remove_entry(ROOT) }
require ROOT.join("config/environment")
require "action_dispatch/testing/integration"
require "active_support/testing/time_helpers"

DB = ActiveRecord::Base.lease_connection
abort "実行記録を作るときは空のデータベースを使ってください" unless DB.tables.empty?
ActiveRecord::Migration.verbose = false
MIGRATIONS = ActiveRecord::MigrationContext.new(ROOT.join("db/migrate").to_s)

# ブラウザの代わり。表示中のHTMLからリンクとフォームを探し、書かれているとおりに送信する。
class Browser
  attr_reader :page

  def initialize
    @http = ActionDispatch::Integration::Session.new(Rails.application)
    @http.host! "localhost:3000"
  end

  def open(path) = [send_request(:get, path)]
  def click(text) = open(page.css("a").find { _1.text == text }["href"])

  # ボタンのあるフォームに値を入れて送信する。リダイレクトされたら、次の画面も開く。
  def submit(values = {}, button: nil, &on_sql)
    form = page.css("form").find { button.nil? || _1.text.include?(button) }
    values.each { |name, value| form.at_css("[name='event[#{name}]']")["value"] = value }
    fields = form.css("input[name]").map { [_1["name"], _1["value"].to_s] }
    first = send_request(form["method"].to_sym, form["action"], fields, &on_sql)
    first[:location] ? [first, *open(first[:location])] : [first]
  end

  private

  def send_request(method, path, fields = nil, &on_sql)
    sql, handled = [], nil
    watch = lambda do |event|
      if event.name == "process_action.action_controller" then handled = event.payload
      elsif event.payload[:name] != "SCHEMA"
        sql << event.payload[:sql].delete("`").squish
        on_sql&.call(sql.last)
      end
    end
    ActiveSupport::Notifications.subscribed(watch, /\A(sql\.active_record|process_action\.action_controller)\z/) do
      fields ? @http.post(path, params: URI.encode_www_form(fields)) : @http.get(path)
    end
    response = @http.response
    # 例外が発生したときの画面は、実行した環境のパスを含むので使わない。
    @page = handled[:exception] ? nil : Nokogiri::HTML5(response.body)
    {sent: "#{method.upcase} #{path}", fields: fields&.map { |name, value| [name, name == "authenticity_token" ? "（CSRFトークン）" : value] },
     handled: "#{handled[:method]} #{path}", action: "#{handled[:controller].delete_suffix("Controller").underscore}##{handled[:action]}",
     sql:, status: response.status, location: response.location&.delete_prefix("http://localhost:3000"),
     error: handled[:exception]&.map { _1.delete("`").sub("rails_lab_recording.", "") }, screen: @page && screen(@page)}.compact
  end

  # 画面の表示に使うHTML。コメント、CSRFトークン、行頭の空白は省く。
  def screen(page)
    body = page.at_css("body").dup
    body.xpath(".//comment()").each(&:remove)
    body.css("[name=authenticity_token]").each(&:remove)
    body.inner_html.lines.map(&:strip).reject(&:empty?).join("\n")
  end
end

# フォームのHTMLのうち、説明に使う属性だけを残す。
def excerpt(page)
  form = page.at_css("form").dup
  tag = ->(node, *names) { "<#{node.name}#{names.filter_map { |n| %( #{n}="#{node[n]}") if node[n] }.join}>" }
  inner = form.css("label, input").map do |node|
    node["value"] = "（CSRFトークン）" if node["name"] == "authenticity_token"
    "  " + (node.name == "label" ? "<label>#{node.text}</label>" : tag.(node, "type", "name", "value"))
  end
  [tag.(form, "action", "method"), *inner, "</form>"]
end

# アプリのファイルを書き換えて読み込み直し、ブロックの後で元に戻す。
def changed(path, from, to)
  file = ROOT.join(path)
  before = file.read
  raise "置き換える箇所がありません #{path}" unless before.include?(from)
  file.write(before.sub(from) { to })
  Rails.application.reloader.reload!
  yield
ensure
  file.write(before)
  Rails.application.reloader.reload!
end

# 設定を変えたアプリのコピーで、コマンドを別のプロセスとして実行する。
def child(changes, *command, env: "test")
  Dir.mktmpdir("event-editor-") do |dir|
    FileUtils.cp_r("#{ROOT}/.", dir)
    changes.each do |path, from, to|
      file = Pathname(dir).join(path)
      raise "置き換える箇所がありません #{path}" unless file.read[from]
      file.write(file.read.sub(from) { to })
    end
    Open3.capture2e({"RAILS_ENV" => env}, "bundle", "exec", *command, chdir: dir).first
  end
end

# 互いに影響しないコマンドを同時に実行し、結果を元の名前で返す。
def together(jobs) = jobs.transform_values { |job| Thread.new(&job) }.transform_values(&:value)

# 複数の書き換えを重ねてから、ブロックを実行する。
def all_changed(edits, &block) = edits.empty? ? block.call : changed(*edits.first) { all_changed(edits.drop(1), &block) }

def at(month, day, hour) = Time.zone.local(2027, month, day, hour)

# 最初の行に戻す。corrected は終了日時を直した後、extra は秋の写真教室を追加した後。
def reset!(corrected: true, extra: false)
  Reservation.delete_all
  Event.delete_all
  Event.insert_all!([
    {id: 7, title: "夜の天体観測会", capacity: 3, starts_at: at(8, 21, 19), ends_at: at(8, 21, corrected ? 21 : 20)},
    {id: 8, title: "星空写真教室", capacity: 6, starts_at: at(8, 28, 18), ends_at: at(8, 28, 20)},
    *([{id: 9, title: "秋の写真教室", capacity: 6, starts_at: at(9, 11, 14), ends_at: at(9, 11, 16)}] if extra)
  ])
  Reservation.insert_all!([{id: 1, event_id: 7, name: "青木 葵"}, {id: 2, event_id: 7, name: "伊藤"}, {id: 3, event_id: 8, name: "森"}])
  DB.execute("ALTER TABLE events AUTO_INCREMENT = #{extra ? 10 : 9}")
end

AUTUMN = {title: "秋の写真教室", starts_at: "2027-09-11T14:00", ends_at: "2027-09-11T16:00", capacity: "6"}.freeze
data = {ruby: RUBY_VERSION, rails: Rails.version, mysql: DB.select_value("SELECT VERSION()")}

RSpec.describe "主催者がイベントを編集する画面", order: :defined do
  include ActiveSupport::Testing::TimeHelpers
  before(:all) { travel_to at(4, 12, 10) }
  after(:all) { travel_back }
  let(:browser) { Browser.new }

  it "文字列の日時を、日時型の2つのカラムに分ける" do
    MIGRATIONS.migrate(20270401000000)
    DB.execute(<<~SQL)
      INSERT INTO events (id, title, schedule, capacity) VALUES
        (7, '夜の天体観測会', '8月21日 19:00〜21:00', 3), (8, '星空写真教室', '8月28日 18:00〜20:00', 6)
    SQL
    before = DB.columns(:events).map(&:name)
    MIGRATIONS.migrate(20270405000000)
    # 開発者がRailsコンソールで入力した値。天体観測会の終了を20時と間違えている。
    Event.find(7).update!(starts_at: "2027-08-21 19:00", ends_at: "2027-08-21 20:00")
    Event.find(8).update!(starts_at: "2027-08-28 18:00", ends_at: "2027-08-28 20:00")
    MIGRATIONS.migrate
    Event.reset_column_information
    data[:migration] = {before:, after: DB.columns(:events).map(&:name),
      rows: DB.select_rows("SELECT id, starts_at, ends_at FROM events ORDER BY id").map { |row| row.map { _1.is_a?(Time) ? _1.strftime("%F %T") : _1 } }}
    expect(Event.find(7).ends_at).to eq(at(8, 21, 20))
  end

  it "resources で作られるルートを一覧にする" do
    list = ->(changes) { child(changes, "ruby", "bin/rails", "routes", "-c", "events", env: "development").lines.map(&:chomp) }
    plain = ["config/routes.rb", /resources :events do.*?\n  end\n/m, "resources :events\n"]
    seen = together(plain: -> { list.([plain]) }, full: -> { list.([]) })
    data[:routes] = seen[:plain]
    data[:member_routes] = seen[:full].grep(/delete_event|call_off/)
    helpers = Rails.application.routes.url_helpers
    event = Event.find(7)
    data[:paths] = {"events_path" => helpers.events_path, "new_event_path" => helpers.new_event_path,
      "event_path(@event)" => helpers.event_path(event), "edit_event_path(@event)" => helpers.edit_event_path(event)}
    expect(data[:routes].size).to eq(9)
  end

  it "7つの操作を順番に行う" do
    reset!(corrected: false)
    steps = {index: -> { browser.open("/events") }, show: -> { browser.click("夜の天体観測会") }, edit: -> { browser.click("編集") },
      update: -> { browser.submit({ends_at: "2027-08-21T21:00"}) }, new: -> { browser.click("新規作成") },
      create: -> { browser.submit(AUTUMN) },
      destroy: -> { browser.click("削除・中止"); browser.submit(button: "削除する") }}
    data[:operations] = steps.transform_values(&:call)
    expect(data[:operations].transform_values { |trips| trips.map { _1[:status] } }).to eq(
      index: [200], show: [200], edit: [200], update: [303, 200], new: [200], create: [303, 200], destroy: [303, 200]
    )
    browser.open("/events/7/edit")
    data[:unchanged] = browser.submit.first[:sql]
    expect(data[:unchanged].grep(/UPDATE/)).to be_empty
  end

  it "新規作成と編集のフォームに、正しい値と間違った値を入力する" do
    inputs = {
      new: {ok: AUTUMN, blank: AUTUMN.merge(title: ""), order: AUTUMN.merge(ends_at: "2027-09-11T04:00")},
      edit: {ok: {ends_at: "2027-08-21T21:00"}, blank: {title: "", ends_at: "2027-08-21T21:00"}, order: {ends_at: "2027-08-21T09:00"}}
    }
    data[:forms] = inputs.to_h do |screen, cases|
      runs = cases.transform_values do |values|
        reset!(corrected: false)
        browser.open(screen == :new ? "/events/new" : "/events/7/edit")
        browser.submit(values)
      end
      browser.open(screen == :new ? "/events/new" : "/events/7/edit")
      [screen, {html: excerpt(browser.page), runs:}]
    end
    expect(data[:forms].values.flat_map { |f| f[:runs].values.map { _1.first[:status] } }).to eq([303, 422, 422, 303, 422, 422])
  end

  it "第10章の書き方のフォームを、編集の画面に置く" do
    reset!(corrected: false)
    changed("app/views/events/_form.html.erb", "form_with model: event do", %(form_with scope: :event, url: "/events" do)) do
      browser.open("/events/7/edit")
      html = excerpt(browser.page)
      trips = browser.submit({ends_at: "2027-08-21T21:00"})
      data[:by_url] = {html:, trips:, events: Event.order(:id).map { [_1.id, _1.title, _1.ends_at.strftime("%H:%M")] }}
    end
    expect(data[:by_url][:events].size).to eq(3)
  end

  it "持ち物の項目を増やし、直し忘れた場所ごとに結果を調べる" do
    reset!
    controller, list = "app/controllers/events_controller.rb", "params.expect(event: [:title, :starts_at, :ends_at, :capacity])"
    edits = {
      form: ["app/views/events/_form.html.erb", "  <%= form.submit %>", "  <%= form.label :belongings %>\n  <%= form.text_field :belongings %>\n  <%= form.submit %>"],
      params: [controller, list, list.sub("]", ", :belongings]")],
      show: ["app/views/events/show.html.erb", "<p>定員", "<p>持ち物　<%= @event.belongings %></p>\n<p>定員"],
      names: ["config/locales/ja.yml", "        capacity: 定員\n", "        capacity: 定員\n        belongings: 持ち物\n"]
    }
    log = ROOT.join("log/development.log")
    try = lambda do
      browser.open("/events/7/edit")
      field = browser.page.at_css("[name='event[belongings]']")
      label = browser.page.at_css("label[for=event_belongings]")&.text
      File.truncate(log, 0)
      trips = browser.submit(field ? {belongings: "上着"} : {})
      # 所要時間と、実行のたびに変わるオブジェクトの番号を省く。
      lines = log.readlines(chomp: true).take_while { !_1.start_with?("Completed") }.map(&:strip).reject(&:empty?)
        .map { _1.sub(/ \([\d.]+ms\)/, "").sub(/\. Context: .*/, "").delete("`") }
      next {label:, **trips.first.slice(:status, :error)} if trips.first[:error]
      {label:, status: trips.first[:status], saved: DB.select_value("SELECT belongings FROM events WHERE id = 7"), shown: trips.last[:screen].include?("上着"), log: lines}
    end
    data[:item] = {column: all_changed(edits.values, &try)}
    DB.add_column(:events, :belongings, :string)
    DB.schema_cache.clear!
    [:none, *edits.keys].each do |missed|
      DB.execute("UPDATE events SET belongings = NULL")
      data[:item][missed] = all_changed(edits.except(missed).values, &try)
    end
    # 以前の書き方では、許可していない項目がログに出る。
    DB.execute("UPDATE events SET belongings = NULL")
    permit = [controller, list, "params.require(:event).permit(:title, :starts_at, :ends_at, :capacity)"]
    data[:item][:permit] = all_changed([permit, *edits.except(:params).values], &try)
    expect(data[:item].transform_values { [_1[:saved], _1[:shown]] }).to eq(
      column: [nil, nil], none: ["上着", true], form: [nil, false], params: [nil, false], show: ["上着", false], names: ["上着", true], permit: [nil, false]
    )
    expect(%i[params permit].map { |k| data[:item][k][:log].grep(/Unpermitted/).size }).to eq([0, 1])
    %i[none form show names].each { data[:item][_1].delete(:log) unless _1 == :none }
  ensure
    DB.remove_column(:events, :belongings) if DB.column_exists?(:events, :belongings)
    DB.schema_cache.clear!
    Rails.application.reloader.reload!
  end

  it "flash と flash.now で、通知が出る画面を比べる" do
    controller = "app/controllers/events_controller.rb"
    run = lambda do |values|
      reset!(corrected: false)
      browser.open("/events/7/edit")
      first = browser.submit(values)
      [first, browser.click("イベント一覧")].map { _1.last[:screen] }
    end
    codes = {
      saved: [{ends_at: "2027-08-21T21:00"}, {flash: %(redirect_to @event, notice: "イベントを更新しました。", status: :see_other),
        now: %(flash.now[:notice] = "イベントを更新しました。"\n      redirect_to @event, status: :see_other)}],
      failed: [{title: ""}, {flash: %(flash[:alert] = "保存できませんでした。"\n      render :edit, status: 422),
        now: %(flash.now[:alert] = "保存できませんでした。"\n      render :edit, status: 422)}]
    }
    written = {saved: :flash, failed: :now}
    data[:flash] = codes.to_h do |result, (values, ways)|
      [result, ways.transform_values { |code| {code: code.gsub(/^ +/, ""), screens: changed(controller, ways[written[result]], code) { run.(values) }} }]
    end
    shown = data[:flash].transform_values { |ways| ways.transform_values { |way| way[:screens].map { _1.match?(/role="(status|alert)"/) } } }
    expect(shown).to eq(saved: {flash: [true, false], now: [false, false]}, failed: {flash: [true, true], now: [true, false]})
  end

  it "直したファイルと、表示が変わる画面を調べる" do
    reset!
    pages = %w[/events /events/7 /events/new /events/7/edit]
    look = -> { pages.map { |path| browser.open(path).first[:screen] } }
    base = look.()
    edits = {"app/views/layouts/application.html.erb" => ["</nav>", "</nav>変更"], "app/views/events/_form.html.erb" => ["<%= form.submit %>", "変更"],
      "app/views/events/edit.html.erb" => ["</h1>", "変更</h1>"], "app/helpers/events_helper.rb" => ["〜", "から"]}
    data[:reach] = edits.map { |path, (from, to)| [path, changed(path, from, to) { look.().zip(base).map { |a, b| a != b } }] }
    http = ActionDispatch::Integration::Session.new(Rails.application).tap { _1.host! "localhost:3000" }
    http.get "/events/7/edit"
    data[:comments] = http.response.body.scan(/<!-- (?:BEGIN|END) \S+/).map { _1.delete_prefix("<!-- ") }
  end

  it "ja.yml の項目を外したときの表示を記録する" do
    reset!
    file, parts = "config/locales/ja.yml", %w[names errors buttons formats]
    full = ROOT.join(file).read
    without = ->(part, text) { text.sub(/^ *#region #{part}\n.*?#endregion\n/m, "") }
    form = lambda do
      browser.open("/events/7/edit")
      browser.submit({title: "", ends_at: "2027-08-21T09:00"}).first[:screen]
    end
    page = -> { browser.open("/events/7").first.slice(:status, :error, :screen) }
    all = (0...16).to_h do |bits|
      kept = parts.each_index.map { |i| bits[i] == 1 }
      text = parts.each_with_index.reduce(full) { |t, (part, i)| kept[i] ? t : without.(part, t) }
      [kept, changed(file, full, text) { {form: form.(), page: page.()} }]
    end
    # フォームは日時の書式に、募集ページはほかの3つに影響されない。
    data[:locale] = {forms: {}, pages: {}}
    all.each do |kept, seen|
      key, shown = kept.first(3).map { _1 ? "1" : "0" }.join, kept.last ? "1" : "0"
      expect(data[:locale][:forms][key] ||= seen[:form]).to eq(seen[:form])
      expect(data[:locale][:pages][shown] ||= seen[:page]).to eq(seen[:page])
    end
    changed("config/application.rb", "default_locale = :ja", "default_locale = :ja") { I18n.default_locale = :en; data[:locale][:english] = form.() }
    I18n.default_locale = :ja
    general = full.sub(/^ {6}models:\n.*?(?=^ {6}messages:)/m, "")
    data[:locale][:general] = changed(file, full, general) { form.()[/終了日時は[^<]+/] }
  end

  it "予約がないイベントと、予約があるイベントを消す" do
    rule = ", dependent: :restrict_with_error"
    remove = lambda do |id, button, &on_sql|
      reset!(extra: true)
      browser.open("/events/#{id}/delete")
      trips = browser.submit(button:, &on_sql)
      {trips:, events: Event.order(:id).pluck(:id, :title, :called_off_at).map { |i, title, off| [i, title, off&.strftime("%F %T")] },
       reservations: Reservation.order(:id).pluck(:id, :event_id, :name)}
    end
    both = ->(button) { {9 => remove.(9, button), 7 => remove.(7, button)} }
    model = "app/models/event.rb"
    data[:removal] = {none: changed(model, rule, "") { both.("削除する") }, destroy: changed(model, rule, ", dependent: :destroy") { both.("削除する") },
      restrict: both.("削除する"), call_off: both.("中止にする")}
    expect(data[:removal].transform_values { |r| r.values.map { _1[:trips].first[:status] } }).to eq(
      none: [303, 500], destroy: [303, 303], restrict: [303, 422], call_off: [303, 303]
    )
    # 予約の有無を調べた直後に、別の接続から予約が1件入った場合
    late = remove.(9, "削除する") do |sql|
      next unless sql.start_with?("SELECT 1 AS one FROM reservations")
      Thread.new { ActiveRecord::Base.connection_pool.with_connection { _1.execute("INSERT INTO reservations (event_id, name) VALUES (9, '佐藤')") } }.join
    end
    data[:late] = {status: late[:trips].first[:status], error: late[:trips].first[:error].first, kept: late[:reservations].count { _1[1] == 9 }, sql: late[:trips].first[:sql]}
    expect(data[:late]).to include(status: 500, kept: 1)
  end

  it "訳がないときに例外を発生させる設定を比べる" do
    script = <<~RUBY
      require "./config/environment"
      event = Event.new.tap(&:valid?)
      puts [-> { Event.human_attribute_name(:title) }, -> { event.errors.full_messages.first }].map { |f|
        begin; f.call.lines.first.chomp; rescue I18n::MissingTranslationData => e; e.class.name; end
      }.to_json
    RUBY
    without = %w[names errors].map { |part| ["config/locales/ja.yml", /^ *#region #{part}\n.*?#endregion\n/m, ""] }
    data[:raised] = together({"true" => true, ":strict" => ":strict"}.transform_values { |value|
      -> { JSON.parse(child([*without, ["config/environments/test.rb", "missing_translations = true", "missing_translations = #{value}"]], "ruby", "-e", script).lines.last) }
    })
    expect(data[:raised]).to eq("true" => ["Title", "I18n::MissingTranslationData"], ":strict" => ["I18n::MissingTranslationData"] * 2)
  end

  it "コードを1か所ずつ壊して、RSpecの結果を調べる" do
    Reservation.delete_all
    Event.delete_all
    breaks = {
      none: [],
      params: [["app/controllers/events_controller.rb", ":starts_at, :ends_at, :capacity]", ":starts_at, :capacity]"]],
      order: [["app/models/event.rb", /  validates :ends_at, comparison:.*?\n.*?\n/, ""]],
      dependent: [["app/models/event.rb", ":restrict_with_error", ":destroy"]]
    }
    data[:specs] = together(breaks.transform_values { |changes| -> { child(changes, "rspec", "spec/requests/events_spec.rb", "--format", "json") } })
      .transform_values { |out| JSON.parse(out[/\{"version".*\}/])["examples"].map { [_1["description"], _1["status"]] } }
    expect(data[:specs][:none].map(&:last)).to eq(%w[passed passed passed])
  end

  after(:all) { File.write(File.join(__dir__, "records.json"), JSON.pretty_generate(data) + "\n") }
end
