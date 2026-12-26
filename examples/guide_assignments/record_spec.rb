# frozen_string_literal: true

require_relative "setup"
require_relative "designs"
require_relative "dependents"
require_relative "edits"
require_relative "overlap_check"
require_relative "overlaps"
require_relative "retiring"

def caught
  yield
rescue StandardError => e
  "#{e.class}: #{RowLog.tidy(e.message)}"
end

data = {ruby: RUBY_VERSION, rails: Rails.version, mysql: DB.select_value("SELECT VERSION()")}

RSpec.describe "イベントに複数の解説員を割り当てる", order: :defined do
  after(:all) { File.write(File.join(__dir__, "records.json"), JSON.pretty_generate(data) + "\n") }

  it "保存する場所を変えて、同じ依頼を実行する" do
    data[:designs] = DESIGNS.to_h do |name, d|
      d[:add].call(DB)
      d[:space].constants.each { |c| d[:space].const_get(c).reset_column_information }
      found = %i[three both fourth].to_h do |request|
        seed
        stage = Stage.new(d[:space])
        stage.play(d[:code][:three]) unless request == :three
        log = RowLog.new(d[:tables])
        seen = log.run { stage.play(d[:code][request]) }
        [request, {code: d[:code][request], before: seen[:start], after: log.rows, pages: stage.pages, error: seen[:error]}.compact]
      end
      d[:drop]&.then { |table, names| names.each { |n| DB.remove_reference(table, n, foreign_key: name == :three ? {to_table: :guides} : true) } }
      [name, {tables: d[:tables], requests: found}]
    end
    seed
    Stage.new(JoinTable).play(SAME[:three])
    data[:guides_sql] = JoinTable::Event.find(7).guides.to_sql.delete("`")
    data[:events_sql] = JoinTable::Guide.find(3).events.to_sql.delete("`")
  end

  # イベント7に3人、写真教室に三浦さんを割り当てる。
  def assign
    seed
    [[7, 1, "lead", 1], [7, 2, "assistant", 2], [7, 3, "assistant", 3], [8, 3, "lead", 1]].each do |event_id, guide_id, role, position|
      GuideAssignment.insert!({event_id:, guide_id:, role:, position:})
    end
  end

  it "編集画面から届いた解説員のIDを受け取る" do
    sent = ActionController::Parameters.new(event: {title: "夏の天体観測会", guide_ids: ["", "1", "2", "4"], capacity: "99"})
    data[:params] = sent.expect(event: [:title, guide_ids: []]).to_h
  end

  it "編集画面からの保存を、3つの書き方で実行する" do
    tables = {"events" => %w[id title], "guide_assignments" => %w[id event_id guide_id role position]}
    data[:edits] = {tables:, runs: EDITS.transform_values do |ways|
      ways.transform_values do |code|
        assign
        stage = Stage.new(Ordered)
        seen = RowLog.new(tables).run { stage.play(code) }
        value = seen.delete(:value)
        {code:, value: [true, false].include?(value) ? value : nil, errors: stage.event.errors.full_messages, **seen,
         page: Event.find(7).guides.map(&:name)}.compact
      end
    end}
    assign
    twice = {unique: caught { Event.find(7).guides << Guide.find(1) }}
    DB.add_index :guide_assignments, :event_id, name: "plain"
    DB.remove_index :guide_assignments, %i[event_id guide_id]
    Event.find(7).guides << Guide.find(1)
    twice[:none] = Event.find(7).guides.map(&:name)
    assign
    DB.add_index :guide_assignments, %i[event_id guide_id], unique: true
    DB.remove_index :guide_assignments, name: "plain"
    data[:twice] = twice
  end

  it "イベントを削除したときに残る行を、設定ごとに調べる" do
    DB.create_table(:guide_notices) { |t| t.bigint :guide_id, null: false; t.string :body, null: false }
    tables = {"events" => %w[id title], "guide_assignments" => %w[id event_id guide_id], "guide_notices" => %w[id guide_id body]}
    draft = [10, "秋の星を見る会（下書き）", "2027-10-02 19:00", "2027-10-02 21:00"]
    arrange = lambda do |people|
      seed(events: [EVENTS[0], draft])
      GUIDES.first(1).each { |id,| GuideAssignment.insert!({event_id: 7, guide_id: id}) }
      more = (GUIDES.size + 1..people).map { |id| {id:, name: "解説員#{id}", specialty: "星座", email: "guide#{id}@example.com"} }
      Guide.insert_all!(more) if more.any?
      GuideAssignment.insert_all!((1..people).map { |id| {event_id: 10, guide_id: id} })
    end
    counts = {}
    data[:removals] = {tables:, runs: FOREIGN_KEYS.to_h do |key, add|
      seed
      DB.remove_foreign_key :guide_assignments, :events if DB.foreign_key_exists?(:guide_assignments, :events)
      add.call(DB)
      [key, SPACES.to_h do |option, space|
        [option, %w[destroy delete].to_h do |method|
          arrange.call(3)
          target = space::Event.find(10)
          seen = RowLog.new(tables).run { target.public_send(method) }
          value = seen.delete(:value)
          errors = target.errors.full_messages
          [method, {result: seen[:error] ? "error" : value ? "deleted" : "refused", errors: errors.presence, **seen}.compact]
        end]
      end]
    end}
    {destroy: :restrict, delete_all: :restrict, none: :cascade}.each do |option, key|
      seed
      DB.remove_foreign_key :guide_assignments, :events if DB.foreign_key_exists?(:guide_assignments, :events)
      FOREIGN_KEYS[key].call(DB)
      counts[option] = [3, 300].to_h do |people|
        arrange.call(people)
        [people, RowLog.new({}).run { SPACES[option]::Event.find(10).destroy }[:steps].count { !_1[:sql].match?(/\A(BEGIN|COMMIT|SELECT|INSERT)/) }]
      end
    end
    data[:counts] = counts
    dump = StringIO.new
    ActiveRecord::SchemaDumper.dump(ActiveRecord::Base.connection_pool, dump)
    data[:schema] = dump.string.lines.map(&:strip).grep(/add_foreign_key "guide_assignments"/)
    DB.remove_foreign_key :guide_assignments, :events
    arrange.call(3)
    Event.where(id: 10).delete_all
    data[:orphan] = caught { GuideAssignment.where(guide_id: 1).order(:id).map { |a| a.event.title } }
    data[:async] = {restrict: 0, none: 1}.to_h do |key, jobs|
      seed
      DB.remove_foreign_key :guide_assignments, :events if DB.foreign_key_exists?(:guide_assignments, :events)
      FOREIGN_KEYS[key].call(DB)
      arrange.call(3)
      result = caught { DependentDestroyAsync::Event.find(10).destroy && "deleted" }
      expect(ActiveJob::Base.queue_adapter.enqueued_jobs.size).to eq(jobs)
      [key, {result:, rows: GuideAssignment.where(event_id: 10).count}]
    end
    seed
    DB.add_foreign_key :guide_assignments, :events
  end

  # 三浦さんは、8月22日の「星図を読む会」も担当する。
  def busy
    id, title, from, to = CHART
    from, to = [from, to].map { Time.zone.parse(_1) }
    Event.insert!({id:, title:, starts_at: from, ends_at: to, closes_at: from - 25.hours, capacity: 10, organizer_id: 4})
    GuideAssignment.insert!({event_id: id, guide_id: 3, role: "lead", position: 1})
  end

  it "同じイベントを指すオブジェクトが1つか2つかを調べる" do
    clock = ->(t) { t.in_time_zone.strftime("%-m/%-d %H:%M") }
    codes = {move: MOVE, list: LIST, create: CREATE}
    from, to = CHART.last(2).map { clock[Time.zone.parse(_1)] }
    data[:overlaps] = {codes:, busy: {title: CHART[1], from:, to:}, ways: OVERLAPS.to_h do |name, space|
      space.constants.each { |c| space.const_get(c).reset_column_information if space.const_get(c).is_a?(Class) }
      runs = codes.to_h do |operation, code|
        assign
        busy
        event, nishikawa = space::Event.find(7), space::Guide.find(1)
        seen = RowLog.new({}).run { space.module_eval("->(event, nishikawa) { #{code}; }").call(event, nishikawa) }
        run = {value: seen[:value], error: seen[:error], sql: seen[:steps].map { _1[:sql] }}.compact
        next [operation, run] unless operation == :move
        other = event.guide_assignments.to_a.last.event
        [operation, {**run, errors: event.errors.full_messages, same: other.equal?(event),
                     event: clock[event.starts_at], other: clock[other.starts_at], row: clock[::Event.find(7).starts_at]}]
      end
      [name, {code: ASSOCIATIONS[name], found: space::Event.reflect_on_association(:guide_assignments).inverse_of&.name, **runs}]
    end}
  end

  it "活動を終えた解説員の残し方を、画面ごとに調べる" do
    DB.add_column :guides, :deleted_at, :datetime
    DB.add_column :guides, :retired_on, :date
    past = [3, "昨年の天体観測会", "2026-08-22 19:00", "2026-08-22 21:00"]
    data[:retiring] = RETIRING.to_h do |name, space|
      space.constants.each { |c| space.const_get(c).reset_column_information }
      columns = %w[id name] + {removed: [], hidden: %w[deleted_at], retired: %w[retired_on]}[name]
      tables = {"guides" => columns, "guide_assignments" => %w[id event_id guide_id]}
      seed(events: [past, EVENTS[0]], guides: [*GUIDES, [5, "石川", "星座"]])
      [[3, 5, 1], [3, 2, 2]].each { |event_id, guide_id, position| GuideAssignment.insert!({event_id:, guide_id:, position:}) }
      seen = RowLog.new(tables).run { space::Guide.find(5).retire! }
      after = RowLog.new(tables).rows
      screens = SCREENS.to_h do |screen, code|
        code = code[name] if code.is_a?(Hash)
        event = space::Event.find(3)
        run = RowLog.new({}).run { space.module_eval("->(event) { #{code} }").call(event) }
        [screen, {code:, value: run[:value], sql: run[:steps].map { _1[:sql] }.grep(/SELECT/)}]
      end
      page = caught { space::GuideAssignment.where(event_id: 3).order(:position).map { |a| a.guide.name } }
      [name, {tables:, before: seen[:start], after:, **screens, found: space::Guide.find_by(email: "guide5@example.com")&.name, page:}]
    end
  end
end
