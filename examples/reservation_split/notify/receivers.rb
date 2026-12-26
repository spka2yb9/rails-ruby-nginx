# frozen_string_literal: true

# 予約が確定した後に行う3つの処理。どれも、予約の1行を受け取って自分のテーブルに保存する。
class Receipt < ApplicationRecord
  belongs_to :reservation
end

class Attendance < ApplicationRecord
  belongs_to :reservation
end

#region receivers
# 会計担当が使う領収書を作る。宛名は、後から会計担当が変更できる
class IssueReceipt
  def self.call(reservation)
    Receipt.create!(reservation:, amount: 500, name: reservation.name)
  end
end

# 当日の来場名簿に追加し、解説員の人数に合わせて班を決める
class AddAttendance
  def self.call(reservation)
    guides = reservation.event.guide_assignments.count
    Attendance.create!(reservation:, team: reservation.id % guides + 1)
  end
end

# 予約確認メールを送信予定に追加する
class SendConfirmation
  def self.call(reservation)
    reservation.outbound_messages.create!(kind: "confirmed")
  end
end
#endregion
