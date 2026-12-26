# frozen_string_literal: true

require_relative "../confirmation_job/job"

# お知らせのメール。停止の手続きは第54章の mail_stops にあり、ここでは送信にかかる時間だけを調べる。
class NewsMailer < ApplicationMailer
  def upcoming(account, event)
    mail(to: account.email, subject: "次のイベント「#{event.title}」のお知らせ") { |f| f.text { render plain: event.title } }
  end
end

#region news
class NewsJob < ApplicationJob
  queue_as :mailers

  def perform(account_id, event_id)
    account = Account.find(account_id)
    event = Event.find(event_id)
    NewsMailer.upcoming(account, event).deliver_now
  end
end
#endregion

# 比べるために、1件のジョブで何人分も送信する。
#region batch
class NewsBatchJob < ApplicationJob
  queue_as :bulk

  def perform(account_ids, event_id)
    event = Event.find(event_id)
    Account.where(id: account_ids).each do |account|
      NewsMailer.upcoming(account, event).deliver_now
    end
  end
end
#endregion
