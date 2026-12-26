import type { ReviewTask, SqlTask } from '../../labs/tasks'

export const form: ReviewTask = {
  kind: 'review',
  title: '商品の編集画面で、タグと棚ごとの在庫数も変更できるようにする',
  diff: `@@ db/migrate/20270510090000_create_taggings.rb
+create_table :taggings do |t|
+  t.references :product, null: false, foreign_key: true
+  t.references :tag, null: false, foreign_key: true
+end
@@ app/models/product.rb
 class Product < ApplicationRecord
   belongs_to :shop
   has_many :stocks, dependent: :restrict_with_error
+  has_many :taggings
+  has_many :tags, through: :taggings
+  accepts_nested_attributes_for :stocks,
+    reject_if: :all_blank, limit: 50
 
   validates :name, presence: true
 end
@@ app/views/products/_form.html.erb
+<%= form.fields_for :stocks do |row| %>
+  <%= row.select :shelf_id, shelf_options, include_blank: true %>
+  <%= row.number_field :quantity %>
+<% end %>
@@ app/controllers/products_controller.rb
   def update
     @product = current_shop.products.find(params[:id])
-    if @product.update(product_params)
+    @product.assign_attributes(product_params)
+    @product.updated_by = current_staff
+    if @product.save
       redirect_to @product
     else
       render :edit, status: :unprocessable_content
     end
   end
 
   def product_params
-    params.expect(product: [:name])
+    params.expect(product: [
+      :name, tag_ids: [],
+      stocks_attributes: [[:shelf_id, :quantity]]
+    ])
   end
@@ spec/requests/products_spec.rb
+  let(:milk) { shop.products.create!(name: "瓶入りの牛乳") }
+
+  it "タグと棚の在庫を保存する" do
+    patch product_path(milk), params: { product: {
+      tag_ids: [cold.id],
+      stocks_attributes: [{ shelf_id: shelf.id, quantity: 12 }]
+    } }
+    expect(milk.reload.tags).to eq([cold])
+    expect(milk.stocks.sum(:quantity)).to eq(12)
+  end`,
  notes: [
    {
      line: 3,
      label: '必ず直す',
      text: '2人が同時に「冷蔵」のタグを付けると、同じ組み合わせの行が2つでき、画面に「冷蔵」が2つ並びます。t.index [:product_id, :tag_id], unique: true を加えてください。',
    },
    {
      line: 9,
      label: '必ず直す',
      text: 'タグの付いた商品を削除すると、taggings に行が残っているので InvalidForeignKey が発生し、500になります。商品がなければタグの行に意味はないので、dependent: :destroy を付けてください。',
    },
    {
      line: 11,
      label: '必ず直す',
      text: '追加用の行のうち2つで同じ棚を選ぶと、どちらもまだ保存されていないので Stock の uniqueness では重複を見つけられず、1つの棚の在庫が2行に分かれます。保存した後に残る行の棚を Product の validate で比べてください。stocks にも [:product_id, :shelf_id] のユニークインデックスが必要です。',
    },
    {
      line: 12,
      label: 'よい点',
      text: '何も入力していない行を無視し、1回に送信できる行数も制限しています。51行以上を受け取ると例外が発生し、在庫は1行も保存されません。',
    },
    {
      line: 19,
      label: '質問',
      text: 'この画面で在庫数を変えるのはどんなときですか。画面を開いてから保存するまでに商品を発送すると、減ったはずの在庫数が画面を開いたときの数に戻ります。数え直した結果を入力するなら lock_version を使い、途中で変わっていないかを確認してください。入荷した分を増やすなら、合計ではなく増やす数を入力する画面にします。',
    },
    {
      line: 25,
      label: '必ず直す',
      text: 'tag_ids への代入は save を待たずにテーブルを変更します。商品名が空で入力エラーになっても、タグは変わったまま残ります。update(product_params.merge(updated_by: current_staff)) のように変更した人も一緒に渡し、代入と保存を1つのトランザクションで実行してください。',
    },
    {
      line: 38,
      label: '必ず直す',
      text: ':id を許可していないので、今ある在庫の行も新しい行として扱われます。在庫のある商品は商品名だけを直しても「棚はすでに存在します」というエラーになります。棚をA-1からA-2に変えると、A-1の行が残ったままA-2の行が増え、在庫が2倍になります。[[:id, :shelf_id, :quantity]] にしてください。',
    },
    {
      line: 44,
      label: '提案',
      text: '在庫の行がまだない商品に、正しい値だけを送信しています。今ある行の在庫数を変えるテストと、商品名が空のときにタグも在庫も変わらないことのテストを加えてください。どちらも今の差分では失敗します。',
    },
  ],
}

