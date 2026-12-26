class Account < ApplicationRecord
  has_secure_password
  has_many :logins
  has_many :identities
  has_many :memberships
  has_many :organizations, through: :memberships
  has_many :recovery_codes
  encrypts :otp_secret

  #region accept_otp
  def accept_otp?(code, now: Time.current)
    step = Totp.step(now)
    totp = Totp.new([otp_secret].pack("H*"))
    found = [step, step - 1, step + 1].find do |n|
      ActiveSupport::SecurityUtils.secure_compare(totp.code(n), code)
    end
    return false unless found

    Account.where(id:).where("otp_last_step < ?", found)
           .update_all(otp_last_step: found) == 1
  end
  #endregion

  #region recovery
  def use_recovery_code?(code)
    digest = OpenSSL::Digest::SHA256.hexdigest(code)
    recovery_codes.where(digest:, used_at: nil)
                  .update_all(used_at: Time.current) == 1
  end
  #endregion
end
