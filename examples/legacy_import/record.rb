# frozen_string_literal: true

require_relative "setup"
extend ActiveSupport::Testing::TimeHelpers

data = {**VERSIONS, csv: OldSystem::COUNTS, patterns: {}, runs: {}, undo: {}, people: {}}
moved = LegacyRow.where.not(record_id: nil)
read = ->(dir, name) { CSV.read(File.join(dir, "#{name}.csv"), headers: true) }

# 集計画面の数、移した数、理由を付けて移さなかった数を並べる。
def compare(old, organization, moved)
  now = Time.current
  bookings = organization.reservations
  refused = LegacyRow.where(record_id: nil)
  status = old.bookings.to_h { |b| [b[:no], b[:status]] }
  left = refused.where(kind: "booking").pluck(:old_id).group_by { |no| {"取消" => :cancelled, "保留" => :held}.fetch(status[no], :active) }
  new = {events: organization.events.count, upcoming: organization.events.where("starts_at > ?", now).count,
         members: moved.where(kind: "member").count, active: bookings.confirmed.count,
         cancelled: bookings.where(status: "cancelled").count, held: 0, paid: moved.sum(:paid_amount)}
  out = {events: refused.where(kind: "event").count, upcoming: 0, members: refused.where(kind: "member").count,
         active: left[:active].to_a.size, cancelled: left[:cancelled].to_a.size, held: left[:held].to_a.size,
         paid: refused.sum(:paid_amount)}
  old.totals(now).to_h { |name, count| [name, {old: count, moved: new[name], refused: out[name], gap: new[name] + out[name] - count}] }
end

# 前のシステムの番号で1行ずつ比べ、違う値になった行を項目ごとに数える。
def differences(dir, old, read, moved)
  found = Hash.new { |h, k| h[k] = {count: 0, sample: nil} }
  note = lambda do |key, no, before, after|
    found[key][:count] += 1
    found[key][:sample] ||= [no, before, after]
  end
  events = moved.where(kind: "event").to_h { |r| [r.old_id, Event.find(r.record_id).starts_at] }
  old.events.zip(read[dir, "events"]) do |event, row|
    after = events[event[:no]]&.to_date
    note[event[:date] ? "day" : "undecided", event[:no], row["開催日"], after.to_s] if after && after != event[:date]
  end
  kept = moved.where(kind: "booking").index_by(&:old_id)
  tickets = Reservation.where(id: kept.values.map(&:record_id)).index_by(&:id)
  old.bookings.zip(read[dir, "bookings"]) do |booking, row|
    entry = kept[booking[:no]] or next
    note["paid", booking[:no], row["入金額"], entry.paid_amount] if entry.paid_amount != booking[:paid]
    status = tickets[entry.record_id].status
    note["status", booking[:no], row["状態"], status] if status != LegacyImport::STATUS[booking[:status]]
  end
  found
end

reasons = -> { LegacyRow.where(record_id: nil).order(:id).group_by { |r| [r.kind, r.reason] }.map { |(kind, reason), list| {kind:, reason:, count: list.size, sample: list.first.old_id} } }
import = lambda do |code, organization, dir|
  started = Process.clock_gettime(Process::CLOCK_MONOTONIC)
  code.new(organization, dir).run
  (Process.clock_gettime(Process::CLOCK_MONOTONIC) - started).round(1)
end

old = OldSystem.new
Dir.mktmpdir do |dir|
  old.write(dir)
  # 数字を9に置き換えて、書き方の種類を数える。本文に載せるコードを、ファイル名と列名だけ変えて実行する。
  code = File.read(File.join(__dir__, "patterns.rb"))
  data[:patterns] = [%w[bookings 入金額], %w[events 開催日], %w[bookings 状態]].to_h do |name, column|
    [column, Dir.chdir(dir) { eval(code.sub("bookings", name).sub("入金額", column)) }]
  end

  # 1回目のリハーサル
  travel_to(Time.zone.local(2027, 8, 3, 13)) do
    organization = Satoyama.reset
    seconds = import[FirstImport, organization, dir]
    data[:runs][:first] = {seconds:, numbers: compare(old, organization, moved), wrong: differences(dir, old, read, moved), reasons: reasons[]}
  end

  # 2回目のリハーサル。パスワードのハッシュは、本番環境と同じ設定で計算する。
  travel_to(Time.zone.local(2027, 8, 5, 13)) do
    organization = Satoyama.reset
    before = Satoyama.others(organization)
    ActiveModel::SecurePassword.min_cost = false
    seconds = import[LegacyImport, organization, dir]
    ActiveModel::SecurePassword.min_cost = true
    added = moved.where(kind: "member", added: true).count
    data[:runs][:second] = {seconds:, numbers: compare(old, organization, moved), wrong: differences(dir, old, read, moved), reasons: reasons[]}
    accounts = moved.where(kind: "member").distinct.count(:record_id)
    loans = organization.reservations.where.not(loan_item: nil)
    # 移した予約のうち、これから開く観察会で、変換できない備考が書かれている行。里山クラブに一覧を渡す。
    coming = moved.where(kind: "booking", record_id: organization.reservations.where("starts_at > ?", Time.current).select(:id)).pluck(:old_id)
    others = read[dir, "bookings"].select { |row| row["備考"] && coming.include?(row["番号"]) && !LegacyImport::LOANS.key?(row["備考"]) }
    data[:people] = {accounts:, added:, known: accounts - added, mails: ActionMailer::Base.deliveries.size,
                     notes: {csv: read[dir, "bookings"].count { |row| row["備考"] }, past: loans.where(events: {starts_at: ..Time.current}).count,
                             loans: loans.where("starts_at > ?", Time.current).count, others: others.size},
                     candidates: old.members.select { |m| m[:email] }.group_by { |m| m.values_at(:name, :tel) }
                                    .count { |_, list| list.uniq { |m| m[:email].strip.downcase }.size > 1 }}
    # もう一度実行しても行が増えないことと、取り消すと移行の前に戻ることを確かめる。ほかの2つの団体のデータも比べる。
    size = -> { [Event, Account, Reservation, LegacyRow].to_h { |m| [m.table_name, m.count] } }
    imported = size[]
    LegacyImport.new(organization, dir).run
    again = size[]
    same = Satoyama.others(organization) == before
    LegacyImport.new(organization, dir).undo!
    data[:undo] = {imported:, again:, undone: size[], others_kept: same && Satoyama.others(organization) == before}
  end

  # 9月6日に移し、1週間後のCSVで同じコードをもう一度実行する。
  organization = nil
  travel_to(Time.zone.local(2027, 9, 6, 13)) do
    organization = Satoyama.reset
    import[LegacyImport, organization, dir]
  end
  old.one_week_later!
  old.write(dir)
  travel_to(Time.zone.local(2027, 9, 13, 19, 20)) do
    seconds = import[LegacyImport, organization, dir]
    data[:runs][:twice] = {seconds:, numbers: compare(old, organization, moved), wrong: differences(dir, old, read, moved), reasons: reasons[]}
  end
end

File.write(File.join(__dir__, "records.json"), JSON.pretty_generate(data) + "\n")
puts JSON.generate(data)
