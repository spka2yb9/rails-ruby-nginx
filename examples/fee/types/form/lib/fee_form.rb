class FeeForm
  def total(params)
    FeeTable.new.total(
      params["name"],
      params["people"]
    )
  end
end
