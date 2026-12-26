# frozen_string_literal: true

#region config
FerrumPdf.configure do |config|
  config.browser_options = {"host-resolver-rules" => "MAP * ~NOTFOUND"}
end
#endregion
FerrumPdf.config.browser_path = ENV["CHROME_PATH"] if ENV["CHROME_PATH"]
