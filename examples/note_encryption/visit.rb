# frozen_string_literal: true

# 同じ3件の申し込みを、メモの保存方法を変えて受け付け、どこで何が見えるかを調べる。使い方 ruby visit.rb plain|encrypted|deterministic
require_relative "app"
require model_file(ARGV.fetch(0))

class ReservationsController < ActionController::Base
  def create
    ticket = Reservation.create!(params.expect(reservation: [:name, :note]))
    redirect_to "/reservations/#{ticket.id}", status: 303
  end

  def show = render(plain: Reservation.find(params[:id]).note)
end
NoteApp.routes.draw { resources :reservations, only: %i[create show] }

client = ActionDispatch::Integration::Session.new(NoteApp)
NOTES.each { |name, note| client.post "/reservations", params: {reservation: {name:, note:}} }
log = LOG.string.lines(chomp: true)
client.get "/reservations/3"
ticket = Reservation.find(3)
raw = raw_notes
puts JSON.generate({
  select: raw.last.last,
  parameters: log.grep(/Parameters: /).last.strip,
  sql: log.grep(/INSERT INTO/).last[/INSERT INTO.*/],
  screen: client.response.body,
  inspect: ticket.inspect.sub(/0x\h+/, "0x…"),
  note: ticket.note,
  filters: NoteApp.config.filter_parameters,
  where: Reservation.where(note: "双眼鏡を借りたい").ids,
  like: Reservation.where("note LIKE ?", "%双眼鏡%").ids,
  where_sql: Reservation.where(note: "双眼鏡を借りたい").to_sql,
  same: raw.group_by(&:last).values.map { |rows| rows.map(&:first) }.select(&:many?)
})
