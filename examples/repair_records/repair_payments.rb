# frozen_string_literal: true

#region repair
class RepairPayments
  def self.call(reservation_ids, from:, to:, reason:, **people)
    Payment.where(reservation_id: reservation_ids).find_each do |payment|
      theirs = Minato.find(payment.reference)
      evidence = "ミナト決済の #{theirs["id"]} は #{theirs["status"]}"
      Correction.record!(payment, "state", from:, to:, reason:, evidence:,
                         **people) { payment.apply(theirs) }
    end
  end
end
#endregion
