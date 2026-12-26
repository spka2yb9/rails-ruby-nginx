class NoticesController < ApplicationController
  def show
    title = "夜の天体観測会"
    @title = title.strip
    @schedule = "8月21日 19:00〜21:00"
  end
end
