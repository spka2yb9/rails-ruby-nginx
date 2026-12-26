class SurveyAnswersController < ApplicationController
  skip_before_action :require_account
  before_action :set_reservation

  def new
    @answer = @reservation.survey_answers.new
  end

  def create
    @answer = @reservation.survey_answers.new(answer_params)
    if @answer.save
      render :thanks
    else
      render :new, status: :unprocessable_content
    end
  end

  private

  def set_reservation
    @reservation = Reservation.confirmed.find(params[:reservation_id])
  end

  def answer_params
    params.expect(survey_answer: [:rating, :comment])
  end
end
