# System Resilience & Crash Recovery

## Atomicity and The "Double-Grant" Bug
A classic bug in game economy systems is the "Double-Grant" or "Lost-Deduction" scenario:
1. System deducts the currency.
2. The server experiences a catastrophic crash (`kill -9` or OOM).
3. The item is never granted, but the money is gone (or vice versa).

### Our Solution: Strict Database Transactions
To solve this, we rely heavily on the InnoDB storage engine's ACID properties via Prisma's `$transaction` API. 
For a purchase API call, the following operations are wrapped in a single, unified transaction:
1. Locking the wallet row (`FOR UPDATE`).
2. Deducting the balance.
3. Creating the `inventory_item` record.
4. Creating the `idempotency_record`.

**Crash Scenario:** If the Node.js process is aggressively killed (e.g., `kill -9`) exactly after the balance is deducted but before the `inventory_item` is inserted, the MySQL database will notice the broken connection. Since the `COMMIT` command was never issued, MySQL will automatically execute a `ROLLBACK`, restoring the balance to its original state. 

## Database Constraints as the Last Line of Defense
We do not rely solely on application-level logic for validation.
*   **Claim-Once Enforcement:** The `claimed_rewards` table utilizes a database-level composite unique constraint on `(playerId, rewardId)`. Even if multiple application instances attempt to bypass the application locks, the database engine will throw a unique constraint violation (`P2002`), explicitly blocking the second claim. We catch this error gracefully and return a `409 Conflict` (or replay the idempotency response if it was a network retry).
*   **Balance Integrity:** All currency logic is handled via integer arithmetic to prevent floating-point precision loss.