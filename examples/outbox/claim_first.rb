# frozen_string_literal: true

#region claim
class OutboundMessage
  def claim
    OutboundMessage.where(id:, state: "pending")
                   .update_all("state = 'unknown', attempts = attempts + 1") == 1
  end
end
#endregion

#region job
class DispatchMessagesJob < ApplicationJob
  def perform
    OutboundMessage.where(state: "pending").order(:id).each do |message|
      next unless message.claim

      ReservationMailer.confirmed(message.reservation).deliver_now
      message.update!(state: "sent")
    end
  end
end
#endregion
