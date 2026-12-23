# 記録用。このプロセスの時計を CLOCK の時刻から始める。
shift = Time.new(ENV.fetch("CLOCK")) - Time.now
Time.singleton_class.class_eval do
  alias_method :real_now, :now
  define_method(:now) { |**zone| real_now(**zone) + shift }
end
