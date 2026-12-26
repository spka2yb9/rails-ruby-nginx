class SlipsController < ApplicationController
  def show
    @loan = LoanCard.new(Loan.find(params[:loan_id]))
  end
end
