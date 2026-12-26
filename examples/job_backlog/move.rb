# frozen_string_literal: true

#region move
moved = 0
Sidekiq::Queue.new("mailers").each do |job|
  next unless job.display_class == "ConfirmationJob"
  next unless job.delete

  Sidekiq::Client.push(job.item.merge("queue" => "urgent"))
  moved += 1
end
moved
#endregion
