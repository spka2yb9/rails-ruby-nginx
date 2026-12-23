# frozen_string_literal: true

#region lint
RSpec.describe "主催者の画面とジョブ" do
  it "イベントと予約は、団体からたどって検索する" do
    files = Dir["app/controllers/host/**/*.rb", "app/jobs/**/*.rb"].sort
    found = files.flat_map do |file|
      File.foreach(file).with_index(1).filter_map do |line, number|
        "#{file}:#{number}" if line.match?(/\b(Event|Reservation)\./)
      end
    end
    expect(found).to eq([])
  end
end
#endregion
