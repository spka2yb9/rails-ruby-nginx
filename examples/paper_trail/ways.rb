# frozen_string_literal: true

# 画面を使わずに、予約番号3を取り消す書き方。
module Ways
  module_function

  def console
    #region console
    ticket = Reservation.find(3)
    ticket.update!(status: "cancelled")
    #endregion
  end

  def named
    #region named
    PaperTrail.request(whodunnit: "田中") do
      ticket = Reservation.find(3)
      ticket.update!(status: "cancelled")
    end
    #endregion
  end

  def columns
    #region columns
    ticket = Reservation.find(3)
    ticket.update_columns(status: "cancelled")
    #endregion
  end

  def all
    #region all
    Reservation
      .where(id: 3)
      .update_all(status: "cancelled")
    #endregion
  end

  # 支払い期限を過ぎた予約を、毎日午前2時に取り消す処理。
  def expire
    #region expire
    Reservation
      .where(status: "confirmed", paid_on: nil)
      .where(due_on: ..Date.yesterday)
      .update_all(status: "cancelled")
    #endregion
  end

  def delete
    #region delete
    ticket = Reservation.find(3)
    ticket.delete
    #endregion
  end

  def reify
    #region reify
    version = PaperTrail::Version
      .where(item_type: "Reservation", item_id: 3, event: "destroy")
      .last
    version.reify.save!
    #endregion
  end
end
