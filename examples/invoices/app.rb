# frozen_string_literal: true

# 第58章「請求書と消費税」で使うモデル。記録を作るスクリプトと、別のプロセスで実行するRSpecの両方が読み込む。
require "active_record"
require "active_support/all"

Time.zone = "Tokyo"
ActiveRecord::Base.establish_connection(
  adapter: "mysql2", host: "127.0.0.1", port: Integer(ENV.fetch("LAB_PORT")), username: "recorder",
  password: ENV.fetch("LAB_PASSWORD"), database: "rails_lab_recording"
)
class ApplicationRecord < ActiveRecord::Base
  self.abstract_class = true
end
class Customer < ApplicationRecord
  has_many :usages
end
# 観測会を開いた日に、渡した品目と数
class Usage < ApplicationRecord
  belongs_to :customer
end
require_relative "price"
require_relative "invoice"
require_relative ENV["TAX_CODE"] if ENV["TAX_CODE"]
