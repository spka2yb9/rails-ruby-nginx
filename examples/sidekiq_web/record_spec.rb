# frozen_string_literal: true

require_relative "../notices/setup"
require_relative "../confirmation_job/job"
require "active_support/testing/time_helpers"

ActiveRecord::Base.lease_connection.add_column(:accounts, :operator, :boolean, null: false, default: false)
Account.reset_column_information
MemberApp.routes.disable_clear_and_finalize = true
require_relative "routes"
# /open は、ルートで確認しない場合と比べるためのパス。画面と操作は /sidekiq と同じ。
MemberApp.routes.draw do
  mount Sidekiq::Web => "/open", as: :unguarded
  post "/logins", to: "logins#create"
end
MemberApp.routes.finalize!

PASSWORD = SecureRandom.hex(20)
PEOPLE = {"none" => nil, "member" => "ito@example.test", "operator" => "staff@example.test"}.freeze
PATHS = {"open" => "/open", "guarded" => "/sidekiq"}.freeze
data = {ruby: RUBY_VERSION, rails: Rails.version, sidekiq: Sidekiq::VERSION, visits: [], left: {}}

RSpec.describe "Sidekiqの管理画面を開ける人を限る", order: :defined do
  include ActiveSupport::Testing::TimeHelpers

  before do
    prepare_booking
    Account.find(1).update!(password: PASSWORD)
    Account.create!(id: 5, email: PEOPLE["operator"], password: PASSWORD, operator: true)
    Sidekiq.redis(&:flushall)
    3.times { |i| ConfirmationJob.perform_later(i + 1) }
  end

  def visitor(who)
    ActionDispatch::Integration::Session.new(MemberApp).tap do |session|
      session.post("/logins", params: {email: PEOPLE[who], password: PASSWORD}) if PEOPLE[who]
      expect(session.response.status).to eq(204) if PEOPLE[who]
    end
  end

  def queued = Sidekiq::Queue.new("mailers").size

  it "ログインしていない人、参加者、運営の担当者で、管理画面を開く" do
    PEOPLE.each_key do |who|
      statuses = PATHS.transform_values { |path| visitor(who).get("#{path}/queues/mailers") }
      data[:visits] << {who:, **statuses.transform_keys(&:to_sym)}
    end
    expect(data[:visits].map { |v| v.values_at(:open, :guarded) }).to eq([[200, 404], [200, 404], [200, 200]])
  end

  it "ログインしていない人が、キューのジョブを削除する" do
    PATHS.each do |name, path|
      session = visitor("none")
      session.get("#{path}/queues/mailers")
      token = session.response.body[/name='authenticity_token' value='([^']+)'/, 1]
      session.post("#{path}/queues/mailers", params: {authenticity_token: token, delete: "1"}.compact)
      data[:left][name] = queued
      3.times { |i| ConfirmationJob.perform_later(i + 1) } if queued.zero?
    end
    expect(data[:left]).to eq("open" => 0, "guarded" => 3)
  end

  it "ワーカーを停止した夜に3人が申し込み、翌朝9時に待ち時間を調べる" do
    Sidekiq.redis(&:flushall)
    morning = Time.zone.local(2027, 5, 26, 9)
    [13, 11, 10].each.with_index(1) { |hours, id| travel_to(morning - hours.hours) { ConfirmationJob.perform_later(id) } }
    $stdout = StringIO.new
    travel_to(morning) { load File.join(__dir__, "waiting.rb") }
    data[:waiting] = $stdout.string.strip
    expect(data[:waiting]).to eq("3件、最も古いジョブは780分待っています")
  ensure
    $stdout = STDOUT
  end

  after(:all) { File.write(File.join(__dir__, "records.json"), JSON.pretty_generate(data) + "\n") }
end
