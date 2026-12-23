# frozen_string_literal: true

# 名簿を開くイベントの検索方法を3通りに変えて比べる。
module Rosters
  class Base < MemberController
    before_action :require_account
  end

  class ByOrganizer < Base
    #region organizer
    def show
      event = @account.hosted_events.find(params[:event_id])
      render json: event.reservations.confirmed.order(:id).pluck(:id, :name)
    end
    #endregion
  end

  class ByRole < Base
    #region role
    def show
      return head 404 unless @account.memberships.exists?
      event = Event.find(params[:event_id])
      render json: event.reservations.confirmed.order(:id).pluck(:id, :name)
    end
    #endregion
  end

  class ByOrganization < Base
    #region organization
    def show
      organization = @account.organizations.find(params[:organization_id])
      event = organization.events.find(params[:event_id])
      render json: event.reservations.confirmed.order(:id).pluck(:id, :name)
    end
    #endregion
  end
end
