class Feature < ApplicationRecord
  def self.enabled?(name, account)
    find_by(name:)&.enabled_for?(account) || false
  end

  def enabled_for?(account)
    return true if hosts? && account.host?

    Zlib.crc32("#{name}-#{account.id}") % 100 < percentage
  end
end
