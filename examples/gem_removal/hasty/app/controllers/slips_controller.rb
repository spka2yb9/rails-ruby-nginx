class SlipsController < ApplicationController
  def show
    @loan = Loan.find(params[:loan_id]).decorate
  end
end
