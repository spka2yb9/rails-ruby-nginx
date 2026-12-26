module EventBus
  SUBSCRIBERS = Hash.new { |all, name| all[name] = [] }

  def self.publish(event)
    SUBSCRIBERS[event.class].each { |subscriber| subscriber.call(event) }
  end
end
