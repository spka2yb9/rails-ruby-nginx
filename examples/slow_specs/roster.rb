# 名簿の1ページ分を取得する。
class Roster
  PER = 50

  def initialize(event, page: 1)
    @event, @page = event, page
  end

  def heading = "#{@event.id}番のイベント　#{tickets.count}件"
  def rows = tickets.order(:id).limit(PER).offset(PER * (@page - 1)).pluck(:name)

  private

  def tickets = @event.reservations.confirmed
end
