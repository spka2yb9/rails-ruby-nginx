# frozen_string_literal: true

# お弁当の注文20万件で、4つの検索の実行計画を、今のインデックスと作り直したインデックスで比べる。
require "bundler/setup"
require "date"
require "json"
require "mysql2"

DB = Mysql2::Client.new(host: "127.0.0.1", port: ENV.fetch("LAB_PORT").to_i, username: "root", password: ENV.fetch("LAB_PASSWORD"),
                        database: "rails_lab_recording", encoding: "utf8mb4")
SEARCHES = File.read(File.join(__dir__, "searches.sql")).split(/^-- /).drop(1).to_h { |part| part.split("\n", 2).map(&:strip) }
ADD, DROP = File.read(File.join(__dir__, "rebuild.sql")).split(";").map(&:strip)
TODAY = Date.new(2027, 7, 1)
PER_DAY = 2_000
# 配達するのは平日だけ。7月7日までの100日分
DAYS = (Date.new(2027, 1, 1)..Date.new(2027, 7, 7)).reject { |day| day.saturday? || day.sunday? }.last(100)

# コスト、見積もり、時間を除き、実際に読んだ行数だけを残す。
def analyze(sql)
  DB.query("EXPLAIN ANALYZE #{sql}").first.values.first
    .gsub(/  \(cost=[^)]*\)/, "").gsub(/\(actual time=\S+ rows=([\d.e+]+) loops=1\)/) { "(actual rows=#{$1.to_f.round})" }
    .gsub("`", "").gsub(/, limit input to \d+ row\(s\) per chunk/, "").strip
end
def plans
  DB.query("ANALYZE TABLE orders")
  indexes = DB.query("SELECT INDEX_LENGTH AS bytes FROM information_schema.TABLES WHERE TABLE_NAME = 'orders'").first["bytes"]
  {plans: SEARCHES.transform_values { |sql| analyze(sql) }, bytes: indexes}
end

RSpec.describe "注文のインデックス", order: :defined do
  data = {mysql: DB.query("SELECT VERSION() AS v").first["v"], total: DAYS.size * PER_DAY}

  before(:all) do
    DB.query("SET GLOBAL innodb_stats_persistent_sample_pages = 100000")
    DB.query("SET SESSION information_schema_stats_expiry = 0")
    DB.query("SET SESSION cte_max_recursion_depth = #{PER_DAY}")
    DB.query("CREATE TABLE companies (id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY, name VARCHAR(255) NOT NULL)")
    DB.query("INSERT INTO companies (name) VALUES #{(1..40).map { |n| "('会社#{n}')" }.join(", ")}")
    DB.query(<<~SQL)
      CREATE TABLE orders (
        id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY, company_id BIGINT NOT NULL, deliver_on DATE NOT NULL, status VARCHAR(255) NOT NULL,
        ordered_at DATETIME(6) NOT NULL, menu VARCHAR(255) NOT NULL, FOREIGN KEY (company_id) REFERENCES companies (id),
        KEY by_company (company_id), KEY by_deliver_on (deliver_on), KEY by_status (status)
      )
    SQL
    DAYS.each do |day|
      # 当日は300件が調理前。翌日からの分は、すべて受付済み。
      status = if day < TODAY then "IF(n MOD 50 = 0, 'cancelled', 'delivered')"
      elsif day > TODAY then "'accepted'"
      else "IF(n < 1700, 'cooked', 'accepted')"
      end
      DB.query(<<~SQL)
        INSERT INTO orders (company_id, deliver_on, status, ordered_at, menu)
        WITH RECURSIVE numbers AS (SELECT 0 AS n UNION ALL SELECT n + 1 FROM numbers WHERE n < #{PER_DAY - 1})
        SELECT n MOD 40 + 1, '#{day}', #{status}, '#{day} 01:00:00' - INTERVAL (#{PER_DAY} - n) SECOND, ELT(n MOD 3 + 1, '日替わり', 'のり弁当', '幕の内') FROM numbers
      SQL
    end
  end

  it "今のインデックスで調べる" do
    data[:before] = plans
    expect(data[:before][:plans]).to all(satisfy { |_, plan| plan.include?("actual rows=") })
  end

  it "先に削除すると、外部キーに必要なインデックスがなくなるので拒否される" do
    expect { DB.query(DROP) }.to raise_error(Mysql2::Error) { |error| data[:refused] = error.message }
  end

  it "作り直したインデックスで調べる" do
    [ADD, DROP].each { |sql| DB.query(sql) }
    data[:after] = plans
  end

  it "status を先頭にすると、日付の範囲を絞り込めない" do
    DB.query("ALTER TABLE orders ADD INDEX by_status_first (status, deliver_on, ordered_at), DROP INDEX by_deliver_on_status")
    data[:status_first] = plans
  end

  after(:all) { File.write(File.join(__dir__, "records.json"), JSON.pretty_generate(data) + "\n") }
end
