# エンキューする行を書き忘れた場合。
ConfirmationJob.define_singleton_method(:perform_later) { |*| nil }
