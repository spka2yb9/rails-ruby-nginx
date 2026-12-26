# frozen_string_literal: true

#region fields
class SignupForm
  include ActiveModel::Model
  include ActiveModel::Attributes

  attribute :email, :string
  attribute :password, :string
  attribute :name, :string
  attr_accessor :event

  validate { errors.merge!(account.errors) if account.invalid? }
  validates :name, presence: true
  #endregion

  #region save
  def save
    return false if invalid?

    Account.transaction do
      account.save!
      event.reserve!(account, name)
    end
    true
  rescue Reservation::Closed, Reservation::Conflict
    errors.add(:base, "満席か、受付が終了しています")
    false
  rescue ActiveRecord::RecordNotUnique
    errors.add(:email, :taken)
    false
  rescue ActiveRecord::RecordInvalid => e
    errors.merge!(e.record.errors)
    false
  end

  private

  def account
    @account ||= Account.new(email:, password:)
  end
end
#endregion
