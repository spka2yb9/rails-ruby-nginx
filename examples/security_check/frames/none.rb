Rails.application.config.action_dispatch.default_headers.delete("X-Frame-Options")
Rails.application.config.session_store :cookie_store, key: "_booking", same_site: :none
