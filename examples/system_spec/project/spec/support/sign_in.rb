#region sign_in
module SignIn
  def sign_in(account)
    visit "/login"
    fill_in "メールアドレス", with: account.email
    click_button "ログイン"
    expect(page).to have_text("ログインしました")
  end
end
RSpec.configure { |config| config.include SignIn, type: :system }
#endregion
