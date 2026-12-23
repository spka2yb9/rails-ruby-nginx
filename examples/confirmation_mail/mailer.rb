# frozen_string_literal: true

#region mailer
class ApplicationMailer < ActionMailer::Base
  default from: "天体観測会の受付 <booking@events.example.com>"
end

class ReservationMailer < ApplicationMailer
  def confirmed(reservation)
    @reservation = reservation
    @event = reservation.event
    mail(
      to: reservation.account.email,
      subject: "#{@event.title}の予約を受け付けました（予約番号#{reservation.id}）"
    )
  end
end
#endregion

# 修正前のメーラー。日時、リンク、宛先のどれか1つに誤りがある。
class DraftMailer < ApplicationMailer
  def time(reservation) = draft(reservation, "time")
  def link(reservation) = draft(reservation, "link")

  #region together
  def called_off(event)
    @event = event
    emails = event.reservations.confirmed.map { |r| r.account.email }
    mail(to: emails, subject: "#{event.title}を中止します")
  end
  #endregion

  private

  def draft(reservation, name)
    @reservation, @event = reservation, reservation.event
    mail(to: reservation.account.email, subject: "予約を受け付けました", template_name: name)
  end
end

class EventMailer < ApplicationMailer
  #region each
  def called_off(reservation)
    @event = reservation.event
    mail(to: reservation.account.email, subject: "#{@event.title}を中止します")
  end
  #endregion
end

class ConfirmationsController < ActionController::Base
  skip_forgery_protection

  #region create
  def create
    event = Event.find(params[:event_id])
    reservation = BookingIntake.call(event:, account:, name: params[:name], source: "web")
    ReservationMailer.confirmed(reservation).deliver_now
    redirect_to "/reservations/#{reservation.id}", status: :see_other
  end
  #endregion

  private

  def account = Account.find(params[:account_id])
end
