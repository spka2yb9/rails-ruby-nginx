class WaitlistEntry < ApplicationRecord
  belongs_to :event
  belongs_to :account

  def offer!
    update!(state: "offered", offered_until: 2.days.from_now)
  end
end
