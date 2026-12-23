module DeliveryService
  def self.post(message, key:)
    mail = message.mail
    text = (mail.text_part || mail).decoded
    Call.json(port, "post", "/v1/messages", {to: mail.to.first, subject: mail.subject, text:}, "Idempotency-Key": key)
  end
end
