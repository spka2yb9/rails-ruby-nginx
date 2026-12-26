class SendSurveysJob < ApplicationJob
  def perform(event)
    event.reservations.confirmed.find_each do |reservation|
      SurveyMailer.invite(reservation).deliver_later
    end
  end
end
