# frozen_string_literal: true

# 名簿に表示する予約の取得方法。#region から #endregion の間を教材に載せる。
READERS = {
  each: ->(event) {
    #region each
    event.reservations.confirmed.order(:id)
    #endregion
  },
  includes: ->(event) {
    #region includes
    event.reservations.confirmed.order(:id)
      .includes(:changes_log)
    #endregion
  },
  actor: ->(event) {
    #region actor
    event.reservations.confirmed.order(:id)
      .includes(changes_log: :actor)
    #endregion
  },
  preload: ->(event) {
    #region preload
    event.reservations.confirmed.order(:id)
      .preload(:changes_log)
    #endregion
  },
  eager_load: ->(event) {
    #region eager_load
    event.reservations.confirmed.order(:id)
      .eager_load(:changes_log)
    #endregion
  },
  joins: ->(event) {
    #region joins
    event.reservations.confirmed.order(:id)
      .joins(:changes_log)
    #endregion
  }
}.freeze

# 名前を変更したことがある人だけに絞り込む取得方法
RENAMED = {
  **%i[includes preload eager_load joins].to_h do |way|
    [way, ->(event) { READERS[way].call(event).where(booking_changes: {action: "renamed"}) }]
  end,
  apart: ->(event) {
    #region apart
    event.reservations.confirmed.order(:id)
      .where(id: BookingChange.where(action: "renamed").select(:reservation_id))
      .preload(:changes_log)
    #endregion
  }
}.freeze

# 必要な値だけを取得する書き方。tickets は event.reservations.confirmed
NEEDS = {
  names: {
    load: ->(tickets) {
      #region names_load
      tickets.map(&:name)
      #endregion
    },
    select: ->(tickets) {
      #region names_select
      tickets.select(:id, :name).map(&:name)
      #endregion
    },
    pluck: ->(tickets) {
      #region names_pluck
      tickets.pluck(:name)
      #endregion
    }
  },
  counts: {
    load: ->(tickets) {
      #region counts_load
      tickets.includes(:changes_log).to_h { |t| [t.id, t.changes_log.size] }
      #endregion
    },
    each: ->(tickets) {
      #region counts_each
      tickets.to_h { |t| [t.id, t.changes_log.count] }
      #endregion
    },
    group: ->(tickets) {
      #region counts_group
      BookingChange.where(reservation_id: tickets.select(:id))
        .group(:reservation_id).count
      #endregion
    }
  },
  any: {
    load: ->(tickets) {
      #region any_load
      BookingChange.where(reservation_id: tickets.select(:id), action: "renamed")
        .to_a.any?
      #endregion
    },
    count: ->(tickets) {
      #region any_count
      BookingChange.where(reservation_id: tickets.select(:id), action: "renamed")
        .count > 0
      #endregion
    },
    exists: ->(tickets) {
      #region any_exists
      BookingChange.where(reservation_id: tickets.select(:id), action: "renamed")
        .exists?
      #endregion
    }
  }
}.freeze
