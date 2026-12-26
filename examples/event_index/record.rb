# frozen_string_literal: true

# 5万件のイベントをOpenSearchへ登録し、更新の漏れと順番の入れ替わりを再現する。
require_relative "../event_words/setup"
require "active_job"
require "socket"
require "uri"

# OpenSearchの前に置く中継。待ち受けをやめると接続を拒否するので、停止した状態を再現できる。
class Gate
  attr_reader :port

  def initialize(target) = (@target = URI(target)) && open

  def open
    @server = TCPServer.new("127.0.0.1", @port || 0)
    @port = @server.addr[1]
    @accepting = Thread.new { loop { relay(@server.accept) } }
    @accepting.report_on_exception = false
  end

  def close
    @accepting.kill
    @server.close
  end

  private

  def relay(client)
    Thread.new do
      upstream = TCPSocket.new(@target.host, @target.port)
      [[client, upstream], [upstream, client]].map { |from, to| Thread.new { copy(from, to) } }.each(&:join)
    rescue IOError, SystemCallError
      nil
    ensure
      client.close
      upstream&.close
    end
  end

  # 片方が接続を閉じると、もう片方の読み込みはエラーになる。中継の終わりとして扱う。
  def copy(from, to)
    IO.copy_stream(from, to)
    to.close_write
  rescue IOError, SystemCallError
    nil
  end
end
GATE = Gate.new(ENV.fetch("OPENSEARCH_URL"))
ENV["OPENSEARCH_URL"] = "http://127.0.0.1:#{GATE.port}"
class ApplicationJob < ActiveJob::Base
end
require_relative "event_index"
require_relative "index_event_job"

DB = ActiveRecord::Base.lease_connection
CLIENT = EventIndex::CLIENT
ActiveJob::Base.logger = nil
QUEUE = ActiveJob::Base.queue_adapter = ActiveJob::QueueAdapters::TestAdapter.new
TOTAL = 50_000
TITLE = "夜の天体観測会"
def stored(index = EventIndex::NAME) = CLIENT.get(index:, id: 7, ignore: 404)&.dig("_source", "title")
def analyze(analyzer, text) = CLIENT.indices.analyze(body: {analyzer:, text:})["tokens"].map { _1["token"] }
def rename(title) = Event.find(7).update!(title:)
def reset(title = TITLE)
  QUEUE.enqueued_jobs.clear
  Event.where(id: 7).update_all(title:, lock_version: 4, updated_at: Time.utc(2027, 1, 1))
  CLIENT.indices.delete(index: "events_v*")
  CLIENT.indices.create(index: "events_v1", body: EventIndex::SETTINGS)
  EventIndex.switch(to: "events_v1")
  EventIndex.import(Event.where(id: 1..100), to: "events_v1")
end
# たまっているジョブを1件だけ実行する。失敗したときは、例外のクラスを返す。
def run_job
  job = ActiveJob::Base.deserialize(QUEUE.enqueued_jobs.shift)
  before = QUEUE.enqueued_jobs.size
  job.perform_now
  QUEUE.enqueued_jobs.size > before ? "retry" : "done"
end

data = {ruby: RUBY_VERSION, rails: ActiveRecord.version.to_s, client: OpenSearch::VERSION, server: CLIENT.info.dig("version", "number")}
create_events
DB.add_column(:events, :lock_version, :integer, null: false, default: 0)
Event.reset_column_information
rows = Catalog.rows(TOTAL)
fill(rows)

# 日本語の分け方。公式イメージには kuromoji が入っていない。
data[:tokens] = {"cjk" => ["天体観測会", "東京都", "星", "AI入門", "C++"].to_h { [_1, analyze("cjk", _1)] }}
data[:kuromoji] = begin
  analyze("kuromoji", "東京都")
rescue OpenSearch::Transport::Transport::Errors::BadRequest => e
  e.message[/"reason":"([^"]+)"/, 1]
end
data[:plugins] = CLIENT.cat.plugins(format: "json").map { _1["component"] }.sort

# 5万件の登録と検索
CLIENT.indices.create(index: "events_v0", body: EventIndex::SETTINGS)
_, bulk = clock { Event.in_batches(of: 2000) { |events| EventIndex.import(events, to: "events_v0") } }
CLIENT.indices.refresh(index: "events_v0")
data[:load] = {ms: bulk, count: CLIENT.count(index: "events_v0")["count"]}
data[:pages] = %w[土星 会場 天文 星].to_h do |word|
  body = {size: 20, track_total_hits: true, sort: [{starts_at: "desc"}, {id: "desc"}], query: {multi_match: {query: word, fields: %w[title description], type: "phrase"}}}
  result = nil
  times = Array.new(7) { clock { result = CLIENT.search(index: "events_v0", body:) }.last }
  [word, {found: result.dig("hits", "total", "value"), ms: times.sort[3]}]
