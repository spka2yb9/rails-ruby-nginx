require "net/smtp"

#region smtp
class SmtpMailbox
  def deliver(to:, text:)
    letter = "To: #{to}\r\n\r\n#{text}\r\n"
    Net::SMTP.start("127.0.0.1", ENV.fetch("SMTP_PORT")) do |smtp|
      smtp.send_message(letter, "booking@events.example.com", to)
    end
  end
end
#endregion

#region screen
class ScreenMailbox
  def deliver(to:, text:) = puts("宛先 #{to}　本文 #{text}")
end
#endregion

#region list
class ListMailbox
  attr_reader :letters

  def initialize = @letters = []
  def deliver(to:, text:) = @letters << [to, text]
end
#endregion
