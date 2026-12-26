# frozen_string_literal: true

# 5万件の架空のイベントで、LIKE と全文検索を比べる。
require_relative "setup"
require_relative "add_words_index"
require_relative "matching"
require "stringio"

DB = ActiveRecord::Base.lease_connection
TOTAL = 50_000
NOW = Time.utc(2027, 6, 20)
WORDS = %w[土星 会場 天文].freeze
def open(port = CONFIG[:port], database: CONFIG[:database]) = Mysql2::Client.new(CONFIG.except(:adapter).merge(port:, database:))
def by_like(word, *columns) = Event.where(columns.map { "#{_1} LIKE :word" }.join(" OR "), word: "%#{word}%")
def by_words(word) = Event.where("MATCH(title, description) AGAINST(? IN BOOLEAN MODE)", %("#{word}"))
def page(relation) = relation.order(starts_at: :desc, id: :desc).limit(20)
def look(relation) = {sql: page(relation).to_sql.delete("`"), found: relation.count, seventh: relation.exists?(id: 7), **measure(page(relation))}

data = {mysql: DB.select_value("SELECT VERSION()"), ruby: RUBY_VERSION, rails: ActiveRecord.version.to_s, total: TOTAL}
create_events
fill(Catalog.rows(TOTAL))
DB.execute("ANALYZE TABLE events")
data[:upcoming] = Event.where(starts_at: NOW..).count
data[:pages] = {}
data[:pages][:name] = WORDS.to_h { |word| [word, look(by_like(word, :title))] }
data[:pages][:both] = WORDS.to_h { |word| [word, look(by_like(word, :title, :description))] }

# イベント名のインデックスを使えるのは、先頭が決まっているときだけ
DB.add_index(:events, :title)
data[:patterns] = ["天体%", "%天体%", "%観測会"].to_h do |pattern|
  sql = Event.where("title LIKE ?", pattern).to_sql
  plan = DB.select_one("EXPLAIN #{sql}")
  [pattern, {type: plan["type"], key: plan["key"], rows: measure(sql)[:rows], found: Event.where("title LIKE ?", pattern).count}]
end
DB.remove_index(:events, :title)

# インデックスを追加している間に、別の接続から読み書きする。
added = Thread.new { clock { AddWordsIndexToEvents.migrate(:up) }.last }
sleep 0.5
waits = {
  read: "SELECT title FROM events WHERE id = 7",
  lock: "SELECT id FROM events WHERE id = 7 FOR UPDATE",
  write: "UPDATE events SET title = '写真教室' WHERE id = 8"
}.map { |name, sql| Thread.new { [name, clock { open.query(sql)&.to_a }.last] } }
data[:build] = {ms: added.value, **waits.to_h(&:value)}
begin
  DB.execute("ALTER TABLE events ADD FULLTEXT INDEX again (title) WITH PARSER ngram, ALGORITHM=INPLACE, LOCK=NONE")
rescue ActiveRecord::StatementInvalid => e
  data[:build][:refused] = e.message.delete_prefix("Mysql2::Error: ")
end
begin
  DB.select_value("SELECT id FROM events WHERE MATCH(title) AGAINST('天体')")
rescue ActiveRecord::StatementInvalid => e
  data[:mismatch] = e.message.delete_prefix("Mysql2::Error: ")
end
data[:pages][:words] = WORDS.to_h { |word| [word, look(by_words(word))] }
data[:like_one] = look(by_like("星", :title, :description))

# イベント名に「カメラ」を含むイベントを先に表示する。
camera = by_like("カメラ", :title, :description).where(starts_at: NOW..)
ranked = camera.order(Arel.sql("title LIKE '%カメラ%' DESC"), :starts_at, :id).limit(20)
data[:title_first] = {found: camera.count, titled: camera.where("title LIKE '%カメラ%'").count, shown: ranked.to_a.count { _1.title.include?("カメラ") }, sql: ranked.to_sql.delete("`"), **measure(ranked)}

