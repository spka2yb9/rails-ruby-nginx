Rails.application.configure do
  #region policy
  config.content_security_policy do |policy|
    policy.default_src :self
    policy.script_src :self
    policy.object_src :none
    policy.base_uri :self
    policy.frame_ancestors :self
    policy.report_uri "/csp_reports"
  end
  #endregion
  #region nonce
  config.content_security_policy_nonce_generator = ->(_request) { SecureRandom.base64(16) }
  config.content_security_policy_nonce_directives = %w[script-src]
  #endregion
end
