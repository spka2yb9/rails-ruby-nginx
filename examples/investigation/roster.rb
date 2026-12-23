class Roster
  def find_name(rows, number)
    index = rows.to_h
    index.fetch(number)
  end
end

class FixedRoster
  def find_name(rows, number)
    index = rows.to_h { |id, name| [id.to_s, name] }
    index.fetch(number) { nil }
  end
end
