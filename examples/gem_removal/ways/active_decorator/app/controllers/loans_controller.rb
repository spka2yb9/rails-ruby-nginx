class LoansController < ApplicationController
  def index
    @loans = Loan.order(:id)
  end
end
