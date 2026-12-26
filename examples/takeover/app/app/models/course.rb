# 講座。code は「STAR01」のような講座コード
class Course < ApplicationRecord
  has_many :enrollments, foreign_key: :course_code, primary_key: :code

  def open?
    (opens_at..closes_at).cover?(Time.current)
  end

  def seats_left
    capacity - enrollments.where(qualify: true).count
  end
end
