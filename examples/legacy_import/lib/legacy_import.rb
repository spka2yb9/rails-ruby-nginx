# frozen_string_literal: true

class LegacyRow < ActiveRecord::Base
  belongs_to :organization
end

# 前のシステムから書き出した3つのCSVを、1行ずつ予約サービスに移す。
class LegacyImport
  class Refused < StandardError; end
  KINDS = {"event" => "観察会", "member" => "会員"}.freeze

  def initialize(organization, dir)
    @organization = organization
    @dir = dir
    @rows = LegacyRow.where(organization:)
    @staff = Account.find(organization.memberships.first.account_id)
    @names = {}
  end

  #region run
  def run
    read("events") { |row| import_event(row) }
    read("members") { |row| import_member(row) }
    read("bookings") { |row| import_booking(row) }
  end
  #endregion

  #region undo
  # この移行で追加した行だけを削除する。
  def undo!
    LegacyRow.transaction do
      models = {"booking" => Reservation, "event" => Event, "member" => Account}
      models.each do |kind, model|
        model.where(id: @rows.where(kind:, added: true).select(:record_id)).delete_all
      end
      @rows.delete_all
    end
  end
  #endregion

  private

  def read(name, &) = CSV.foreach(File.join(@dir, "#{name}.csv"), headers: true, &)

  #region keep
  # 前のシステムの1行につき、移した先のIDか、移さなかった理由を残す。
  def keep(kind, old_id)
    entry = @rows.find_or_initialize_by(kind:, old_id:)
    return if entry.record_id

    LegacyRow.transaction do
      record = yield entry
      entry.update!(record_id: record.id, added: record.previously_new_record?, reason: nil)
    end
  rescue Refused => e
    entry.update!(reason: e.message)
  rescue ActiveRecord::RecordNotUnique
    entry.update!(reason: "同じ会員の予約が、同じ観察会にある")
  end
  #endregion

  #region event
  def import_event(row)
    keep("event", row["番号"]) do
      time = starts_at(row)
      @organization.events.create!(
        title: row["名前"], capacity: row["定員"], organizer: @staff,
        starts_at: time, closes_at: time.yesterday.change(hour: 17)
      )
    end
  end
  #endregion

  #region member
  def import_member(row)
    email = row["メール"].to_s.strip.downcase
    name = row["名前"].delete(" 　")
    # 同じメールアドレスの行が先にあれば、その行の名前と比べる。
    first = @names[email] ||= name
    keep("member", row["番号"]) do
      raise Refused, "メールアドレスがない" if email.empty?
      raise Refused, "同じメールアドレスで名前が違う" if first != name

      Account.create_with(password: SecureRandom.hex(16)).find_or_create_by!(email:)
    end
  end
  #endregion

  #region booking
  # 第70章で、メモのカラムは借りる物を保存する loan_item に置き換えた。
  LOANS = {"双眼鏡を借りたい" => "binoculars"}.freeze
  def import_booking(row)
    keep("booking", row["番号"]) do |entry|
      entry.paid_amount = yen(row["入金額"])
      event = Event.find(moved("event", row["観察会"]))
      event.reservations.create!(
        account_id: moved("member", row["会員"]), name: row["名前"],
        status: status(row["状態"]), source: "legacy",
        loan_item: (LOANS[row["備考"]] if event.starts_at.future?),
        created_at: Time.zone.parse(row["申込日時"])
      )
    end
  end

  # 前のシステムの番号から、移した先のIDを調べる。
  def moved(kind, old_id)
    entry = @rows.find_by(kind:, old_id:)
    raise Refused, "#{KINDS[kind]}がCSVにない" unless entry

    entry.record_id or raise Refused, "#{KINDS[kind]}を移していない（#{entry.reason}）"
  end
  #endregion

  #region read
  def starts_at(row) = Time.zone.parse("#{day(row["開催日"])} #{row["開始"]}")

  # 「2026/5/16」と「令和8年5月16日」を読み取る。
  def day(text)
    era = text.match(/\A令和(\d+)年(\d+)月(\d+)日\z/)
    text = "#{era[1].to_i + 2018}/#{era[2]}/#{era[3]}" if era
    Date.strptime(text, "%Y/%m/%d")
  rescue Date::Error
    raise Refused, "開催日を読み取れない"
  end

  # 「1500」「500円」「1,500円」を読み取る。
  def yen(text)
    Integer(text.delete(",円"), 10)
  rescue ArgumentError
    raise Refused, "入金額を読み取れない"
  end

  STATUS = {"受付" => "confirmed", "出席" => "confirmed",
            "欠席" => "confirmed", "取消" => "cancelled"}.freeze
  def status(text)
    STATUS.fetch(text) { raise Refused, "状態「#{text}」が対応表にない" }
  end
  #endregion
end

# 1回目のリハーサルで使ったコード。値を読み取る3つのメソッドだけが違う。
class FirstImport < LegacyImport
  private

  #region first
  def starts_at(row) = Time.zone.parse("#{row["開催日"]} #{row["開始"]}")
  def yen(text) = text.to_i
  def status(text) = text == "取消" ? "cancelled" : "confirmed"
  #endregion
end
