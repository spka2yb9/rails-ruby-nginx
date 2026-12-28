import type { ReviewTask, RubyTask, SqlTask } from '../../labs/tasks'

export const postcards: SqlTask = {
  kind: 'sql',
  tables: [
    {
      name: 'pets',
      columns: ['id INTEGER PRIMARY KEY', 'name TEXT', 'kind TEXT', 'owner TEXT'],
      rows: [
        [1, 'ポチ', '犬', '田中'],
        [2, 'ハナ', '犬', '山本'],
        [3, 'ミケ', '猫', '佐々木'],
        [4, 'コタロウ', '犬', '中村'],
        [5, 'ゴン', '犬', '山本'],
      ],
    },
    {
      name: 'vaccinations',
      columns: ['id INTEGER PRIMARY KEY', 'pet_id INTEGER NOT NULL', 'given_on TEXT'],
      rows: [
        [1, 5, '2025-04-26'],
        [2, 1, '2026-04-18'],
        [3, 2, '2026-05-09'],
        [4, 1, '2027-04-11'],
      ],
    },
  ],
  start: `SELECT name, owner
FROM pets
WHERE kind = '犬'
  AND id IN (
    SELECT pet_id
    FROM vaccinations
    WHERE given_on < '2027-04-01'
  );`,
  expected: {
    columns: ['name', 'owner'],
    values: [
      ['ハナ', '山本'],
      ['コタロウ', '中村'],
      ['ゴン', '山本'],
    ],
  },
  answer: `SELECT name, owner
FROM pets
WHERE kind = '犬'
  AND id NOT IN (
    SELECT pet_id
    FROM vaccinations
    WHERE given_on >= '2027-04-01'
  );`,
}

/** Rails 8.1.2とMySQL 8.4で実行し、解答例と同じ条件のSQLになることを確認したコード。 */
export const inRails = `vaccinated = Vaccination.where(given_on: Date.new(2027, 4, 1)..)

Pet.where(kind: "犬").where.not(id: vaccinated.select(:pet_id))`

export const search: RubyTask = {
  kind: 'ruby',
  file: 'app/models/card_search.rb',
  start: `class CardSearch
  # 検索の画面に表示するメッセージを返す
  def self.message(input)
    pet = Pet.find_by(card_number: input)
    "#{pet.name}（#{pet.owner}さん）"
  end
end`,
  support: {
    file: 'Petの代わりのコード',
    code: `# Struct.new は、並べた名前の値を持つクラスを作る
Pet = Struct.new(:card_number, :name, :owner)

PETS = [
  Pet.new("00103", "ポチ", "田中"),
  Pet.new("00218", "ハナ", "山本"),
  # 電話で予約しただけで、診察券はまだない
  Pet.new(nil, "チビ", "佐々木")
]

# 番号が同じペットを1件返す。なければ nil を返す
def Pet.find_by(card_number:)
  PETS.find do |pet|
    pet.card_number == card_number
  end
end`,
  },
  spec: {
    file: 'spec/models/card_search_spec.rb',
    code: `RSpec.describe CardSearch do
  it "番号に合うペットと飼い主の名前を返す" do
    expect(CardSearch.message("00218"))
      .to eq("ハナ（山本さん）")
  end

  it "登録されていない番号なら、その番号を伝える" do
    expect(CardSearch.message("99999"))
      .to eq("診察券番号 99999 は登録されていません")
  end

  it "番号の前後の空白を取り除いてから検索する" do
    # 前に全角、後ろに半角のスペースがある
    expect(CardSearch.message("　00218 "))
      .to eq("ハナ（山本さん）")
  end

  it "全角スペースだけなら、入力するように伝える" do
    expect(CardSearch.message("　"))
      .to eq("診察券番号を入力してください")
  end

  it "番号の指定がないときも、入力するように伝える" do
    expect(CardSearch.message(nil))
      .to eq("診察券番号を入力してください")
  end
end`,
  },
  answer: `class CardSearch
  # 検索の画面に表示するメッセージを返す
  def self.message(input)
    number = (input || "").tr("　", " ").strip
    return "診察券番号を入力してください" if number.empty?

    pet = Pet.find_by(card_number: number)
    return "診察券番号 #{number} は登録されていません" if pet.nil?

    "#{pet.name}（#{pet.owner}さん）"
  end
end`,
}

