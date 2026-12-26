# 受講の申し込み。qualify は選考を通過したかどうか
class Enrollment < ApplicationRecord
  belongs_to :member
  belongs_to :course, foreign_key: :course_code, primary_key: :code
  has_many :documents

  # 選考を通過した人数を、講座ごとに数える
  def self.passed_counts
    connection.select_rows(<<~SQL).to_h
      SELECT course_code, COUNT(*) FROM enrollments
      WHERE qualify = 1 GROUP BY course_code
    SQL
  end
end
