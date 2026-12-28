import type { ReviewTask, RubyTask } from '../../labs/tasks'

export const policy: RubyTask = {
  kind: 'ruby',
  file: 'app/policies/contact_policy.rb',
  start: `class ContactPolicy
  def initialize(person, contact)
    @person = person
    @child = contact.child
  end

  # 連絡を読めるかを、true か false で返す
  def read?
    return false if @person.role == "reception"

    true
  end

  # 連絡を取り消せるかを、true か false で返す
  def cancel?
    read?
  end
end`,
  support: {
    file: 'モデルの代わりのコード',
    code: `# Struct.new は、並べた名前の値を持つクラスを作る
#
# role はアカウントの種類。guardian は保護者、
# teacher は先生、reception は受付、photographer は
# 写真の業者を表す
# group は、先生が担任をしている組
Person = Struct.new(:id, :role, :group)

# group は子どもの組、guardian_ids は保護者のIDの配列
Child = Struct.new(:group, :guardian_ids)

Contact = Struct.new(:child)`,
  },
  spec: {
    file: 'spec/policies/contact_policy_spec.rb',
    code: `RSpec.describe ContactPolicy do
  # くま組の子ども。保護者は、IDが1と2の2人
  let(:child) { Child.new("くま組", [1, 2]) }
  let(:contact) { Contact.new(child) }

  # [読めるか, 取り消せるか] を返す
  def check(id, role, group = nil)
    person = Person.new(id, role, group)
    policy = ContactPolicy.new(person, contact)
    [policy.read?, policy.cancel?]
  end

  it "保護者は、読むことも取り消すこともできる" do
    result = check(2, "guardian")
    expect(result).to eq([true, true])
  end

  it "別の家庭の保護者は読めない" do
    result = check(3, "guardian")
    expect(result).to eq([false, false])
  end

  it "担任の先生は、読めるが取り消せない" do
    result = check(10, "teacher", "くま組")
    expect(result).to eq([true, false])
  end

  it "別の組の先生は読めない" do
    result = check(11, "teacher", "うさぎ組")
    expect(result).to eq([false, false])
  end

  it "写真の業者は読めない" do
    result = check(30, "photographer")
    expect(result).to eq([false, false])
  end

  it "別の組の先生も、自分の子どもの連絡は取り消せる" do
    child.guardian_ids = [1, 11]
    result = check(11, "teacher", "うさぎ組")
    expect(result).to eq([true, true])
  end

  it "子の組が未定なら、担任を持たない先生も読めない" do
    child.group = nil
    result = check(12, "teacher")
    expect(result).to eq([false, false])
  end
end`,
  },
  answer: `class ContactPolicy
  def initialize(person, contact)
    @person = person
    @child = contact.child
  end

  # 連絡を読めるかを、true か false で返す
  def read?
    guardian? || homeroom_teacher?
  end

  # 連絡を取り消せるかを、true か false で返す
  def cancel?
    guardian?
  end

  private

  def guardian?
    @child.guardian_ids.include?(@person.id)
  end

  def homeroom_teacher?
    return false if @child.group.nil?

    @person.role == "teacher" && @person.group == @child.group
  end
end`,
}

export const snack: RubyTask = {
  kind: 'ruby',
  file: 'app/models/snack_order.rb',
  start: `class SnackOrder
  # 店へ注文する個数を返す
  # children は登録している人数、time は注文する時刻
  def self.count(children, absences, time)
<<<<<<< HEAD
    absent = absences.reject { |a| a.canceled_at }
=======
    absent = absences.select { |a| a.sent_at < time }
>>>>>>> main
    children - absent.size
  end
end`,
  support: {
    file: '欠席の連絡の代わりのコード',
    code: `# sent_at は連絡が届いた時刻
# canceled_at は取り消した時刻。取り消していなければ nil
Absence = Struct.new(:sent_at, :canceled_at)`,
  },
  spec: {
    file: 'spec/models/snack_order_spec.rb',
    code: `RSpec.describe SnackOrder do
  # 10人が登録している日に、8時30分に注文する個数
  def order(absences)
    SnackOrder.count(10, absences, at(8, 30))
  end

  def at(hour, minute)
    Time.new(2027, 8, 3, hour, minute)
  end

  # あなたが追加したテスト
  it "取り消した連絡は数えない" do
    canceled = Absence.new(at(7, 50), at(8, 10))
    expect(order([canceled])).to eq(10)
  end

  # 同僚が追加したテスト
  it "8時30分より前に届いた連絡だけを数える" do
    early = Absence.new(at(8, 29), nil)
    late = Absence.new(at(8, 30), nil)
    expect(order([early, late])).to eq(9)
  end

  # 先生の返事を聞いて追加したテスト
  it "8時30分以降に取り消しても個数を変えない" do
    canceled = Absence.new(at(7, 50), at(8, 30))
    expect(order([canceled])).to eq(9)
  end
end`,
  },
  answer: `class SnackOrder
  # 店へ注文する個数を返す
  # children は登録している人数、time は注文する時刻
  def self.count(children, absences, time)
    absent = absences.select do |a|
      a.sent_at < time &&
        (a.canceled_at.nil? || a.canceled_at >= time)
    end
    children - absent.size
  end
end`,
  others: [
    `class Absence
  # time の時点で、欠席の予定になっていたか
  def active_at?(time)
    return false if sent_at >= time

    canceled_at.nil? || canceled_at >= time
  end
end

class SnackOrder
  # 店へ注文する個数を返す
  # children は登録している人数、time は注文する時刻
  def self.count(children, absences, time)
    absent = absences.select { |a| a.active_at?(time) }
    children - absent.size
  end
end`,
  ],
}