export const allergy: ReviewTask = {
  kind: 'review',
  title: 'アレルギーの欄を追加',
  diff: `@@ app/controllers/pets_controller.rb
+  def no_allergy
+    @pet = Pet.find(params[:id])
+    @pet.update!(allergy: "なし")
+    redirect_to @pet, notice: "アレルギーなしと記録しました。", status: :see_other
+  end
+
   private

   def pet_params
     params.expect(pet: [:name, :kind, :owner])
   end
@@ app/views/pets/_form.html.erb
+  <%= form.label :allergy %>
+  <%= form.text_field :allergy, "aria-describedby": "allergy-note" %>
+  <p id="allergy-note">薬の名前を書きます。まだ聞いていなければ空欄にします。</p>
@@ app/views/pets/show.html.erb
+<p>アレルギー: <%= @pet.allergy %></p>
+<%= link_to "アレルギーなしと記録する", no_allergy_pet_path(@pet) %>
@@ config/routes.rb
-  resources :pets
+  resources :pets do
+    member do
+      get :no_allergy
+    end
+  end
@@ db/migrate/20270310090000_create_pets.rb
       t.string :owner, null: false
+      t.string :allergy
@@ db/schema.rb
   create_table "pets", force: :cascade do |t|
+    t.string "allergy"
     t.string "card_number"
@@ spec/requests/pets_spec.rb
+  it "アレルギーを登録できる" do
+    patch "/pets/2", params: { pet: { name: "ハナ", allergy: "ペニシリン" } }
+    expect(response.status).to eq(303)
+  end`,
  notes: [
    {
      line: 10,
      label: '必ず直す',
      text: '許可する項目に :allergy がありません。「ペニシリン」と入力して更新すると「ペットを更新しました。」と表示されますが、値は保存されません。獣医師は画面を見て、まだアレルギーを聞いていないペットだと思います。:allergy を追加してください。',
    },
    {
      line: 13,
      label: '必ず直す',
      text: 'config/locales/ja.yml に項目名がないので、画面には「Allergy」と英語で表示されます。allergy: アレルギー を追加してください。',
    },
    {
      line: 15,
      label: 'よい点',
      text: '空欄の意味を入力欄のそばに書いてあるので、「なし」と空欄の使い分けが担当者によって変わりません。aria-describedby で関連付けてあり、スクリーンリーダーでも入力欄と一緒に読み上げられます。',
    },
    {
      line: 17,
      label: '質問',
      text: 'まだ聞いていないペットでは「アレルギー: 」の後に何も表示されません。アレルギーがないと受け取られないように、「未確認」と表示しますか。獣医師にもこの画面を見てもらいましょう。',
    },
    {
      line: 18,
      label: '必ず直す',
      text: '薬の名前を登録したペットで押し間違えると、その名前が「なし」に変わり、元の名前は残りません。アレルギーの欄が空のときだけ表示してください。獣医師が薬の名前を登録する前に開いた画面からも押せるので、no_allergy でも空のときだけ更新してください。',
    },
    {
      line: 23,
      label: '必ず直す',
      text: 'データを変える操作をGETにしています。リンク先を先に読み込むブラウザの機能がこのURLを開くと、誰も押していないのに「なし」と保存されます。post :no_allergy に変え、画面では link_to の代わりに button_to を使ってください。',
    },
    {
      line: 28,
      label: '必ず直す',
      text: '本番環境では適用済みのファイルなので、bin/rails db:migrate を実行してもカラムは追加されません。show.html.erb が存在しない allergy を呼び出し、どのペットの画面も500になります。このファイルは元に戻し、add_column を書いた新しいマイグレーションを追加してください。',
    },
    {
      line: 34,
      label: '提案',
      text: 'ペットの画面に表示されることもテストに書きませんか。get "/pets/2" を実行し、レスポンスに「ペニシリン」が含まれることを確認すると、獣医師に頼まれた表示までテストできます。',
    },
    {
      line: 36,
      label: '必ず直す',
      text: 'ステータスコードだけを確認しているので、値が保存されていなくても成功します。expect(Pet.find(2).allergy).to eq("ペニシリン") も書くと、許可する項目の追加忘れに気づけます。',
    },
  ],
}
