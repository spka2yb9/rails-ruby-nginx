require "net/http"

module DeliveryService
  mattr_accessor :port

  #region mails
  MAILS = {
    "confirmed" => ->(reservation) { ReservationMailer.confirmed(reservation) },
    "reminder" => ->(reservation) { ReservationMailer.reminder(reservation) }
  }.freeze
  #endregion

  #region post
  def self.post(message, key:)
    mail = MAILS.fetch(message.kind).call(message.reservation)
    body = {to: mail.to.first, subject: mail.subject, text: mail.text_part.decoded}
    call("/v1/messages", body, "Idempotency-Key" => key)
  end
  #endregion

  def self.call(path, body, headers)
    request = Net::HTTP::Post.new(path, {"Content-Type" => "application/json", **headers})
    request.body = JSON.generate(body)
    Net::HTTP.start("127.0.0.1", port, open_timeout: 1, read_timeout: 1) { |http| http.request(request) }
  end
end
