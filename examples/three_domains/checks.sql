-- limit 定員を超えたイベント
SELECT e.id, e.capacity, COUNT(*) AS booked
  FROM events e
  JOIN reservations r ON r.event_id = e.id
 WHERE r.status = 'confirmed'
 GROUP BY e.id, e.capacity
HAVING COUNT(*) > e.capacity;

-- outside 送信が終わっていないメール
SELECT state, COUNT(*) AS messages, MIN(created_at) AS oldest
  FROM outbound_messages
 WHERE state <> 'sent'
 GROUP BY state;

-- deadline 期限を過ぎたのに、仮予約のまま残っている行
SELECT COUNT(*) AS overdue, MIN(held_until) AS oldest
  FROM reservations
 WHERE status = 'held' AND held_until < UTC_TIMESTAMP();

-- stock 引き当て済みの個数が、注文の合計と違うか、倉庫にある個数より多い商品
SELECT p.id, p.on_hand, p.allocated,
       COALESCE(SUM(a.quantity), 0) AS ordered
  FROM products p
  LEFT JOIN allocations a
    ON a.product_id = p.id AND a.state = 'allocated'
 GROUP BY p.id, p.on_hand, p.allocated
HAVING p.allocated <> ordered OR p.allocated > p.on_hand;

-- approval 支払った金額と同じ金額の承認がない申請
SELECT r.id, r.amount
  FROM expense_requests r
 WHERE r.state = 'paid'
   AND NOT EXISTS (
         SELECT 1
           FROM approvals a
          WHERE a.expense_request_id = r.id
            AND a.action = 'reviewed'
            AND a.amount = r.amount
       );
