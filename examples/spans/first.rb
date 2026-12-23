# frozen_string_literal: true

# Rubyを起動した直後に、同じ処理を5回続けて計測する。Railsは使わない。
require "json"
require_relative "names"
require_relative "roster"
Ticket = Struct.new(:id, :name)
tickets = lab_names(300).map.with_index(1) { |name, id| Ticket.new(id, name) }
def clock = Process.clock_gettime(Process::CLOCK_MONOTONIC)
puts Array.new(5) { start = clock; TalliedRoster.new(tickets).marks; ((clock - start) * 1000).round(2) }.to_json
