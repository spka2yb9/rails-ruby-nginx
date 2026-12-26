# frozen_string_literal: true

# クラブのパスワードを予約サービスが受け取り、ツドイへ転送する案。比べるためだけに動かす。
class ClubLogin
  def self.check_password(email, password)
    uri = URI("#{ISSUER}/token")
    request = Net::HTTP::Post.new(uri)
    request.basic_auth(CLIENT_ID, Rails.configuration.x.tsudoi_secret)
    request.set_form_data(grant_type: "password", username: email, password:, scope: "openid email")
    response = Net::HTTP.start(uri.host, uri.port, use_ssl: true) { |http| http.request(request) }
    JWT.decode(JSON.parse(response.body)["id_token"], nil, true, algorithms: ["RS256"], jwks: JSON.parse(Net::HTTP.get(URI("#{ISSUER}/jwks")))).first
  end
end
