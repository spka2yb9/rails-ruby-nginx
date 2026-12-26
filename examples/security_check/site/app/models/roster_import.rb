class RosterImport < ApplicationRecord
  belongs_to :event
  has_many :rows, -> { order(:line) }, class_name: "RosterImportRow"
end
