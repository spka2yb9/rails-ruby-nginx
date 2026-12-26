# frozen_string_literal: true

# 第17章「カラムの暗号化」「暗号化の移行と鍵」で使う、予約のメモを保存する小さなアプリ。
ENV["DATABASE_URL"] = "mysql2://recorder:#{ENV.fetch("LAB_PASSWORD")}@127.0.0.1:#{ENV.fetch("LAB_PORT")}/rails_lab_recording"
require "json"
require "tmpdir"
require "logger"
require "rails"
require "active_record/railtie"
require "action_controller/railtie"
require "action_dispatch/testing/integration"

ROOT = Dir.mktmpdir("note-encryption-")
at_exit { FileUtils.remove_entry(ROOT) }
LOG = StringIO.new
# 記録用の値。実際のアプリでは bin/rails db:encryption:init でランダムな値を作る。
KEYS = {old: "a" * 32, new: "b" * 32}.freeze
OTHER_KEYS = {deterministic_key: "c" * 32, key_derivation_salt: "d" * 32}.freeze

class NoteApp < Rails::Application
  config.root = ROOT
  config.load_defaults 8.1
  config.eager_load = false
  config.secret_key_base = "0" * 64
  config.hosts << "www.example.com"
  config.logger = ActiveSupport::Logger.new(LOG)
  config.colorize_logging = false
  config.action_controller.allow_forgery_protection = false
  config.filter_parameters += [:name, :note]
  {primary_key: KEYS[:old], **OTHER_KEYS}.each { |key, value| config.active_record.encryption[key] = value }
end
NoteApp.initialize!

# 取り直しても同じ記録になるように、毎回変わるIVだけを、暗号化した順番から決める。
module FixedIv
  def generate_iv(cipher, clear_text)
    return super if @deterministic
    @@count = (defined?(@@count) ? @@count : 0) + 1
    OpenSSL::Digest::SHA256.digest("iv-#{@@count}")[0, cipher.iv_len]
  end
end
ActiveRecord::Encryption::Cipher::Aes256Gcm.prepend(FixedIv)

NOTES = [
  ["青木 葵", "双眼鏡を借りたい"],
  ["伊藤", "双眼鏡を借りたい"],
  ["森", "ぜんそくがあるので、吸入器を持って行きます"]
].freeze

ActiveRecord::Schema.verbose = false
ActiveRecord::Schema.define do
  create_table :reservations, force: true do |t|
    t.string :name, null: false
    t.string :note
  end
end
class ApplicationRecord < ActiveRecord::Base
  primary_abstract_class
end
def model_file(name) = "#{__dir__}/models/#{name}.rb"
def raw_notes = ActiveRecord::Base.lease_connection.select_rows("SELECT id, note FROM reservations ORDER BY id")
