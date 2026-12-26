# frozen_string_literal: true

# db/schema.rb の一部。unique が false なら、外部キーの参照先はユニークではない。
def define_tables(unique:)
  ActiveRecord::Schema.verbose = false
  ActiveRecord::Schema.define do
    create_table :courses do |t|
      t.string :code, limit: 20, null: false
      t.string :title, null: false
      t.index :code, unique:
    end
    create_table :members do |t|
      t.string :email, null: false, index: {unique: true}
      t.string :name, null: false
    end
    create_table :enrollments do |t|
      t.references :member, null: false, foreign_key: true
      t.string :course_code, limit: 20, null: false
      t.boolean :qualify, null: false, default: false
      t.datetime :applied_at, null: false
      t.index :course_code
    end
    add_foreign_key :enrollments, :courses, column: :course_code, primary_key: :code, name: "fk_enrollments_courses"
  end
end
