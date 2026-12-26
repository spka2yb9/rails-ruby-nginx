class CspReportsController < ActionController::API
  #region create
  KEYS = %w[document-uri effective-directive blocked-uri line-number].freeze

  def create
    report = JSON.parse(request.raw_post).fetch("csp-report")
    logger.warn({csp_report: report.slice(*KEYS)}.to_json)
    head :no_content
  end
  #endregion
end
