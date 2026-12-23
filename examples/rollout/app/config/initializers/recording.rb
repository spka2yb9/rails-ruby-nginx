# 記録用。処理を進めるタイミングを record.rb から指定できるように、/srv/gates の下にファイルが作られるまで待つ。
module Recording
  def self.wait(name)
    dir = "/srv/gates/#{name}"
    return unless Dir.exist?(dir)
    File.write("#{dir}.waiting", Process.pid)
    sleep 0.02 while Dir.exist?(dir) && !(ticket = Dir["#{dir}/*"].min)
    File.delete("#{dir}.waiting", *ticket)
  end
end

Recording.wait("boot") if $PROGRAM_NAME.include?("puma")
