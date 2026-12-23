class SummariesController < ActionController::API
  def create
    payments = Payment.where(reservation_id: params[:reservation_ids])
    refunds = payments.where(state: %w[refund_pending refunded])
    render json: {received: payments.sum(:amount),
                  refund: refunds.sum(:amount)}
  end
end
