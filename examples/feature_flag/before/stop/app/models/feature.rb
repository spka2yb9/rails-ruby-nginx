class Feature < ApplicationRecord
  #region cached
  def self.enabled?(name, account)
    feature = Rails.cache.fetch("feature/#{name}", expires_in: 1.minute) do
      find_by(name:)
    end
    feature&.enabled_for?(account) || false
  end
  #endregion

  def enabled_for?(account)
    return percentage == 100 unless account
    return true if hosts? && account.host?

    Zlib.crc32("#{name}-#{account.id}") % 100 < percentage
  end
end
