RSpec.describe Course do
  it "受付期間中は申し込める" do
    course = create_course(opens_at: "2026-04-01 10:00", closes_at: "2026-06-30 23:59")
    expect(course).to be_open
  end

  it "講座ごとに受付期間を調べる" do
    star = create_course(opens_at: "2026-04-01 10:00", closes_at: "2026-06-30 23:59")
    bird = create_course(code: "BIRD01", closes_at: "2026-03-31 23:59")
    expect([star, bird].map(&:open?)).to eq [true, false]
  end

  it "受付が始まる前は申し込めない" do
    expect(create_course(opens_at: 1.hour.from_now)).not_to be_open
  end

  it "受付が終わった後は申し込めない" do
    expect(create_course(closes_at: 1.hour.ago)).not_to be_open
  end

  it "選考の前は、定員がそのまま残りの人数になる" do
    course = create_course
    apply(course, "aoi")
    expect(course.seats_left).to eq 2
  end

  it "選考を通過した人数を、残りの人数から引く" do
    course = create_course
    apply(course, "aoi", qualify: true)
    expect(course.seats_left).to eq 1
  end
end
