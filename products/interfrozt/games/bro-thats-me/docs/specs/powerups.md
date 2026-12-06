# Compulsory random personal power engine

Revision 0.2 · 2026-12-05. User-selected direction is recorded in [design decisions](../DESIGN-BASELINE.md); numerical defaults and unconfirmed details are prototype hypotheses, not verified behavior.

## Distribution and slot contract
Server samples without replacement from eligible, tested catalog for all living connected/retained players at a shared distribution tick. Distinct IDs within a batch; avoid immediate per-player repeat when feasible. Ghosts receive separate ghost action, not living powers. Filter mode, valid targets, map tags and active effects; require enough safe fallback powers for four players; if fewer than N eligible, defer entire batch and surface neutral notice rather than break uniqueness. IDs and seed remain server-side; send own slot only by authenticated targeted message/snapshot, never in shared state, telemetry to opponents or client-computed RNG. Effects become visible at activation, not assignment. Voice disclosure is player choice.

Slot: EMPTY/PUNCH → ASSIGNED(powerId, issuedTick, expiresTick, nonce) → RESOLVING → CONSUMED/PUNCH. Candidate Normal cycle 20s, expiry 14s after issue, 6s default Punch window; manual success restores Punch immediately. New batch cannot silently overwrite unresolved power: resolve due old slots first, then assign. No hoarding, skip, inventory, reroll, power stacking or cross-match carryover. Timed effects have bounded lifetimes, normally end before next batch; cancel personal effects on elimination/terminal/reset. Temporary world effects follow their own bounded expiry. User receives name/icon and one-line action plus auto-use countdown; other players only see shared next distribution timer. Forced warning final 3s. New power never requires a new button.

## Manual / automatic activation
USE edge while assigned requests current nonce. Server validates phase, alive, ownership, cooldown/action lock and eligible target. Manual activation under friendly attacker USE lock rejected, slot retained; auto-use at expiry bypasses energy and locks so stun cannot dodge the consequence. Prototype assumption: powers free, only Punch costs energy. On expiry execute once even if exhausted, stunned or disconnected-but-alive; deterministic fallback. Manual at expiry tick has precedence if accepted; dedupe nonce. Invalid manual targeted action retains slot with concise cue, never consumes without defined effect. Death cancels slot; ghosts cannot auto-fire it. On reconnect restore own current slot privately; never replay use.

## Wasting policy
- FREE: can aim facing direction into empty area, still spends power; no refund.
- TARGET: requires eligible target; manual failure retains power; forced use chooses deterministic eligible fallback (nearest/seeded random as defined). If none exist, use a bounded self/world fallback with an observable consequence, never hang. Do not select impossible revive powers initially.
- SELF: unavoidable movement/transformation; player controls position/facing/timing.
- GLOBAL: distance cannot bypass effect; server selects safe bounded target set. No arbitrary code or unbounded recursion.

## BTM-024 local tick order

The local loop resolves movement, normal punches and fatal contacts before evaluating compulsory activations. A fatal contact on the expiry tick cancels that owner's slot. Valid manual USE wins on the expiry tick for a still-living owner. Existing slots resolve before the next eligible batch, and terminal defeat clears slots, peels and slip timers. World peels from eliminated owners can persist to their own bounded expiry while play continues.

