class RefundsController < ActionController::API
  def create
    paid = Payment.where(reservation_id: params[:reservation_ids], state: "paid")
    paid.update_all(state: "refund_pending")
    head :created
  end
end
