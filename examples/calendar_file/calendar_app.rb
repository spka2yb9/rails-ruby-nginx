# frozen_string_literal: true

# カレンダーアプリの代わり。.ics を取り込み、端末の時間帯で予定を表示する。
# 行の読み取りは icalendar のパーサーに任せ、時刻と更新の扱いは RFC 5545 と RFC 5546 に合わせる。
class CalendarApp
  def initialize(zone)
    @zone = ActiveSupport::TimeZone[zone]
    @items = {}
  end

  # 同じUIDの予定があれば、変更の番号が大きいほう、同じなら新しいほうを残す。
  def import(ics)
    Icalendar::Calendar.parse(ics).flat_map(&:events).each do |item|
      known = @items[item.uid.to_s]
      @items[item.uid.to_s] = item if known.nil? || (revision(item) <=> revision(known)) >= 0
    end
    self
  end

  def entries
    @items.values.map do |item|
      {time: "#{local(item.dtstart).strftime("%-m月%-d日 %H:%M")}〜#{local(item.dtend).strftime("%H:%M")}",
       title: item.summary.to_s, note: item.description.to_s, called_off: item.status == "CANCELLED"}
    end
  end

  private

  def revision(item) = [item.sequence.to_i, item.dtstamp.value_ical]

  # 末尾に Z があればUTC。時間帯の指定がない時刻は、端末の時間帯の時刻として扱う。
  def local(value)
    text = value.value_ical
    text.end_with?("Z") ? ActiveSupport::TimeZone["UTC"].parse(text).in_time_zone(@zone) : @zone.parse(text)
  end
end
