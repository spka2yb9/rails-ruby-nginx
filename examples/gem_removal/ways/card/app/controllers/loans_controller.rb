class LoansController < ApplicationController
  def index
    @loans = Loan.order(:id).map { |loan| LoanCard.new(loan) }
  end
end
