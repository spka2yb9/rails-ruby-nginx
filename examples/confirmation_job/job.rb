# frozen_string_literal: true

#region job
class ApplicationJob < ActiveJob::Base
end

class ConfirmationJob < ApplicationJob
  queue_as :mailers

  def perform(reservation_id)
    reservation = Reservation.find(reservation_id)
    return unless reservation.status == "confirmed"

    ReservationMailer.confirmed(reservation).deliver_now
  end
end
#endregion

# 引数の渡し方を比べるための、修正前のジョブ。
#region copied
class CopiedJob < ApplicationJob
  queue_as :mailers

  def perform(email, name, reservation_id)
    CopiedMailer.confirmed(email, name, reservation_id).deliver_now
  end
end
#endregion

class UncheckedJob < ApplicationJob
  queue_as :mailers

  #region unchecked
  def perform(reservation_id)
    reservation = Reservation.find(reservation_id)
    ReservationMailer.confirmed(reservation).deliver_now
  end
  #endregion
end

class ObjectJob < ApplicationJob
  queue_as :mailers
  def perform(reservation) = ReservationMailer.confirmed(reservation).deliver_now
end

class CopiedMailer < ApplicationMailer
  def confirmed(email, name, reservation_id)
    mail(to: email, subject: "予約を受け付けました（予約番号#{reservation_id}）") { |f| f.text { render plain: "#{name} 様" } }
  end
end

# 申し込みを受け付けるコントローラー。確認メールはジョブで送信する。
class QueuedConfirmationsController < ActionController::Base
  #region create
  def create
    event = Event.find(params[:event_id])
    reservation = BookingIntake.call(event:, account:, name: params[:name], source: "web")
    ConfirmationJob.perform_later(reservation.id)
    redirect_to "/reservations/#{reservation.id}", status: :see_other
  end
  #endregion

  private

  def account = Account.find(params[:account_id])
end
