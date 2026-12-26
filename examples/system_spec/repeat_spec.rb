# 同じテストのファイルを10回ずつ読み込み、続けて実行する。
require "rails_helper"
require_relative "recorder"
files = %w[now sleep text].map { "spec/system/booking_#{_1}_spec.rb" }
files << "spec/requests/booking_spec.rb" if ENV["SPEED"] == "fast"
files.each { |file| 10.times { load File.expand_path(file) } }
