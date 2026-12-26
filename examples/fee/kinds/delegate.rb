require "active_support"
require "active_support/core_ext/module/delegation"
require_relative "table"

#region booking
class Booking
  attr_accessor :kind
  delegate :label, :document, to: :kind

  def initialize(kind) = @kind = kind
end
#endregion

# 委譲した先があるときと、nil のときの結果を出力する。
[KINDS["student"], nil].each do |kind|
  puts Booking.new(kind).document
rescue => e
  puts "#{e.class}: #{e.message}"
end
Optional = Struct.new(:kind) { delegate :document, to: :kind, allow_nil: true }
p Optional.new(nil).document
