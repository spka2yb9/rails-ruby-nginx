class Users::SessionsController < Devise::SessionsController
  def create
    super do |user|
      if leaked?(params[:user][:password])
        sign_out(user)
        user.send_reset_password_instructions
        flash.clear
        return redirect_to new_user_session_path,
          alert: "届いたメールから、パスワードを変更してください"
      end
    end
  end

  private

  def leaked?(password)
    Pwned::Password.new(password, open_timeout: 1, read_timeout: 1).pwned?
  rescue Pwned::Error
    false
  end
end
