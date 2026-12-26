# frozen_string_literal: true

#region migration
class MakeCourseCodeUnique < ActiveRecord::Migration[7.2]
  def change
    add_index :courses, :code, unique: true, name: "index_courses_on_code_unique"
    remove_index :courses, :code, name: "index_courses_on_code"
  end
end
#endregion
