-- 会社の注文履歴
SELECT * FROM orders WHERE company_id = 12
ORDER BY deliver_on DESC, id DESC LIMIT 20

-- 調理場の一覧
SELECT * FROM orders WHERE deliver_on = '2027-07-01' AND status = 'accepted'
ORDER BY ordered_at

-- 6月分の請求
SELECT * FROM orders WHERE company_id = 12
  AND deliver_on BETWEEN '2027-06-01' AND '2027-06-30'

-- 先週の日ごとの件数
SELECT deliver_on, COUNT(*) FROM orders
WHERE deliver_on BETWEEN '2027-06-21' AND '2027-06-25' GROUP BY deliver_on
