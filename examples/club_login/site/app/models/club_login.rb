require "net/http"

# ツドイでのログイン1回分。values は、ログインを始めたブラウザのセッションに保存する。
class ClubLogin
  class Refused < StandardError; end

  #region settings
  ISSUER = "https://id.tsudoi.example/photo"
  CLIENT_ID = "events"
  CALLBACK = "https://events.example.com/club_login/callback"
  #endregion

  attr_reader :values

  def initialize(values) = @values = values

  #region start
  def self.start
    new("state" => SecureRandom.urlsafe_base64(32),
        "nonce" => SecureRandom.urlsafe_base64(32),
        "verifier" => SecureRandom.urlsafe_base64(32))
  end
  #endregion

  #region url
  def url
    digest = OpenSSL::Digest::SHA256.digest(values["verifier"])
    query = {
      response_type: "code",
      client_id: CLIENT_ID,
      redirect_uri: CALLBACK,
      scope: "openid email",
      state: values["state"],
      nonce: values["nonce"],
      code_challenge: Base64.urlsafe_encode64(digest, padding: false),
      code_challenge_method: "S256"
    }
    "#{ISSUER}/authorize?#{query.to_query}"
  end
  #endregion

  #region finish
  def finish(params)
    raise Refused, params[:error] if params[:error]
    raise Refused, "state" unless same?("state", params[:state])

    verify(exchange(params[:code]))
  end
  #endregion

  #region exchange
  def exchange(code)
    uri = URI("#{ISSUER}/token")
    request = Net::HTTP::Post.new(uri)
    request.basic_auth(CLIENT_ID, Rails.configuration.x.tsudoi_secret)
    request.set_form_data(
      grant_type: "authorization_code",
      code:,
      redirect_uri: CALLBACK,
      code_verifier: values["verifier"]
    )
    options = {use_ssl: true, open_timeout: 2, read_timeout: 5}
    response = Net::HTTP.start(uri.host, uri.port, options) do |http|
      http.request(request)
    end
    raise Refused, "code" unless response.is_a?(Net::HTTPOK)

    JSON.parse(response.body)["id_token"]
  end
  #endregion

  #region verify
  def verify(id_token)
    token = JWT::EncodedToken.new(id_token)
    token.verify_signature!(algorithm: "RS256", key_finder: keys)
    token.verify_claims!(iss: ISSUER)
    token.verify_claims!(aud: CLIENT_ID)
    token.verify_claims!(:exp, required: ["exp"])
    raise Refused, "nonce" unless same?("nonce", token.payload["nonce"])

    token.payload
  rescue JWT::DecodeError => e
    raise Refused, e.class.name
  end
  #endregion

  #region same
  def same?(name, received)
    values[name].present? && received == values[name]
  end
  #endregion

  #region keys
  def keys
    loader = lambda do |options|
      Rails.cache.delete("tsudoi/jwks") if options[:kid_not_found]
      Rails.cache.fetch("tsudoi/jwks", expires_in: 1.hour) do
        JSON.parse(Net::HTTP.get(URI("#{ISSUER}/jwks")))
      end
    end
    JWT::JWK::KeyFinder.new(jwks: loader)
  end
  #endregion

  #region logout
  LOGOUT_EVENT = "http://schemas.openid.net/event/backchannel-logout"

  def self.verify_logout(logout_token)
    token = JWT::EncodedToken.new(logout_token)
    token.verify_signature!(algorithm: "RS256", key_finder: new({}).keys)
    token.verify_claims!(:exp, iss: ISSUER, aud: CLIENT_ID, required: %w[exp sub])
    claims = token.payload
    raise Refused, "events" unless claims.dig("events", LOGOUT_EVENT)
    raise Refused, "nonce" if claims.key?("nonce")

    claims
  rescue JWT::DecodeError => e
    raise Refused, e.class.name
  end
  #endregion
end
