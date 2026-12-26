import type { ReviewTask, RubyTask } from '../../labs/tasks'

export const page: RubyTask = {
  kind: 'ruby',
  file: 'app/controllers/notices_controller.rb',
  start: `class NoticesController < ApplicationController
  def photo
    title = " 写真教室 "
    schedule = "8月28日 13:00〜15:00"
  end
end`,
  support: {
    file: 'ビューの代わりのコード',
    code: `class ApplicationController
  def body
    "<h1>" + @title.to_s + "</h1>" +
      "<p>" + @schedule.to_s + "</p>"
  end
end`,
  },
  spec: {
    file: 'spec/photo_spec.rb',
    code: `RSpec.describe "写真教室の募集ページ" do
  it "日時を表示する" do
    controller = NoticesController.new
    controller.photo
    html = controller.body
    expect(html).to include("8月28日 13:00〜15:00")
  end

  it "前後の空白を取り除いた名前を見出しにする" do
    controller = NoticesController.new
    controller.photo
    html = controller.body
    expect(html).to include("<h1>写真教室</h1>")
  end
end`,
  },
  answer: `class NoticesController < ApplicationController
  def photo
    title = " 写真教室 "
    @title = title.strip
    @schedule = "8月28日 13:00〜15:00"
  end
end`,
}

export const review: ReviewTask = {
  kind: 'review',
  title: '写真教室の募集ページを追加',
  diff: `@@ config/routes.rb
   get "/events/7", to: "notices#show"
+  get "/event/8", to: "notices#photo"
@@ app/controllers/notices_controller.rb
+  def photo
+    @title = "写真教室"
+    @schedule = "8月28日 13:00から"
+  end
@@ app/views/notices/photo.html.erb
+<p><%= @schedule %></p>
+<h1><%= raw @title %></h1>
@@ spec/requests/notices_spec.rb
+  it "写真教室のページを開ける" do
+    get "/event/8"
+    expect(response.status).to eq(200)
+  end`,
  notes: [
    {
      line: 2,
      label: '必ず直す',
      text: '天体観測会のページは /events/7 なのに、このページは /event/8 です。主催者が案内に /events/8 と書くと404になります。テストも /event/8 を開いているので、この間違いに気づけません。',
    },
    {
      line: 6,
      label: '必ず直す',
      text: '主催者と決めた条件には終了時刻も入っています。「13:00〜15:00」と表示してください。',
    },
    {
      line: 9,
      label: '提案',
      text: '日時より先に見出しを書くと、スクリーンリーダーでも何のイベントかが先に読み上げられます。天体観測会のページとも順番がそろいます。',
    },
    {
      line: 10,
      label: '必ず直す',
      text: 'raw は文字列をエスケープせずに出力するメソッドです。今はコードに書いた名前なので問題は起きませんが、主催者が入力した名前を表示するようになると、名前に含まれる <script> などが実行されます。raw を外してください。',
    },
    {
      line: 14,
      label: '必ず直す',
      text: 'ステータスコードだけを確認しているので、名前や日時が表示されていなくても成功します。レスポンスボディに名前と日時が含まれることも確認してください。',
    },
  ],
}
