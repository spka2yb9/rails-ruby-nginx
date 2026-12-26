module LabelPrinter
  class Label
    def initialize(text) = @text = text

    def to_data = encode(@text)

    private

    def encode(text) = text.encode("Windows-31J", undef: :replace, replace: "?")
  end
end
