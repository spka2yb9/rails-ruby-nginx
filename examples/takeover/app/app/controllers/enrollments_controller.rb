class EnrollmentsController < ActionController::Base
  before_action { @course = Course.find_by!(code: params[:course_id]) }

  def new
  end

  def create
    return render plain: t(".closed"), status: :unprocessable_entity unless @course.open?

    form = params.require(:member).permit(:name, :email)
    member = Member.create_with(name: form[:name]).find_or_create_by!(email: form[:email])
    @course.enrollments.create!(member:, applied_at: Time.current)
    render plain: t(".done"), status: :created
  end
end
