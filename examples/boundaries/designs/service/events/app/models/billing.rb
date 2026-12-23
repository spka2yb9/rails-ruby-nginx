# 決済サービスのAPIにリクエストを送る。
module Billing
  def self.refund(reservation_ids)
    post("/refunds", {reservation_ids:})
  end

  def self.summary(reservation_ids)
    body = post("/summaries", {reservation_ids:}).body
    JSON.parse(body, symbolize_names: true)
  end

  def self.post(path, body)
    uri = URI(ENV.fetch("BILLING_URL"))
    http = Net::HTTP.new(uri.host, uri.port)
    http.open_timeout = http.read_timeout = 1
    response = http.post(path, body.to_json, "Content-Type" => "application/json")
    response.value # 2xx以外なら例外を発生させる
    response
  end
  private_class_method :post
end
