class ApplicationMailer < ActionMailer::Base
  default from: "天体観測会の受付 <booking@events.example.com>"
  before_deliver { throw :abort if MailStop.covers?(message.to.first, news: false) }
end
