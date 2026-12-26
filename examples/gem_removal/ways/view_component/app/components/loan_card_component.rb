class LoanCardComponent < ViewComponent::Base
  def initialize(loan:)
    @loan = loan
  end

  def title
    "#{@loan.borrower} さん（#{@loan.item}、#{@loan.due_on.strftime("%-m月%-d日")}まで）"
  end
end
