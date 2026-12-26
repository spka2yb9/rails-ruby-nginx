class EventsController < ApplicationController
  def index
    @events = Event.order(:starts_at)
  end

  def show
    @event = Event.find(params[:id])
  end

  #region forms
  def new
    @event = Event.new
  end

  def edit
    @event = Event.find(params[:id])
  end
  #endregion

  #region save
  def create
    @event = Event.new(event_params)
    if @event.save
      redirect_to @event, notice: "イベントを作成しました。", status: :see_other
    else
      flash.now[:alert] = "保存できませんでした。"
      render :new, status: 422
    end
  end

  def update
    @event = Event.find(params[:id])
    if @event.update(event_params)
      redirect_to @event, notice: "イベントを更新しました。", status: :see_other
    else
      flash.now[:alert] = "保存できませんでした。"
      render :edit, status: 422
    end
  end
  #endregion

  # 削除と中止を選ぶ画面
  def delete
    @event = Event.find(params[:id])
  end

  #region destroy
  def destroy
    @event = Event.find(params[:id])
    if @event.destroy
      redirect_to events_path, notice: "イベントを削除しました。", status: :see_other
    else
      flash.now[:alert] = @event.errors.full_messages.first
      render :delete, status: 422
    end
  end
  #endregion

  #region call_off
  def call_off
    @event = Event.find(params[:id])
    @event.update!(called_off_at: @event.called_off_at || Time.current)
    redirect_to @event, notice: "イベントを中止にしました。", status: :see_other
  end
  #endregion

  #region params
  private

  def event_params
    params.expect(event: [:title, :starts_at, :ends_at, :capacity])
  end
  #endregion
end
