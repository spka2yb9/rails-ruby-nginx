class AnnouncementBody
  Invalid = Class.new(StandardError)
  attr_reader :value

  def initialize(value)
    @value = value.to_s
    raise Invalid unless @value.length.between?(1, 200)
  end
end
