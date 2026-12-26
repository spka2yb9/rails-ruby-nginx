# frozen_string_literal: true

require "stringio"
require_relative "boot"
require_relative "data"
require_relative "server"
require_relative "trial"
require_relative "checks"
require_relative "flows"
require_relative "links"
require_relative "codes"
include ActiveSupport::Testing::TimeHelpers

# 記録の中の時刻は、7月20日10時に止める。
START = Time.zone.local(2027, 7, 20, 10)
LOG = StringIO.new
Rails.logger = ActiveSupport::Logger.new(LOG, formatter: ->(_, _, _, m) { "#{m}\n" })
travel_to START
PARTS = {
  flows: -> { Flows.run.merge(token: Tokens.read) },
  exchange: -> { Exchanges.run },
  checks: lambda do
    restore
    {names: Checks::NAMES, trials: Checks.run.transform_values { |rows| rows.map { |r| r[:account] || r[:reason].delete_prefix("JWT::") }.join(" ") }}
  end,
  mistakes: -> { %i[tabs clock rotation notices].index_with { |name| Mistakes.public_send(name) } },
  links: -> { {ways: Links.run, collations: Links.collations} },
  stops: -> { {names: Stops::NAMES, times: Stops::TIMES.keys, results: Stops.run.map { |row| row.values.join(" ") }} },
  codes: -> { %i[rfc windows reuse race relayed recovery guesses].index_with { |name| Codes.public_send(name) } }
}.freeze
records = {versions: {ruby: RUBY_VERSION, rails: Rails.version, puma: Puma::Const::VERSION, jwt: JWT::VERSION::STRING, rotp: Gem.loaded_specs["rotp"].version.to_s}}
wanted = ENV["PARTS"]&.split&.map(&:to_sym) || PARTS.keys
wanted.each { |name| records[name] = PARTS.fetch(name).call }
puts JSON.pretty_generate(records)
