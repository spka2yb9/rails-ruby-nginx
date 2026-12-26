class FeeForm
  def total(params)
    FeeTable.new.total(
      params["name"],
      Integer(params["people"])
    )
  end
end
