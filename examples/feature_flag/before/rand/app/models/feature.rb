class Feature < ApplicationRecord
  def self.enabled?(name, account)
    find_by(name:)&.enabled_for?(account) || false
  end

  #region rand
  def enabled_for?(account)
    return true if hosts? && account.host?

    rand(100) < percentage
  end
  #endregion
end
