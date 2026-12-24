# NitroForge AI Credits, Billing and Ledger

Status: implementation contract. Accepted economics: subscription monetization; monthly subscription credits expire at the end of their grant period; purchased credits carry over; local processing is free; cloud processing is metered; local/cloud routing is automatic by default.

## Wallet rules

1. Subscription credits are granted by the active subscription plan for a defined billing period. Unused subscription credits expire when that period closes; they do not roll over.
2. Purchased credits remain available across billing periods until consumed or refunded under the applicable purchase policy. They do not expire merely because a subscription period ends.
3. Local execution costs the user zero credits and creates no cloud-credit reservation.
4. Cloud execution is metered. The user sees a quote and maximum charge before reservation.
5. A cloud job may start only after a successful reservation. Failed/cancelled work is reconciled against provider usage; unconsumed reserved credits are released.
6. Credits are not cash, are not transferable between users unless a team policy explicitly permits it, and cannot be double-spent.
7. A downgrade/cancellation stops future subscription grants but does not erase purchased-credit balance.

## Consumption order

Use expiring subscription credits first, then purchased credits. Within each source, consume the earliest-expiring eligible grant first. Purchased lots are ordered by purchase timestamp. This preserves purchased balance where possible and minimizes subscription-credit expiry waste.

## Append-only ledger

Use Neon/Postgres as the system of record. The ledger is append-only: corrections are compensating entries, never UPDATE/DELETE of financial events. Wallet balances are derived from posted entries and may be cached/materialized, but the ledger is authoritative.

Suggested entities:
- `credit_accounts`: owner, account kind (user/team), status and currency/unit.
- `credit_lots`: source (subscription/purchase/promotion), granted amount, remaining amount projection, grant period, expiry, purchase reference.
- `credit_ledger_entries`: immutable signed amount, entry type, lot, job, idempotency key, external reference, created/posted timestamps and metadata.
- `ai_job_quotes`: normalized capability, provider/model, estimated usage, quoted credits, quote expiry and maximum charge.
- `ai_job_reservations`: reserved lot allocations, state and expiry.
- `ai_job_settlements`: actual provider usage, final charge, released amount and reconciliation status.
- `billing_webhook_events`: provider event ID, payload hash, processing state and idempotency key.
- `subscription_credit_grants`: subscription, billing period, grant lot and expiry.
- `credit_purchases`: Stripe checkout/payment references and purchased lot.

## Transaction invariants

- Every mutation is in a database transaction with row-level locking or an equivalent serializable allocation strategy.
- Unique idempotency keys prevent duplicate grants, reservations, settlements, refunds and webhook processing.
- Reservation atomically allocates across lots and fails if available balance is insufficient.
- A reservation cannot be settled or released more than once.
- Settlement cannot exceed the approved quote maximum without a new user-approved quote.
- Refund/release entries reference the original reservation/settlement and are compensating ledger entries.
- Subscription grants are unique per subscription and billing period.
- Expiration is an explicit ledger event, not a silent balance rewrite.
- Team jobs charge the team wallet only when the actor is authorized and the team policy permits the capability.

## Job billing lifecycle

```
quote → user approval → reserve credits → execute job
  ├─ success → reconcile actual provider usage → settle → release unused reservation
  ├─ failure before billable provider work → release all reserved credits
  ├─ partial billable work → charge documented usage → release remainder
  └─ cancellation → provider cancellation attempt → reconcile usage → settle/release
```

Never assume a provider failure is free; use its usage report where available. If actual usage cannot be determined, follow a documented provider-specific safe refund policy and flag the job for reconciliation.

## Pricing and margin

- Provider prices are versioned configuration, not hard-coded in client bundles.
- Quote includes provider, model tier, input size/duration, output size/duration, estimated units, credit amount, quote expiry and maximum charge.
- Maintain a positive gross margin after provider cost, storage, egress, queue/runtime, payment processing and expected refunds.
- Recalculate unit economics when provider pricing changes; never silently change a quote already approved.
- Plans and credit packs are configuration with tests, not scattered UI constants.

## Stripe boundary

Stripe handles subscriptions and credit-pack payments. Verified webhooks create grants exactly once. The application ledger—not Stripe metadata and not client state—owns spendable credits. Never grant credits from a client success redirect. Store Stripe identifiers, not card data.

## Required tests

Concurrent reservations cannot overspend; subscription grants are idempotent; purchased credits roll over; subscription credits expire at period close; local jobs never debit; quote caps are enforced; settlement/release/refund are idempotent; webhook replay is safe; team authorization is enforced; ledger history is immutable; and balance projections reconcile to ledger entries.
