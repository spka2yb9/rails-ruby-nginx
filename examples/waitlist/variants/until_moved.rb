# 期限を過ぎた案内も、次の人に移すまでは席の数に入れる。
load File.join(__dir__, "merged.rb")
class WaitlistEntry
  scope :holding_seat, -> { where(state: "offered") }
end
