# frozen_string_literal: true

require_relative "setup"
require_relative "signup/account"
require_relative "signup/base_controller"
require_relative "../turns"
require_relative "../intake/trial"
HERE = __dir__
Dir[File.join(HERE, "schedule/{create_schedule_items,event,schedule_item,events_controller,one_by_one}.rb")]
  .sort_by { _1.include?("one_by_one") ? 1 : 0 }.each { require _1 }
CreateScheduleItems.migrate(:up)

def caught
  yield
rescue StandardError => e
  {class: e.class.name, message: RowLog.tidy(e.message)}
end

# 画面に表示された入力欄の値と、エラーの文
def screen(html)
  page = Nokogiri::HTML5(html)
  {errors: page.xpath("//body/p").map { _1.text.strip },
   rows: page.css("form > div").map { |div|
     {starts_at: div.at("input[type=datetime-local]")["value"].to_s[11..], title: div.at("input[type=text]")["value"].to_s,
      errors: div.css("p").map { |p| p.text.strip }}
   }}
end

# 記録したSQLの日時をUTCから日本時間に直し、年と秒を省く。行の内容も日本時間なので、同じ時刻で比べられる。
def tokyo(steps)
  steps.map do |step|
    {**step, sql: step[:sql].gsub(/'(\d{4}-\d\d-\d\d \d\d:\d\d:\d\d)'/) { Time.find_zone("UTC").parse($1).in_time_zone.strftime("'%-m/%-d %H:%M'") }}
  end
end

ROWS = {"schedule_items" => %w[id event_id starts_at title]}.freeze
def item(id, time, title, **more) = {id: id.to_s, starts_at: "2027-08-21T#{time}", title:, **more}
def indexed(rows) = rows.each_with_index.to_h { |row, i| [i.to_s, row] }

data = {ruby: RUBY_VERSION, rails: Rails.version, mysql: DB.select_value("SELECT VERSION()")}

