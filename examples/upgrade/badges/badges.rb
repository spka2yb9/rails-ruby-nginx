require "csv"

names = [["伊藤", "A001"], ["青木 葵", "A002"]]
puts CSV.generate { |csv| names.each { |row| csv << row } }
puts({name: "伊藤", code: "A001"}.inspect)
