# frozen_string_literal: true

require_relative "../waiting_tools/rails_app"
ActiveRecord::Base.establish_connection(LAB_DATABASE)
lab_tables
Event.create!(id: 7, title: "夜の天体観測会", capacity: 3)
Event.create!(id: 12, title: "流星群の観測会", capacity: 300)
