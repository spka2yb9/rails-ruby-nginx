# frozen_string_literal: true

# saveメソッドの定義の一覧と、実際のリクエストで呼び出されたメソッドを別々に記録する。
def save_definitions
  #region discover
  definitions = []
  method = Reservation.instance_method(:save)
  while method
    file, line = method.source_location
    definitions << {owner: method.owner.name, file: File.basename(file), line: line}
    method = method.super_method
  end
  #endregion
  definitions
end

def trace_save
  calls = []
  returns = []
  trace = TracePoint.new(:call, :return) do |point|
    next unless point.method_id == :save && point.self.instance_of?(Reservation)

    if point.event == :call
      calls << point.defined_class.name
    else
      returns << {owner: point.defined_class.name, value: point.return_value}
    end
  end
  trace.enable { yield }
  {calls: calls, returns: returns}
end
