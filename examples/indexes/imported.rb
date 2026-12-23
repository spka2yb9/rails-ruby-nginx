# frozen_string_literal: true

class Reservation
  #region search
  scope :imported_since, ->(time) do
    where(source: "csv", created_at: time..).order(created_at: :desc, id: :desc)
  end
  #endregion

  #region cursor
  scope :older_than, ->(ticket) do
    where(created_at: ..ticket.created_at)
      .where("created_at < ? OR id < ?", ticket.created_at, ticket.id)
  end
  #endregion
end

PAGES = {
  offset: ->(number, _last) {
    #region offset
    Reservation.where(source: "csv").order(created_at: :desc, id: :desc)
      .limit(20).offset((number - 1) * 20)
    #endregion
  },
  cursor: ->(_number, last) {
    #region cursor_page
    Reservation.where(source: "csv").order(created_at: :desc, id: :desc)
      .older_than(last).limit(20)
    #endregion
  },
  time_only: ->(_number, last) {
    #region time_only
    Reservation.where(source: "csv").order(created_at: :desc, id: :desc)
      .where(created_at: ...last.created_at).limit(20)
    #endregion
  },
  pair: ->(_number, last) {
    Reservation.where(source: "csv").order(created_at: :desc, id: :desc)
      .where("(created_at, id) < (?, ?)", last.created_at, last.id).limit(20)
  }
}.freeze
