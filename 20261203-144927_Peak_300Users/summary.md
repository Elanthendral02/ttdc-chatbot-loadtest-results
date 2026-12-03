| Scenario | Users | Start | All running after (s) | Successful msg/s at full load | Successful msg/s whole step | Best 10 s msg/s | Failed % | p50 ms at full load | p95 ms at full load | Messages | Rasa containers | Rasa CPU avg (sum) | Rasa CPU peak (sum) | Action CPU peak | MongoDB CPU peak | Load generator CPU peak |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| EnglishButtons | 300 | ramp 60 s (5.0 users/s) | 60.1 | 72.4 | 71.4 | 86.9 | 0.0 | 493 | 1,633 | 85741 | 10 | 852.6 | 1,038.5 | 224.3 | 608.1 | 32.2 |
| TamilButtons | 300 | ramp 60 s (5.0 users/s) | 60.3 | 71.0 | 70.1 | 86.0 | 0.0 | 556 | 1,793 | 84273 | 10 | 864.9 | 1,041.7 | 215.3 | 717.5 | 34.1 |
