# frozen_string_literal: true

require_relative "../waiting_tools/no_database"
require "action_view/railtie"

# 募集ページ。写真のファイルと img の属性は、URLの指定で切り替える。
class EventsController < ActionController::Base
  append_view_path File.join(__dir__, "views")

  PLACES = %w[森の展望台 市民センター 川辺の公園 文化会館 港の倉庫 中央図書館].freeze
  KINDS = %w[天体観測会 写真教室 野鳥の観察会 町歩き 親子の工作教室 朝の読書会].freeze

  def show
    @photo = params[:photo]
    @options = { alt: "展望台から見た夜空" }
    @options.merge!(width: 1200, height: 900) if params[:size]
    @options[:loading] = "lazy" if params[:lazy]
    @others = Array.new(48) { |i| [i + 20, KINDS[i % 6], PLACES[(i * 5 + 1) % 6], Date.new(2027, 8, 21) + i, 8 + i % 23] }
  end
end

EventsApp.initialize!
EventsApp.routes.draw do
  get "/up", to: ->(_) { [200, {}, ["ok"]] }
  resources :events, only: :show
end
run EventsApp
