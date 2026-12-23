# 予約番号の代わりに名前を渡した場合。
ConfirmationJob.singleton_class.prepend(Module.new { def perform_later(id) = super(Reservation.find(id).name) })
