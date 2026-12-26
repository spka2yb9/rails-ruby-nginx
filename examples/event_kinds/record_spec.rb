# frozen_string_literal: true

require_relative "setup"
require_relative "../intake/trial"

HERE = __dir__
APPS = %i[enum sti has_one delegated json].freeze
data = {ruby: RUBY_VERSION, rails: Rails.version, mysql: DB.select_value("SELECT VERSION()")}

# 例外を、クラスと最初の1行にして返す。
def failure(error)
  {class: error.class.name, message: RowLog.tidy(error.message).lines.first.strip}
end

def attempt
  {value: yield}
rescue StandardError, NotImplementedError => e
  {error: failure(e)}
end

# 方法ごとに、イベントを1件保存する。
SAVE = {
  enum: ->(id, e, kind) { insert(:events, {**basics(id, e), kind:, **e.slice(*VENUE_KEYS, *STREAM_KEYS)}) },
  sti: ->(id, e, kind) { insert(:events, {**basics(id, e), type: "#{kind.camelize}Event", **e.slice(*VENUE_KEYS, *STREAM_KEYS)}) },
  json: ->(id, e, kind) { insert(:events, {**basics(id, e), kind:, details: e.slice(*VENUE_KEYS, *STREAM_KEYS).to_json}) },
  has_one: lambda do |id, e, kind|
    insert(:events, basics(id, e))
    kind == "venue" ? insert(:venue_details, {event_id: id, **e.slice(*VENUE_KEYS)}) : insert(:stream_details, {event_id: id, **e.slice(*STREAM_KEYS)})
  end,
  delegated: lambda do |id, e, kind|
    kind == "venue" ? insert(:venue_details, e.slice(*VENUE_KEYS)) : insert(:stream_details, e.slice(*STREAM_KEYS))
    detail_id = DB.select_value("SELECT LAST_INSERT_ID()")
    insert(:events, {**basics(id, e), detail_type: kind == "venue" ? "VenueDetail" : "StreamDetail", detail_id:})
  end
}.freeze
def save_all(app, streams: {})
  VENUES.each { |id, e| SAVE[app].call(id, e, "venue") }
  streams.each { |id, e| SAVE[app].call(id, e, "online") }
  DB.execute("ALTER TABLE events AUTO_INCREMENT = 21") if streams.empty?
end

ONE = %w[id title kind place rain_contact join_url recording_until].freeze
TABLES = {
  enum: {"events" => ONE},
  sti: {"events" => ONE.map { _1 == "kind" ? "type" : _1 }},
  has_one: {"events" => %w[id title], "venue_details" => %w[id event_id place rain_contact],
            "stream_details" => %w[id event_id join_url recording_until]},
  delegated: {"events" => %w[id title detail_type detail_id], "venue_details" => %w[id place rain_contact],
              "stream_details" => %w[id join_url recording_until]},
  json: {"events" => %w[id title kind details]}
}.freeze

