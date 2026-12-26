import type { RubyTask } from '../../labs/tasks'

/** Rails 8.1.2で同じ例外を発生させて出力したログ。日時、所要時間、IPアドレスは置き換えた。 */
export const logs = {
  first: `[req-1] Started GET "/absences/today" for 192.0.2.10
[req-1] Processing by AbsencesController#show as HTML
[req-1]   Parameters: {"id" => "today"}
[req-1] Completed 404 Not Found
[req-1] ActiveRecord::RecordNotFound (Couldn't find Absence with 'id'="today"):`,
  second: `[req-2] Started GET "/absences" for 192.0.2.11
[req-2] Processing by AbsencesController#index as HTML
[req-2] Completed 500 Internal Server Error
[req-2] ActionView::Template::Error (undefined method 'strftime' for nil)
[req-2]     1: <tr>
[req-2]     2:   <td><%= absence.name %></td>
[req-2]     3:   <td><%= absence.read_at.strftime("%H:%M") %></td>
[req-2]     4: </tr>
[req-2] app/views/absences/_row.html.erb:3
[req-2] app/views/absences/index.html.erb:4`,
  third: `[ActionDispatch::HostAuthorization::DefaultResponseApp] Blocked hosts: old-school.example.com`,
}

export const title: RubyTask = {
  kind: 'ruby',
  file: 'app/models/absence_list.rb',
  start: `module WithCount
  def title
    super + "（#{rows.size}人）"
  end
end

class AbsenceList
  include WithCount

  def initialize(rows)
    @rows = rows
  end

  def rows
    @rows
  end

  def title
    "今日の欠席"
  end
end

class LateList < AbsenceList
  def title
    "今日の遅刻"
  end
end`,
  spec: {
    file: 'spec/models/absence_list_spec.rb',
    code: `RSpec.describe "一覧の見出し" do
  it "欠席の一覧に人数を付ける" do
    list = AbsenceList.new(["田中", "鈴木", "佐藤"])
    expect(list.title).to eq("今日の欠席（3人）")
  end

  it "遅刻の一覧にも人数を付ける" do
    list = LateList.new(["山本", "中村"])
    expect(list.title).to eq("今日の遅刻（2人）")
  end
end`,
  },
  answer: `class AbsenceList
  def initialize(rows)
    @rows = rows
  end

  def rows
    @rows
  end

  def title
    "#{name}（#{rows.size}人）"
  end

  def name
    "今日の欠席"
  end
end

class LateList < AbsenceList
  def name
    "今日の遅刻"
  end
end`,
  others: [
    `module WithCount
  def title
    super + "（#{rows.size}人）"
  end
end

class AbsenceList
  prepend WithCount

  def initialize(rows)
    @rows = rows
  end

  def rows
    @rows
  end

  def title
    "今日の欠席"
  end
end

class LateList < AbsenceList
  prepend WithCount

  def title
    "今日の遅刻"
  end
end`,
  ],
}

export const maintenance: RubyTask = {
  kind: 'ruby',
  file: 'lib/maintenance.rb',
  start: `class Maintenance
  def initialize(app, active:)
    @app = app
    @active = active
  end

  def call(env)
    @app.call(env)
  end
end`,
  spec: {
    file: 'spec/lib/maintenance_spec.rb',
    code: `RSpec.describe Maintenance do
  it "作業中でなければ、アプリのレスポンスを返す" do
    app = ->(env) { [200, {}, ["欠席の一覧"]] }
    middleware =
      Maintenance.new(app, active: false)
    env = { "PATH_INFO" => "/absences" }

    expect(middleware.call(env))
      .to eq([200, {}, ["欠席の一覧"]])
  end

  it "作業中は、アプリを呼び出さずに503を返す" do
    app = ->(env) { raise "アプリを呼び出しました" }
    middleware =
      Maintenance.new(app, active: true)
    env = { "PATH_INFO" => "/absences" }

    status, headers, body = middleware.call(env)
    expect(status).to eq(503)
    expect(headers["retry-after"]).to eq("1800")
    expect(body.join).to include("メンテナンス中")
  end

  it "作業中でも、/up はアプリを呼び出す" do
    app = ->(env) { [200, {}, ["起動しています"]] }
    middleware =
      Maintenance.new(app, active: true)
    env = { "PATH_INFO" => "/up" }

    expect(middleware.call(env)[0]).to eq(200)
  end
end`,
  },
  answer: `class Maintenance
  MESSAGE = "ただいまメンテナンス中です。30分ほどしてから、もう一度開いてください。"

  def initialize(app, active:)
    @app = app
    @active = active
  end

  def call(env)
    return @app.call(env) if !@active || env["PATH_INFO"] == "/up"

    headers = {
      "content-type" => "text/plain; charset=utf-8",
      "retry-after" => "1800"
    }
    [503, headers, [MESSAGE]]
  end
end`,
}

export const filter: RubyTask = {
  kind: 'ruby',
  file: 'app/models/absence_list.rb',
  start: `module Filterable
  def filter(name, condition)
    # nameという名前のインスタンスメソッドを定義する
  end
end

class AbsenceList
  extend Filterable

  filter :unread, ->(row) { row[:read_at].nil? }
  filter :third_grade, ->(row) { row[:grade] == 3 }

  def initialize(rows)
    @rows = rows
  end

  def rows
    @rows
  end
end`,
  spec: {
    file: 'spec/models/absence_list_spec.rb',
    code: `ROWS = [
  { name: "田中", grade: 3, read_at: nil },
  { name: "鈴木", grade: 3, read_at: "8:05" },
  { name: "佐藤", grade: 1, read_at: nil }
]

RSpec.describe AbsenceList do
  it "条件に合う行だけを返す" do
    list = AbsenceList.new(ROWS).unread
    names = list.rows.map { |row| row[:name] }
    expect(names).to eq(["田中", "佐藤"])
  end

  it "2つの条件を続けて呼び出せる" do
    list = AbsenceList.new(ROWS)
                      .unread.third_grade
    names = list.rows.map { |row| row[:name] }
    expect(names).to eq(["田中"])
  end

  it "絞り込んでも、元の一覧は変わらない" do
    list = AbsenceList.new(ROWS)
    list.unread
    expect(list.rows.size).to eq(3)
  end
end`,
  },
  answer: `module Filterable
  def filter(name, condition)
    define_method(name) do
      self.class.new(rows.select(&condition))
    end
  end
end

class AbsenceList
  extend Filterable

  filter :unread, ->(row) { row[:read_at].nil? }
  filter :third_grade, ->(row) { row[:grade] == 3 }

  def initialize(rows)
    @rows = rows
  end

  def rows
    @rows
  end
end`,
}
