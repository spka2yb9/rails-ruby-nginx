require "erb"

module NameBadge
  def self.html(name) = %(<p class="badge">#{ERB::Util.html_escape(name)}</p>)
end
