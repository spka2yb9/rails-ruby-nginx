class CreateSurveyAnswers < ActiveRecord::Migration[8.1]
  def change
    create_table :survey_answers do |t|
      t.references :reservation, null: false, foreign_key: true, index: {unique: true}
      t.integer :rating, null: false
      t.text :comment
      t.timestamps
    end
  end
end
