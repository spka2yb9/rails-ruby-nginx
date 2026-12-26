# frozen_string_literal: true

# カードを描画した回数を数えるために、画面のヘルパーを呼び出した回数を記録する。
DRAWN = []
module EventsHelper
  #region helper
  def event_time(event) = event.starts_at.strftime("%-m月%-d日 %H:%M")
  #endregion
end
module CountDrawn
  def event_time(event)
    DRAWN << event.id
    super
  end
end
EventsHelper.prepend CountDrawn

module Lists
  class PlainController < ApplicationController
    skip_before_action :require_account
    helper EventsHelper
    #region index
    def index
      @events = Event.where(starts_at: Time.current.beginning_of_day..)
                     .order(:starts_at).includes(:guides)
    end
    #endregion
  end
  # 一覧の書き方ごとのコントローラー。カードのビューが同じものは、継承して同じファイルを使う。
  class EachController < PlainController; end
  class TogetherController < PlainController; end
  class WholeController < TogetherController; end
  class FinalController < TogetherController; end
end
