class RosterController < ActionController::Base
  def show
    LOAD_LOG << "show"
    prefix = Rails.application.config.x.roster_prefix
    render plain: "#{prefix} / #{RosterTitle.text}"
  end
end
