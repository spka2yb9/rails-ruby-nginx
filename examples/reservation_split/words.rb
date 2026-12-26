# frozen_string_literal: true

# 同じ11件の申し込みを、3人がそれぞれの意味で数える。
module Words
  # 予約番号の順に、予約のステータスと決済のステータス。nil は、当日に現金で支払う人。
  ROWS = [%w[confirmed paid], ["confirmed", nil], %w[cancelled refunded], %w[confirmed paid], %w[confirmed paid], ["confirmed", nil],
          %w[cancelled refund_pending], %w[confirmed paid], %w[confirmed paid], %w[held processing], %w[held processing]].freeze

  module_function

  def prepare
    Tables.reset
    ROWS.each.with_index(1) do |(status, state), id|
      ticket = Reservation.create!(id:, event_id: 15, account_id: id, name: NAMES[id], status:, held_until: (at(7, 22, 14, 10) if status == "held"))
      ticket.payments.create!(amount: 500, state:, idempotency_key: "key-#{id}") if state
    end
  end

  def queries(event)
    #region queries
    seats = event.reservations.holding_seat
    money = Payment.where(reservation: event.reservations,
                          state: %w[paid refund_pending])
    people = event.reservations.confirmed
    #endregion
    {seats:, money:, people:}
  end

  def run
    prepare
    found = queries(Event.find(15))
    counted = found.transform_values do |rows|
      ids = rows.map { |row| row.try(:reservation_id) || row.id }.sort
      {ids:, count: rows.count, sql: sql_of { rows.count }}
    end
    counted[:money][:amount] = found[:money].sum(:amount)
    {rows: Reservation.order(:id).map { |r| {id: r.id, name: r.name, status: r.status, payment: r.payments.first&.state} }, counted:}
  end

  # 発行されたSQLを、値を埋め込んだ形で返す。
  def sql_of
    list = []
    note = lambda do |event|
      next if event.payload[:name].in?(%w[SCHEMA TRANSACTION])

      values = event.payload[:binds].map(&:value_for_database)
      list << event.payload[:sql].delete("`").gsub("?") { ActiveRecord::Base.connection.quote(values.shift) }
    end
    ActiveSupport::Notifications.subscribed(note, "sql.active_record") { yield }
    list.sole
  end
end