export const packing: SqlTask = {
  kind: 'sql',
  tables: [
    {
      name: 'products',
      columns: ['id INTEGER PRIMARY KEY', 'name TEXT'],
      rows: [
        [1, '瓶入りの牛乳'],
        [2, '豆腐'],
        [3, 'ガラスの花瓶'],
        [4, '瓶入りのプリン'],
        [5, '米'],
        [6, '生卵'],
      ],
    },
    {
      name: 'tags',
      columns: ['id INTEGER PRIMARY KEY', 'name TEXT'],
      rows: [
        [1, '冷蔵'],
        [2, '割れ物'],
        [3, '出荷停止'],
        [4, '新商品'],
      ],
    },
    {
      name: 'taggings',
      columns: ['id INTEGER PRIMARY KEY', 'product_id INTEGER', 'tag_id INTEGER'],
      rows: [
        [1, 1, 1],
        [2, 1, 2],
        [3, 2, 1],
        [4, 3, 2],
        [5, 4, 1],
        [6, 4, 2],
        [7, 4, 3],
        [8, 6, 1],
        [9, 6, 2],
        [10, 6, 4],
      ],
    },
  ],
  start: `SELECT DISTINCT products.id, products.name
FROM products
JOIN taggings ON taggings.product_id = products.id
JOIN tags ON tags.id = taggings.tag_id
WHERE tags.name IN ('冷蔵', '割れ物')
  AND tags.name <> '出荷停止'
ORDER BY products.id;`,
  expected: {
    columns: ['id', 'name'],
    values: [
      ['1', '瓶入りの牛乳'],
      ['6', '生卵'],
    ],
  },
  ordered: true,
  answer: `SELECT products.id, products.name
FROM products
WHERE EXISTS (
    SELECT 1
    FROM taggings
    JOIN tags ON tags.id = taggings.tag_id
    WHERE taggings.product_id = products.id
      AND tags.name = '冷蔵'
  )
  AND EXISTS (
    SELECT 1
    FROM taggings
    JOIN tags ON tags.id = taggings.tag_id
    WHERE taggings.product_id = products.id
      AND tags.name = '割れ物'
  )
  AND NOT EXISTS (
    SELECT 1
    FROM taggings
    JOIN tags ON tags.id = taggings.tag_id
    WHERE taggings.product_id = products.id
      AND tags.name = '出荷停止'
  )
ORDER BY products.id;`,
  others: [
    `SELECT products.id, products.name
FROM products
JOIN taggings ON taggings.product_id = products.id
JOIN tags ON tags.id = taggings.tag_id
WHERE tags.name IN ('冷蔵', '割れ物')
  AND products.id NOT IN (
    SELECT taggings.product_id
    FROM taggings
    JOIN tags ON tags.id = taggings.tag_id
    WHERE tags.name = '出荷停止'
  )
GROUP BY products.id
HAVING COUNT(*) = 2
ORDER BY products.id;`,
  ],
}

export const scope = `# app/models/product.rb
scope :tagged, ->(name) {
  where(id: Tagging.joins(:tag).where(tags: { name: name }).select(:product_id))
}

# 保冷箱と緩衝材が必要な商品
Product.tagged("冷蔵").tagged("割れ物")
       .where.not(id: Product.tagged("出荷停止").select(:id))`

export const tables = `class CreateStorageDetails < ActiveRecord::Migration[8.1]
  def change
    create_table :cold_storages do |t|
      t.references :product, null: false, foreign_key: true, index: { unique: true }
      t.decimal :min_temperature, precision: 4, scale: 1, null: false
      t.decimal :max_temperature, precision: 4, scale: 1, null: false
      t.check_constraint "min_temperature <= max_temperature"
    end

    create_table :hazard_details do |t|
      t.references :product, null: false, foreign_key: true, index: { unique: true }
      t.string :category, null: false
      t.integer :shelf_limit, null: false
    end

    add_column :products, :specs, :json
  end
end`

export const pairs = `add_check_constraint :products,
  "(min_temperature IS NULL) = (max_temperature IS NULL)"
add_check_constraint :products,
  "(hazard_category IS NULL) = (shelf_limit IS NULL)"`
