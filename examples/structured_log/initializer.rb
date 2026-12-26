# frozen_string_literal: true

#region initializer
Rails.application.config.after_initialize do
  file = File.open(Rails.root.join("log/events.jsonl"), "a")
  file.sync = true
  Rails.event.subscribe(JsonEvents.new(file)) do |event|
    event[:name].start_with?("reservation.")
  end
end
#endregion
