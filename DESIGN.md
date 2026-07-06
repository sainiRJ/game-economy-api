# System Design & Architecture

## Core Technologies
*   **Framework:** NestJS (Node.js) - Chosen for its strict TypeScript support, dependency injection, and modular architecture.
*   **Database:** MySQL (InnoDB) - Chosen for its strong ACID compliance, row-level locking capabilities, and reliability in transactional systems.
*   **ORM:** Prisma - Used for type-safe database interactions and schema management.

## Schema Design
1.  **`wallets`**: Stores `playerId` and integer `balance`.
2.  **`inventory_items`**: Stores items mapped to `playerId`.
3.  **`claimed_rewards`**: Maps `playerId` and `rewardId` with a composite unique key (`@@unique([playerId, rewardId])`) to strictly enforce the "claim-once" rule at the database level.
4.  **`idempotency_records`**: Stores processed `Idempotency-Key` headers along with their HTTP responses to safely replay responses for duplicate network requests.

## Concurrency Handling (Preventing Double-Spends)
To prevent race conditions where a player might attempt to spend the same balance simultaneously across multiple concurrent requests, the system implements **Pessimistic Locking**.
*   We utilize MySQL's `SELECT ... FOR UPDATE` via raw queries within a transaction block. 
*   When a purchase request arrives, the specific row for that `playerId` in the `wallets` table is locked. Any concurrent request for the same wallet is forced to wait until the first transaction commits or rolls back, making double-spending mathematically impossible.

## Idempotency Strategy
*   Clients must provide a unique UUID in the `Idempotency-Key` header.
*   Before processing any financial logic, the system checks the `idempotency_records` table.
*   If the key exists and is 'COMPLETED', the system bypasses the logic and simply returns the cached JSON response.
*   If it is a fresh request, the transaction processes normally and inserts the response payload into the `idempotency_records` table as the final step of the same ACID transaction.

## Lazy Initialization
We avoid a separate "Create User/Wallet" API. When an unknown `playerId` attempts a transaction, the system performs an `upsert` operation, initializing their balance to `0` just-in-time.