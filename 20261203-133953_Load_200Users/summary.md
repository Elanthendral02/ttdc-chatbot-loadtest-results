| Scenario | Users | Start | All running after (s) | Successful msg/s at full load | Successful msg/s whole step | Best 10 s msg/s | Failed % | p50 ms at full load | p95 ms at full load | Messages | Rasa containers | Rasa CPU avg (sum) | Rasa CPU peak (sum) | Action CPU peak | MongoDB CPU peak | Load generator CPU peak |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| EnglishButtons | 200 | ramp 45 s (4.4 users/s) | 45.8 | 52.3 | 51.5 | 60.0 | 0.0 | 248 | 896 | 46470 | 10 | 575.2 | 905.1 | 164.6 | 380.1 | 23.1 |
| TamilButtons | 200 | ramp 45 s (4.4 users/s) | 45.5 | 52.1 | 51.4 | 61.6 | 0.0 | 264 | 872 | 46368 | 10 | 596.4 | 920.5 | 158.6 | 430.9 | 23.9 |
