# 第6部の実習で、読者のコードが実行した内容を記録する。記録は1行ずつ JSON にして、出力の間に入れる。
module Look
  MARK = "\u0002"
  class << self
    # watch が true なら、ブロックとメソッドの呼び出しも記録する。
    def start(file, watch, main)
      @file = file
      @numbers = {}
      @frames = []
      @known = main.local_variables + %i[fields last]
      TracePoint.new(:raise) { |tp| failed(tp) }.enable
      TracePoint.new(:rescue) { |tp| rescued(tp) if here?(tp) }.enable
      TracePoint.new(:b_call, :b_return, :call, :return) { |tp| step(tp) if here?(tp) }.enable if watch
    end

    def finish(main) = mark("end", vars: variables(main))

    # 出力した行の番号を付けて残す。
    def printed(text)
      line = caller_locations.find { |l| l.path == @file }&.lineno
      mark("out", line:, text:)
    end

    # 繰り返しが多いコードでも画面を開けるように、呼び出しの記録は先頭の300件までにする。
    def mark(kind, **fields)
      return if %w[call return block].include?(kind) && (@steps = @steps.to_i + 1) > 300
      Screen::TEXT << MARK << json(t: kind, **fields) << "\n"
    end

    # 画面に出す形。配列とハッシュには、同じオブジェクトかどうかが分かる番号を付ける。
    def shape(value, depth = 0)
      return value.look if value.respond_to?(:look)
      return value.inspect.slice(0, 120) if depth > 3
      case value
      when Array then { a: value.first(12).map { |v| shape(v, depth + 1) }, id: number(value), size: value.size }
      when Hash then { h: value.first(12).map { |k, v| [k.inspect, shape(v, depth + 1)] }, id: number(value) }
      when Range then { r: [shape(value.begin, depth + 1), shape(value.end, depth + 1)], open: value.exclude_end? }
      when Struct, Data then { c: value.class.name, h: value.to_h.map { |k, v| [k, shape(v, depth + 1)] } }
      else value.inspect.slice(0, 120)
      end
    end

    private

    def here?(tp) = tp.path == @file
    def number(value) = @numbers[value.object_id] ||= @numbers.size + 1

    def step(tp)
      case tp.event
      when :b_call, :call
        names = tp.parameters.filter_map { |_, name| name if name && tp.binding.local_variable_defined?(name) }
        args = names.to_h { |name| [name, shape(tp.binding.local_variable_get(name))] }
        @frames.push({ line: tp.lineno, name: tp.method_id, owner: tp.defined_class&.name, args:, names: })
        mark("call", name: tp.method_id, args:, depth: @frames.size) if tp.event == :call
      when :b_return, :return
        frame = @frames.pop or return
        kind = tp.event == :return ? "return" : "block"
        after = frame[:names].to_h { |name| [name, shape(tp.binding.local_variable_get(name))] }
        mark(kind, **frame.except(:names), after:, value: @raised ? nil : shape(tp.return_value), raised: @raised,
          depth: @frames.size + 1, vars: variables(tp.binding, frame[:names]))
      end
    end

    def failed(tp)
      error = tp.raised_exception
      # 受け取った例外をもう一度発生させた行
      again = tp.lineno if error.equal?(@error)
      @error = error
      # 発生した行と、それを呼び出した行
      line, from = error.backtrace_locations.to_a.select { |l| l.path == @file }.map(&:lineno).uniq
      return unless line
      @raised = error.class.name
      mark("raise", line:, from:, again:, name: error.class.name, text: error.message, vars: variables(TOPLEVEL_BINDING))
    end

    def rescued(tp)
      @raised = nil
      mark("rescue", line: tp.lineno, name: tp.raised_exception.class.name)
    end

    def variables(main, params = [])
      (main.local_variables - @known - params).to_h { |name| [name, shape(main.local_variable_get(name))] }
    end

    def json(value)
      case value
      when Hash then "{#{value.map { |k, v| "#{json(k.to_s)}:#{json(v)}" }.join(",")}}"
      when Array then "[#{value.map { |v| json(v) }.join(",")}]"
      when Symbol, String then "\"#{value.to_s.gsub(/["\\\x00-\x1f]/) { |c| format("\\u%04x", c.ord) }}\""
      when nil then "null"
      else value.to_s
      end
    end
  end
end
def Screen.write(*parts) = parts.sum { |part| Look.printed(part.to_s); part.to_s.size }
