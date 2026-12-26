# frozen_string_literal: true

# 第13〜18章の小さなアプリ。後の章でも、この設定とモデルを使って実行する。パスワードの再設定は、本人確認が終わった後の処理だけを実装する。
class Account < ActiveRecord::Base
  #region account
  has_secure_password
  has_many :logins
  has_many :reservations
  has_many :hosted_events, class_name: "Event", foreign_key: :organizer_id
  #endregion

  #region password_reset
  def replace_password!(new_password)
    transaction do
      update!(password: new_password)
      Login.where(account_id: id).delete_all
    end
  end
  #endregion
end

class Login < ActiveRecord::Base
  belongs_to :account
end

class Event < ActiveRecord::Base
  belongs_to :organizer, class_name: "Account"
  has_many :reservations

  #region deadline
  def open_for_changes?(now = Time.current)
    now < closes_at
  end
  #endregion

  def reserve!(account, name)
    with_lock do
      raise Reservation::Closed unless open_for_changes?
      confirmed = reservations.confirmed
      raise Reservation::Conflict if confirmed.exists?(account: account) || confirmed.count >= capacity

      ticket = reservations.create!(account: account, name: name)
      ticket.changes_log.create!(action: "booked", actor_id: account.id)
      ticket
    end
  end
end

class Reservation < ActiveRecord::Base
  class Closed < StandardError; end
  class Conflict < StandardError; end

  belongs_to :event
  belongs_to :account
  has_many :changes_log, class_name: "BookingChange"
  validates :name, presence: true
  scope :confirmed, -> { where(status: "confirmed") }

  #region change
  def change!(actor:, action:, name: nil)
    with_lock do
      raise Closed unless event.open_for_changes?
      raise Conflict unless status == "confirmed"
      case action
      when "renamed" then update!(name: name)
      when "cancelled" then update!(status: "cancelled")
      else raise ArgumentError
      end
      changes_log.create!(action: action, actor_id: actor.id)
    end
  end
  #endregion
end

class BookingChange < ActiveRecord::Base
  belongs_to :reservation
  belongs_to :actor, class_name: "Account"
  validates :action, inclusion: { in: %w[booked renamed cancelled] }
end

class MemberController < ActionController::Base
  protect_from_forgery with: :exception
  rescue_from(ActionController::InvalidAuthenticityToken) { head 422 }
  rescue_from(ActiveRecord::RecordNotFound) { head 404 }
  rescue_from(ActiveRecord::RecordInvalid) { head 422 }
  rescue_from(Reservation::Closed, Reservation::Conflict) { head 409 }

  private

  #region identify
  def current_login
    Login.where("expires_at > ?", Time.current).find_by(id: session[:login_id])
  end

  def require_account
    @account = current_login&.account
    head 401 unless @account
  end
  #endregion
end

class LoginsController < MemberController
  # テストで使うCSRFトークンだけを返す。値は実行記録に書き出さない。
  def form
    render plain: form_authenticity_token
  end

  #region sign_in
  def create
    account = Account.authenticate_by(email: params[:email], password: params[:password])
    return head 401 unless account

    current_login&.destroy!
    reset_session
    login = account.logins.create!(expires_at: 2.hours.from_now)
    session[:login_id] = login.id
    head 204
  end
  #endregion

  def show
    require_account
    render plain: @account.id if @account
  end

  #region sign_out
  def destroy
    current_login&.destroy!
    reset_session
    head 204
  end
  #endregion
end

class ReservationsController < MemberController
  before_action :require_account
  #region access
  def show
    ticket = @account.reservations.find(params[:id])
    render plain: ticket.name
  end

  def roster
    event = @account.hosted_events.find(params[:event_id])
    render json: event.reservations.confirmed.order(:id).pluck(:id, :name)
  end
  #endregion

  #region update
  def update
    ticket = @account.reservations.find(params[:id])
    input = params.expect(reservation: [:name])
    ticket.change!(actor: @account, action: "renamed", name: input[:name])
    head 204
  end
  #endregion

  def cancel
    ticket = @account.reservations.find(params[:id])
    ticket.change!(actor: @account, action: "cancelled")
    head 204
  end
end

class ChecksController < MemberController
  before_action :require_account
  #region limit
  rate_limit to: 2, within: 1.minute, by: -> { @account.id },
             only: :show, store: ActiveSupport::Cache::MemoryStore.new,
             with: -> { head 429 }
  #endregion

  def show
    head 200
  end
end
