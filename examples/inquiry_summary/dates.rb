# frozen_string_literal: true

# 書類から取り出した日付の文字列を、Railsの日付の属性に代入した結果を調べる。
module Dates
  class Venue
    include ActiveModel::Model
    include ActiveModel::Attributes

    attribute :used_on, :date
    validates :used_on, presence: true
  end

  TEXTS = %w[2027-04-01 4/1/2027 令和9年4月1日].freeze

  def self.run
    TEXTS.map do |text|
      venue = Venue.new(used_on: text)
      { text:, value: venue.used_on&.iso8601, valid: venue.valid? }
    end
  end
end
