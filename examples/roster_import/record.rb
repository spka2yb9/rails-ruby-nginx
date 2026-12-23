# frozen_string_literal: true

require "digest"
require "tmpdir"
require_relative "setup"
require_relative "reading"

HERE = __dir__
def sample(name) = File.binread(File.join(HERE, "files", "#{name}.csv"))
data = {**VERSIONS, csv: CSV::VERSION, readings: [], saved: {}, downloads: [], checks: [], imports: [], again: []}

# インポートのデータを削除し、写真教室（イベントID 8）を予約のない状態に戻す。
def reset(capacity: 5)
  RosterImport.find_each { |i| i.file.purge if i.file.attached? }
  [RosterImportRow, RosterImport].each(&:delete_all)
  reset_events(booked: [])
  Event.where(id: 8).update_all(capacity:)
  %w[roster_imports active_storage_blobs active_storage_attachments].each { |t| db.execute("ALTER TABLE #{t} AUTO_INCREMENT = 1") }
end
def upload(bytes, name: "roster.csv", type: "text/csv")
  Rack::Test::UploadedFile.new(StringIO.new(bytes), type, true, original_filename: name)
end
def stored = Dir[File.join(STORAGE, "**/*")].select { |f| File.file?(f) }

# 文字コードや引用符の有無が違うファイルを読む。
plain = sample("fixed").lines.first(3).join
files = {"plain" => plain, "quoted" => sample("quoted"),
         "bom" => "\uFEFF".b + plain.b, "cp932" => plain.dup.force_encoding("UTF-8").encode("CP932").b}
files.each do |file, bytes|
  %w[split csv text].each do |way|
    rows = begin
      raw = bytes.dup.force_encoding("UTF-8")
      if way == "text"
        import = RosterImport.new
        attached = Struct.new(:download).new(bytes.dup)
        import.define_singleton_method(:file) { attached }
        Reading.csv(import.text)
      else
        Reading.public_send(way, raw)
      end
    rescue CSV::MalformedCSVError, ArgumentError => e
      error = "#{e.class}: #{e.message}"
      nil
    end
    data[:readings] << {file:, way:, error:, rows: rows&.map { |r| r.map { |v| v&.scrub("\uFFFD") } }}
  end
end

# アップロードしたファイルについて、どこに何が保存されるか。
reset
host = Screen.new(5)
raise "インポートできません" unless host.post("/host/events/8/roster_imports", roster_import: {file: upload(sample("roster"))}) == 303
import = RosterImport.last
blob = import.file.blob
path = stored.fetch(0).delete_prefix(STORAGE + "/")
data[:saved] = {
  location: host.response.location, import: import.attributes.slice("id", "event_id", "uploaded_by_id", "state"),
  attachment: import.file.attachment.attributes.slice("name", "record_type", "record_id", "blob_id"),
  blob: blob.attributes.slice("id", "filename", "content_type", "byte_size", "service_name"),
  key_length: blob.key.size, path_fits: path == File.join(blob.key[0, 2], blob.key[2, 2], blob.key),
  same_bytes: File.binread(stored.first) == sample("roster"),
  rows: import.rows.pluck(:line, :email, :name, :state)
}

# 開く人を変えて、2つのURLからファイルを取得する。
own = "/host/events/8/roster_imports/#{import.id}/file"
standard = begin
  Rails.application.routes.url_helpers.rails_blob_path(import.file, only_path: true)
rescue NoMethodError
  "/rails/active_storage/blobs/redirect/#{blob.signed_id}/roster.csv"
end
{"host" => 5, "other" => 4, "guest" => 3, "nobody" => nil}.each do |who, id|
  {"own" => own, "standard" => standard}.each do |url, target|
    session = id ? Screen.new(id).session : ActionDispatch::Integration::Session.new(MemberApp).tap(&:https!)
    status = begin
      session.get(target)
      session.follow_redirect! while session.response.redirect?
      session.response.status
    rescue ActionController::RoutingError
      404
    end
    data[:downloads] << {who:, url:, draw: ActiveStorage.draw_routes, status:, read: session.response&.body.to_s.include?("ito@example.test")}
  end
end

