class LoanCsv
  def self.build(loans)
    loans.decorate.map { |loan| "#{loan.id},#{loan.title}" }.join("\n")
  end
end
