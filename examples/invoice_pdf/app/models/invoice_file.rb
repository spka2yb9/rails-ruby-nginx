# frozen_string_literal: true

#region model
class InvoiceFile < ApplicationRecord
  belongs_to :invoice
  has_one_attached :pdf
end
#endregion
