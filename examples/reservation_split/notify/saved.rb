# frozen_string_literal: true

# 「予約が確定した」ことを予約と一緒に保存し、3つの処理はジョブから呼び出す。
class Reservation
  def confirm
    event.with_lock do
      reload
      next status == "confirmed" unless status == "held"

      taken = event.reservations.holding_seat.where.not(id:).count
      seat = held_until.future? || taken < event.capacity
      update!(status: seat ? "confirmed" : "cancelled", held_until: nil)
      next false unless seat

      #region confirm
      changes_log.create!(action: "booked", actor_id: account_id)
      DomainEvent.record!("reservation_confirmed", self)
      true
      #endregion
    end
  end
end

#region event
class DomainEvent < ApplicationRecord
  RECEIVERS = {
    "reservation_confirmed" => %w[IssueReceipt AddAttendance SendConfirmation]
  }.freeze
  belongs_to :reservation
  has_many :deliveries, class_name: "EventDelivery"

  def self.record!(name, reservation)
    event = create!(name:, reservation:)
    RECEIVERS.fetch(name).each { |receiver| event.deliveries.create!(receiver:) }
  end
end
#endregion

#region delivery
class EventDelivery < ApplicationRecord
  belongs_to :domain_event

  def run
    with_lock do
      next if done_at

      receiver.constantize.call(domain_event.reservation)
      update!(done_at: Time.current)
    end
  end
end
#endregion

#region job
class DeliverEventsJob < ApplicationJob
  def perform
    EventDelivery.where(done_at: nil).find_each do |delivery|
      Rails.error.handle { delivery.run }
    end
  end
end
#endregion
