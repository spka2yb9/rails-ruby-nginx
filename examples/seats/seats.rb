# frozen_string_literal: true

# 第31章で実行する、残席数の計算と申し込みの処理。
class Event
  #region relation
  has_many :confirmed_reservations, -> { confirmed }, class_name: "Reservation"
  #endregion

  #region seats
  def remaining
    [capacity - reservations.confirmed.count, 0].max
  end

  def full?
    reservations.confirmed.count >= capacity
  end
  #endregion
end

class BookingsController < MemberController
  before_action :require_account

  #region create
  def create
    event = Event.find(params[:event_id])
    return head 409 if event.full?

    input = params.expect(reservation: [:name])
    ticket = event.reservations.create!(account: @account, name: input[:name])
    redirect_to "/reservations/#{ticket.id}", status: :see_other
  end
  #endregion
end
