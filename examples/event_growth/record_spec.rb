# frozen_string_literal: true

# イベントの件数と検索する範囲を変えて、一覧の20件と件数を取得する時間を比べる。
require_relative "../event_words/setup"
require_relative "../event_words/add_words_index"

SIZES = [5_000, 50_000, 500_000].freeze
WORDS = %w[会場 土星 天文].freeze
NOW = Time.utc(2027, 6, 20)
DB = ActiveRecord::Base.lease_connection

WAYS = {
  like: ->(word) { Event.where("title LIKE :word OR description LIKE :word", word: "%#{word}%") },
  words: ->(word) { Event.where("MATCH(title, description) AGAINST(? IN BOOLEAN MODE)", %("#{word}")) }
}.freeze
RANGES = {
  all: ->(events) { events.order(starts_at: :desc, id: :desc) },
  upcoming: ->(events) { events.where(starts_at: NOW..).order(:starts_at, :id) }
}.freeze
data = {mysql: DB.select_value("SELECT VERSION()"), sizes: {}}

RSpec.describe "件数と範囲を変えた検索の時間", order: :defined do
  before(:all) do
    create_events
    fill(Catalog.rows(SIZES[1]))
  end

  SIZES.each do |size|
    it "#{size}件のイベントから検索する" do
      # 5万件のテーブルから先頭を取り出すか、同じ内容を10回保存して件数を変える。
      DB.execute("CREATE TABLE source LIKE events")
      DB.execute("INSERT INTO source SELECT * FROM events LIMIT #{[size, SIZES[1]].min}")
      DB.execute("RENAME TABLE events TO spare, source TO events")
      if size > SIZES[1]
        columns = "title, description, starts_at, created_at, updated_at"
        DB.execute("INSERT INTO events (#{columns}) SELECT #{columns} FROM spare JOIN (#{(2..size / SIZES[1]).map { "SELECT #{_1} AS n" }.join(" UNION ALL ")}) copies")
      end
      DB.execute("ANALYZE TABLE events")
      expect(Event.count).to eq(size)
      result = {upcoming: Event.where(starts_at: NOW..).count, ways: {}}
      WAYS.each do |way, condition|
        result[:build] = clock { AddWordsIndexToEvents.migrate(:up) }.last if way == :words
        result[:ways][way] = RANGES.to_h do |range, scope|
          [range, WORDS.to_h do |word|
            events = scope.(condition.(word))
            count = clock { events.count }.last
            [word, {found: events.count, count:, **measure(events.limit(20)).slice(:rows, :ms)}]
          end]
        end
      end
      data[:sizes][size] = result
      DB.execute("DROP TABLE events")
      DB.execute("RENAME TABLE spare TO events")
    end
  end

  after(:all) { File.write(File.join(__dir__, "records.json"), JSON.pretty_generate(data) + "\n") }
end
