# Runtime mapping gates — Issue #227

PR #246 is a review ledger, not an import. Existing matcher and requirements tables are reused. Current `equipmentCharacteristicMatches` supports weight_kg, handle_type, bar_shape, has_safety_stops, has_back_support, has_forearm_support; allocator supports equal_weight. Unknown keys fail closed.

| Rows | Gate |
|---|---|
| 19,20,21,23,24 | Two distinct dumbbells, equal known weight; verified bench configuration. |
| 20,24,29,31 | Required bench angle/configuration is not currently expressible by typed matcher; do not omit it. |
| 53,54 | Two simultaneous suitable outlets on one crossover must be verified; do not count one machine twice as two physical instances. Two separate handles required. |
| 39,42 | Forearm and back support checks; verify straight-leg clearance for 42. |
| 7,26,40,41,43 | Excluded from runtime approval. |

All other source checks remain mandatory. No schema expansion proposed. Typed characteristic extensions and canonical profile/class mapping require review before executable rules are produced. No production data changes or Apply.
