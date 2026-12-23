# 架空のメール配信サービス。受け付けた宛先をRedisのリストに保存する。
class Announcement
  def self.deliver(reservation)
    Recording.wait("mail")
    Sidekiq.redis { |r| r.call("RPUSH", "outbox", "#{reservation.name}　#{Rails.configuration.x.release}") }
  end
end
