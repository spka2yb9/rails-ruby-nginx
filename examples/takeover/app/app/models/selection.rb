# 定員を超えた講座の受講者を決める。Railsコンソールで Selection.new("STAR01").run と実行する
class Selection
  def initialize(course_code)
    @course = Course.find_by!(code: course_code)
  end

  def run
    ids = candidates.first(@course.seats_left).map(&:id)
    Enrollment.where(id: ids).update_all(qualify: true)
    ids.size
  end

  private

  # 書類を出した人を先にする。同じなら、申し込みの早い順にする
  def candidates
    @course.enrollments.where(qualify: false).includes(:documents)
      .sort_by { |e| [e.documents.empty? ? 1 : 0, e.applied_at, e.id] }
  end
end