end
EventIndex.switch(to: "events_v0")
ranked = EventIndex.search("カメラ").pluck(:title)
data[:ranking] = {score: ranked.map { _1.include?("カメラ") }.tally, first: ranked.first}
data[:memory] = `docker stats --no-stream --format '{{.MemUsage}}' #{ENV.fetch("SEARCH_CONTAINER")}`[/^[\d.]+\w+/]
CLIENT.indices.delete(index: "events_v0")

# 保存した直後の検索
reset
CLIENT.indices.refresh(index: "events")
EventIndex.save(Event.new(id: 200_001, title: "双子座の夕べ", description: "冬の星座を探します。", starts_at: Time.utc(2027, 12, 20), lock_version: 1))
hits = -> { CLIENT.count(index: "events", body: {query: {match_phrase: {title: "双子座"}}})["count"] }
data[:fresh] = {before: hits.call}
CLIENT.indices.refresh(index: "events")
data[:fresh][:after] = hits.call

# イベントを削除すると、ジョブがドキュメントも削除する。
Event.find(7).destroy!
data[:destroyed] = {before: !stored.nil?}
run_job
data[:destroyed][:after] = !stored.nil?
Event.insert_all!([rows[6]])

# 場面1　OpenSearch が停止している間に名前を変更する。
renamed = "夜の天体観測会（追加募集）"
data[:stopped] = {}
reset
GATE.close
direct = begin
  Event.transaction { rename(renamed) }
  EventIndex.save(Event.find(7))
rescue Faraday::Error => e
  e.class.name
end
GATE.open
data[:stopped][:direct] = {error: direct, mysql: Event.find(7).title, search: stored}
reset
GATE.close
rename(renamed)
first = run_job
GATE.open
between = stored
second = run_job
data[:stopped][:job] = {first:, between:, second:, mysql: Event.find(7).title, search: stored}

# 場面2　2回続けて変更し、先に始まったジョブが後から送る。
older, newer = "夜の天体観測会（満席）", renamed
data[:order] = {plain: nil, version: nil}
{plain: false, version: true}.each do |way, versioned|
  reset
  rename(older)
  slow = Event.find(7) # 先のジョブが読み取った内容
  rename(newer)
  fast = Event.find(7)
  send_to = ->(event) { versioned ? EventIndex.save(event) : CLIENT.index(index: "events", id: event.id, body: EventIndex.document(event)) }
  send_to.call(fast)
  middle = stored
  refused = nil
  if versioned
    begin
      CLIENT.index(index: "events", id: 7, body: EventIndex.document(slow), version: slow.lock_version, version_type: "external")
    rescue EventIndex::CONFLICT => e
      refused = [e.message[/\A\[\d+\]/], e.message[/"type":"([^"]+)"/, 1]].join(" ")
    end
  end
  send_to.call(slow)
  data[:order][way] = {versions: [slow.lock_version, fast.lock_version], middle:, refused:, mysql: Event.find(7).title, search: stored}.compact
end

# 場面3　インデックスを作り直している間に変更する。
Event.where(id: 101..).delete_all
data[:rebuild] = {}
# エイリアスを切り替える直前に、ほかのジョブが名前を変更する。
before_switch = nil
switch = EventIndex.method(:switch)
EventIndex.define_singleton_method(:switch) do |to:|
  change, before_switch = before_switch, nil
  change&.call
  switch.call(to:)
end
{plain: false, resend: true}.each do |way, resend|
  reset
  titles = {}
  change = lambda do
    rename(newer)
    run_job
    titles[:during] = {v1: stored("events_v1"), v2: stored("events_v2")}
  end
  before_switch = change
  if resend
    EventIndex.rebuild("events_v2")
  else
    CLIENT.indices.create(index: "events_v2", body: EventIndex::SETTINGS)
    EventIndex.import(Event.all, to: "events_v2")
    EventIndex.switch(to: "events_v2")
  end
  data[:rebuild][way] = {**titles, alias: CLIENT.indices.get_alias(name: "events").keys, mysql: Event.find(7).title, search: stored}
end

# コールバックを呼ばない変更と、同期の確認
reset
EventIndex.rebuild("events_v3")
Event.where(id: 7).update_all("title = '昼の天体観測会', lock_version = lock_version + 1")
Event.where(id: 21).delete_all
Event.insert_all!([rows[30].merge(id: 101)])
CLIENT.indices.refresh(index: "events")
data[:compared] = EventIndex.compare(1..1000)
data[:jobs] = QUEUE.enqueued_jobs.size
File.write(File.join(__dir__, "records.json"), JSON.pretty_generate(data) + "\n")
