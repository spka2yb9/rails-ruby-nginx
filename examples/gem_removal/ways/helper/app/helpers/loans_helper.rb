module LoansHelper
  def loan_title(loan)
    "#{loan.borrower} さん（#{loan.item}、#{loan.due_on.strftime("%-m月%-d日")}まで）"
  end
end
