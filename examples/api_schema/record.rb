# frozen_string_literal: true

# アプリのレスポンスと仕様書の組み合わせを変えて、同じrequestスペックを2通りの確認の方法で実行する。
require "tmpdir"
require_relative "../intake/setup"
require "rspec/rails"
require "committee/rails"
ActiveRecord::Migration.verbose = false
ActiveRecord::Schema.define do
  create_table :api_clients do |t|
    t.string :name, null: false
    t.string :token_digest, index: {unique: true}
    t.references :organizer, null: false, foreign_key: {to_table: :accounts}
  end
end
load File.join(__dir__, "../intake/gathered/booking_intake.rb")
%w[reservation api_client base_controller api_reservations_controller].each { |f| require_relative "../public_api/#{f}" }
# 第47章で追加した受付の停止。
BookingIntake.singleton_class.prepend(Module.new do
  def call(event:, **)
    raise Reservation::Closed, "paused" if event.reload.paused?
    super
  end
end)
MemberApp.routes.disable_clear_and_finalize = true
MemberApp.routes.draw do
  namespace(:api) { namespace(:v1) { resources(:events, only: []) { resources :reservations, only: [:create] } } }
end
MemberApp.routes.finalize!

HERE = __dir__
TOKEN = ApiClient.create!(name: "市民講座の案内サイト", organizer_id: 4).issue_token!
# 予約できたときのレスポンスに加える変更。
CHANGES = {
  "none" => ->(ticket) { ticket },
  "rename" => ->(ticket) { {"reservation_id" => ticket["id"], **ticket.except("id")} },
  "type" => ->(ticket) { ticket.merge("id" => ticket["id"].to_s) },
  "newcode" => ->(ticket) { ticket },
  "add" => ->(ticket) { ticket.merge("source" => "api") }
}.freeze
class Api::V1::ReservationsController
  class_attribute :change
  after_action do
    body = JSON.parse(response.body)
    response.body = JSON.generate("reservation" => change[body["reservation"]]) if response.status == 201
  end
end

# 本文に載せる範囲の印を除き、アプリに置いたときと同じパスで読ませる。
def source_of(name) = File.read("#{HERE}/#{name}").lines.grep_v(/^\s*#(end)?region/).join
SPEC_FILE = source_of("openapi.yaml")
# 受付の停止を追加したときに、仕様書も直した状態。
UPDATED = SPEC_FILE.sub(/^( +)- full\n/) { "#{$&}#{$1}- paused\n" }
raise "仕様書を更新できません" if UPDATED == SPEC_FILE
SOURCE = source_of("reservations_spec.rb")
CHECKS = {
  "status" => SOURCE.gsub(/assert_response_schema_confirm\((\d+)\)/) { "expect(response).to have_http_status(#{$1})" },
  "schema" => SOURCE
}.freeze

RSpec.configure do |config|
  config.add_setting :committee_options
  config.committee_options = {schema_path: "docs/openapi.yaml"}
  config.include Committee::Rails::Test::Methods, type: :request
  config.include(Module.new do
    def app = MemberApp
    def token = TOKEN
    def event = Event.find(7)
  end, type: :request)
  config.before do
    reset_events
  end
  config.after { BODIES[RSpec.current_example.description] = response.body }
end
BODIES = {}

def run_spec(source)
  File.write("spec/requests/reservations_spec.rb", source)
  RSpec.clear_examples
  RSpec.configuration.output_stream = out = StringIO.new
  RSpec::Core::Runner.run(%w[spec/requests/reservations_spec.rb --no-color --order defined], StringIO.new, out)
  puts out.string if ENV["RAW"]
  RSpec.world.all_examples.map do |example|
    error = example.execution_result.exception
    {name: example.description, error: error&.class&.name, message: error&.message&.strip&.delete_prefix("#{Dir.pwd}/")}
  end
end

data = {**VERSIONS, committee: Gem.loaded_specs["committee"].version.to_s, committee_rails: Gem.loaded_specs["committee-rails"].version.to_s, runs: []}
Dir.mktmpdir do |app|
  Dir.chdir(app) do
    FileUtils.mkdir_p(%w[docs spec/requests])
    CHANGES.each do |change, body|
      File.write("docs/openapi.yaml", change == "newcode" ? SPEC_FILE : UPDATED)
      Api::V1::ReservationsController.change = body
      CHECKS.each do |check, source|
        results = run_spec(source).each { |r| r[:body] = JSON.pretty_generate(JSON.parse(BODIES.fetch(r[:name]))) }
        data[:runs] << {change:, check:, results:}
      end
    end
  end
end

text = JSON.pretty_generate(data) + "\n"
raise "トークンが記録に残っています" if text.include?(TOKEN)
raise "マシンのパスが記録に残っています" if text.match?(%r{/tmp|/home})
File.write(File.join(HERE, "records.json"), text)
puts "APIのレスポンスと仕様書の照合を記録しました"
