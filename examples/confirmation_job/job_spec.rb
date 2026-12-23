# frozen_string_literal: true

# 第43章のテスト。環境変数 BROKEN に名前を指定すると、バグのあるコードに差し替えて実行する。
ENV.delete("REDIS_URL")
require_relative "../notices/boot"
require_relative "job"
require "rspec/rails"
load File.join(__dir__, "broken/#{ENV["BROKEN"]}.rb") if ENV["BROKEN"]

ActiveJob::Base.queue_adapter = :test
ActionMailer::Base.delivery_method = :test

RSpec.describe "申し込みと確認メール", type: :request do
  self.use_transactional_tests = true

  let(:event) { Event.find(7) }
  before { ActionMailer::Base.deliveries.clear }

  def apply(account_id = 1) = post("/later/7", params: {account_id:, name: "伊藤"})

  #region enqueued
  it "申し込むと、予約番号を渡したジョブを1件エンキューする" do
    expect { apply }.to have_enqueued_job(ConfirmationJob)
      .with(an_instance_of(Integer)).on_queue("mailers").once
  end
  #endregion

  #region performed
  it "ジョブを実行すると、本人に確認メールを送信する" do
    perform_enqueued_jobs { apply }

    mail = ActionMailer::Base.deliveries.sole
    expect(mail.to).to eq(["ito@example.test"])
    expect(mail.subject).to include("予約番号#{Reservation.last.id}")
  end
  #endregion

  #region cancelled
  it "ジョブの実行前にキャンセルした予約には、メールを送信しない" do
    apply
    Reservation.last.update!(status: "cancelled")

    perform_enqueued_jobs

    expect(ActionMailer::Base.deliveries).to be_empty
  end
  #endregion

  #region refused
  it "満席で予約できないときは、ジョブをエンキューしない" do
    event.update!(capacity: 0)

    expect { apply }.not_to have_enqueued_job
  end
  #endregion
end
