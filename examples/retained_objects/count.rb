app.host! "localhost"
app.get "/events", params: {q: "camp"}

report = MemoryProfiler.report(top: 3) do
  100.times { |i| app.get "/events", params: {q: "camp#{i}"} }
end
report.pretty_print(normalize_paths: true)
