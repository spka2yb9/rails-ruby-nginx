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
  config.content_security_policy_report_only = true
end