RSpec.describe "1つの画面で複数のモデルを保存する", order: :defined do
  after(:all) { File.write(File.join(HERE, "records.json"), JSON.pretty_generate(data) + "\n") }

  it "進行表の3行を、1行ずつ保存する場合と、まとめて保存する場合で比べる" do
    sent = {
      blank: [item(1, "19:10", "受付と説明"), item(2, "19:40", ""), item(3, "20:25", "星座の話")],
      good: [item(1, "19:10", "受付と説明"), item(2, "19:40", "月の観察"), item(3, "20:25", "星座の話")]
    }
    ways = {
      rows: ["schedule/top", "/events/7/schedule", ->(rows) { {items: rows} }],
      top: ["schedule/top", "/events/7", ->(rows) { {event: {schedule_items_attributes: indexed(rows)}} }],
      each: ["schedule/views", "/events/7", ->(rows) { {event: {schedule_items_attributes: indexed(rows)}} }]
    }
    data[:saves] = {tables: ROWS, sent:, runs: ways.transform_values do |(views, path, params)|
      EventsController.view_paths = [File.join(HERE, views)]
      sent.transform_values do |rows|
        seed
        desk = Desk.new
        log = RowLog.new(ROWS, skip: /accounts|logins|SELECT events/)
        seen = log.run { desk.send_form(:patch, path, **params.(rows)) }
        {status: seen[:value], before: seen[:start], after: log.rows, steps: tokyo(seen[:steps]).map { _1.except(:rows) },
         screen: (screen(desk.response.body) if seen[:value] == 422)}.compact
      end
    end}
  end

  it "fields_for が作る入力欄の名前を調べる" do
    seed
    EventsController.view_paths = [File.join(HERE, "schedule/views")]
    desk = Desk.new
    desk.session.get "/events/7/edit"
    inputs = Nokogiri::HTML5(desk.response.body).css("form input").reject { %w[authenticity_token _method commit].include?(_1["name"]) }
    data[:fields] = inputs.map { |i| {type: i["type"], name: i["name"], value: i["value"].to_s} }
  end

  # 送信した値。photo は、写真教室の行のIDに書き換えた場合。
  EDITS = {
    edit: [item(1, "19:00", "受付と説明"), item(2, "19:20", "月の観察"), item(3, "20:15", "星座の話")],
    remove: [item(1, "19:00", "受付と説明"), item(2, "19:30", "月の観察"), item(3, "20:15", "星座の話", _destroy: "1")],
    photo: [item(4, "19:00", "中止"), item(2, "19:30", "月の観察"), item(3, "20:15", "星座の話")],
    move: [item(1, "19:00", "受付と説明"), item(2, "19:30", "月の観察"), item(3, "20:15", "星座の話", event_id: "8")]
  }.freeze
  PERMITS = {
    no_id: "[[:starts_at, :title, :_destroy]]",
    screen: "[[:id, :starts_at, :title, :_destroy]]",
    event_id: "[[:id, :event_id, :starts_at, :title, :_destroy]]",
    single: "[:id, :starts_at, :title, :_destroy]"
  }.freeze

  # 許可リストを通った後の、行ごとの項目名
  def kept(params) = params.to_h.fetch("schedule_items_attributes", {}).values.map(&:keys)

  it "許可する項目を変えて、同じ値を送る" do
    MemberApp.singleton_class.attr_accessor :permitted
    EventsController.view_paths = [File.join(HERE, "schedule/views")]
    blank = {starts_at: "", title: ""}
    original = EventsController.instance_method(:event_params)
    data[:permits] = {tables: ROWS, sent: EDITS, lists: PERMITS, runs: PERMITS.transform_values do |list|
      EventsController.class_eval("def event_params = params.expect(event: [:title, schedule_items_attributes: #{list}]).tap { MemberApp.permitted = _1 }", __FILE__, __LINE__)
      EDITS.transform_values do |rows|
        seed
        desk = Desk.new
        log = RowLog.new(ROWS)
        # 画面の最後には、いつも空の行がある。
        seen = log.run { desk.send_form(:patch, "/events/7", event: {schedule_items_attributes: indexed([*rows, blank])}) }
        {status: seen[:value], before: seen[:start], after: log.rows, permitted: kept(MemberApp.permitted),
         writes: seen[:steps].map { _1[:sql][/\A(INSERT|UPDATE|DELETE)/] }.compact}
      end
    end}
    EventsController.define_method(:event_params, original)
    seed
    Event.nested_attributes_options = Event.nested_attributes_options.deep_merge(schedule_items: {reject_if: nil})
    desk = Desk.new
    desk.send_form(:patch, "/events/7", event: {schedule_items_attributes: indexed([*EDITS[:edit], blank])})
    data[:kept_blank] = {status: desk.response.status, screen: screen(desk.response.body)}
    # ほかの主催者のイベントのIDをURLに書いた場合
    data[:other_event] = Desk.new.send_form(:patch, "/events/8", event: {schedule_items_attributes: indexed(EDITS[:edit])})
  end

  # モデルを、条件ごとに別のモジュールの中に読み込む。
  def checked(name)
    space = Object.const_set("Checked#{name.capitalize}", Module.new) unless Object.const_defined?("Checked#{name.capitalize}")
    space ? load(File.join(HERE, "checks/#{name}.rb"), space) : space = Object.const_get("Checked#{name.capitalize}")
    space
  end

  CHANGES = {
    same: [item(1, "19:00", "受付と説明"), item(2, "20:00", "月の観察"), item(3, "20:00", "星座の話")],
    swap: [item(1, "19:00", "受付と説明"), item(2, "20:15", "月の観察"), item(3, "19:30", "星座の話")],
    replace: [item(1, "19:00", "受付と説明"), item(2, "19:30", "月の観察"), item(3, "20:15", "星座の話", _destroy: "1"),
              {starts_at: "2027-08-21T20:15", title: "天の川の話"}]
  }.freeze

  it "行どうしの確認を、書く場所を変えて比べる" do
    data[:checks] = {tables: ROWS, sent: CHANGES, runs: %w[none uniqueness event].to_h do |name|
      [name, CHANGES.transform_values do |rows|
        seed
        event = checked(name)::Event.find(7)
        log = RowLog.new(ROWS)
        seen = log.run { event.update(schedule_items_attributes: rows) }
        {value: seen[:value], before: seen[:start], after: log.rows, steps: tokyo(seen[:steps]),
         errors: event.errors.full_messages, rows: event.schedule_items.map { |row| {title: row.title, errors: row.errors.full_messages} }, error: seen[:error]}.compact
      end]
    end}
  end

  it "ユニークインデックス、削除の印、同時の編集を調べる" do
    seed
    DB.add_index(:schedule_items, %i[event_id starts_at], unique: true)
    data[:facts] = {unique_index: caught { checked("none")::Event.find(7).update(schedule_items_attributes: CHANGES[:swap]) }}
    DB.remove_index(:schedule_items, %i[event_id starts_at])

    seed
    event = checked("event")::Event.find(7)
    event.assign_attributes(schedule_items_attributes: CHANGES[:replace])
    data[:facts][:same_time] = event.schedule_items.map { |row| [row.starts_at.strftime("%H:%M"), row.title, row.marked_for_destruction?] }

    # 検証のコードを1か所だけ変えて、2行とも20:00にする。
    # early は validate の行を has_many より前に移した場合、rows_only はイベントのエラーを追加しない場合。
    source = File.read(File.join(HERE, "checks/event.rb"))
    line = source[/^ +validate :schedule_times_must_differ\n/]
    {early: source.sub(line, "").sub(/^ +has_many/) { line + _1 }, rows_only: source.sub(/^ +errors\.add\(:base.*\n/, "")}.each do |key, code|
      raise "#{key} のコードを変更できません" if code == source
      space = Object.const_set("Checked#{key.to_s.camelize}", Module.new)
      space.module_eval(code)
      seed
      event = space::Event.find(7)
      saved = event.update(schedule_items_attributes: CHANGES[:same])
      data[:facts][key] = {saved:, errors: event.errors.full_messages, rows: event.schedule_items.map { _1.errors.full_messages }}
    end

    seed
    first, second = Array.new(2) { checked("event")::Event.find(7) }
    [first, second].each { |e| e.schedule_items.load }
    saved = [first, second].zip(%w[質問の時間 片付け]).map { |e, title| e.update(schedule_items_attributes: [{starts_at: "2027-08-21T20:45", title:}]) }
    data[:facts][:two_editors] = {saved:, rows: RowLog.new(ROWS).rows["schedule_items"].select { _1[1] == "7" }}

    # イベントの行をロックしてから更新する場合
    seed
    first, second = Array.new(2) { checked("event")::Event.find(7) }
    [first, second].each { |e| e.schedule_items.load }
    saved = [first, second].zip(%w[質問の時間 片付け]).map do |e, title|
      e.with_lock { e.update(schedule_items_attributes: [{starts_at: "2027-08-21T20:45", title:}]) }
    end
    data[:facts][:locked_editors] = {saved:, errors: second.errors.full_messages}
  end

  SIGNUP = {"accounts" => %w[id email], "reservations" => %w[id account_id name status]}.freeze
  # 送信した値。パスワードは記録しない。
  SITUATIONS = {
    open: {booked: [1, 2], email: "takahashi@example.com", name: "高橋"},
    full: {booked: [1, 2, 3], email: "takahashi@example.com", name: "高橋"},
    blank: {booked: [1, 2], email: "", name: ""},
    twice: {booked: [1], email: "takahashi@example.com", name: "高橋"}
  }.freeze

  # 会員登録と申し込みのフォームを送信し、画面に表示された結果を返す。
  def sign_up(key, input)
    session = ActionDispatch::Integration::Session.new(MemberApp).tap(&:https!)
    session.get "/form"
    session.post "/events/7/signups", params: {key => input, authenticity_token: session.response.body}
    {status: session.response.status, errors: Nokogiri::HTML5(session.response.body).css("li").map(&:text)}
  end

  # 2つのリクエストのSQLを交互に実行する。例外が発生したリクエストは、500のレスポンスとして扱う。
  def sign_up_twice(key, input)
    screens = {}
    jobs = %w[1 2].to_h { |who| [who, -> { screens[who] = sign_up(key, input) }] }
    results = Turns.new(quiet: /SAVEPOINT/).run(jobs)[:results]
    %w[1 2].zip(results).map { |who, result| screens[who] || {status: 500, errors: [result]} }
  end

  # 1回の送信について、前後の行と画面の表示を記録する。
  def stage(label)
    log = RowLog.new(SIGNUP)
    before = log.rows
    {label:, before:, screens: yield, after: log.rows}
  end

  it "会員登録と申し込みを、3つの書き方で保存する" do
    ways = {steps: :signup, transaction: :signup, form: :signup_form}
    data[:signups] = {tables: SIGNUP, sent: SITUATIONS, runs: ways.to_h do |way, key|
      load File.join(HERE, "signup/form/signup_form.rb") if way == :form
      Object.send(:remove_const, :SignupsController) if Object.const_defined?(:SignupsController)
      load File.join(HERE, "signup/#{way}/signups_controller.rb")
      SignupsController.view_paths = [File.join(HERE, way == :form ? "signup/form/views" : "signup/views")]
      [way, SITUATIONS.to_h do |situation, values|
        seed(booked: values[:booked])
        input = {**values.slice(:email, :name), password: PASSWORD}
        stages = case situation
        when :twice then [stage("同時に届いた2つのリクエスト") { sign_up_twice(key, input) }]
        when :full
          first = stage("1回目の送信") { [sign_up(key, input)] }
          Reservation.find_by!(account_id: 3).update!(status: "cancelled")
          [first, stage("森さんのキャンセル後に、2回目の送信") { [sign_up(key, input)] }]
        else [stage("送信") { [sign_up(key, input)] }]
        end
        [situation, stages]
      end]
    end}
  end

  it "保存処理を書く場所を変えて、同じテストを実行する" do
    data[:specs] = %w[nested steps form].to_h do |way|
      # 子プロセスには、この記録のテストも読み込まれている。消してから、対象のテストだけを実行する。
      [way, Trial.run(base: File.join(HERE, "signup", way), spec: File.join(HERE, "signup/signup_spec.rb"),
                      lib: "{account,signup_form,way}.rb") { RSpec.clear_examples }]
    end
  end

  # 残り1席のイベントに森さんが申し込んでいる間に、高橋さんの会員登録と申し込みが届く。
  # 森さんの処理がイベントの行をロックしてから、高橋さんの処理を始める。
  def overlap
    seed(booked: [1, 2])
    locked, started = Queue.new, Queue.new
    mori = Thread.new do
      Event.transaction do
        event = Event.lock.find(7)
        locked << true
        started.pop
        sleep 0.5
        event.reserve!(Account.find(3), "森")
      end
    end
    locked.pop
    takahashi = Thread.new do
      event = Event.find(7)
      started << true
      yield event, {email: "takahashi@example.com", password: PASSWORD}
    rescue Reservation::Conflict
      false
    end
    [mori, takahashi].each(&:join)
    Reservation.confirmed.where(event_id: 7).count
  end

  it "最後の1席への申し込みと、会員登録が重なった場合を調べる" do
    data[:facts][:last_seat] = {
      transaction: overlap { |event, input| Account.transaction { event.reserve!(Account.create!(input), "高橋") } },
      form: overlap { |event, input| SignupForm.new(event:, name: "高橋", **input).save }
    }
    expect(data[:facts][:last_seat]).to eq(transaction: 4, form: 3)
  end

  it "同じメールアドレスで、2つのイベントから同時に登録した場合を調べる" do
    seed
    raised = []
    listen = ->(*, payload) { raised << payload[:exception].first if payload[:exception] }
    forms = [7, 8].map { |id| SignupForm.new(event: Event.find(id), email: "takahashi@example.com", password: PASSWORD, name: "高橋") }
    ActiveSupport::Notifications.subscribed(listen, "sql.active_record") do
      Turns.new(quiet: /SAVEPOINT/).run(%w[A B].zip(forms.map { |form| -> { form.save } }).to_h)
    end
    data[:facts][:two_events] = {raised:, errors: forms.map { |form| form.errors.full_messages }}
    expect(raised).to eq(["ActiveRecord::RecordNotUnique"])
  end

  it "フォームの確認になく、予約のモデルにだけあるルールに違反した場合を調べる" do
    seed
    Reservation.validates :name, length: {maximum: 10}
    form = SignupForm.new(event: Event.find(7), email: "takahashi@example.com", password: PASSWORD, name: "高" * 11)
    data[:facts][:model_rule] = {saved: form.save, errors: form.errors.full_messages, accounts: Account.where(email: form.email).count}
  end
end
