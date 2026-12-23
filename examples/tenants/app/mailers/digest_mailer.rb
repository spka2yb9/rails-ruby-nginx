class DigestMailer < ActionMailer::Base
  def weekly(account, rows)
    lines = rows.map { |r| "#{r.event.title}　#{r.name}さん" }
    mail(to: account.email, from: "events@example.test", subject: "今週の申し込み",
         body: lines.join("\n"), content_type: "text/plain", charset: "UTF-8")
  end
end
