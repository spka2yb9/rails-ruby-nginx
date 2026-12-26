class LoanCsv
  def self.build(loans)
    loans.map { |loan| "#{loan.id},#{LoanCard.new(loan).title}" }.join("\n")
  end
end
