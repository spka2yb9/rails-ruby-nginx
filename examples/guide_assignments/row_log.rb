# frozen_string_literal: true

# SQLを1つ実行するたびにテーブルの行を読み、どのSQLで行が変わったかを記録する。
# 第44章と第45章の実行記録でも使う。
class RowLog
  TIME = "DATE_FORMAT(CONVERT_TZ(%s, '+00:00', '+09:00'), '%%c/%%e %%H:%%i') AS %s"

  # データベースの名前と、記録のために付けたモジュールの名前を除く。
  def self.tidy(message)
    message.delete("`").sub(/ \(rails_lab_recording\..*/m, "").gsub(/\b[A-Z]\w+::(?=(?:Event|Guide)\w*\b)/, "")
  end

  # tables は {"テーブル名" => [カラム名, …]}。_at で終わるカラムは日本時間の日時にする。
  def initialize(tables, skip: nil)
    @tables, @skip = tables, skip
  end

  def rows
    @tables.to_h do |table, columns|
      list = columns.map { _1.end_with?("_at") ? format(TIME, _1, _1) : "`#{_1}`" }
      found = raw("SELECT #{list.join(", ")} FROM `#{table}` ORDER BY id")
      [table, found.map { |row| row.map { |v| v && String.new(v.to_s, encoding: "UTF-8") } }]
    end
  end

  # ブロックの戻り値、例外、SQLごとの行を返す。行は、前のSQLの後から変わったときだけ入れる。
  def run
    @steps = []
    start = @last = rows
    value = error = nil
    ActiveSupport::Notifications.subscribed(self, "sql.active_record") do
      value = yield
    rescue StandardError => e
      error = {class: e.class.name, message: RowLog.tidy(e.message)}
    end
    {start:, steps: @steps, value:, error:}.compact
  end

  def start(*) = nil

  def finish(_, _, payload)
    return if payload[:name] == "SCHEMA" || @skip&.match?(payload[:sql])

    now = rows
    @steps << {sql: payload[:sql].delete("`").squish, error: payload[:exception]&.first,
               rows: (now if now != @last)}.compact
    @last = now
  end

  private

  # 記録用のSELECTは、アプリが発行したSQLとして数えない。
  def raw(sql) = ActiveRecord::Base.connection.raw_connection.query(sql, as: :array, cast: false).to_a
end
