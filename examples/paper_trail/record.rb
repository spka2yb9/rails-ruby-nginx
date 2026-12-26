# frozen_string_literal: true

require_relative "setup"
require_relative "ways"
extend ActiveSupport::Testing::TimeHelpers

User.create!(id: 3, name: "小林")
User.create!(id: 9, name: "事務局")

# 申し込んだ日時と、取り消した日時。
BOOKED, CANCELLED = Time.zone.local(2027, 6, 1, 20), Time.zone.local(2027, 6, 11, 2)

def request(verb, path, user)
  http = ActionDispatch::Integration::Session.new(ClubApp)
  http.public_send(verb, path, headers: {"X-User" => user.to_s})
  raise http.response.body unless http.response.successful?
end

# versions の1行。変更したカラムだけを残す。
def version(row)
  {event: row.event, whodunnit: row.whodunnit, status: row.changeset["status"],
   object: row.object && PaperTrail.serializer.load(row.object).slice("id", "status")}
end

# 予約番号3を申し込んだ直後の状態に戻してから、取り消しの処理を1つだけ実行する。
def cancel
  [PaperTrail::Version, Reservation].each(&:delete_all)
  travel_to(BOOKED) { request(:post, "/reservations", 3) }
  sql = []
  listen = ActiveSupport::Notifications.subscribe("sql.active_record") do |event|
    text = event.payload[:sql].delete("`")
    sql << text[/\A(BEGIN|COMMIT|ROLLBACK|INSERT INTO \w+|UPDATE \w+|DELETE FROM \w+)/] if text.match?(/\A(BEGIN|INSERT|UPDATE|DELETE|COMMIT|ROLLBACK)/)
  end
  error = nil
  travel_to(CANCELLED) do
    yield
  rescue RuntimeError => e
    error = e.message
  end
  row = Reservation.find_by(id: 3)
  {sql:, error:, row: row && {status: row.status, touched: row.updated_at == CANCELLED},
   versions: PaperTrail::Version.order(:id).map { |v| version(v) }}
ensure
  ActiveSupport::Notifications.unsubscribe(listen)
end

data = {ruby: RUBY_VERSION, rails: Rails.version, mysql: ActiveRecord::Base.lease_connection.select_value("SELECT VERSION()"),
        paper_trail: PaperTrail::VERSION::STRING, columns: PaperTrail::Version.column_names, ways: {}}
ways = data[:ways]
ways[:screen] = cancel { request(:delete, "/reservations/3/cancel", 9) }
ways[:console] = cancel { Ways.console }
ways[:named] = cancel { Ways.named }
ways[:columns] = cancel { Ways.columns }
ways[:all] = cancel { Ways.all }
data[:expired] = cancel { Ways.expire }
ways[:destroy] = cancel { request(:delete, "/reservations/3", 9) }
# 削除したレコードを、versions の行から元のIDのまま戻す。
Ways.reify
data[:restored] = Reservation.find(3).slice(:id, :status)
ways[:delete] = cancel { Ways.delete }
# 変更した後で失敗すると、versions に追加した行も一緒にロールバックされる。
ways[:failed] = cancel do
  Reservation.transaction do
    Reservation.find(3).update!(status: "cancelled")
    raise "後の処理で失敗"
  end
end
File.write(File.join(__dir__, "records.json"), JSON.pretty_generate(data) + "\n")
puts JSON.generate(data)
