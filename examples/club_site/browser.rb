# frozen_string_literal: true

require "action_dispatch/testing/integration"
require "active_support/testing/time_helpers"
include ActiveSupport::Testing::TimeHelpers

# Cookieを保存する1台のブラウザ。
def browser = ActionDispatch::Integration::Session.new(Rails.application).tap { |http| http.host!("club.example.com") && http.https! }
def sign_in(http, email, password, **options) = http.post("/users/sign_in", params: {user: {email:, password:, **options}})
def register(http, email, password, **options) = http.post("/users", params: {user: {email:, password:, password_confirmation: password, **options}})
def answer(http) = {status: http.response.status, location: http.response.location&.delete_prefix("https://club.example.com")}.compact
