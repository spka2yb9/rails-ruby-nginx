# frozen_string_literal: true

# 架空の図書館の予約サイトの記録から、4つの指標を計算する。記録の付け方を変えた場合も計算する。
require "csv"
require "json"
require "time"
require_relative "deploy_metrics"

WEEKS = 4
FIRST = {"before" => "2026-11-30", "after" => "2027-05-31"}.transform_values { Date.parse(it) }.freeze
STAGES = %w[committed opened approved merged deployed].freeze

rows = CSV.read("#{__dir__}/library.csv", headers: true).map do |row|
  year = row["period"] == "before" ? 2026 : 2027
  row.to_h.to_h { |k, v| [k, k == "period" || v.nil? ? v : Time.parse("#{year}-#{v}")] }
end
deploys_of = lambda do |list|
  list.group_by { it["deployed"] }.map { |at, changes| Deploy.new(at, changes.map { it["committed"] }, changes[0]["recovered"]) }
end
# 中身のない変更を、毎週4回デプロイしたことにする。コミットから反映まで50分。
padding = lambda do |period|
  WEEKS.times.flat_map { |week| [0, 1, 2, 3].map { |day| (FIRST[period] + week * 7 + day).to_time + 9 * 3600 } }
    .map { |at| Deploy.new(at, [at - 50 * 60], nil) }
end
measure = lambda do |deploys|
  metrics = DeployMetrics.new(deploys, weeks: WEEKS)
  {deploys: deploys.size, frequency: metrics.frequency, lead_hours: (metrics.lead_time / 3600.0).round(1),
   failed: deploys.count(&:failed?), failure_rate: metrics.failure_rate.round(2), recovery_minutes: metrics.recovery_time&./(60)&.round}
end

data = %w[before after].to_h do |period|
  list = rows.select { it["period"] == period }
  real = deploys_of.(list)
  [period, {
    changes: list.size,
    calendar: real.map { |d| {day: (d.finished_at.to_date - FIRST[period]).to_i, changes: d.commits.size, failed: d.failed?} },
    ways: {
      plain: measure.(real),
      padded: measure.(real + padding.(period)),
      hidden: measure.(real.map { |d| d.failed? && d.recovered_at - d.finished_at <= 30 * 60 ? d.with(recovered_at: nil) : d })
    },
    outage_minutes: real.select(&:failed?).sum { (it.recovered_at - it.finished_at) / 60 }.round,
    # 変更1件あたりの平均。どこで時間がかかっているかを調べる。
    stages: STAGES.each_cons(2).map { |from, to| (list.sum { it[to] - it[from] } / list.size / 3600.0).round(1) }
  }]
end
puts JSON.generate(data)
