# frozen_string_literal: true

require "open3"
require_relative "setup"
require_relative "../intake/trial"

HERE = __dir__
CHANGES = %w[export digest summary ranking].freeze
data = {**VERSIONS, rosters: [], routes: [], specs: {}, lint: {}, grep: {}, guards: {}, scopes: [], keys: {}, backfill: []}
patch = ->(name) { File.join(HERE, "changes", "#{name}.diff") }

# 子プロセスで実行した結果を、JSONで受け取る。
def apart
  from, to = IO.pipe
  child = fork do
    $VERBOSE = nil
    from.close
    to.write(JSON.generate(yield))
    to.close
    exit!(0)
  end
  to.close
  JSON.parse(from.read, symbolize_names: true).tap { Process.wait(child) }
end

# イベント、予約、団体を参照したSQLだけを、値を入れた形で記録する。
def watch(tables = /FROM (events|reservations|organizations|memberships)/)
  log = []
  note = lambda do |*, payload|
    next if payload[:name] == "SCHEMA" || !payload[:sql].delete("`").match?(tables)
    values = payload[:binds].map { |b| b.respond_to?(:value_for_database) ? b.value_for_database : b }
    log << payload[:sql].delete("`").gsub("?") { ActiveRecord::Base.connection.quote(values.shift) }
                        .gsub(/'\d{4}-\d\d-\d\d [\d:.]+'/, "'2027-07-20 09:00:00'")
  end
  ActiveSupport::Notifications.subscribed(note, "sql.active_record") { yield }
  log
end

# 名簿を開くイベントの検索方法と、操作する人の組み合わせ。
data[:rosters] = apart do
  load File.join(HERE, "app/models/account.rb")
  load File.join(HERE, "app/models/organization.rb")
  load File.join(HERE, "rosters.rb")
  Tables.reset
  MemberApp.routes.disable_clear_and_finalize = true
  MemberApp.routes.draw do
    get "/old/events/:event_id/roster", to: Rosters::ByOrganizer.action(:show)
    get "/role/events/:event_id/roster", to: Rosters::ByRole.action(:show)
    get "/organizations/:organization_id/events/:event_id/check", to: Rosters::ByOrganization.action(:show)
  end
  own = {4 => 1, 6 => 1, 5 => 2}
  [4, 6, 5].flat_map do |who|
    client = Screen.new(who)
    paths = {"organizer" => "/old/events/7/roster", "role" => "/role/events/7/roster",
             "organization" => "/organizations/#{own[who]}/events/7/check"}
    paths["other"] = "/organizations/1/events/7/check" if who == 5
    paths.map do |how, path|
      body = nil
      sql = watch { body = client.get(path) }
      rows = client.response.status == 200 ? JSON.parse(body) : []
      {who:, how:, path: path.sub(%r{\A/(old|role)}, "").sub(/check\z/, "roster"), status: client.response.status, sql:, rows:}
    end
  end
end

# 4つの経路の出力を、修正の前後で記録する。
[false, true].each do |fixed|
  data[:routes] += Dir.mktmpdir do |dir|
    FileUtils.cp_r(File.join(HERE, "app"), dir)
    CHANGES.each { |c| system("git", "apply", patch[c], chdir: dir, exception: true) } if fixed
    apart do
      Dir[File.join(dir, "app/**/*.rb")].sort.each { |f| load f }
      Tables.reset
      Rails.cache = ActiveSupport::Cache::MemoryStore.new
      Screen.new(4).get("/organizations/1/summary")
      photo = Screen.new(5)
      jobs = {
        "export" => -> { CSV.parse(photo.get("/organizations/2/export", event_ids: [8, 7]), headers: true).map(&:fields) },
        "digest" => lambda do
          WeeklyDigestJob.perform_now(5, 2)
          ActionMailer::Base.deliveries.last.body.decoded.force_encoding("UTF-8").lines.map { |l| l.strip.split("　") }
        end,
        "summary" => -> { JSON.parse(photo.get("/organizations/2/summary")).to_a },
        "ranking" => -> { JSON.parse(photo.get("/organizations/2/ranking")).to_a }
      }
      jobs.map do |route, job|
        rows = nil
        sql = watch(/FROM (events|reservations)/) { rows = job.call }
        {route:, fixed:, rows:, sql:}
      end
    end
  end
end

# 同じテストを、修正の前と、4つとも修正した後に実行する。
{before: [], after: CHANGES}.each do |key, names|
  run = {base: HERE, patches: names.map(&patch), lib: "app/**/*.rb"}
  data[:specs][key] = Trial.run(spec: File.join(HERE, "spec/tenants_spec.rb"), **run)
  data[:lint][key] = Trial.run(spec: File.join(HERE, "spec/tenant_queries_spec.rb"), **run) { |dir| Dir.chdir(dir) }.first
