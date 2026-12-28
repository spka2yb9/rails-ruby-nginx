# frozen_string_literal: true

require "digest"

# 前のシステムに保存されていたパスワードの値を引き継ぐ会員。

#region model
class Account < ApplicationRecord
  has_secure_password

  # md5_password が true の会員は、MD5の値をbcryptで計算して保存した。
  def authenticate_password(password)
    return super unless md5_password?
    return false unless super(Digest::MD5.hexdigest(password))

    assign_attributes(password:, md5_password: false)
    save!(validate: false)
    self
  end
end
#endregion

#region import
# 保存されている値の形から、新しい会員に設定する項目を決める。
def password_from(stored)
  case stored
  when /\A\$2[aby]\$\d\d\$.{53}\z/ then {password_digest: stored}
  when /\A[0-9a-f]{32}\z/ then {password: stored, md5_password: true}
  else {password: SecureRandom.hex(16)}
  end
end
#endregion
