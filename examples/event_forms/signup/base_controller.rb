# frozen_string_literal: true

# 会員登録と申し込みを受け付けるコントローラーの共通部分
class SignupBaseController < MemberController
  before_action { @event = Event.find(params[:event_id]) }
  #region rescue
  rescue_from ActiveRecord::RecordInvalid do |e|
    show_errors(e.record.errors.full_messages)
  end
  rescue_from Reservation::Closed, Reservation::Conflict do
    show_errors(["満席か、受付が終了しています"])
  end
  #endregion

  private

  def signup_params
    params.expect(signup: [:email, :password, :name])
  end

  def show_errors(messages)
    @messages = messages
    render :new, status: 422
  end
end
