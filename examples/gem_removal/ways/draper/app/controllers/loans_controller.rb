class LoansController < ApplicationController
  def index
    @loans = Loan.order(:id).decorate
  end
end