if ActiveStorage.draw_routes
  # 種類とサイズを変えたファイルを送信する。
  zip = %w[[Content_Types].xml _rels/.rels xl/workbook.xml].map { |n| ["PK\x03\x04".b, 20, 0, 0, 0, 0, 0, 0, 0, n.bytesize, 0].pack("a4vvvvvVVVvv") + n }.join
  big = "email,name\n" + "ito@example.test,伊藤\n" * 60_000
  {"good" => [sample("roster"), "text/csv"], "excel_type" => [sample("roster"), "application/vnd.ms-excel"],
   "big" => [big, "text/csv"], "image" => ["\x89PNG\r\n\x1A\n".b + "0" * 64, "text/csv"], "book" => [zip, "text/csv"],
   "header" => [sample("roster").sub("email,name".b, "メール,名前".b), "text/csv"]}.each do |file, (bytes, type)|
    reset
    status = Screen.new(5).tap { |s| s.post("/host/events/8/roster_imports", roster_import: {file: upload(bytes, type:)}) }.response
    blob = ActiveStorage::Blob.new(filename: "roster.csv", content_type: type).tap { |b| b.unfurl(StringIO.new(bytes)) }
    data[:checks] << {file:, declared: type, found: blob.content_type, bytes: bytes.bytesize, status: status.status,
                      message: status.status == 303 ? nil : status.body.force_encoding("UTF-8"),
                      imports: RosterImport.count, blobs: ActiveStorage::Blob.count, files: stored.size, rows: RosterImportRow.count}
  end

  start = ->(name) do
    import = Event.find(8).roster_imports.create!(uploaded_by_id: 5, file: {io: StringIO.new(sample(name)), filename: "#{name}.csv", content_type: "text/csv"})
    import.tap(&:read_rows!)
  end
  show = ->(import) do
    {state: import.reload.state, rows: import.rows.reload.map { |r| r.attributes.slice("line", "email", "name", "state", "reason") },
     booked: Event.find(8).reservations.confirmed.order(:id).pluck(:name)}
  end

  # トランザクションの範囲と、ファイルや空席の違い。
  # taken は、青木さんが先に自分の画面から申し込んでいた場合。
  %w[each all].product([["wrong", "roster", 5], ["short", "fixed", 4], ["taken", "fixed", 5], ["clean", "fixed", 5]]).each do |way, (scene, file, capacity)|
    reset(capacity:)
    BookingIntake.call(event: Event.find(8), account: Account.find(2), name: "青木 葵", source: "web") if scene == "taken"
    import = start[file]
    import.public_send("register_#{way}!")
    data[:imports] << {way:, scene:, **show[import]}
  end

  # もう一度インポートする。
  %w[each all].product(%w[roster fixed rest]).each do |way, file|
    reset
    start["roster"].public_send("register_#{way}!")
    first = show[RosterImport.last]
    second = start[file]
    second.public_send("register_#{way}!")
    data[:again] << {way:, file:, first:, second: show[second]}
  end

  # 2行分を処理した時点でプロセスを止め、同じインポートを再開する。
  %w[each all].each do |way|
    reset
    import = start["fixed"]
    child = fork do
      count = 0
      ActiveSupport::Notifications.subscribe("sql.active_record") do |*, payload|
        booked = payload[:sql].start_with?("INSERT INTO `booking_changes`")
        count += 1 if booked
        exit!(9) if count == 2 && payload[:sql] == "COMMIT"
        exit!(9) if count == 3
      end
      import.public_send("register_#{way}!")
    end
    Process.wait(child)
    first = show[import]
    import = RosterImport.find(import.id)
    import.public_send("register_#{way}!")
    data[:again] << {way:, file: "resume", first:, second: show[import]}
  end

  # インポートが終わったら、名簿のファイルを削除する。
  reset
  import = start["fixed"]
  import.register_each!
  count = -> { {blobs: ActiveStorage::Blob.count, files: stored.size, rows: import.rows.count} }
  before = count.call
  import.file.purge
  data[:purge] = {before:, after: count.call, attached: import.reload.file.attached?}
  File.write(File.join(HERE, "records.json"), JSON.pretty_generate(data) + "\n")
else
  # Active StorageのURLを作らない設定。先に記録した結果に追加する。
  records = JSON.parse(File.read(File.join(HERE, "records.json")))
  records["downloads"].concat(data[:downloads].select { |d| d[:url] == "standard" })
  File.write(File.join(HERE, "records.json"), JSON.pretty_generate(records) + "\n")
end
puts "インポートの結果を記録しました（Active StorageのURL #{ActiveStorage.draw_routes ? "あり" : "なし"}）"
