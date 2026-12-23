# frozen_string_literal: true

# ログイン中のユーザーの名前を、3つの場所に保存して比較する。
module Viewer
  class << self
    attr_accessor :shared
  end
  WRITE = { "shared" => ->(v) { self.shared = v }, "thread" => ->(v) { Thread.current[:name] = v }, "current" => ->(v) { Current.account_name = v } }.freeze
  READ = { "shared" => -> { shared }, "thread" => -> { Thread.current[:name] }, "current" => -> { Current.account_name } }.freeze
end
