file.open do |temporary|
  CSV.foreach(temporary.path, headers: true, encoding: "BOM|UTF-8") do |row|
    # 1行分の処理
  end
end
