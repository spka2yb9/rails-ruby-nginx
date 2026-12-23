# frozen_string_literal: true

# max-age と ETag の仕様どおりに動く、小さなブラウザ。レスポンスを1つだけ保存する。
class SmallBrowser
  Saved = Struct.new(:body, :etag, :modified, :until)

  def initialize = @http = ActionDispatch::Integration::Session.new(Rails.application)

  def open(path)
    return {sent: false, body: @saved.body} if @saved && Time.current < @saved.until

    headers = @saved ? {"If-None-Match" => @saved.etag, "If-Modified-Since" => @saved.modified}.compact : {}
    @http.get(path, headers:)
    answer = @http.response
    control = answer.headers["cache-control"]
    fresh_until = Time.current + control[/max-age=(\d+)/, 1].to_i
    body = answer.status == 304 ? @saved.body : answer.body
    @saved = Saved.new(body, answer.headers["etag"], answer.headers["last-modified"], fresh_until)
    {sent: true, asked: headers["If-None-Match"], status: answer.status, etag: @saved.etag, control:, bytes: answer.body.bytesize, body:}
  end
end