export const cancel: ReviewTask = {
  kind: 'review',
  title: '保護者が連絡を取り消せるようにする',
  diff: `@@ config/routes.rb
   resources :contacts, only: [:index, :show, :create] do
+    patch :cancel, on: :member
   end
@@ app/controllers/contacts_controller.rb
   before_action :require_account
+
+  def cancel
+    contact = Contact.find(params[:id])
+    contact.update!(canceled_at: Time.current)
+    contact.changes_log.create!(action: "canceled", actor_id: params[:actor_id])
+    logger.info("取り消し #{contact.child.name} #{contact.body}")
+    redirect_to contacts_path, notice: "連絡を取り消しました。", status: :see_other
+  end
@@ app/views/contacts/index.html.erb
-  <p><%= contact.body %></p>
+  <p><%= contact.body.gsub("\\n", "<br>").html_safe %></p>
+  <% if contact.canceled_at %>
+    <span class="badge">取り消し</span>
+  <% elsif @account.guardian? %>
+    <%= button_to "取り消す", cancel_contact_path(contact),
+          method: :patch, params: { actor_id: @account.id } %>
+  <% end %>
@@ spec/requests/contacts_spec.rb
+  it "保護者は連絡を取り消せる" do
+    log_in guardian
+    patch "/contacts/1/cancel", params: { actor_id: guardian.id }
+    expect(response.status).to eq(303)
+    expect(Contact.find(1).canceled_at).not_to be_nil
+  end`,
  notes: [
    {
      line: 7,
      label: '質問',
      text: '先生が朝に一覧を見た後で取り消されると、来ないと思っていた子どもが来ます。8時30分を過ぎた取り消しを先生に知らせる方法は決まっていますか。決まっていなければ、施設長に確認してください。',
    },
    {
      line: 8,
      label: '必ず直す',
      text: 'ログインしていれば、別の家庭の保護者でも、URLのIDを変えたリクエストを送れば取り消せます。ボタンを表示しなくても、リクエストは送れます。ContactPolicy で確認し、連絡を読めない人には404、読めるけれど取り消せない先生には403を返してください。',
    },
    {
      line: 9,
      label: '必ず直す',
      text: 'この行が成功した後、次の行で例外が発生すると、取り消した人の記録が残りません。2回続けてリクエストが届くと、取り消した時刻が上書きされ、履歴も2件になります。with_lock の中で、まだ取り消していないことを確かめてから、更新と履歴の追加を行ってください。',
    },
    {
      line: 10,
      label: '必ず直す',
      text: 'フォームから届く値は、送る人が書き換えられます。ほかの人のIDを送ると、その人が取り消したという履歴になります。params の値を使わず、ログインしている @account のIDを保存してください。',
    },
    {
      line: 11,
      label: '必ず直す',
      text: '子どもの名前と、病名などを書いた本文が本番環境のログに残ります。filter_parameters で隠れるのはパラメータなので、logger に渡した文字列には適用されません。連絡のIDと @account のIDだけを出力してください。',
    },
    {
      line: 15,
      label: '提案',
      text: '改行の表示は、取り消しの機能と関係がありません。別のプルリクエストに分けてもらえると、不具合が見つかったときに片方だけを取り消せます。',
    },
    {
      line: 16,
      label: '必ず直す',
      text: 'html_safe を付けたので、本文に書かれたHTMLがそのまま出力されます。<script> を書いた連絡を先生が開くと、先生のブラウザで実行されます。元の <%= contact.body %> に戻し、改行はCSSの white-space: pre-line で表示してください。',
    },
    {
      line: 18,
      label: 'よい点',
      text: '取り消した連絡を一覧から消さずに「取り消し」と表示しています。朝に欠席の連絡を読んだ先生も、もう一度一覧を開けば予定が変わったことに気づけます。',
    },
    {
      line: 19,
      label: '提案',
      text: 'アカウントの種類で判定しているので、自分の子どもを預けている先生にはボタンが表示されません。ここも ContactPolicy の cancel? で判定すると、ボタンが表示される人と、取り消しを許可する人が同じになります。',
    },
    {
      line: 24,
      label: '必ず直す',
      text: '取り消せる人のテストだけなので、誰でも取り消せる今のコードでも成功します。別の家庭の保護者が送ると404、担任の先生が送ると403になり、どちらも canceled_at が nil のままであることを確認するテストを追加してください。',
    },
  ],
}

export const canceled = `def cancel
  contact = Contact.find(params[:id])
  policy = ContactPolicy.new(@account, contact)
  return head 404 unless policy.read?
  return head 403 unless policy.cancel?

  contact.with_lock do
    unless contact.canceled_at
      contact.update!(canceled_at: Time.current)
      contact.changes_log.create!(action: "canceled", actor_id: @account.id)
    end
  end
  redirect_to contacts_path, notice: "連絡を取り消しました。", status: :see_other
end`
