class Approval < ApplicationRecord
  belongs_to :expense_request
  belongs_to :approver, class_name: "Account"
end

class Reminder < ApplicationRecord
  belongs_to :expense_request
  belongs_to :account
end
