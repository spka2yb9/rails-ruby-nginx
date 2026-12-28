# frozen_string_literal: true

# 第57章の配信サービスに、キーの保存期間と、宛先での検索を加える。
class DatedDelivery < FakeDelivery
  KEEP = 24.hours
  attr_accessor :memory

  def reset
    super
    @times = {}
  end

  def call(env)
    now = Time.now
    @keys.delete_if { |key, _| @times[key] <= now - KEEP && @times.delete(key) }
    request = Rack::Request.new(env)
    return answer(200, messages: mails_to(request.params["to"])) if request.params["to"]

    super.tap { @keys.each_key { |key| @times[key] ||= now } }
  end

  # 方法を変えて実行する前の状態に戻すために使う。
  def save = [@sent, @keys, @times].map(&:dup)
  def load(saved) = (@sent, @keys, @times = saved.map(&:dup))

  private

  def mails_to(address)
    ids = @sent.each_index.map { |i| "msg_#{i + 1}" }
    @sent.zip(ids).filter_map { |mail, id| {id:, **mail.slice("to", "subject")} if mail["to"] == address }
  end
end

module DeliveryService
  #region history
  # 予約確認メールが送信済みかどうかを調べる。
  def self.find_sent(message)
    query = {to: message.reservation.account.email}.to_query
    response = Call.json(port, "get", "/v1/messages?#{query}")
    JSON.parse(response.body)["messages"].find do |mail|
      mail["subject"].include?("（予約番号#{message.reservation_id}）")
    end
  end
  #endregion
end
