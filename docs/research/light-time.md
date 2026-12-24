# How long the light takes to calculate

Measured on 24 December 2026 on the Mac mini, for the whole apartment with its furniture, at 1024 rays for each point.

| What | Result |
|---|---|
| One layer of daylight and three of lamps, together | 10 minutes 33 seconds |
| Daylight file | 2.4 MB |
| Lamp file, three switches | 7.1 MB |

- `enfilade bake` only calculates the files that are out of date. Changing a lamp's strength or colour needs no new calculation.
- `--rays 256` gives a rough version for trying things out. The three lamp layers alone then take about 3 minutes, with visible grain on walls that only get soft light.