Manual powers are free and require positive energy, an expired exhaustion lock, and an available USE action. A movement stun alone does not lock USE. Forced expiry bypasses all three gates. A stale nonce never falls through to Punch. See the [implemented catalog](power-catalog.md#btm-024-implemented-catalog).

## Initial catalog (eight for prototype, plus revival extension)
| ID | Power | Policy | Effect and smart play | Fallback / guard |
|---|---|---|---|---|
| P01 | Mega Punch | FREE | One enlarged directional hit; use into empty space or against enemies | capped impulse, friendly double stun |
| P02 | Group Hug | GLOBAL | Pull all living friends toward owner; stand somewhere safe first | bounded attraction, no teleport through wall |
| P03 | Rocket Bro | SELF | Launch in facing direction; turn toward safe floor | capped swept motion |
| P04 | Banana Bro | FREE | Toss slippery peel; throw into gap to waste | max lifetime, cap objects |
| P05 | Wrong Place | TARGET | Swap with random eligible living friend/opponent per mode | safe valid placement; if no target, short self hop |
| P06 | Chill Bro | FREE | Brief freeze nearby entities; isolate to waste | capped lock and immunity |
| P07 | Not Today | SELF | Arm one protective/reflective effect for 5s | one use; no recursive reflect; distinguish shield visually |
| P08 | Everybody Jump | GLOBAL | Force all living players to jump if grounded; coordinate first | no synthetic jump credit for manual-only challenge |
| P09 | Bro Wake Up | TARGET | Rare co-op revive eliminated friend | only if ghosts + living; if target gone, short self shield; no post-wipe revival |
| P10 | Big Sneeze | FREE | Area knockback; empty-space discharge possible | cap impulse |
| P11 | Fat Boi | SELF | Temporary enlarged collider | clearance check; bounded cosmetic fallback |
| P12 | Bro GPS | TARGET | Move to safe location near random eligible friend | safe socket fallback |
| P13 | Self Destruct | SELF | Warning then launch nearby entities | cartoon nonfatal owner effect, chain cap |
| P14 | Bubble Prison | TARGET | Brief floating trap on eligible entity | immunity and safe release |
| P15 | Clone | SELF | Spawn harmless decoy | lifetime/object cap |
| P16 | Life Exchange | TARGET | Trade own life for eligible ghost | later only; atomic exchange, not last survivor unless tested |

P01–P08 prototype, P09 required for revival proof; P10–P16 later candidates. P07 protection is not a second permanent heart. Powers that eliminate directly require explicit telegraph/compatibility and are deferred.

## Catalog contract and scaling
Versioned definition: id, semanticKey, displayName, shortDescription, effectPrimitive, activationPolicy, targeting, eligibility tags, durationTicks, maxTargets, caps, fallback, visual/audio cue, conflicts, test IDs, contentVersion. Primitive library (impulse, zone, transform, spawn, teleport, freeze, shield, swap, revive, decoy, etc.) with bounded modifiers. No arbitrary player-provided definitions or executable scripts in JSON. Aim for 1,000+ genuinely distinct curated powers; count released semantic IDs, not parameter duplicates. Every addition gets useful/risky/smart-disposal test cases, co-op/versus classification, localization, readability, expiry, concurrency and performance checks. See [catalog workflow](power-catalog.md).

Acceptance: 2–4 distinct private slots, no leak to remote clients, zero-energy forced use, lock bypass only on forced activation, invalid manual target retains slot, expiry fallback resolves, exactly once nonce, death cancels, cycle clears, no permanent stun or effect carryover.

## BTM-009 implementation

P01–P08 run through the existing nonce-gated pipeline. Target selection and reciprocal-placement validation run server-side on the activation tick. An invalid manual swap retains the slot, and expiry retries against the current arena before falling back to the bounded hop. Manual use requires positive energy and an unlocked USE, including the temporary Chill Bro lock. Forced activation ignores those locks. The activation loop processes stable player indices. Normal punch contacts precede simultaneous power resolution. Mega Punch contacts resolve after statuses are applied, and repeated global launches share one launch speed per target. See the [implemented eligibility matrix and tuning](power-catalog.md#btm-009-implemented-expansion).

## BTM-010 enemy eligibility

| Power | Enemy interaction |
|---|---|
| P01 Mega Punch | Eligible enemy hit with two toughness damage and the shared caps on surviving contacts |
| P02 Group Hug | Player teammates only |
| P03 Rocket Bro | Authoritative movement and terrain remain unchanged. Ordinary enemy bodies are soft, and a telegraphed enemy attack can contact the launched player |
| P04 Banana Bro | Player slip only in this slice |
| P05 Wrong Place | Living players only. Enemy occupancy invalidates the proposed destination |
| P06 Chill Bro | Nearby enemies use the existing 112-unit radius, 750 ms duration and 1.5-second post-freeze immunity. An interrupted attack must telegraph again after recovery |
| P07 Not Today | Player Punch and Mega Punch only |
| P08 Everybody Jump! | Grounded living players only. No manual squad-jump credit |

Freeze preserves gravity and external impulses for players and enemies. Enemy attack interruption never grants hazard protection.
