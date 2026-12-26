# メールの配信サービスに送信する処理の代わり。
class Announcement
  def self.entry(reservation, text) = Rails.logger.info("#{reservation.name}　#{text}")
end
