class SearchHistory
  @words = []

  def self.add(word)
    @words << "#{Time.current.to_fs(:time)} #{word}"
  end
end
