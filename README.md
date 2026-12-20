# Elevator Dispatch Simulator

A C simulator that uses POSIX threads to coordinate passengers and elevators.
It compares two dispatch rules with matched benchmarks and a browser replay.

[![Two buildings side by side. Closest available has already picked up the passenger while first available is still on its way.](docs/compare-rules.png)](https://kostia20034.github.io/elevator-dispatch-simulator/)

**[Try the live demo](https://kostia20034.github.io/elevator-dispatch-simulator/)** in your browser. Nothing to install. You can also download the project and open `index.html`.

- **One ride** follows one passenger from thread creation to the final door close. Switch between plain English and C.
- **Compare rules** shows how long the same passenger waits under each rule.
- **Busy building** follows three passengers taking six trips each.

The replay uses recorded C events. The walkthrough explains thread creation and signals from source code because the recording has no timestamps for those steps.

## Benchmark results

In the saved Busy building runs, choosing the closest free elevator reduced average wait by **27%**.

| Dispatch rule | Average wait | Floors traveled per run | Trips per second |
| --- | ---: | ---: | ---: |
| First available | 33.90 ms | 78.83 | 16.12 |
| Closest available | 24.74 ms | 68.33 | 16.77 |

Each rule ran six matched scenarios on Windows with four elevators, ten floors and 108 trips per rule. Wait runs from request to boarding. These results describe a light workload. Timing varies with thread scheduling and platform.

## Run locally

Use Node.js and GCC with pthreads. Run from the project folder in this order.

```sh
node run.mjs test  # Check C and run 11 correctness tests
node run.mjs solo  # Refresh solo.js for the first two modes
node run.mjs       # Refresh runs.js for Busy building
```

Refresh the browser after recording. To check the interface, run `node replay.test.cjs` with Playwright and Chrome installed. See [Design decisions](DECISIONS.md) for the synchronization logic.
