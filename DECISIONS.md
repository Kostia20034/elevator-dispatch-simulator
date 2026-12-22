# Design decisions

These are my notes on how [dispatch.c](dispatch.c) works and why I did it this way.

## Two ways to pick an elevator

The first rule takes the first free elevator, checking them in order. The second takes the free elevator closest to the passenger. If two are equally close, the lower ID wins. Each elevator carries one passenger at a time.

**Why:** I wanted to see how much the choice of elevator matters. Everything else works the same under both rules, so the comparison is fair.

## One lock for picking an elevator

A passenger picks an elevator and reserves it while holding the same mutex. I don't hold that lock while an elevator moves, opens its doors or lets someone on or off.

**Why:** Without the lock, two passengers could grab the same elevator. If I held it for the whole trip, the other elevators would be stuck waiting.

## Each elevator has a phase

Every elevator keeps track of where it is in a trip: `IDLE`, `ASSIGNED`, `BOARDING`, `RIDING`, `ARRIVED`, `EMPTY` or `CLOSED`. The passenger and the elevator wait on a condition variable called `changed`, and they check the phase again every time they wake up. Passengers who can't get an elevator wait on a separate one called `available`.

**Why:** A signal only wakes a thread up. It doesn't say what happened, and it's lost if nobody is waiting yet. The phase is saved, so a thread can always check if it's safe to continue.

## An elevator is free only after its doors close

When the passenger gets off, the elevator closes its doors and changes to `CLOSED`. Then the passenger sets it back to `IDLE` and signals `available`.

**Why:** I used to have a completion flag, but it could stay set from the last trip and let a passenger finish too early. Waiting for `CLOSED` fixes that.

## Elevators sleep when there's nothing to do

A free elevator sleeps in `wait_for_request` until someone needs it. At the end, `stop_dispatch` sets `stopped` and wakes all the elevators so they can exit.

**Why:** Checking for work in a loop wastes CPU time. Elevators that are still asleep at the end have to be woken up, or the program would never finish.

## The page has its own tab icon

The browser replay uses `favicon.svg`, a small elevator in the page's colors.

**Why:** The page had no icon of its own, so browsers used the one from the root of kostia20034.github.io. That belongs to CS Basher, a different project.
