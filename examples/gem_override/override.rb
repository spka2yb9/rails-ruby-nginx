# CP932にない「〜」（U+301C）を、同じ形の「～」（U+FF5E）に置き換える
LabelPrinter::Label.prepend(Module.new do
  def line(text) = super(text.tr("\u301C", "\uFF5E"))
end)
