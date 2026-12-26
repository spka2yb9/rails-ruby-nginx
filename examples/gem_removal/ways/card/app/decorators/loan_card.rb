class LoanCard < SimpleDelegator
  def title
    "#{borrower} さん（#{item}、#{due_on.strftime("%-m月%-d日")}まで）"
  end
end