# ほかの条件と OR でつなぐと、すべての行を読む。
DB.create_table(:guides) { |t| t.references :event; t.string :name, null: false }
DB.execute("INSERT INTO guides (event_id, name) VALUES (7, '西川')")
either = by_words("西川").or(Event.where("id IN (SELECT event_id FROM guides WHERE name LIKE '%西川%')"))
data[:either] = DB.select_one("EXPLAIN #{either.to_sql}").slice("type", "key").merge(found: either.count, **measure(page(either)))

# コミットするまで、追加した行は見つからない。
sample = {title: "双子座の夕べ", description: "冬の星座を探します。", starts_at: Time.utc(2027, 12, 20)}
seen = -> { {match: Event.matching("双子座").count, like: by_like("双子座", :title).count} }
Event.transaction do
  Event.create!(sample)
  data[:uncommitted] = seen.call
end
data[:committed] = seen.call
Event.where(title: sample[:title]).delete_all

# schema.rb から作り直したデータベースでは、ngram の指定がなくなる。
dumped = StringIO.new
ActiveRecord::SchemaDumper.dump(ActiveRecord::Base.connection_pool, dumped)
lines = dumped.string.lines(chomp: true)
data[:schema] = lines.grep(/fulltext/).map(&:strip)
dump = IO.popen({"MYSQL_PWD" => CONFIG[:password]}, %W[docker exec -e MYSQL_PWD #{ENV.fetch("MYSQL_CONTAINER")} mysqldump -h127.0.0.1 -uroot --no-data --skip-comments --no-tablespaces #{CONFIG[:database]} events], err: File::NULL, &:read)
data[:structure] = dump.lines(chomp: true).grep(/FULLTEXT/).map { _1.strip.delete_suffix(",") }
known = Catalog.rows(12)
data[:copies] = {schema: "FULLTEXT KEY words (title, description)", structure: "FULLTEXT KEY words (title, description) WITH PARSER ngram"}.transform_values do |index|
  create_events("copied")
  DB.execute("ALTER TABLE events ADD #{index}")
  fill(known)
  by_words("天体").count
end
DB.execute("USE #{CONFIG[:database]}")

# 1,000件の追加にかかる時間
more = Catalog.rows(1000, seed: 5).map { _1.except(:id) }
insert = lambda do
  one = clock { more.each { |row| Event.create!(row) } }.last
  all = clock { Event.insert_all!(more) }.last
  Event.where(id: TOTAL + 1..).delete_all
  {one:, all:}
end
data[:inserts] = {with: insert.call}
AddWordsIndexToEvents.migrate(:down)
data[:inserts][:without] = insert.call

# 10件のイベント名で、検索語と書き方、インデックスの設定を変える。
TITLES = %w[夜の天体観測会 写真教室 流星群の観測会 星空観察会 夏の流れ星 AI入門 Rails勉強会 Bells演奏会 C++勉強会 東京都の歴史を歩く].freeze
INPUTS = ["天体観測会", "星", "AI", "Rails", "C++", "京都", "(天体"].freeze
SHAPES = {natural: ["%s", ""], plain: ["%s", " IN BOOLEAN MODE"], quoted: ['"%s"', " IN BOOLEAN MODE"], star: ["%s*", " IN BOOLEAN MODE"]}.freeze
def small_database(client, name, stopword)
  client.query("CREATE DATABASE #{name}")
  client.query("USE #{name}")
  client.query("CREATE TABLE events (id BIGINT PRIMARY KEY AUTO_INCREMENT, title VARCHAR(255) NOT NULL)")
  TITLES.each { |title| client.query("INSERT INTO events (title) VALUES ('#{title}')") }
  client.query("SET SESSION innodb_ft_enable_stopword = #{stopword}")
  client.query("CREATE FULLTEXT INDEX words ON events (title) WITH PARSER ngram")
end
def titles(client, against) = client.query("SELECT title FROM events WHERE MATCH(title) AGAINST(#{against}) ORDER BY id", as: :array).to_a.flatten
def small(client, name, stopword)
  small_database(client, name, stopword)
  client.query("SET GLOBAL innodb_ft_aux_table = '#{name}/events'")
  tokens = client.query("SELECT i.word, i.position, e.title FROM information_schema.INNODB_FT_INDEX_TABLE i JOIN events e ON e.id = i.doc_id - (SELECT MIN(doc_id) FROM information_schema.INNODB_FT_INDEX_TABLE) + 1 ORDER BY i.doc_id, i.position", as: :array).to_a
  found = INPUTS.to_h { |input| [input, SHAPES.transform_values { |form, mode| titles(client, "'#{client.escape(form % input)}'#{mode}") }] }
  {size: client.query("SELECT @@ngram_token_size AS n").first["n"], tokens: tokens.group_by(&:last).transform_values { |rows| rows.map(&:first) }, found:}
end
data[:titles] = TITLES
data[:small] = {default: small(open(database: nil), "small_default", "ON"), all: small(open(database: nil), "small_all", "OFF")}
# ストップワードの設定は、インデックスを作成したときのものが使われる。テーブルの定義には残らない。
data[:stopword] = {default: "OFF", all: "ON"}.to_h do |name, now|
  other = open(database: "small_#{name}")
  other.query("SET SESSION innodb_ft_enable_stopword = #{now}")
  other.query("INSERT INTO events (title) VALUES ('AI相談会')")
  definition = other.query("SHOW CREATE TABLE events").first["Create Table"].sub(/ AUTO_INCREMENT=\d+/, "")
  [name, {now:, found: titles(other, %('"AI"' IN BOOLEAN MODE)), definition:}]
end
data[:stopword][:same_definition] = data[:stopword].values.map { _1.delete(:definition) }.uniq.size == 1
data[:stopwords] = DB.select_values("SELECT DISTINCT value FROM information_schema.INNODB_FT_DEFAULT_STOPWORD WHERE CHAR_LENGTH(value) <= 2").sort

# 同じ10件を、Event.matching で検索する。
create_events("matching")
Event.insert_all!(TITLES.map { |title| {title:, description: "", starts_at: NOW} })
DB.execute("SET SESSION innodb_ft_enable_stopword = OFF")
AddWordsIndexToEvents.migrate(:up)
data[:matching] = [*INPUTS, "星　観察", '"'].to_h { |input| [input, Event.matching(input).order(:id).pluck(:title)] }
data[:matching_sql] = Event.matching("星　天体観測会").to_sql.delete("`")[/WHERE.*/]
DB.execute("USE #{CONFIG[:database]}")

# ngram_token_size を1に変えて再起動する。インデックスを作り直すまでは、2文字の語しか登録されていない。
SECOND = ENV.fetch("SECOND_MYSQL")
def second(database = nil)
  tries ||= 0
  open(`docker port #{SECOND} 3306/tcp`[/\d+$/].to_i, database:)
rescue Mysql2::Error::ConnectionError
  sleep 0.5
  (tries += 1) < 120 ? retry : raise
end
client = second
small_database(client, "resized", "OFF")
look_up = -> { {size: client.query("SELECT @@ngram_token_size AS n").first["n"], **{one: "星", two: "天体"}.transform_values { |word| titles(client, %('"#{word}"' IN BOOLEAN MODE)).size }} }
data[:resized] = {before: look_up.call}
client.query("SET PERSIST_ONLY ngram_token_size = 1")
client.close
system("docker", "restart", "-t", "20", SECOND, out: File::NULL, exception: true)
client = second("resized")
data[:resized][:restarted] = look_up.call
client.query("SET SESSION innodb_ft_enable_stopword = OFF")
client.query("ALTER TABLE events DROP INDEX words")
client.query("CREATE FULLTEXT INDEX words ON events (title) WITH PARSER ngram")
data[:resized][:rebuilt] = look_up.call
data[:small][:single] = small(client, "small_single", "OFF")

# 1文字ずつ登録した5万件
client.query("CREATE DATABASE #{CONFIG[:database]}")
ActiveRecord::Base.establish_connection(CONFIG.merge(port: client.query_options[:port]))
create_events
fill(Catalog.rows(TOTAL))
AddWordsIndexToEvents.migrate(:up)
data[:single] = {pages: ["星", *WORDS].to_h { |word| [word, look(by_words(word))] }}
File.write(File.join(__dir__, "records.json"), JSON.pretty_generate(data) + "\n")
