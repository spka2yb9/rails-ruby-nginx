# frozen_string_literal: true

#region model
class ApplicationRecord < ActiveRecord::Base
  primary_abstract_class
  connects_to shards: {
    one: { writing: :shard_one },
    two: { writing: :shard_two }
  }
end
#endregion
