| Scenario | Users | Start | All running after (s) | Successful msg/s at full load | Successful msg/s whole step | Best 10 s msg/s | Failed % | p50 ms at full load | p95 ms at full load | Messages | Rasa containers | Rasa CPU avg (sum) | Rasa CPU peak (sum) | Action CPU peak | MongoDB CPU peak | Load generator CPU peak |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| EnglishButtons | 50 | ramp 20 s (2.5 users/s) | 20.1 | 12.4 | 12.4 | 16.2 | 0.0 | 444 | 1,354 | 7460 | 5 | 294.2 | 495.5 | 82.2 | 65.5 | 6.4 |
| TamilButtons | 50 | ramp 20 s (2.5 users/s) | 20.2 | 12.3 | 12.3 | 16.2 | 0.0 | 455 | 1,376 | 7419 | 5 | 290.7 | 501.2 | 103.2 | 64.8 | 7.0 |
