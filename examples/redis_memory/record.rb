# frozen_string_literal: true

require "active_support"
require "active_support/cache"
require "active_support/cache/redis_cache_store"
require "json"
require "open3"

REDIS = RedisClient.new(url: ENV.fetch("REDIS_URL"), read_timeout: 60)
def cli(*command)
  out, status = Open3.capture2e("docker", "exec", ENV.fetch("REDIS_CONTAINER"), "redis-cli", *command)
  raise out unless status.success?
  out.delete("\r")
end
def clock = Process.clock_gettime(Process::CLOCK_MONOTONIC)

# キャッシュが上限に近づいたRedis。募集ページの部品、残席数、300人の名簿と、ジョブのキューが入っている。
REDIS.call("EVAL", <<~LUA, 0)
  for i = 1, 40000 do redis.call('SET', 'views/events/' .. i, string.rep('x', 900)) end
  for i = 1, 500 do redis.call('SET', 'seats/' .. i, '12') end
  for i = 1, 3 do redis.call('SET', 'rosters/' .. i, string.rep('x', 3000000 * i)) end
  for i = 1, 2000 do redis.call('LPUSH', 'queue:mailers', string.rep('x', 500)) end
LUA
REDIS.call("CONFIG", "SET", "maxmemory", "64mb")
REDIS.call("CONFIG", "SET", "maxmemory-policy", "allkeys-lru")
3000.times { |i| REDIS.call("SET", "views/events/new#{i}", "x" * 900) }

keep = %w[used_memory_human maxmemory_human maxmemory_policy evicted_keys]
info = (cli("INFO", "memory") + cli("INFO", "stats")).lines.select { |l| keep.include?(l[/\A\w+/]) }.join
memkeys = cli("--memkeys").lines.grep(/\ABiggest +\w+ found "/).join
raise "上限に達していません\n#{info}" unless info[/evicted_keys:(\d+)/, 1].to_i.positive?

# キーが100万件あるRedisで一覧を取得し、その間に別の接続が1件を読み取る時間を測る。
REDIS.call("CONFIG", "SET", "maxmemory", "0")
REDIS.call("FLUSHALL")
REDIS.call("EVAL", "for i = 1, 1000000 do redis.call('SET', 'views/events/' .. i, '1') end", 0)
def longest_wait
  other = RedisClient.new(url: ENV.fetch("REDIS_URL"), read_timeout: 60)
  waits, done = [], false
  reader = Thread.new do
    until done
      from = clock
      other.call("GET", "views/events/1")
      waits << clock - from
      sleep 0.001
    end
  end
  sleep 0.2
  from = clock
  yield
  took = clock - from
  done = true
  reader.join
  {seconds: took.round(1), wait_ms: (waits.max * 1000).round}
end
# 一覧を受け取るクライアントは別のプロセスで動かし、測る側のRubyを待たせない。
lists = {
  keys: longest_wait { cli("KEYS", "seats/*") },
  scan: longest_wait { cli("--scan", "--pattern", "seats/*") }
}
# ジョブと同じRedisに保存したキャッシュを、Railsから削除する。
def clear_cache(**options)
  REDIS.call("FLUSHALL")
  REDIS.call("LPUSH", "queue:mailers", "job")
  store = ActiveSupport::Cache::RedisCacheStore.new(url: ENV.fetch("REDIS_URL"), **options)
  store.write("seats/7", 12)
  store.clear
  {seats: store.read("seats/7"), jobs: REDIS.call("LLEN", "queue:mailers")}
end
clears = {plain: clear_cache, namespace: clear_cache(namespace: "cache")}
version = REDIS.call("INFO", "server")[/redis_version:(\S+)/, 1]
records = {redis: version, info:, memkeys:, keys: 1_000_000, lists:, clears:}
puts JSON.pretty_generate(records)
raise "KEYS の待ち時間のほうが短くなっています" unless lists[:keys][:wait_ms] > lists[:scan][:wait_ms] * 5
File.write("#{__dir__}/records.json", JSON.pretty_generate(records) + "\n")
