# frozen_string_literal: true

# 第41章の実行記録に使うコード。予約をキャンセルする3通りの方法と、イベントの行をロックする受付処理。
class Reservation
  #region read
  def cancel_after_read!(actor)
    raise Conflict unless status == "confirmed"

    transaction do
      update!(status: "cancelled")
      changes_log.create!(action: "cancelled", actor: actor)
    end
  end
  #endregion

  #region condition
  def cancel_if_confirmed!(actor)
    transaction do
      changed = Reservation.where(id: id, status: "confirmed")
                           .update_all(status: "cancelled")
      raise Conflict if changed.zero?

      changes_log.create!(action: "cancelled", actor: actor)
    end
  end
  #endregion

  #region lock
  def cancel_with_lock!(actor)
    with_lock do
      raise Conflict unless status == "confirmed"

      update!(status: "cancelled")
      changes_log.create!(action: "cancelled", actor: actor)
    end
  end
  #endregion
end

class Event
  #region early
  def book_after_reading!(account_id, name)
    transaction do
      account = Account.find(account_id)
      event = Event.lock.find(id)
      raise Reservation::Conflict if event.reservations.confirmed.count >= event.capacity

      event.reservations.create!(account: account, name: name)
    end
  end
  #endregion

  #region first
  def book_after_lock!(account_id, name)
    transaction do
      event = Event.lock.find(id)
      account = Account.find(account_id)
      raise Reservation::Conflict if event.reservations.confirmed.count >= event.capacity

      event.reservations.create!(account: account, name: name)
    end
  end
  #endregion

  #region count
  def book_by_count!(account, name)
    transaction do
      changed = Event.where(id: id).where("booked_count < capacity")
                     .update_all("booked_count = booked_count + 1")
      raise Reservation::Conflict if changed.zero?

      reservations.create!(account: account, name: name)
    end
  end
  #endregion

  #region version
  def book_with_version!(account, name)
    transaction do
      raise Reservation::Conflict if reservations.confirmed.count >= capacity

      update!(booked_count: booked_count + 1)
      reservations.create!(account: account, name: name)
    end
  end
  #endregion
end

class EventsController < MemberController
  before_action :require_account

  def edit
    event = @account.hosted_events.find(params[:id])
    render json: event.slice(:meeting_place, :belongings, :lock_version)
  end

  #region guide
  def update
    event = @account.hosted_events.find(params[:id])
    input = params.expect(event: [:meeting_place, :belongings, :lock_version])
    event.update!(input)
    redirect_to "/events/#{event.id}", status: :see_other
  rescue ActiveRecord::StaleObjectError
    latest = event.reload
    render json: latest.slice(:meeting_place, :belongings, :lock_version), status: :conflict
  end
  #endregion
end