end

# 主催者の画面とジョブから、モデル名で始まる検索と、キャッシュを使う行を探す。
[false, true].each do |fixed|
  Dir.mktmpdir do |dir|
    FileUtils.cp_r(File.join(HERE, "app"), dir)
    CHANGES.each { |c| system("git", "apply", patch[c], chdir: dir, exception: true) } if fixed
    out, = Open3.capture2("grep", "-rnE", '\b(Event|Reservation)\.|Rails\.cache', "app/controllers/host", "app/jobs", chdir: dir)
    data[:grep][fixed ? :after : :before] = out.lines.sort.map { |l| l.chomp.sub(/:(\d+): +/, ":\\1: ") }
  end
end

%w[app/models/account app/models/organization app/jobs/weekly_digest_job current guards].each { |f| load File.join(HERE, "#{f}.rb") }

# 書き忘れを防ぐ方法ごとに、同じ間違いを試す。
data[:keys] = apart do
  require_relative "db/add_organization_to_reservations"
  ActiveRecord::Migration.verbose = false
  refused = begin
    ActiveRecord::Schema.define do
      add_column :reservations, :organization_id, :bigint
      add_foreign_key :reservations, :events, column: [:organization_id, :event_id], primary_key: [:organization_id, :id]
    end
  rescue ActiveRecord::StatementInvalid => e
    e.message.lines.first.strip.delete("`")
  end
  ActiveRecord::Schema.define { remove_column :reservations, :organization_id }
  AddOrganizationToReservations.migrate(:up)
  Reservation.reset_column_information
  Tables.reset
  guards = {**Guards::CASES["foreign_key"].transform_values { |code| Guards.try(code) }, lint: Guards.lint("foreign_key")}
  own = Guards.try('Reservation.insert({organization_id: 2, event_id: 8, account_id: 1, name: "伊藤"})')
  [Reservation, Event].each(&:delete_all)
  AddOrganizationToReservations.migrate(:down)
  {refused:, guards:, own:}
end
data[:guards] = %w[where association default_scope].to_h do |method|
  [method, apart do
    Tables.reset
    [Event].each { |m| m.class_eval(Guards::SCOPES["skip"]) } if method == "default_scope"
    results = Guards::CASES[method].to_h do |name, code|
      [name, Current.set(organization: name == "job" ? nil : Organization.find(2)) { Guards.try(code) }]
    end
    {**results, lint: Guards.lint(method)}
  end]
end
data[:scopes] = Guards::SCOPES.map do |name, code|
  {name:, code:, **apart do
    Tables.reset
    Event.class_eval(code)
    {unset: Guards.try("Event.count"), set: Current.set(organization: Organization.find(2)) { Guards.try("Event.count") }}
  end}
end

# 主催者の会員IDだけを持つイベントに、団体を割り当てる。
load File.join(HERE, "lib/organization_backfill.rb")
EVENTS = [[1, "表示テスト", 3, 9], [3, "春の観望会", 40, 8], [7, "夜の天体観測会", 3, 4], [8, "写真教室", 5, 5],
          [12, "流星群の観測会", 300, 4], [13, "星空の撮り方講座", 20, 7]].freeze
ANSWERS = {13 => 2, 3 => 1}.freeze
data[:backfill] = %w[first single asked].map do |rule|
  {rule:, **apart do
    Tables.reset(events: EVENTS, booked: [[7, 1]], members: [[1, 4], [1, 6], [2, 5], [1, 7], [2, 7]])
    Event.where(id: 1).delete_all if rule == "asked"
    before = OrganizationBackfill.viewers(by: :organizer)
    left = rule == "first" ? OrganizationBackfill.run_first : OrganizationBackfill.run
    ANSWERS.each { |id, organization_id| Event.where(id:).update_all(organization_id:) } if rule == "asked"
    error = begin
      Tables.db.execute("ALTER TABLE events MODIFY organization_id BIGINT NOT NULL")
      nil
    rescue ActiveRecord::StatementInvalid => e
      e.message.lines.first.strip
    end
    after = OrganizationBackfill.viewers(by: :organization)
    Tables.db.execute("ALTER TABLE events MODIFY organization_id BIGINT NULL")
    {left:, error:, before:, after:, events: Event.order(:id).pluck(:id, :title, :organizer_id, :organization_id)}
  end}
end

File.write(File.join(HERE, "records.json"), JSON.pretty_generate(data) + "\n")
puts "名簿#{data[:rosters].size}通り、経路#{data[:routes].size}通り、移行#{data[:backfill].size}通りを記録しました"
