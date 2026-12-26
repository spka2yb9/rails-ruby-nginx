# frozen_string_literal: true

# 架空の「ミナト決済」。請求、問い合わせ、返金を受け付け、結果の通知を生成する。
class FakeMinato
  SECRET = "whsec_#{Base64.strict_encode64(SecureRandom.bytes(24))}".freeze
  attr_reader :charges
  # during: 請求する直前に1回だけ実行する処理　paid: 支払いに成功したときのステータス　extra: レスポンスに追加する項目
  # down: true の間は、請求と返金に503を返す
  attr_accessor :during, :paid, :extra, :down

  def initialize = reset

  def reset
    @lock, @charges, @answers, @notices, @during, @down = Mutex.new, [], {}, 0, nil, false
    @paid, @extra = "paid", {}
  end

  def call(env)
    request = Rack::Request.new(env)
    return json(200, payments: list(request.params)) if request.get?
    return json(503, error: "メンテナンス中です") if @down
    body = JSON.parse(request.body.read)
    before, @during = @during, nil
    before&.call
    refund = request.path_info[%r{\A/v1/payments/(\w+)/refunds\z}, 1]
    once(env["HTTP_IDEMPOTENCY_KEY"]) { refund ? finish(refund, "refunded") : charge(body) }
  end

  # 本人確認が終わったときや、管理画面から返金したときの、ミナト決済側のステータスの変更。
  def finish(id, status)
    @charges.find { |c| c["id"] == id }.tap { |c| c["status"] = status }
  end

  # 通知の本文には、通知を生成した時点のステータスが入る。
  def notice(charge)
    [{"webhook-id" => "evt_#{@notices += 1}"}, JSON.generate(type: "payment.#{charge["status"]}", data: charge)]
  end

  # 送信するたびに時刻を付け、署名を計算し直す。
  def sign(headers, body, secret: SECRET, at: Time.now.to_i)
    key = Base64.decode64(secret.delete_prefix("whsec_"))
    signature = OpenSSL::HMAC.base64digest("SHA256", key, "#{headers["webhook-id"]}.#{at}.#{body}")
    headers.merge("webhook-timestamp" => at.to_s, "webhook-signature" => "v1,#{signature}")
  end

  private

  def charge(body)
    status = {"card_ok" => @paid, "card_check" => "processing"}.fetch(body["card"], "failed")
    {"id" => "pay_#{@charges.size + 1}", **body.slice("reference", "amount"), "status" => status, **@extra}.tap { |c| @charges << c }
  end

  # キーがなければ、別の請求として処理する。
  def once(key) = @lock.synchronize { json(201, key ? @answers[key] ||= yield : yield) }
  def list(params) = params["reference"] ? @charges.select { |c| c["reference"] == params["reference"] } : @charges
  def json(status, body) = [status, {"content-type" => "application/json"}, [JSON.generate(body)]]
end
