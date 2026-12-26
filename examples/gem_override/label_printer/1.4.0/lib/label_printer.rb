module LabelPrinter
  class Label
    def initialize(text) = @text = text

    def to_data = line(@text)

    private

    def line(text) = text.encode("Windows-31J", undef: :replace, replace: "?")
  end
end
