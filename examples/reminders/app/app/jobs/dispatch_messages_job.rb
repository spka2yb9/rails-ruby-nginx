class DispatchMessagesJob < ApplicationJob
  def perform
    OutboundMessage.where(state: %w[pending unknown]).order(:id).each do |message|
      message.dispatch if message.due?
    end
  end
end
