ActiveRecord::Schema[7.2].define(version: 2027_06_30_020000) do
  create_table "courses", force: :cascade do |t|
    t.string "code", limit: 20, null: false
    t.string "title", null: false
    t.integer "capacity", null: false
    t.datetime "opens_at", null: false
    t.datetime "closes_at", null: false
    t.index ["code"], name: "index_courses_on_code"
  end

  create_table "documents", force: :cascade do |t|
    t.bigint "enrollment_id", null: false
    t.string "file_name", null: false
    t.index ["enrollment_id"], name: "index_documents_on_enrollment_id"
  end

  create_table "enrollments", force: :cascade do |t|
    t.bigint "member_id", null: false
    t.string "course_code", limit: 20, null: false
    t.boolean "qualify", default: false, null: false
    t.datetime "applied_at", null: false
    t.index ["course_code"], name: "index_enrollments_on_course_code"
    t.index ["member_id"], name: "index_enrollments_on_member_id"
  end

  create_table "members", force: :cascade do |t|
    t.string "email", null: false
    t.string "name", null: false
    t.index ["email"], name: "index_members_on_email", unique: true
  end

  add_foreign_key "documents", "enrollments"
  add_foreign_key "enrollments", "courses", column: "course_code", primary_key: "code", name: "fk_enrollments_courses"
  add_foreign_key "enrollments", "members"
end
