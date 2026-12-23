# frozen_string_literal: true

# 第32章で実行する申し込み処理。バリデーションだけの実装と、ユニーク制約を使う実装を比べる。
class Event
  #region book
  def book!(account, name)
    find_booking(account) || reservations.create!(account: account, name: name)
  rescue ActiveRecord::RecordNotUnique
    find_booking(account) || raise
  end

  def find_booking(account)
    reservations.confirmed.find_by(account: account)
  end
  #endregion
end

class CheckedBookingsController < MemberController
  before_action :require_account

  def create
    event = Event.find(params[:event_id])
    input = params.expect(reservation: [:name])
    ticket = event.reservations.create!(account: @account, name: input[:name])
    redirect_to "/reservations/#{ticket.id}", status: :see_other
  end
end

class BookingsController < MemberController
  before_action :require_account

  #region create
  def create
    event = Event.find(params[:event_id])
    input = params.expect(reservation: [:name])
    ticket = event.book!(@account, input[:name])
    redirect_to "/reservations/#{ticket.id}", status: :see_other
  end
  #endregion
end
