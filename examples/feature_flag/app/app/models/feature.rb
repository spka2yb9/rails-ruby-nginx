class Feature < ApplicationRecord
  #region enabled
  def self.enabled?(name, account)
    find_by(name:)&.enabled_for?(account) || false
  end

  def enabled_for?(account)
    return percentage == 100 unless account
    return true if hosts? && account.host?

    Zlib.crc32("#{name}-#{account.id}") % 100 < percentage
  end
  #endregion
end
