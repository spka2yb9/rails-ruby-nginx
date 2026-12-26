class LoansController < ApplicationController
  def index
    loans = Loan.order(:id)
    return render(plain: LoanCsv.build(loans)) if params[:format] == "csv"

    @loans = loans.map { |loan| LoanCard.new(loan) }
  end
end
