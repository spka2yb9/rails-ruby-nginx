# RSpecの書き方の一部を、ブラウザの中のRubyで動かすための小さな実装。
# describe、context、let、let!、subject、before、it と、expect の主なマッチャーに対応する。
module TinySpec
  Failure = Class.new(StandardError)
  EXAMPLES = []

  class Matcher
    def initialize(expected, &check) = (@expected, @check = expected, check)
    def call(actual) = @check.call(actual)
    def message(actual, negated) = "期待した値: #{'次の値以外 ' if negated}#{@expected}\n実際の値: #{actual.inspect}"
  end

  module Matchers
    def eq(value) = Matcher.new(value.inspect) { |actual| actual == value }
    def eql(value) = Matcher.new(value.inspect) { |actual| actual.eql?(value) }
    def equal(value) = Matcher.new("#{value.inspect}と同じオブジェクト") { |actual| actual.equal?(value) }
    def be_a(type) = Matcher.new("#{type}のオブジェクト") { |actual| actual.is_a?(type) }
    alias be_an_instance_of be_a
    def match(pattern) = Matcher.new("#{pattern.inspect}に一致する文字列") { |actual| pattern.match?(actual.to_s) }
    def include(*parts) = Matcher.new("#{parts.map(&:inspect).join('、')}を含む値") { |actual|
      parts.all? { |part| part.is_a?(Hash) ? part.all? { |k, v| actual[k] == v } : actual.include?(part) }
    }
    def contain_exactly(*items) = Matcher.new("#{items.inspect}（順番は問わない）") { |actual|
      actual.to_a.size == items.size && actual.to_a.tally == items.tally
    }
    def match_array(items) = contain_exactly(*items)
    def have_attributes(pairs) = Matcher.new(pairs.inspect) { |actual| pairs.all? { |name, value| actual.public_send(name) == value } }
    def be(*value) = value.empty? ? Comparison.new : Matcher.new(value[0].inspect) { |actual| actual.equal?(value[0]) }
    def raise_error(type = StandardError, text = nil) = type.is_a?(Class) ? RaiseError.new(type, text) : RaiseError.new(StandardError, type)
    def change(object = nil, name = nil, &value) = Change.new(value || -> { object.public_send(name) })

    # be_empty は empty? が true になることを確認する。be_nil、be_overlapping なども同じ。
    def method_missing(name, *args)
      return super unless name.start_with?('be_')
      question = name.to_s.delete_prefix('be_') + '?'
      Matcher.new("#{question} が true になる値") { |actual| actual.public_send(question, *args) }
    end
    def respond_to_missing?(name, _) = name.start_with?('be_') || super
  end

  class Comparison
    %i[> >= < <=].each { |sign| define_method(sign) { |value| Matcher.new("#{sign} #{value.inspect}") { |actual| actual.public_send(sign, value) } } }
  end

  class RaiseError
    def initialize(type, text) = (@type, @text = type, text)
    def call(block)
      block.call
      false
    rescue Exception => @error
      @error.is_a?(@type) && (@text.nil? || @text === @error.message)
    end
    def message(_, negated)
      wanted = "#{@type}#{"（#{@text.inspect}）" if @text}"
      got = @error ? "#{@error.class}（#{@error.message}）" : '例外は発生しなかった'
      negated ? "発生しないはずの例外: #{got}" : "期待した例外: #{wanted}\n実際の結果: #{got}"
    end
  end

  class Change
    def initialize(value) = @value = value
    def by(amount) = tap { @by = amount }
    def from(value) = tap { @from = [value] }
    def to(value) = tap { @to = [value] }
    def call(block)
      @before = @value.call
      block.call
      @after = @value.call
      return @after - @before == @by if @by
      @before != @after && (!@from || @from[0] == @before) && (!@to || @to[0] == @after)
    end
    def message(_, _) = "実行前の値: #{@before.inspect}\n実行後の値: #{@after.inspect}#{"\n期待した差: #{@by}" if @by}#{"\n期待した実行後の値: #{@to[0].inspect}" if @to}"
  end

  Expectation = Struct.new(:actual) do
    def to(matcher) = judge(matcher, false)
    def not_to(matcher) = judge(matcher, true)
    alias_method :to_not, :not_to
    def judge(matcher, negated)
      raise Failure, matcher.message(actual, negated) if !!matcher.call(actual) == negated
    end
  end

  # describe や context のブロック1つを、親のブロックを継承したクラスで表す。
  class Group
    include Matchers
    class << self
      attr_accessor :label
      def hooks = (superclass.respond_to?(:hooks) ? superclass.hooks : []) + (@hooks || [])
      def before(*, &block) = (@hooks ||= []) << block
      def let(name, &block)
        define_method(name) { (@memo ||= {}).fetch(name) { @memo[name] = instance_eval(&block) } }
      end
      def let!(name, &block) = (let(name, &block); before { public_send(name) })
      def subject(name = :subject, &block) = (let(name, &block); alias_method(:subject, name) unless name == :subject)
      def context(label, &block)
        child = Class.new(self)
        child.label = [self.label, label.to_s].compact.join('　')
        child.let(:described_class) { label } if label.is_a?(Module)
        child.class_eval(&block)
      end
      alias describe context
      def it(text, &block) = EXAMPLES << [self, text, block]
      alias specify it
    end
    def expect(*actual, &block) = Expectation.new(block || actual[0])
    def is_expected = expect(subject)
  end

  def self.run(file)
    EXAMPLES.map do |group, text, block|
      name = [group.label, text].compact.join('　')
      example = group.new
      begin
        group.hooks.each { |hook| example.instance_eval(&hook) }
        example.instance_eval(&block)
        [name, 'ok', '']
      rescue Failure => e
        [name, 'failed', e.message]
      rescue NoMemoryError, ScriptError, StandardError, SystemStackError => e
        place = e.backtrace&.find { |line| line.start_with?(file) }
        [name, 'error', "#{e.class}: #{e.message}#{"\n#{place}" if place}"]
      end
    end
  end
end

module RSpec
  def self.describe(...) = TinySpec::Group.context(...)
end
