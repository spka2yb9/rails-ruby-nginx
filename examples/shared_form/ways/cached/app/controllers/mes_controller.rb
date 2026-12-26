# 記録用。届いたCookieから、サーバーが誰のログインと判定したかを返す。
class MesController < ApplicationController
  def show = render json: {account: current_account.id}
end
