class Host::ExportsController < Host::BaseController
  #region show
  def show
    events = Event.where(id: params[:event_ids])
    rows = Reservation.confirmed.where(event: events).includes(:event)
    csv = CSV.generate do |out|
      out << ["イベント", "名前"]
      rows.each { |r| out << [r.event.title, r.name] }
    end
    send_data csv, filename: "roster.csv", type: "text/csv"
  end
  #endregion
end