RSpec.describe "種類の違うイベントの保存方法を選ぶ", order: :defined do
  after(:all) { File.write(File.join(HERE, "records.json"), JSON.pretty_generate(data) + "\n") }

  it "1つのテーブルに保存し、確認する場所を変える" do
    fields = 'title: "オンライン星空案内", starts_at: Time.zone.local(2027, 9, 4, 20)'
    codes = {
      good: %(kind: "online",\n  join_url: "https://meet.example/a1", recording_until: "2027-09-30"),
      blank: %(kind: "online",\n  join_url: "", recording_until: "2027-09-30"),
      switch: %(Event.where(id: 8).update_all(kind: "online"))
    }
    app = File.join(HERE, "apps/enum")
    data[:guards] = {columns: TABLES[:enum], runs: %i[none model check].to_h do |guard|
      fresh_events
      migrate(File.join(app, "db/1_add_kind_to_events.rb"))
      save_all(:enum)
      migrate(File.join(app, "db/2_add_kind_checks_to_events.rb")) if guard == :check
      load_files(models(app)) do
        Event.clear_validators! if guard == :none
        [guard, codes.to_h do |operation, code|
          DB.execute("ALTER TABLE events AUTO_INCREMENT = 21")
          DB.transaction do
            record = nil
            seen = RowLog.new(TABLES[:enum]).run do
              next Event.where(id: 8).update_all(kind: "online") if operation == :switch

              record = eval("Event.new(#{fields}, #{code})", binding, __FILE__, __LINE__)
              record.save
            end
            shown = operation == :switch ? code : "event = Event.new(\n  title: \"オンライン星空案内\", #{code}, …\n)\nevent.save"
            after = RowLog.new(TABLES[:enum]).rows
            run = {code: shown, before: seen[:start], after:, value: seen[:value], error: seen[:error],
                   errors: record&.errors&.full_messages}.compact
            raise ActiveRecord::Rollback unless (@kept = [operation, run]).nil?
          end
          @kept
        end]
      end
    end}
    load_files(models(app)) do
      # ここまでの繰り返しで、events にはCHECK制約がある。空文字は受け付ける。
      blank = {kind: "online", join_url: "", recording_until: "2027-09-30"}
      data[:enum] = {
        blank: attempt { DB.transaction { Event.where(id: 8).update_all(blank).tap { raise ActiveRecord::Rollback } }; "saved" },
        sql: Event.online.to_sql.delete("`"),
        validated: Event.new(kind: "phone").tap(&:validate).errors[:kind],
        plain: attempt { Class.new(ApplicationRecord) { self.table_name = "events"; enum :kind, {venue: "venue", online: "online"} }.new(kind: "phone") }
      }
    end
  end

  it "条件に合わない行が残っていると、CHECK制約を追加できない" do
    app = File.join(HERE, "apps/enum")
    fresh_events
    migrate(File.join(app, "db/1_add_kind_to_events.rb"))
    save_all(:enum)
    DB.execute("UPDATE events SET kind = 'online' WHERE id = 8")
    data[:enum][:existing] = attempt { migrate(File.join(app, "db/2_add_kind_checks_to_events.rb")) }
  end

  it "enum に配列を渡すと、並び順の番号が保存される" do
    DB.create_table(:enum_samples, force: true) { |t| t.integer :kind }
    sample = ->(*kinds) { Class.new(ApplicationRecord) { self.table_name = "enum_samples"; enum :kind, kinds } }
    id = sample.(:venue, :online).create!(kind: :online).id
    data[:enum][:array] = {stored: DB.select_value("SELECT kind FROM enum_samples"), read: sample.(:venue, :visit, :online).find(id).kind}
    DB.drop_table(:enum_samples)
  end

  it "種類ごとの文章を、case と子クラスで分ける" do
    visit = {title: "出前の星空教室", at: "2027-10-06 10:00", place: "青空小学校", rain_contact: "電話"}
    data[:messages] = %i[case sti].to_h do |way|
      app = way == :case ? :enum : :sti
      fresh_events
      migrate(*Dir[File.join(HERE, "apps/#{app}/db/1_*.rb")])
      save_all(app)
      SAVE[app].call(23, visit, "visit")
      load_files(models(File.join(HERE, "messages/#{way}"))) do
        found = Event.find(23)
        texts = if way == :case
          view = Object.new.extend(EventsHelper)
          {join: attempt { view.how_to_join(found) }, reminder: attempt { view.reminder(found) }, raising: attempt { view.reminder_or_raise(found) }}
        else
          {join: attempt { found.how_to_join }, reminder: attempt { found.reminder }}
        end
        photo = Event.find(8)
        column = way == :case ? "kind" : "type"
        code = way == :case ? 'photo.update(kind: "online")' : 'photo.update(type: "OnlineEvent")'
        seen = RowLog.new(TABLES[app]).run { photo.instance_eval(code.delete_prefix("photo.")) }
        after = RowLog.new(TABLES[app]).rows
        switched = {code:, columns: TABLES[app], before: seen[:start], after:, value: seen[:value], errors: photo.errors.full_messages}
        DB.execute("UPDATE events SET #{column} = '#{way == :case ? "venue" : "VenueEvent"}' WHERE id = 8")
        link = attempt { MemberApp.routes.url_helpers.polymorphic_path(Event.find(8)) }
        link[:error][:message] = link[:error][:message][/\A.*?'[^']+'/] if link[:error]
        run = {class: found.class.name, texts:, switched:, link:}
        if way == :sti
          become = Event.find(8).becomes!(OnlineEvent)
          run[:becomes] = {value: become.save, errors: become.errors.full_messages}
          run[:sql] = OnlineEvent.all.to_sql.delete("`")
          Object.class_eval("class WebinarEvent < OnlineEvent; end", __FILE__, __LINE__)
          run[:loaded] = OnlineEvent.all.to_sql.delete("`")
          DB.execute("UPDATE events SET type = 'PhoneEvent' WHERE id = 8")
          run[:unknown] = attempt { Event.find(8) }
        end
        [way, run]
      end
    end
  end

  it "種類ごとのテーブルに分け、一覧と削除を調べる" do
    codes = {
      blank: {
        has_one: "detail = StreamDetail.new(event_id: 8, recording_until: \"2027-09-30\")\ndetail.save(validate: false)",
        delegated: "detail = StreamDetail.new(recording_until: \"2027-09-30\")\ndetail.save(validate: false)"
      },
      list: "events = Event.order(:starts_at)\nevents.map { |event| [event.title, event.how_to_join] }",
      preload: {
        has_one: "events = Event.includes(:venue_detail).order(:starts_at)\nevents.map { |event| [event.title, event.how_to_join] }",
        delegated: "events = Event.includes(:detail).order(:starts_at)\nevents.map { |event| [event.title, event.how_to_join] }"
      },
      delete: "Event.find(21).delete"
    }
    data[:details] = %i[has_one delegated].to_h do |app|
      fresh_events
      migrate(*Dir[File.join(HERE, "apps/#{app}/db/*.rb")].sort)
      save_all(app, streams: STREAMS)
      load_files(models(File.join(HERE, "apps/#{app}"))) do
        runs = codes.to_h do |operation, code|
          code = code[app] if code.is_a?(Hash)
          DB.transaction do
            seen = RowLog.new(TABLES[app]).run { eval(code, binding, __FILE__, __LINE__) }
            after = RowLog.new(TABLES[app]).rows
            sql = seen[:steps].map { _1[:sql] }.grep_v(/\A(BEGIN|COMMIT|ROLLBACK|SAVEPOINT|RELEASE)/)
            @kept = [operation, {code:, before: seen[:start], after:, value: (seen[:value] if %i[list preload].include?(operation)), error: seen[:error], sql:}.compact]
            raise ActiveRecord::Rollback
          end
          @kept
        end
        [app, {columns: TABLES[app], runs:}]
      end
    end
  end

  it "JSONカラムに保存し、登録、打ち間違い、日付、検索を調べる" do
    fresh = "Event.create!(\n  title: \"望遠鏡の工作教室\", kind: \"workshop\",\n  material_fee: 1200, belongings: \"はさみ\", …\n)"
    tables = {columns: {"events" => %w[id title kind join_url recording_until]}, json: TABLES[:json], index: {"events" => %w[id title kind details recording_date]}}
    data[:storages] = %i[columns json index].to_h do |storage|
      fresh_events
      if storage == :columns
        migrate(File.join(HERE, "apps/enum/db/1_add_kind_to_events.rb"))
        DB.add_index :events, :recording_until
        SAVE[:enum].call(21, STREAMS[21], "online")
      else
        DB.add_column :events, :kind, :string, null: false, default: "venue"
        DB.add_column :events, :details, :json, null: false
        migrate(File.join(HERE, "storages/add_recording_date.rb")) if storage == :index
        SAVE[:json].call(21, STREAMS[21], "online")
      end
      ActiveRecord::Base.connection_pool.schema_cache.clear!
      load_files([File.join(HERE, "storages/#{storage == :columns ? "columns" : "json"}.rb")]) do
        log = RowLog.new(tables[storage])
        seen = log.run do
          Event.create!(title: "望遠鏡の工作教室", kind: "workshop", material_fee: 1200, belongings: "はさみ", starts_at: Time.zone.local(2027, 10, 9, 13))
          nil
        end
        runs = {fresh: {code: fresh, before: seen[:start], after: log.rows, error: seen[:error]}.compact}
        Event.where.not(id: 21).delete_all
        typo = storage == :columns ? "event.join_ulr = \"https://meet.example/c3\"\nevent.save!" : "event.details[\"join_ulr\"] = \"https://meet.example/c3\"\nevent.save!"
        event = Event.find(21)
        seen = log.run { eval(typo, binding, __FILE__, __LINE__); nil }
        runs[:typo] = {code: typo, before: seen[:start], after: log.rows, error: seen[:error], read: Event.find(21).join_url}.compact
        runs[:typo][:error][:message] = runs[:typo][:error][:message][/\A.*?'[^']+'/] if runs[:typo][:error]
        accessor = attempt { Event.find(21).join_ulr = "https://meet.example/c3" }[:error]
        runs[:typo][:accessor] = accessor[:class]
        column = storage == :index ? "recording_date" : "recording_until"
        expired = "event.#{column} < Date.new(2027, 10, 1)"
        event = Event.find(21)
        runs[:expired] = {code: expired, value: event.public_send(column).inspect, class: event.public_send(column).class.name,
                          **attempt { eval(expired, binding, __FILE__, __LINE__) }.then { |r| r.key?(:value) ? {answer: r[:value]} : r }}
        # 1,000件のうち、10月1日以降も公開する録画は10件。
        Event.delete_all
        rows = (1..1000).map do |n|
          date = n <= 10 ? "2027-10-#{format("%02d", n)}" : "2027-09-#{format("%02d", n % 30 + 1)}"
          at = Time.zone.local(2027, 9, 1).utc.to_fs(:db)
          storage == :columns ? "('動画#{n}', '#{at}', 'online', 'https://meet.example/#{n}', '#{date}')" : "('動画#{n}', '#{at}', 'online', '#{{join_url: "https://meet.example/#{n}", recording_until: date}.to_json}')"
        end
        DB.execute("INSERT INTO events (title, starts_at, kind, #{storage == :columns ? "join_url, recording_until" : "details"}) VALUES #{rows.join(", ")}")
        DB.execute("ANALYZE TABLE events").to_a
        search = {columns: "Event.where(recording_until: Date.new(2027, 10, 1)..)",
                  json: "Event.where(\"details->>'$.recording_until' >= ?\", \"2027-10-01\")",
                  index: "Event.where(recording_date: Date.new(2027, 10, 1)..)"}[storage]
        relation = eval(search, binding, __FILE__, __LINE__)
        leaf = DB.select_value("EXPLAIN ANALYZE #{relation.to_sql}").lines.last
        runs[:search] = {code: search, found: relation.count, read: Float(leaf[/actual time=\S+ rows=(\S+)/, 1]).to_i, sql: relation.to_sql.delete("`")}
        Event.delete_all
        bad = attempt do
          insert(:events, {**basics(24, STREAMS[21]), kind: "online", **(storage == :columns ? {join_url: "x", recording_until: "来週"} : {details: {recording_until: "来週"}.to_json})})
          true
        end
        [storage, {columns: tables[storage], runs:, bad:}]
      end
    end
  end

  STREAM = 'join_url: "https://meet.example/c3", recording_until: "2027-10-31"'
  CONVERT = {
    enum: "photo.update!(kind: \"both\",\n              #{STREAM})",
    sti: "both = photo.becomes!(BothEvent)\nboth.update!(#{STREAM})",
    has_one: "photo.create_stream_detail!(\n  #{STREAM}\n)",
    delegated: <<~RUBY.chomp,
      old = photo.detail
      both = BothDetail.new(
        place: old.place, rain_contact: old.rain_contact,
        #{STREAM}
      )
      photo.update!(detail: both)
      old.destroy!
    RUBY
    json: "photo.update!(kind: \"both\",\n              #{STREAM})"
  }.freeze

  USED = <<~SQL.chomp
    SELECT kind, COUNT(*) AS total, COUNT(place) AS place,
           COUNT(join_url) AS join_url
    FROM events
    GROUP BY kind
    ORDER BY kind;
  SQL

  # バリデーションを通らないSQLで、不正な値を保存する。nil は、その方法では起きないこと。
  def wrong(app)
    base = {title: "確認用", starts_at: "2027-09-01 00:00:00"}
    venue = {place: "公民館", rain_contact: "電話"}
    stream = {join_url: "https://meet.example/z9", recording_until: "2027-10-31"}
    late = stream.merge(recording_until: "来週")
    single = lambda do |column, names|
      put = ->(name, values) { -> { insert(:events, {**base, column => name, **values}) } }
      {place: put[names[0], venue.except(:place)], url: put[names[1], stream.except(:join_url)], date: put[names[1], late],
       kind: put[names[3], venue], both: put[names[2], venue.merge(stream.except(:join_url))], detail: nil}
    end
    parent = -> { insert(:events, base); DB.select_value("SELECT LAST_INSERT_ID()") }
    case app
    when :enum then single[:kind, %w[venue online both phone]]
    when :sti then single[:type, %w[VenueEvent OnlineEvent BothEvent PhoneEvent]]
    when :json
      put = ->(kind, details) { -> { insert(:events, {**base, kind:, details: details.to_json}) } }
      {place: put["venue", venue.except(:place)], url: put["online", stream.except(:join_url)], date: put["online", late],
       kind: put["phone", venue], both: put["both", venue.merge(stream.except(:join_url))], detail: put["venue", {}]}
    when :has_one
      {place: -> { insert(:venue_details, {event_id: parent.call, **venue.except(:place)}) },
       url: -> { insert(:stream_details, {event_id: parent.call, **stream.except(:join_url)}) },
       date: -> { insert(:stream_details, {event_id: parent.call, **late}) }, kind: nil,
       both: -> { id = parent.call; insert(:venue_details, {event_id: id, **venue}); insert(:stream_details, {event_id: id, **stream.except(:join_url)}) },
       detail: parent}
    when :delegated
      {place: -> { insert(:venue_details, venue.except(:place)) }, url: -> { insert(:stream_details, stream.except(:join_url)) },
       date: -> { insert(:stream_details, late) }, kind: -> { insert(:events, {**base, detail_type: "PhoneDetail", detail_id: 1}) },
       both: -> { insert(:both_details, venue.merge(stream.except(:join_url))) },
       detail: -> { insert(:events, {**base, detail_type: "StreamDetail", detail_id: 999}) }}
    end
  end

  it "同時開催を追加し、変更する量と、DBが拒否する値を比べる" do
    data[:changes] = APPS.to_h do |app|
      patch = File.join(HERE, "changes/#{app}.patch")
      Dir.mktmpdir("kinds-") do |dir|
        FileUtils.cp_r(File.join(HERE, "apps/#{app}/."), dir)
        fresh_events
        old = Dir[File.join(dir, "db/*.rb")].sort
        migrate(*old)
        save_all(app, streams: STREAMS)
        rows = RowLog.new(TABLES[app]).rows
        _, status = Open3.capture2e("git", "apply", patch, chdir: dir)
        raise "#{app}.patch を適用できません" unless status.success?

        migrate(*(Dir[File.join(dir, "db/*.rb")].sort - old))
        tables = app == :delegated ? {**TABLES[app], "both_details" => %w[id place rain_contact join_url recording_until]} : TABLES[app]
        moved = RowLog.new(TABLES[app]).rows != rows
        load_files(models(dir)) do
          photo = Event.find(8)
          before = Event.joinable_online.order(:id).pluck(:id)
          log = RowLog.new(tables)
          seen = log.run { eval(CONVERT[app], binding, __FILE__, __LINE__); nil }
          data[:used] = DB.select_all(USED).then { |found| {sql: USED, columns: found.columns, rows: found.rows.map { |r| r.map(&:to_s) }} } if app == :enum
          run = {code: CONVERT[app], columns: tables, before: seen[:start], after: log.rows, error: seen[:error],
                 shown: Event.find(8).how_to_join, online: [before, Event.joinable_online.order(:id).pluck(:id)]}.compact
          refused = wrong(app).transform_values do |save|
            next "none" unless save

            result = nil
            DB.transaction do
              result = attempt { save.call; "saved" }
              raise ActiveRecord::Rollback
            end
            result[:error] || "saved"
          end
          [app, {files: Trial.numstat(patch), moved:, convert: run, wrong: refused}]
        end
      end
    end
  end
end
