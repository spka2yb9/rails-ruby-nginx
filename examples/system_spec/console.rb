require "rails_helper"
# テストが終わったときに、ブラウザのConsoleに表示されていたエラーを残す。
RSpec.configure do |config|
  config.after(type: :system) do
    errors = page.driver.browser.logs.get(:browser).map(&:message)
    File.write(ENV.fetch("CONSOLE_FILE"), errors.join("\n"), mode: "a")
  end
end
