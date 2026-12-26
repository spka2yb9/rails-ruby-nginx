# 実験用のコード。実行されたことが分かるように、ファイルを1つ作る。
File.write(ENV.fetch("LAB_MARK"), "extconf.rb")
File.write("Makefile", "all install clean:\n")
