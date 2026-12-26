Rails.application.routes.draw do
  resources :courses, only: [] do
    resources :enrollments, only: %i[new create]
  end
end
