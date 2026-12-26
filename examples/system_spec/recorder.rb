# rails_helper の後に読み込む。後に書いた after ほど先に実行され、Capybaraが画面を閉じる前に記録できる。
# ボタンを押してから、予約を保存し、画面に表示し、テストが確認するまでの時刻を、テスト1件ごとに記録する。
# SERVER_SECONDS は、申し込みを処理する前にサーバーを待たせる秒数。0.5..1.5 のように書くと、その範囲でばらつく。
require "json"
FIRST, LAST = ENV.fetch("SERVER_SECONDS").split("..").map { Float(_1) }
RANDOM = Random.new(52)
ROWS = []

module Marks
  class << self
    attr_accessor :row
    def now = (Time.now.to_f * 1000).round
  end

  # 画面で起きたことは、ブラウザの中で時刻を記録する。
  def click_button(label, **)
    return super unless label == "申し込む"
    execute_script(<<~JS)
      window.marks = {}
      document.querySelector("#entry").addEventListener("submit", () => (window.marks.clicked = Date.now()), { capture: true })
      new MutationObserver(() => (window.marks.shown = Date.now()))
        .observe(document.querySelector("#entry-message"), { childList: true })
    JS
    Marks.row = {}
    super
  end

  # 表示されないまま、待つ時間の上限になった時刻を残す。
  def assert_text(*, **)
    super
  rescue Capybara::ExpectationNotMet
    Marks.row[:checked] = Marks.now if Marks.row
    raise
  end
end

RSpec.configure do |config|
  config.before(:suite) do
    Capybara::Session.prepend(Marks)
    ActiveSupport::Notifications.subscribe("sql.active_record") do |event|
      connection = event.payload[:connection].object_id
      case event.payload[:sql]
      when /\AINSERT INTO `reservations`/ then Marks.row&.merge!(saved: Marks.now, writer: connection)
      when /\ASELECT `reservations`.`name`/ then Marks.row&.merge!(checked: Marks.now, reader: connection)
      end
    end
    ReservationsController.before_action(prepend: true) do
      seconds = LAST ? RANDOM.rand(FIRST..LAST) : FIRST
      Marks.row&.store(:server, (seconds * 1000).round)
      sleep seconds
    end
  end
  config.before { Marks.row = nil }
  config.after(type: :system) do
    limit = Time.now + 8
    sleep 0.1 until (marks = page.evaluate_script("window.marks"))["shown"] || Time.now > limit
    clicked = marks.fetch("clicked")
    at = Marks.row.slice(:saved, :checked).merge(shown: marks.fetch("shown")).transform_values { _1 - clicked }
    ROWS << Marks.row.slice(:server).merge(at, same_connection: Marks.row[:reader] && Marks.row[:reader] == Marks.row[:writer])
  end
  listener = Object.new
  def listener.example_finished(notification)
    example = notification.example
    kind = example.metadata[:type]
    row = kind == :system ? ROWS.pop : {}
    result = example.execution_result
    File.write(ENV.fetch("ROWS_FILE"), "#{JSON.generate(
      speed: ENV.fetch("SPEED"), way: File.basename(example.metadata[:absolute_file_path])[/booking_(\w+)_spec/, 1] || "request",
      **row, passed: result.status == :passed, milliseconds: (result.run_time * 1000).round,
      message: result.exception&.message
    )}\n", mode: "a")
  end
  config.reporter.register_listener(listener, :example_finished)
  config.after(:suite) { abort "予約が残っています" if Reservation.exists? }
end
