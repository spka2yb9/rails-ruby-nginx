# frozen_string_literal: true

# 第97章の「外部サービス」の準備。予約、問い合わせのテーブルと、問い合わせを開く画面を用意する。
ENV["RAILS_ENV"] ||= "test"
require "bundler/setup"
require "rails"
require "active_record/railtie"
require "active_job/railtie"
require "action_controller/railtie"
require "action_dispatch/testing/integration"
require "json"
require "net/http"

class InquiryApp < Rails::Application
  config.root = ENV.fetch("APP_ROOT")
  config.eager_load = false
  config.secret_key_base = "0" * 64
  config.hosts.clear
  config.consider_all_requests_local = false
  config.action_dispatch.show_exceptions = :all
  config.active_job.queue_adapter = :test
  config.logger = Logger.new(IO::NULL)
end
InquiryApp.initialize!
InquiryApp.routes.draw { get "/inquiries/:id", to: "inquiries#show" }

ActiveRecord::Schema.verbose = false
ActiveRecord::Schema.define do
  create_table(:accounts, force: true) { |t| t.string :name, :email }
  create_table(:reservations, force: true) do |t|
    t.references :account
    t.string :status, null: false, default: "confirmed"
  end
  create_table(:inquiries, force: true) do |t|
    t.references :account
    t.text :body, null: false
    t.string :summary
  end
end

class ApplicationRecord < ActiveRecord::Base
  primary_abstract_class
end
class Account < ApplicationRecord
  has_many :reservations
end
class Reservation < ApplicationRecord
  belongs_to :account
  def cancel! = update!(status: "cancelled")
end
class Inquiry < ApplicationRecord
  belongs_to :account
end
class ApplicationController < ActionController::Base; end
class ApplicationJob < ActiveJob::Base; end
