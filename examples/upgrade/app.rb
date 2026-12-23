# frozen_string_literal: true

class ApplicationRecord < ActiveRecord::Base
  self.abstract_class = true
end
class Account < ApplicationRecord; end
class Event < ApplicationRecord
  has_many :reservations
end

#region reservation
class Reservation < ApplicationRecord
  belongs_to :event
  belongs_to :account
  attr_readonly :entry_code
  after_commit :mail_receipt, on: :create
  after_commit :notify_host, on: :create
end
#endregion
class Reservation
  SENT = []
  def mail_receipt = SENT << "参加者への受付メール"
  def notify_host = SENT << "主催者への通知"
end

class ApplicationController < ActionController::Base; end
class ApplicationJob < ActiveJob::Base; end

class EventsController < ApplicationController
  #region event
  def show
    render json: Event.find(params[:id]).slice(:id, :title)
  end
  #endregion
end

class LoginsController < ApplicationController
  def create
    session[:login_id] = 1
    head :no_content
  end

  def show = head(session[:login_id] ? 200 : 401)
end

UpgradeApp.routes.draw do
  get "/events/:id", to: "events#show"
  post "/login", to: "logins#create"
  get "/me", to: "logins#show"
  get "/events/:event_id/roster", to: "rosters#show"
  get "/events/:event_id/labels", to: "labels#index"
  get "/events/:event_id/seat_map", to: "seat_maps#show"
end
