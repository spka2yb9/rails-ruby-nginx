# frozen_string_literal: true

require_relative "../mail_stops/app"

ActiveRecord::Schema.define do
  #region table
  add_column :accounts, :new_email, :string
  #endregion
end
Account.reset_column_information
I18n.load_path << File.expand_path("ja.yml", __dir__)

#region account
class Account
  generates_token_for(:email_change, expires_in: 1.hour) { new_email }
  normalizes :new_email, with: ->(address) { address.strip.downcase }
  validates :new_email, format: {with: URI::MailTo::EMAIL_REGEXP}, allow_nil: true

  def confirm_new_email!
    transaction do
      if MailStop.exists?(email:, reason: "unsubscribed")
        MailStop.create_or_find_by!(email: new_email, reason: "unsubscribed")
      end
      update!(email: new_email, new_email: nil)
    end
  end
end
#endregion

class Account
  #region password_reset
  def replace_password!(new_password)
    transaction do
      update!(password: new_password, new_email: nil)
      Login.where(account_id: id).delete_all
    end
  end
  #endregion
end

#region mailer
class AccountMailer < ApplicationMailer
  # 新しいメールアドレスに送る。
  def confirm_new_email(account)
    @url = new_email_url(token: account.generate_token_for(:email_change))
    mail(to: account.new_email, subject: "メールアドレスの確認")
  end

  # 新しいメールアドレスを、別の会員が登録しているときに送る。
  def already_registered(account)
    mail(to: account.new_email, subject: "このメールアドレスは登録済みです")
  end

  # 今のメールアドレスに送る。
  def change_requested(account)
    mail(to: account.email, subject: "メールアドレスの変更を受け付けました")
  end
end
#endregion

class EmailsController < MemberController
  before_action :require_account

  def edit
  end

  #region update
  def update
    input = params.expect(account: %i[new_email password_challenge])
                  .with_defaults(password_challenge: "")
    return render :edit, status: :unprocessable_content unless @account.update(input)

    if Account.exists?(email: @account.new_email)
      AccountMailer.already_registered(@account).deliver_now
    else
      AccountMailer.confirm_new_email(@account).deliver_now
    end
    AccountMailer.change_requested(@account).deliver_now
    redirect_to edit_email_path, notice: "#{@account.new_email} に確認のメールを送りました"
  end
  #endregion
end

#region confirm
class NewEmailsController < MemberController
  before_action :require_account
  before_action do
    account = Account.find_by_token_for(:email_change, params[:token])
    head :not_found unless account == @account
  end

  # 「このメールアドレスに変更する」ボタンを表示する。
  def show
  end

  def create
    @account.confirm_new_email!
    redirect_to edit_email_path, notice: "メールアドレスを変更しました"
  rescue ActiveRecord::RecordInvalid, ActiveRecord::RecordNotUnique
    redirect_to edit_email_path, alert: "変更できませんでした。もう一度申し込んでください"
  end
end
#endregion

# 修正前。入力した値をすぐに保存する。
class DraftEmailsController < EmailsController
  #region draft
  def update
    @account.update!(params.expect(account: [:email]))
    redirect_to edit_email_path, notice: "メールアドレスを変更しました"
  rescue ActiveRecord::RecordNotUnique
    redirect_to edit_email_path, alert: "このメールアドレスは登録済みです"
  end
  #endregion
end

# 修正前のコードに、今のパスワードの確認だけを加えたもの。
class AskingDraftEmailsController < EmailsController
  def update
    input = params.expect(account: %i[email password_challenge]).with_defaults(password_challenge: "")
    return render :edit, status: :unprocessable_content unless @account.update(input)

    redirect_to edit_email_path, notice: "メールアドレスを変更しました"
  rescue ActiveRecord::RecordNotUnique
    redirect_to edit_email_path, alert: "このメールアドレスは登録済みです"
  end
end

# 新しいメールアドレスの確認だけを加えたもの。今のパスワードは聞かない。
class SilentEmailsController < EmailsController
  before_action(only: :update) { params[:account][:password_challenge] = PASSWORD }
end
