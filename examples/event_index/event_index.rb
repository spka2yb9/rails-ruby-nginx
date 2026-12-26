# frozen_string_literal: true

require "opensearch"

#region client
module EventIndex
  NAME = "events" # エイリアス。検索も保存も、この名前を指定する。
  CLIENT = OpenSearch::Client.new(url: ENV.fetch("OPENSEARCH_URL"), request_timeout: 2)
  CONFLICT = OpenSearch::Transport::Transport::Errors::Conflict
  #endregion

  #region save
  def self.save(event, to: NAME)
    CLIENT.index(index: to, id: event.id, body: document(event),
                 version: event.lock_version, version_type: "external")
  rescue CONFLICT
    # 同じバージョンか、もっと新しいバージョンが保存されている。
  end

  def self.delete(id) = CLIENT.delete(index: NAME, id:, ignore: 404)

  def self.document(event)
    { id: event.id, title: event.title, description: event.description,
      starts_at: event.starts_at.iso8601 }
  end
  #endregion

  #region search
  def self.search(words)
    query = {
      multi_match: { query: words, fields: ["title^3", "description"], type: "phrase" }
    }
    hits = CLIENT.search(index: NAME, body: { query:, size: 20, _source: false })
    ids = hits.dig("hits", "hits").map { |hit| hit["_id"].to_i }
    Event.where(id: ids).in_order_of(:id, ids)
  end
  #endregion

  #region rebuild
  def self.rebuild(name)
    started_at = Time.current
    expected = Event.count
    CLIENT.indices.create(index: name, body: SETTINGS)
    Event.in_batches(of: 1000) { |events| import(events, to: name) }
    CLIENT.indices.refresh(index: name) # 登録した内容を件数に反映する。
    raise "登録できていないイベントがあります" if CLIENT.count(index: name)["count"] < expected

    switch(to: name)
    # 作り直している間に変わったイベントを、もう一度送る。
    Event.where(updated_at: started_at..).find_each { |event| save(event) }
  end

  def self.switch(to:)
    CLIENT.indices.update_aliases(body: { actions: [
      { remove: { index: "events_v*", alias: NAME, must_exist: false } },
      { add: { index: to, alias: NAME } }
    ] })
  end
  #endregion

  #region import
  def self.import(events, to:)
    body = events.flat_map do |event|
      action = { _index: to, _id: event.id, version: event.lock_version, version_type: "external" }
      [{ index: action }, document(event)]
    end
    CLIENT.bulk(body:)
  end
  #endregion

  #region compare
  # 同じIDの範囲について、MySQLとOpenSearchのIDとバージョンを比べる。
  def self.compare(range)
    saved = Event.where(id: range).pluck(:id, :lock_version).to_h
    query = { range: { id: { gte: range.first, lte: range.last } } }
    hits = CLIENT.search(index: NAME, body: { query:, size: 10_000, version: true, _source: false })
    found = hits.dig("hits", "hits").to_h { |hit| [hit["_id"].to_i, hit["_version"]] }
    { missing: saved.keys - found.keys, extra: found.keys - saved.keys,
      old: saved.keys.select { |id| found[id] && found[id] < saved[id] } }
  end
  #endregion

  #region settings
  SETTINGS = {
    settings: { number_of_replicas: 0 },
    mappings: {
      dynamic: "strict",
      properties: {
        id: { type: "long" }, starts_at: { type: "date" },
        title: { type: "text", analyzer: "cjk" }, description: { type: "text", analyzer: "cjk" }
      }
    }
  }.freeze
  #endregion
end
