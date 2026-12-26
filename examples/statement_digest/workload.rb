# frozen_string_literal: true

# 第80章　平日の昼の10分間に、予約サービスが発行するSQL。種類と回数は教材用に決めた。
EVENTS = (101..150).to_a
VIEWERS = 200
POLLS = VIEWERS * 6 * 10 # 募集ページは10秒ごとに残席数を問い合わせる。
WEEK = Time.zone.local(2027, 6, 26)

QUERIES = {
  event: ->(id) { Event.where(id:).limit(1) },
  seats: ->(id) { Reservation.where(event_id: id, status: "confirmed").select("COUNT(*)") },
  roster: ->(id) { Reservation.where(event_id: id).order(:id) },
  report: ->(_) { BookingChange.where(created_at: WEEK..).group(:action).select(:action, "COUNT(*)") }
}.freeze
TIMES = {event: POLLS, seats: POLLS, roster: 60, report: 3}.freeze
CONFIRMATIONS = 25 # 2件の確定が重なり、後から来たほうがイベントの行のロックを待つ。
HELD = 0.08 # 先に来た処理が、ロックを取得してからコミットするまでの秒数

# インデックスを追加する順番。1つずつ追加し、比べた後で削除する。
FIXES = {
  report: [:booking_changes, %i[created_at action]],
  seats: [:reservations, %i[event_id status]]
}.freeze
