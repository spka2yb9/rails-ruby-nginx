# frozen_string_literal: true

# 第96章　MySQL 8.4へ更新する受講管理アプリの一部
class Course < ActiveRecord::Base
end

class Member < ActiveRecord::Base
end

class Enrollment < ActiveRecord::Base
  belongs_to :member

  #region before
  # 選考を通過した人数を、講座ごとに数える
  def self.passed_counts
    connection.select_rows(<<~SQL).to_h
      SELECT course_code, COUNT(*) FROM enrollments
      WHERE qualify = 1 GROUP BY course_code
    SQL
  end
  #endregion
end

module Rewritten
  #region after
  def self.passed_counts
    Enrollment.where(qualify: true).group(:course_code).count
  end
  #endregion
end
