| Scenario | Users | Start | All running after (s) | Successful msg/s at full load | Successful msg/s whole step | Best 10 s msg/s | Failed % | p50 ms at full load | p95 ms at full load | Messages | Rasa containers | Rasa CPU avg (sum) | Rasa CPU peak (sum) | Action CPU peak | MongoDB CPU peak | Load generator CPU peak |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| EnglishButtons | 1 | ramp 5 s (0.2 users/s) | 1.4 | 0.3 | 0.3 | 0.4 | 0.0 | 262 | 1,042 | 35 | 5 | 6.3 | 59.9 | 5.9 | 4.8 | 0.6 |
| TamilButtons | 1 | ramp 5 s (0.2 users/s) | 0.8 | 0.3 | 0.3 | 0.5 | 0.0 | 138 | 212 | 35 | 5 | 1.5 | 15.0 | 6.5 | 8.6 | 0.4 |
