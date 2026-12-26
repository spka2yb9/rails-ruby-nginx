#region controller
class InquiriesController < ApplicationController
  def show
    @inquiry = Inquiry.find(params[:id])
    @summary = InquiryAssistant.call(@inquiry)
  end
end
#endregion
