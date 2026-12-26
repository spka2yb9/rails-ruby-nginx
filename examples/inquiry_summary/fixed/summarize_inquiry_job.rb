#region job
class SummarizeInquiryJob < ApplicationJob
  retry_on AiClient::Unavailable, wait: :polynomially_longer, attempts: 3

  def perform(inquiry)
    inquiry.update!(summary: InquirySummary.call(inquiry))
  end
end
#endregion
