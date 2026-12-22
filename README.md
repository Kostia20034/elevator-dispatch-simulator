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

Choosing the closest free elevator reduced floors traveled by **6% on Linux and 13% on Windows**. The effect on waiting time depended heavily on the platform.

| Platform | Dispatch rule | Average wait | Floors traveled per run | Trips per second |
| --- | --- | ---: | ---: | ---: |
| Linux | First available | 16.14 ms | 72.33 | 41.56 |
| Linux | Closest available | 15.72 ms | 67.67 | 41.90 |
| Windows | First available | 33.90 ms | 78.83 | 16.12 |
| Windows | Closest available | 24.74 ms | 68.33 | 16.77 |

Average wait fell by 2.6% on Linux and 27% on Windows. Do not read the Windows figure as a general speedup: one of its six scenarios accounts for much of the gap, and simulated moves set to 1.5 ms often took about 15 ms there.

Each benchmark ran six matched scenarios with four elevators, ten floors and 108 trips per rule. Wait runs from request to boarding. The Windows numbers come from the one saved recording in `runs.js`, which the replay uses. The Linux numbers average three benchmarks on Ubuntu under WSL. This is a light workload, and timing varies with thread scheduling.

## Run locally

Use Node.js and GCC with pthreads. Run from the project folder in this order.

```sh
node run.mjs test  # Check C and run 11 correctness tests
node run.mjs solo  # Refresh solo.js for the first two modes
node run.mjs       # Refresh runs.js for Busy building
```

On Ubuntu with GCC 13, the build stops on two unused `write` results in `main.c`. Add `'-Wno-error=unused-result'` after `'-Werror'` in `run.mjs` to build there. The Linux results above used this change.

Refresh the browser after recording. To check the interface, run `node replay.test.cjs` with Playwright and Chrome installed. See [Design decisions](DECISIONS.md) for the synchronization logic.
