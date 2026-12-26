class InquiriesController < ApplicationController
  def show
    @inquiry = Inquiry.find(params[:id])
    @summary = @inquiry.summary || "まだありません"
  end
end
