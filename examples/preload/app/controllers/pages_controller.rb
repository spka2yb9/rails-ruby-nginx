# frozen_string_literal: true

class PagesController < ActionController::Base
  ONCE = {} # rubocop:disable Style/MutableConstant

  def event
    sleep 0.1
    render plain: Event::TITLE
    Loads.note("served")
  end

  # 住所の一覧の読み取り、GC、書き換えを、1つのプロセスにつき1回だけ実行する。
  def memory
    sleep 0.1
    ONCE[params[:act]] ||= begin
      case params[:act]
      when "read" then Postcode::ALL.sum(&:bytesize)
      when "gc" then 3.times { GC.start }
      when "write" then Postcode::ALL.each { |s| s.setbyte(0, 50) }
      end
      Loads.note(params[:act])
      true
    end
    head :ok
  end

  def stock
    render plain: Stock.ask(params[:item])&.chomp.to_s
  end

  def vacancy
    before = Vacancy.count
    sleep 0.3
    render json: { pid: Process.pid, alive: Vacancy.thread.alive?, moved: Vacancy.count > before }
  end

  def viewer
    store = params[:store]
    Viewer::WRITE[store].(params[:name]) if params[:name]
    sleep params[:wait].to_f
    render plain: Viewer::READ[store].().to_s
  end
end
