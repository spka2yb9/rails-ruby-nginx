# frozen_string_literal: true

#region subscriber
class JsonEvents
  def initialize(io)
    @io = io
  end

  def emit(event)
    line = {
      at: Time.at(0, event[:timestamp], :nanosecond).iso8601(3),
      event: event[:name], **event[:context], **event[:payload]
    }
    @io.puts(line.to_json)
  end
end
#endregion
