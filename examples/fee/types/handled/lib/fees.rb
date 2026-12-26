class Kind
  attr_reader :name, :price

  def initialize(name, price)
    @name = name
    @price = price
  end

  def fee(people) = people * price
end

class FeeTable
  KINDS = [
    Kind.new("一般", 2000),
    Kind.new("学生", 1000)
  ].freeze

  def search(name)
    KINDS.find { |kind| kind.name == name }
  end

  def total(name, people)
    kind = search(name)
    unless kind
      raise ArgumentError, "不明な種類: #{name}"
    end

    kind.fee(people)
  end
end
