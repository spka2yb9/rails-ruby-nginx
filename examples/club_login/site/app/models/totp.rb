# シークレットと時刻から、6桁のコードを計算する。
class Totp
  SECONDS = 30

  def self.step(time) = time.to_i / SECONDS

  def initialize(secret, digits: 6)
    @secret = secret
    @digits = digits
  end

  #region code
  def code(step)
    hash = OpenSSL::HMAC.digest("SHA1", @secret, [step].pack("Q>"))
    start = hash.bytes.last % 16
    number = hash[start, 4].unpack1("N") % (2**31)
    (number % (10**@digits)).to_s.rjust(@digits, "0")
  end
  #endregion
end
