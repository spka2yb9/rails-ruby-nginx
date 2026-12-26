# 本番のDBに見立てたデータを作る。bin/rails runner で実行する。
START = Time.zone.local(2022, 8, 1, 10)
CODES = %w[STAR01 BIRD01] + (1..58).map { |i| format("C%03d", i) }

Course.insert_all!(CODES.map.with_index { |code, i|
  {code:, title: "講座#{i + 1}", capacity: 30, opens_at: START, closes_at: START + 5.years}
})
Member.insert_all!((0...3_120).map { |i| {id: i + 1, name: "受講者#{i + 1}", email: "member#{i + 1}@example.test"} })

# 3,120人が、違う講座に最大3回ずつ申し込む。最初の41件は、3分後に同じ人が同じ講座へもう一度申し込んだことにする。
once = (0...9_173).map do |i|
  member, turn = i % 3_120, i / 3_120
  {member_id: member + 1, course_code: CODES[(member + turn * 7) % CODES.size], applied_at: START + (i * 4.6).hours}
end
twice = once.first(41).map { |row| row.merge(applied_at: row[:applied_at] + 3.minutes) }
Enrollment.insert_all!((once + twice).sort_by { |row| row[:applied_at] })

# 書類のファイルは、アプリのサーバーのディスクに保存する。
ids = Enrollment.order(:id).ids
Document.insert_all!((1..1_862).map { |i| {enrollment_id: ids[i * 4], file_name: "#{i}.pdf"} })
FileUtils.mkdir_p(Rails.root.join("storage/documents"))
Document.find_each { |document| File.write(document.path, "書類") }
