# frozen_string_literal: true

# 募集ページ。ブラウザに保存したレスポンスの使い方を変えて比べる。
class PageController < ApplicationController
  skip_before_action :require_account
end
module Pages
  class PlainController < PageController
    #region plain
    def show
      @event = Event.find(params[:id])
    end
    #endregion
  end

  class ByEventController < PageController
    #region by_event
    def show
      @event = Event.find(params[:id])
      fresh_when @event
    end
    #endregion
  end

  class BySeatsController < PageController
    #region by_seats
    def show
      @event = Event.find(params[:id])
      @seats = @event.seats_left
      fresh_when etag: [@event, @seats]
    end
    #endregion
  end

  class ForMinuteController < PageController
    #region for_minute
    def show
      @event = Event.find(params[:id])
      expires_in 1.minute
    end
    #endregion
  end

  class SharedController < PageController
    #region shared
    def show
      @event = Event.find(params[:id])
      expires_in 1.minute, public: true
    end
    #endregion
  end

  class CachedController < PageController
    def show
      @event = Event.find(params[:id]).extend(Seats::Timed)
      @seats = @event.shown_seats
    end
  end
end

# 自分の予約のページ。会員ごとに内容が違う。
class TicketController < ApplicationController
  before_action { @ticket = @account.reservations.confirmed.first! }
end
module Tickets
  class PlainController < TicketController
    def show = nil
  end

  class SharedController < TicketController
    def show = expires_in(1.minute, public: true)
  end
end

# 募集ページの上部。イベント名と、開いた人の予約を表示する。
class TopController < ApplicationController
  before_action do
    @event = Event.find(params[:id])
    @ticket = @account.reservations.confirmed.find_by(event: @event)
  end
  def show = nil
end
module Tops
  class WholeController < TopController; end
  class SplitController < TopController; end
end

class LimitedController < ApplicationController
  skip_before_action :require_account
  #region limit
  rate_limit to: 5, within: 1.minute
  #endregion
  def create = head(:created)
end
