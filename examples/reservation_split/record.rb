# frozen_string_literal: true

require_relative "setup"
require_relative "../boundaries/apart"
%w[words scopes notify transfers notes].each { |name| require_relative name }

BookingApp.accounts(304)
travel_to at(7, 22, 14)
PARTS = {
  words: -> { Words.run },
  scopes: -> { {runs: Scopes.run, limited: Scopes.limited, touched: Scopes.touched} },
  notify: -> { {runs: Notify.run, repeated: Notify.repeated, added: Notify.added} },
  transfers: -> { Transfers.run },
  notes: -> { Notes.run }
}.freeze
wanted = ENV["PARTS"]&.split&.map(&:to_sym) || PARTS.keys
records = {versions: VERSIONS, **wanted.index_with { |name| PARTS.fetch(name).call }}
if ENV["PARTS"]
  puts JSON.pretty_generate(records)
else
  File.write(File.join(__dir__, "records.json"), JSON.pretty_generate(records) + "\n")
  puts "言葉の3つの数え方、範囲#{records[:scopes][:runs].size}通り、伝え方#{records[:notify][:runs].size}通り、振り替え#{records[:transfers].size}通りを記録しました"
end
