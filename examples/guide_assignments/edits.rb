# frozen_string_literal: true

# 編集画面からの保存。同じ操作を3つの書き方で実行する。
TITLES = {add: "夏の天体観測会", swap: "夏の天体観測会", blank: ""}.freeze
CHOSEN = {add: "[1, 2, 3, 4]", swap: "[1, 2, 4]", blank: "[1, 2, 4]"}.freeze
EDITS = TITLES.to_h do |edit, title|
  ids = CHOSEN[edit]
  lines = [
    "event.transaction do",
    %(  event.update!(title: "#{title}")),
    ("  event.guide_assignments\n       .find_by!(guide: miura).destroy!" unless edit == :add),
    %(  event.guide_assignments.create!(\n    guide: fujita, role: "assistant",\n    position: #{edit == :add ? 4 : 3}\n  )),
    "end"
  ].compact
  [edit, {
    ids: %(event.assign_attributes(\n  title: "#{title}", guide_ids: #{ids}\n)\nevent.save),
    update: %(event.update(\n  title: "#{title}", guide_ids: #{ids}\n)),
    rows: lines.join("\n")
  }]
end
