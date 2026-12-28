# frozen_string_literal: true

# 第92章。前のシステムに保存されていた値を移し、前と同じパスワードでログインできるかを調べる。
require "bundler/setup"
require "active_record"
require "bcrypt"
require "json"

ActiveRecord::Base.establish_connection(
  adapter: "mysql2", host: "127.0.0.1", port: Integer(ENV.fetch("LAB_PORT")),
  username: "recorder", password: ENV.fetch("LAB_PASSWORD"), database: "rails_lab_recording"
)
ActiveRecord::Schema.verbose = false
ActiveRecord::Schema.define do
  create_table :accounts do |t|
    t.string :email, null: false, index: {unique: true}
    t.string :password_digest, null: false
    t.boolean :md5_password, null: false, default: false
  end
end

class ApplicationRecord < ActiveRecord::Base
  self.abstract_class = true
end
require_relative "account"
# 第13章で決めたパスワードの長さ
Account.validates :password, length: {minimum: 15}, allow_nil: true

# PHPのマニュアルの password_hash のページに載っている値。元のパスワードは rasmuslerdorf。
PHP = "$2y$12$4Umg0rCJwMswRw/l.SwHvuQV01coP0eWmGzd61QH2RvAOMANUBGC."
WORD = "rasmuslerdorf"
MD5 = Digest::MD5.hexdigest(WORD)
data = {rails: ActiveRecord.version.to_s, bcrypt: Gem.loaded_specs["bcrypt"].version.to_s, logins: {}}

RSpec.describe "前のシステムのパスワードを引き継ぐ", order: :defined do
  before { Account.delete_all }

  def import(stored) = Account.create_with(password_from(stored)).find_or_create_by!(email: "kato@example.test")

  def login(password)
    account = Account.authenticate_by(email: "kato@example.test", password:)
    account ? "ログインできる" : "ログインできない"
  rescue BCrypt::Errors::InvalidHash => e
    e.class.name
  end

  {"$2y$" => PHP, "$2b$" => PHP.sub("$2y$", "$2b$"), "$2a$" => PHP.sub("$2y$", "$2a$")}.each do |prefix, stored|
    it "#{prefix}で始まる60文字の値は、そのまま照合できる" do
      expect(stored.length).to eq(60)
      import(stored)
      data[:logins][prefix] = [login(WORD), login("#{WORD}1")]
      expect(data[:logins][prefix]).to eq(%w[ログインできる ログインできない])
      expect(Account.last).to have_attributes(password_digest: stored, md5_password: false)
    end
  end

  it "MD5の値から作った会員は、前のパスワードでだけログインできる" do
    import(MD5)
    before = Account.last.password_digest
    # MD5の値を知っている人が、その値を入力してもログインできない。
    wrong = [login(MD5), login("#{WORD}1")]
    expect([wrong, Account.last.password_digest]).to eq([%w[ログインできない ログインできない], before])

    first = login(WORD)
    expect(Account.last).to have_attributes(md5_password: false)
    expect(BCrypt::Password.new(Account.last.password_digest)).to be_is_password(WORD)
    data[:logins]["md5"] = [first, login(WORD), login(MD5)]
    expect(data[:logins]["md5"]).to eq(%w[ログインできる ログインできる ログインできない])
  end

  it "authenticateは上書きしたメソッドを呼び出さない" do
    import(MD5)
    data[:alias] = [Account.last.authenticate(WORD), Account.last.authenticate_password(WORD).class.name]
    expect(data[:alias]).to eq([false, "Account"])
  end

  it "MD5の値をそのまま保存すると、ログインで例外が発生する" do
    Account.insert!({email: "kato@example.test", password_digest: MD5})
    data[:logins]["md5_as_is"] = [login(WORD)]
    expect(data[:logins]["md5_as_is"]).to eq(["BCrypt::Errors::InvalidHash"])
  end

  it "形の分からない値では、前のパスワードでログインできない" do
    import("pbkdf2$1000$abc")
    expect(login(WORD)).to eq("ログインできない")
  end

  after(:all) { File.write(File.join(__dir__, "records.json"), JSON.pretty_generate(data) + "\n") }
end
