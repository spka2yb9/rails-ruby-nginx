version = Gem.loaded_specs["label_printer"].version.to_s
unless version == "1.4.0"
  raise "label_printer #{version}でも、この上書きが必要かを確認してください"
end

