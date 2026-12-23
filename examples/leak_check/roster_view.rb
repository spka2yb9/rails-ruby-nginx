# frozen_string_literal: true

# 名簿を開いた会員、IPアドレス、時刻、人数を監査ログに保存する。
class RosterView < ActiveRecord::Base
  belongs_to :event
  belongs_to :account

  def self.create_table
    ActiveRecord::Schema.define do
      #region table
      create_table :roster_views do |t|
        t.references :event, null: false, foreign_key: true
        t.references :account, null: false, foreign_key: true
        t.string :address, null: false
        t.integer :people, null: false
        t.datetime :created_at, null: false
      end
      #endregion
    end
  end
end

class ReservationsController < MemberController
  #region roster
  def roster
    event = @account.hosted_events.find(params[:event_id])
    people = event.reservations.confirmed.order(:id).pluck(:id, :name)
    RosterView.create!(event:, account: @account, address: request.remote_ip,
                       people: people.size)
    render json: people
  end
  #endregion
end
