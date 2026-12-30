---
type: decision-record
status: accepted
---

# 0001 Mail leaves through the outbox

Every mail leaves through `outbox`. No other module calls the mail provider, because a mail that is handed over directly is lost without a trace when the provider rejects it.
