# frozen_string_literal: true

require_relative "../notices/setup"

ActiveRecord::Schema.define do
  #region table
  create_table :mail_stops do |t|
    t.string :email, null: false
    t.string :reason, null: false # bounced、complained、unsubscribed
    t.datetime :created_at, null: false
    t.index %i[email reason], unique: true
  end
  #endregion
end

class ApplicationRecord < ActiveRecord::Base
  self.abstract_class = true
end

#region stop
class MailStop < ApplicationRecord
  # 宛先が存在しない場合と、迷惑メールとして報告された場合は、どのメールも送信しない。
  def self.covers?(email, news:)
    reasons = where(email:).pluck(:reason)
    reasons.intersect?(%w[bounced complained]) ||
      (news && reasons.include?("unsubscribed"))
  end
end

class ApplicationMailer
  before_deliver { throw :abort if MailStop.covers?(message.to.first, news: news?) }

  private

  def news? = false
end
#endregion

#region receive
class DeliveryNotice
  def self.receive(notice)
    case notice
    in {notificationType: "Bounce",
        bounce: {bounceType: "Permanent", bouncedRecipients: people}}
      stop(people, "bounced")
    in {notificationType: "Complaint", complaint: {complainedRecipients: people}}
      stop(people, "complained")
    else
      # 受信トレイがいっぱいの場合など、一時的なエラーでは送信を止めない。
    end
  end

  def self.stop(people, reason)
    people.each do |person|
      MailStop.create_or_find_by!(email: person[:emailAddress], reason:)
    end
  end
end
#endregion

#region news
class Account
  generates_token_for :unsubscribe
end

class NewsMailer < ApplicationMailer
  default from: "天体観測会のお知らせ <news@news.events.example.com>"

  def upcoming(account, event)
    @event = event
    @url = unsubscribe_url(token: account.generate_token_for(:unsubscribe))
    headers["List-Unsubscribe"] = "<#{@url}>"
    headers["List-Unsubscribe-Post"] = "List-Unsubscribe=One-Click"
    mail(to: account.email, subject: "次のイベント「#{event.title}」のお知らせ")
  end

  private

  def news? = true
end
#endregion

class ApplicationController < ActionController::Base; end unless defined?(ApplicationController)

#region unsubscribe
class UnsubscribesController < ApplicationController
  # メールソフトが送信するPOSTには、CSRFトークンが付いていない。
  skip_forgery_protection only: :create
  before_action do
    @account = Account.find_by_token_for(:unsubscribe, params[:token])
    head :not_found unless @account
  end

  # 「お知らせを停止する」ボタンを表示する。
  def show
  end

  def create
    MailStop.create_or_find_by!(email: @account.email, reason: "unsubscribed")
    render plain: "お知らせのメールを停止しました"
  end
end
#endregion

# 修正前。リンクを開いただけで停止する。
class DraftUnsubscribesController < UnsubscribesController
  #region draft
  def show
    MailStop.create_or_find_by!(email: @account.email, reason: "unsubscribed")
    render plain: "お知らせのメールを停止しました"
  end
  #endregion
end
