class ApiClient < ActiveRecord::Base
  belongs_to :organizer, class_name: "Account"

  #region token
  # トークンを新しく生成し、ハッシュ値だけを保存する。元の値はこのときだけ返す。
  def issue_token!
    token = SecureRandom.hex(32)
    update!(token_digest: self.class.digest(token))
    token
  end

  def self.digest(token) = OpenSSL::Digest::SHA256.hexdigest(token)
  #endregion
end
