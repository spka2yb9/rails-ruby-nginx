# frozen_string_literal: true

require "erb"
require "json"
require "jwt"
require "net/http"
require "openssl"
require "rack"
require "securerandom"

# 架空の会員サービス「ツドイ」の代わりに動かす、小さなOpenID Connectのプロバイダー。
# 記録に必要な処理だけを書いたもので、本番では使わない。団体ごとに発行者（iss）が違い、署名の鍵は全部の団体で共通にしてある。
class Tsudoi
  HOST = "https://id.tsudoi.example"
  Member = Struct.new(:sub, :email, :password, :verified, :active, keyword_init: true)
  Code = Struct.new(:club, :client_id, :redirect_uri, :nonce, :challenge, :sub, :expires_at, keyword_init: true)
  Refused = Class.new(StandardError)

  attr_reader :clubs, :codes, :redirect_uris

  def initialize(client_secret:)
    @client_secret = client_secret
    rotate
    reset
  end

  # 署名の鍵を新しく作る。
  def rotate
    @key = OpenSSL::PKey::RSA.new(2048)
    @kid = SecureRandom.hex(8)
  end

  def reset
    @clubs = Hash.new { |all, club| all[club] = [] }
    @codes = {}
    @sessions = {}
    @redirect_uris = {"events" => ["https://events.example.com/club_login/callback"]}
  end

  def issuer(club) = "#{HOST}/#{club}"

  # 会員のデータを追加する。sub は団体の中だけで重ならない番号。
  def add(club, sub:, email:, password: SecureRandom.hex(12), verified: true)
    Member.new(sub:, email:, password:, verified:, active: true).tap { |m| @clubs[club] << m }
  end

  def find(club, sub) = @clubs[club].find { |m| m.sub == sub }

  # 会員のアカウントを停止し、ログイン中の状態も消す。
  def suspend(club, sub)
    find(club, sub).active = false
    @sessions.delete_if { |_, session| session == [club, sub] }
  end

  # 発行者、宛先、期限などを決めてIDトークンを作る。
  def id_token(club, member, client_id: "events", nonce: nil, at: Time.now, key: @key)
    payload = {iss: issuer(club), sub: member.sub, aud: client_id, iat: at.to_i, exp: at.to_i + 600, nonce:,
               email: member.email, email_verified: member.verified}.compact
    JWT.encode(payload, key, "RS256", {kid: @kid})
  end

  def logout_token(club, sub)
    now = Time.now.to_i
    payload = {iss: issuer(club), sub:, aud: "events", iat: now, exp: now + 120, jti: SecureRandom.uuid,
               events: {"http://schemas.openid.net/event/backchannel-logout" => {}}}
    JWT.encode(payload, @key, "RS256", {kid: @kid, typ: "logout+jwt"})
  end

  # ログイン済みのブラウザが /authorize を開いたときに発行する認可コード。
  def issue(club, member, params)
    code = SecureRandom.urlsafe_base64(32)
    @codes[code] = Code.new(club:, client_id: params["client_id"], redirect_uri: params["redirect_uri"], nonce: params["nonce"],
                            challenge: params["code_challenge"], sub: member.sub, expires_at: Time.now + 60)
    code
  end

  def call(env)
    request = Rack::Request.new(env)
    _, club, action = request.path_info.split("/")
    case [request.request_method, action]
    when %w[GET authorize] then authorize(club, request)
    when %w[POST login] then login(club, request)
    when %w[POST token] then token(club, request)
    when %w[GET jwks] then json(200, {keys: [JWT::JWK.new(@key, {kid: @kid, use: "sig", alg: "RS256"}).export]})
    else [404, {}, []]
    end
  end

  private

  def authorize(club, request)
    params = request.params
    # 登録していない戻り先へは移動させず、この画面でエラーを表示する。
    unless @redirect_uris[params["client_id"]]&.include?(params["redirect_uri"])
      return page(400, "<h1>ログインを続けられません</h1><p>戻り先のURL（redirect_uri）が登録されていません。</p>")
    end
    member = signed_in(club, request)
    return back(club, member, params) if member

    hidden = params.map { |name, value| %(<input type="hidden" name="#{ERB::Util.h(name)}" value="#{ERB::Util.h(value)}">) }.join
    page(200, <<~HTML)
      <h1>ツドイ　写真クラブのログイン</h1>
      <form method="post" action="/#{club}/login">#{hidden}
        <label>クラブのメールアドレス<input name="email"></label>
        <label>クラブのパスワード<input name="password" type="password"></label>
        <button name="choice" value="login">ログイン</button>
        <button name="choice" value="cancel">キャンセル</button>
      </form>
    HTML
  end

  def login(club, request)
    params = request.params
    return redirect(params["redirect_uri"], error: "access_denied", state: params["state"]) if params["choice"] == "cancel"

    member = @clubs[club].find { |m| m.email == params["email"] && m.password == params["password"] && m.active }
    return page(401, "<h1>ログインできません</h1>") unless member

    session = SecureRandom.hex(16)
    @sessions[session] = [club, member.sub]
    back(club, member, params, "set-cookie" => "tsudoi=#{session}; path=/; secure; httponly; samesite=lax")
  end

  def token(club, request)
    client_id, secret = request.get_header("HTTP_AUTHORIZATION").to_s.delete_prefix("Basic ").unpack1("m").split(":", 2)
    raise Refused, "invalid_client" unless client_id == "events" && Rack::Utils.secure_compare(secret.to_s, @client_secret)

    member, nonce = request.params["grant_type"] == "password" ? by_password(club, request.params) : by_code(club, client_id, request.params)
    json(200, {access_token: SecureRandom.urlsafe_base64(32), token_type: "Bearer", expires_in: 600,
               id_token: id_token(club, member, client_id:, nonce:)})
  rescue Refused => e
    json(e.message == "invalid_client" ? 401 : 400, {error: e.message})
  end

  # 認可コードは1回だけ使える。戻り先と、PKCEの値も確認する。
  def by_code(club, client_id, params)
    code = @codes.delete(params["code"])
    raise Refused, "invalid_grant" unless code && code.club == club && code.client_id == client_id && code.expires_at > Time.now
    raise Refused, "invalid_grant" unless code.redirect_uri == params["redirect_uri"]
    raise Refused, "invalid_grant" unless code.challenge.nil? ? params["code_verifier"].to_s.empty? : code.challenge == challenge(params["code_verifier"])

    [find(club, code.sub), code.nonce]
  end

  # ユーザー名とパスワードをほかのサービスから受け取る古い方法。
  def by_password(club, params)
    member = @clubs[club].find { |m| m.email == params["username"] && m.password == params["password"] && m.active }
    raise Refused, "invalid_grant" unless member

    [member, nil]
  end

  def challenge(verifier) = [OpenSSL::Digest::SHA256.digest(verifier.to_s)].pack("m0").tr("+/", "-_").delete("=")

  def signed_in(club, request)
    owner, sub = @sessions[request.cookies["tsudoi"]]
    member = find(club, sub) if owner == club
    member if member&.active
  end

  def back(club, member, params, headers = {})
    redirect(params["redirect_uri"], {code: issue(club, member, params), state: params["state"]}, headers)
  end

  def redirect(url, query, headers = {}) = [302, {"location" => "#{url}?#{Rack::Utils.build_query(query.compact)}", **headers}, []]
  def json(status, body) = [status, {"content-type" => "application/json", "cache-control" => "no-store"}, [JSON.generate(body)]]

  def page(status, body)
    [status, {"content-type" => "text/html; charset=utf-8"}, ["<!DOCTYPE html><title>ツドイ</title>#{body}"]]
  end
end
