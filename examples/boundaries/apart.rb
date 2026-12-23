# frozen_string_literal: true

# 子プロセスで実行した結果を、JSONで受け取る。途中で停止した場合は nil を返す。
def apart
  from, to = IO.pipe
  child = fork do
    $VERBOSE = nil
    from.close
    to.write(JSON.generate([yield]))
    to.close
    exit!(0)
  end
  to.close
  out = from.read
  Process.wait(child)
  JSON.parse(out, symbolize_names: true).first unless out.empty?
end
