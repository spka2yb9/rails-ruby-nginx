class SurveyAnswersController < ApplicationController
  skip_before_action :require_account
  before_action :set_reservation

  def new
    @answer = @reservation.survey_answer || @reservation.build_survey_answer
  end

  def create
    @answer = @reservation.survey_answer || @reservation.build_survey_answer
    if @answer.update(answer_params)
      render :thanks
    else
      render :new, status: :unprocessable_content
    end
  end

  private

  def set_reservation
    @reservation = Reservation.confirmed.find_by_token_for(:survey, params[:token])
    head :not_found unless @reservation
  end

  def answer_params
    params.expect(survey_answer: [:rating, :comment])
  end
end
