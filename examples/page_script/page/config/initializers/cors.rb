Rails.application.config.middleware.insert_before 0, Rack::Cors do
  allow do
    origins "https://kouza.example.org"
    resource "/events/*/seats", methods: [:get]
  end
end
