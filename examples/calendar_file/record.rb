# frozen_string_literal: true

require_relative "setup"
require_relative "calendar_app"
require "open3"

NOTE = "星図のPDFを印刷し、懐中電灯と一緒に用意しておいてください。\n参加用のURLは、開始の15分前にメールで送ります。"
WAYS = %w[hand/first hand/fixed gem/first gem/fixed].freeze
# 4つのファイルは同じ名前のクラスを定義するので、別々のモジュールの中で読み込む。
BUILDERS = WAYS.to_h do |way|
  [way, Module.new.tap { |scope| scope.module_eval(File.read("#{ROOT}/#{way}.rb")) }.const_get(:EventCalendar)]
end

def fresh
  [Event, Announcement].each(&:delete_all)
  Event.create!(id: 21, title: "オンライン星空案内", starts_at: at(9, 4, 20), ends_at: at(9, 4, 21),
                announcement: Announcement.new(body: NOTE))
end

# 出力するたびに変わるUUIDは、記録に残さない。URLから計算したUUIDは、いつも同じ値になる。
STABLE = Digest::UUID.uuid_v5(Digest::UUID::URL_NAMESPACE, "https://events.example.com/events/21")
def tidy(ics) = ics.gsub(/\h{8}(-\h{4}){3}-\h{12}/) { |uid| uid == STABLE ? uid : "（出力するたびに変わる値）" }

def try(builder)
  ics = builder.new(fresh).to_ics
  read = ->(zone) { CalendarApp.new(zone).import(ics).entries }
  # 一度取り込んだ後で、変更したイベントのファイルをもう一度取り込む。
  again = lambda do |changes|
    event = fresh
    phone = CalendarApp.new("Asia/Tokyo").import(builder.new(event).to_ics)
    travel 1.hour
    event.update!(changes)
    phone.import(builder.new(event).to_ics).entries
  end
  {
    ics: tidy(ics).split(/\r?\n/),
    crlf: ics.lines.all? { |line| line.end_with?("\r\n") },
    tokyo: read.("Asia/Tokyo"),
    singapore: read.("Asia/Singapore"),
    longest: ics.split(/\r?\n/).map(&:bytesize).max,
    moved: again.({starts_at: at(9, 4, 20, 30), ends_at: at(9, 4, 21, 30)}),
    called_off: again.({called_off_at: at(9, 3, 12)})
  }
end

def lines(way)
  File.readlines("#{ROOT}/#{way}.rb").count { |line| line.match?(/\S/) && !line.match?(/^\s*#/) }
end

def spec(way)
  output, = Open3.capture2(ENV.to_h.merge("CALENDAR" => "#{ROOT}/#{way}.rb"),
                           "bundle", "exec", "rspec", "#{ROOT}/spec/event_calendar_spec.rb", "--format", "json")
  JSON.parse(output[/\{.*\}/m])["examples"].map { |e| {name: e["description"], ok: e["status"] == "passed"} }
end

runs = WAYS.to_h do |way|
  travel_to at(7, 27, 10)
  [way, {lines: lines(way), **try(BUILDERS[way])}]
end
travel_back
records = {
  versions: {ruby: RUBY_VERSION, rails: ActiveRecord.version.to_s, icalendar: Icalendar::VERSION,
             mysql: ActiveRecord::Base.connection.select_value("SELECT VERSION()")},
  note: NOTE.lines(chomp: true),
  runs:,
  spec: %w[hand/fixed gem/fixed].to_h { |way| [way, spec(way)] }
}
File.write("#{ROOT}/records.json", JSON.pretty_generate(records) + "\n")
puts "4つの書き方を記録しました"
