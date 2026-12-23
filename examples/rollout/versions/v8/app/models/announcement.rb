# 架空のメール配信サービス。受け付けた宛先と内容をRedisのリストに保存する。
class Announcement
  Unavailable = Class.new(StandardError)

  def self.entry(reservation, text)
    raise Unavailable, "配信サービスが応答しません" if Dir.exist?("/srv/gates/refuse")
    Sidekiq.redis do |r|
      r.call("RPUSH", "outbox", "#{reservation.name}　受付番号#{reservation.entry_code}　#{text}")
    end
  end
end
