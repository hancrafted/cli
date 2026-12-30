---
type: decision-record
status: accepted
---

# 0001 Only `bookings` makes a booking

Every booking is made and cancelled by `bookings`. No other module writes one, because two modules that write bookings can give one hour to two members.
