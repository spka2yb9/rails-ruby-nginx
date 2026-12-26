RSpec.describe Enrollment do
  it "受講を申し込める" do
    expect(apply(create_course, "aoi")).to be_persisted
  end

  it "講座のない申し込みは保存できない" do
    member = Member.create!(name: "aoi", email: "aoi@example.test")
    expect(Enrollment.new(member:, course_code: "NONE", applied_at: Time.current)).not_to be_valid
  end

  it "講座ごとの申し込み数を数える" do
    star, bird = create_course, create_course(code: "BIRD01")
    apply(star, "aoi")
    apply(star, "haru")
    apply(bird, "sora")
    expect(Enrollment.group(:course_code).count).to eq("STAR01" => 2, "BIRD01" => 1)
  end

  it "選考を通過した人数を数える" do
    course = create_course
    apply(course, "aoi", qualify: true)
    apply(course, "haru")
    expect(Enrollment.passed_counts).to eq("STAR01" => 1)
  end

  it "書類を添付できる" do
    document = apply(create_course, "aoi").documents.create!(file_name: "1.pdf")
    expect(document.path).to end_with "storage/documents/1.pdf"
  end
end
