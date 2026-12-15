# Preliminary `actions` API contract

Audit date: 2026-12-15  
Ref: `refactor/afrodar-app-structure`  
Source: `index.html` (unchanged; SHA `e5f9dc79ec4ac293ebd135ea516f9e6a5797c16c`)

## Request envelope observed

The client helper sends a JSON `POST` request to the relative path `actions`:

```json
{
  "action": "records.list",
  "args": {
    "collection": "merchant_products"
  }
}
```

The helper expects a JSON response. It treats a non-success HTTP response or a response containing `error` as failure, and otherwise returns `data`.

The observed action names are:

- `records.list`
- `records.create`
- `records.replace`
- `records.delete`

This is the client-side contract only. The actual server implementation, authentication, authorization, validation, persistence guarantees, pagination, and error schema have not been inspected.

## Observed collection operations

| Collection | Operations found | Client-side fields observed |
| --- | --- | --- |
| `registration_profile` | list, create, replace | `name`, `phone`, `country`, `merchant`, `plan`, `idVerified`, `selfieVerified` |
| `merchant_disputes` | list, create | `orderNumber`, `type`, `description`, `status`; optional `delayDays` or `damageStatus` |
| `blocked_contacts` | list, create, delete | `name`; delete uses record `id` |
| `merchant_settings` | list, create, replace | `name`, `country`, `city`, `language`, notification flags, privacy fields, `paymentMethod`, `darkMode`, `fontSize` |
| `personal_account` | list, create, replace | `name`, `phone`, `email`, `birthdate`, `country` |
| `business_account` | list, create, replace | `name`, `phone`, `email`, `country`, `description`, `hidePhone`, `whoSees`, `hideLastSeen`, `whoCanMessage`, `whoCanSeeProducts` |
| `merchant_type` | list, create, replace | `merchant` |
| `merchant_products` | list, create, replace | `merchant`, `merchantName`, `name`, `price`, `description`, `quantity`, `condition`, `country`, `city`, `minOrder`, `category`, `wholesale`, `retail`, `imageCount`, `hasVideo` |
| `subscription_requests` | create | `merchant`, `plan`, `name`, `phone`, `country` |
| `support_requests` | create | `name`, `message` |

The field lists above are observations from client call sites, not approved database schemas. Optionality, types, maximum lengths, constraints, indexes, and relationships must be confirmed before implementing the server.

## Idempotency keys observed

The client supplies idempotency keys for create operations in several collections, including fixed keys for profile/settings/account records and generated keys for disputes, blocks, support requests, products, merchant type, and subscriptions. The server must define and test how these keys are scoped, retained, and handled on retries. The client currently truncates some generated keys to 120 characters.

## Important implementation implications

1. The `actions` path is relative. A standalone deployment needs an explicitly configured API base URL or a same-origin backend route.
2. The current client assumes `records.list` returns an object with a `records` array and that create may return a record `id`.
3. The client sends record `value` objects directly. A production API must validate and normalize every field on the server.
4. The client uses `records.replace` with a record ID and a full `value`; replacement-versus-partial-update semantics must be defined.
5. The current source does not establish user ownership or role checks. Never rely on client-side account state to authorize access.
6. No message/chat, invoice, or order collection operation was found in this client.

## Required backend questions before implementation

- What service currently serves `actions`, and can its implementation/schema be exported?
- How are users authenticated, and how is the current user identity attached to each request?
- Are records scoped by user, merchant, or tenant?
- What are the exact response shapes and error codes for each action?
- Does `records.list` support filters, ordering, pagination, and ownership constraints?
- Are idempotency keys enforced server-side?
- How are product media, identity documents, and selfies uploaded and stored?
- What are the authoritative order and invoice data models?

## Safety rule for migration

Do not invent a replacement backend schema from the UI alone. First recover the current service contract or obtain an explicit product decision for a new backend. Keep the original HTML untouched while the replacement is built and tested separately.
