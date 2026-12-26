ALTER TABLE orders
  ADD INDEX by_company_deliver_on (company_id, deliver_on),
  ADD INDEX by_deliver_on_status (deliver_on, status, ordered_at);

ALTER TABLE orders
  DROP INDEX by_company,
  DROP INDEX by_deliver_on,
  DROP INDEX by_status;
