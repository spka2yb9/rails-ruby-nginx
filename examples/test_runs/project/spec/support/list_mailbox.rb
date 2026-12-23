class ListMailbox
  attr_reader :letters

  def initialize = @letters = []
  def deliver(to:, text:) = @letters << [to, text]
end
