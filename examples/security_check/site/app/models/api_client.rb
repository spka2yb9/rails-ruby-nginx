class ApiClient < ApplicationRecord
  belongs_to :organizer, class_name: "Account"

  def self.digest(token) = OpenSSL::Digest::SHA256.hexdigest(token)
end
