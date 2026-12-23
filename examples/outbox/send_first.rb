# frozen_string_literal: true

#region job
class DispatchMessagesJob < ApplicationJob
  def perform
    OutboundMessage.where(state: "pending").order(:id).each do |message|
      ReservationMailer.confirmed(message.reservation).deliver_now
      message.update!(state: "sent", attempts: message.attempts + 1)
    end
  end
end
#endregion
