# frozen_string_literal: true

# 照合順序ごとに、表記の違う語が同じ語とみなされるかを調べる。
require_relative "../event_words/setup"
require_relative "add_search_text"
require_relative "search_text"
require_relative "matching"

DB = ActiveRecord::Base.lease_connection
# 入力した語、保存されている語、イベント名、同じ語として見つけたいか
PAIRS = [
  ["ばら", "バラ", "バラの手入れ講習", true],
  ["カメラ", "ｶﾒﾗ", "ｶﾒﾗの使い方講習", true],
  ["ガイド", "ｶﾞｲﾄﾞ", "町歩きｶﾞｲﾄﾞ養成講座", true],
  ["AI", "ＡＩ", "ＡＩ入門", true],
  ["rails", "Rails", "Rails勉強会", true],
  ["パン", "ハン", "ハンドベル演奏会", false],
  ["びょういん", "びよういん", "びよういんの仕事体験", false]
].freeze
COLLATIONS = %w[utf8mb4_0900_ai_ci utf8mb4_ja_0900_as_cs utf8mb4_bin].freeze
data = {mysql: DB.select_value("SELECT VERSION()"), ruby: RUBY_VERSION, default: nil, pairs: PAIRS}

def compare(name, collation)
  change = ->(text) { name == :normalized ? SearchText.normalize(text) : text }
  DB.execute("DROP TABLE IF EXISTS samples")
  DB.execute("CREATE TABLE samples (id BIGINT PRIMARY KEY AUTO_INCREMENT, word VARCHAR(100), body VARCHAR(255)) COLLATE #{collation}")
  PAIRS.each { |_, word, title, _| DB.execute("INSERT INTO samples (word, body) VALUES (#{DB.quote(change.(word))}, #{DB.quote(change.(title))})") }
  DB.execute("SET SESSION innodb_ft_enable_stopword = OFF")
  DB.execute("CREATE FULLTEXT INDEX words ON samples (body) WITH PARSER ngram")
  conditions = {
    equal: ->(input) { "word = #{DB.quote(input)}" },
    like: ->(input) { "body LIKE #{DB.quote("%#{input}%")}" },
    match: ->(input) { "MATCH(body) AGAINST(#{DB.quote(%("#{input}"))} IN BOOLEAN MODE)" }
  }
  conditions.transform_values do |condition|
    PAIRS.each_with_index.map { |(input, *), i| DB.select_values("SELECT id FROM samples WHERE #{condition.(change.(input))}").include?(i + 1) }
  end
end

RSpec.describe "表記ゆれと同義語", order: :defined do
  it "照合順序と比べ方を変える" do
    data[:default] = DB.select_value("SELECT @@collation_database")
    data[:results] = COLLATIONS.to_h { [_1, compare(_1.to_sym, _1)] }.merge("normalized" => compare(:normalized, "utf8mb4_bin"))
    wanted = PAIRS.map(&:last)
    expect(data[:results]["normalized"].values.uniq).to eq([wanted])
    data[:normalized] = PAIRS.flat_map { _1.first(3) }.to_h { [_1, SearchText.normalize(_1)] }
    data[:changed] = %w[㈱ ① ㍍ カメラー 髙橋 ヴァイオリン].to_h { [_1, SearchText.normalize(_1)] }
  end

  it "検索用のカラムと同義語で探す" do
    create_events
    AddSearchTextToEvents.migrate(:up)
    Event.reset_column_information
    # 7、8、12番のほかは、名前だけが違うイベントにする。
    fill(Catalog.rows(12).select { [7, 8, 12].include?(_1[:id]) })
    at = Time.utc(2027, 9, 1)
    ["ｶﾒﾗの使い方講習", "ハンドベル演奏会", "パン作り", "星座の早見盤を作る会"].each_with_index { |title, i| Event.create!(id: 20 + i, title:, description: "道具は会場で貸し出します。", starts_at: at) }
    data[:missing] = Event.where(search_text: nil).ids
    Event.where(search_text: nil).find_each { |event| event.update_columns(search_text: SearchText.normalize("#{event.title} #{event.description}")) }
    DB.execute("CREATE FULLTEXT INDEX index_events_on_search_text ON events (search_text) WITH PARSER ngram")
    titles = ->(input) { Event.matching(input).order(:id).pluck(:title) }
    data[:found] = ["星", "天文", "カメラ", "パン", "ﾊﾟﾝ", "天文　望遠鏡", "\"", "天体)", "天文 "].to_h { [_1, titles.(_1)] }
    data[:sql] = Event.matching("天文 望遠鏡").to_sql.delete("`")[/WHERE.*/]
    data[:saved] = Event.find(20).search_text

    # update_all はコールバックを呼ばないので、検索用のカラムだけが古いまま残る。
    Event.where(id: 7).update_all(title: "昼の天体観測会")
    data[:bypassed] = {"昼の" => titles.("昼の"), "夜の" => titles.("夜の")}
  end

  after(:all) { File.write(File.join(__dir__, "records.json"), JSON.pretty_generate(data) + "\n") }
end
