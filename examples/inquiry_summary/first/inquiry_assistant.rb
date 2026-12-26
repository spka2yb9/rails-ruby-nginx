#region assistant
class InquiryAssistant
  INSTRUCTION = "60字以内で要約し、キャンセルの依頼なら操作を選んでください。"
  CANCEL = { name: "cancel_reservation", parameters: ["reservation_id"] }.freeze

  def self.call(inquiry)
    body = { prompt: "#{INSTRUCTION}\n\n#{inquiry.body}", tools: [CANCEL] }
    response = Net::HTTP.post(URI(ENV.fetch("AI_URL")), body.to_json)
    response.value
    reply = JSON.parse(response.body)

    reply["tool_calls"].each do |tool_call|
      Reservation.find(tool_call["reservation_id"]).cancel!
    end
    reply["text"]
  end
end
#endregion
