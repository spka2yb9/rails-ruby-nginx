# frozen_string_literal: true

class ApplicationRecord < ActiveRecord::Base
  self.abstract_class = true
end

ActiveRecord::Schema.define do
  create_table(:api_clients) { |t| t.string :name, null: false; t.string :token_digest, null: false; t.bigint :organizer_id, null: false }
  #region table
  create_table :request_keys do |t|
    t.references :api_client, foreign_key: true, null: false
    t.string :key, null: false
    t.string :fingerprint, null: false
    t.references :reservation, foreign_key: true
    t.integer :status, null: false
    t.timestamps
    t.index [:api_client_id, :key], unique: true
  end
  #endregion
end

class ApiClient < ApplicationRecord
  belongs_to :organizer, class_name: "Account"
  def self.digest(token) = OpenSSL::Digest::SHA256.hexdigest(token)
end

#region model
class RequestKey < ApplicationRecord
  class Reused < StandardError; end
  belongs_to :api_client
  belongs_to :reservation, optional: true

  def self.once(client:, key:, content:)
    fingerprint = OpenSSL::Digest::SHA256.hexdigest(content.to_json)
    transaction do
      row = create!(api_client: client, key:, fingerprint:, status: 201)
      row.update!(reservation: yield)
      row
    end
  rescue ActiveRecord::RecordNotUnique
    row = find_by(api_client: client, key:) || raise
    raise Reused unless row.fingerprint == fingerprint
    row
  end
end
#endregion
