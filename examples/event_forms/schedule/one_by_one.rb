# frozen_string_literal: true

# 45/0で比べる、行ごとに保存する書き方。
class SchedulesController < EventsController
  #region update
  def update
    rows = params.expect(items: [[:id, :starts_at, :title]])
    results = rows.map do |row|
      @event.schedule_items.find(row[:id]).update(row)
    end
    if results.all?
      redirect_to @event, status: :see_other
    else
      render :edit, status: 422
    end
  end
  #endregion
end
