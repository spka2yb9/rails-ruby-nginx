# frozen_string_literal: true

load File.join(__dir__, "inside.rb")
#region job
class ApplicationJob < ActiveJob::Base
  self.enqueue_after_transaction_commit = true
end
#endregion
