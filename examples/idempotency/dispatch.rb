# frozen_string_literal: true

class ApplicationJob < ActiveJob::Base
end

#region due
class OutboundMessage
  # 0〜4回送信した後に、次の送信まで空ける時間。5回送信したら、自動では再送しない。
  WAITS = [0, 1, 5, 30, 120].map(&:minutes).freeze

  def due?
    wait = WAITS[attempts]
    wait && updated_at <= wait.ago && reservation.event.starts_at.future?
  end
end
#endregion

#region dispatch
class DispatchMessagesJob < ApplicationJob
  def perform
    OutboundMessage.where(state: %w[pending unknown]).order(:id).each do |message|
      message.dispatch if message.due?
    end
  end
end
#endregion

#region retry
class ConfirmationJob < ApplicationJob
  queue_as :mailers
  retry_on Errno::ECONNREFUSED, Net::OpenTimeout, Net::SMTPServerBusy,
           wait: :polynomially_longer, attempts: 5 do |job, error|
    id = job.arguments.first
    Rails.logger.error("予約番号#{id}の確認メールを送信できません #{error.class}")
  end

  def perform(reservation_id)
    reservation = Reservation.find(reservation_id)
    ReservationMailer.confirmed(reservation).deliver_now
  end
end
#endregion
