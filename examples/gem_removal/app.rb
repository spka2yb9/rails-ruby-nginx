# frozen_string_literal: true

# 1つのディレクトリのアプリを起動し、テストか画面の結果をJSONで返す。 ruby app.rb <ディレクトリ> <spec|page> [gemの名前]
ENV["RAILS_ENV"] = "test"
require "bundler/setup"
require "rails"
require "active_record/railtie"
require "action_controller/railtie"
require "action_dispatch/testing/integration"
require "json"
DIRECTORY, KIND, GEM_NAME = ARGV
require GEM_NAME if GEM_NAME

class LoanApp < Rails::Application
  config.root = File.expand_path(DIRECTORY, __dir__)
  config.eager_load = false
  config.secret_key_base = "0" * 64
  config.hosts.clear
  config.consider_all_requests_local = false
  config.action_dispatch.show_exceptions = :all
  config.action_controller.include_all_helpers = true
  config.logger = Logger.new($stderr, formatter: proc { |*, message| "#{message}\n" })
  config.log_level = :fatal
end
class ApplicationRecord < ActiveRecord::Base
  primary_abstract_class
end
class ApplicationController < ActionController::Base; end
LoanApp.initialize!
# ways/ のアプリには書き方の違うファイルだけを置いたので、モデルはここで用意する。
class Loan < ApplicationRecord; end unless File.exist?(Rails.root.join("app/models/loan.rb"))
LoanApp.routes.draw do
  resources(:loans, only: :index) { resource :slip, only: :show }
end
ActiveRecord::Schema.verbose = false
ActiveRecord::Schema.define do
  create_table(:loans, force: true) do |t|
    t.string :borrower, :item, null: false
    t.date :due_on, null: false
  end
end

if KIND == "spec"
  require "rspec/core"
  results = []
  # rspec-rails の request spec で使える get と response の代わり。
  requests = Module.new do
    def browser = @browser ||= ActionDispatch::Integration::Session.new(Rails.application)
    delegate :get, :response, to: :browser
  end
  RSpec.configure do |c|
    c.include requests
    c.before { Loan.delete_all }
    c.after { |e| results << { name: e.description, ok: e.exception.nil?, status: response&.status } }
  end
  RSpec::Core::Runner.run([File.join(__dir__, "spec.rb")], File.open(IO::NULL, "w"), File.open(IO::NULL, "w"))
  puts JSON.generate(results)
else
  Loan.create!(id: 1, borrower: "伊藤", item: "双眼鏡A", due_on: "2027-09-04")
  browser = ActionDispatch::Integration::Session.new(Rails.application)
  browser.get("/loans")
  puts JSON.generate(status: browser.response.status, html: browser.response.body[/<ul>.*<\/ul>/m].to_s.gsub(/\s*\n\s*/, ""))
end
