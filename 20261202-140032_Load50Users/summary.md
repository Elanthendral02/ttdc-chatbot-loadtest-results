| Scenario | Users | Start | All running after (s) | Successful msg/s at full load | Successful msg/s whole step | Best 10 s msg/s | Failed % | p50 ms at full load | p95 ms at full load | Messages | Rasa containers | Rasa CPU avg (sum) | Rasa CPU peak (sum) | Action CPU peak | MongoDB CPU peak | Load generator CPU peak |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| EnglishButtons | 50 | ramp 20 s (2.5 users/s) | 20.8 | 12.7 | 12.7 | 15.8 | 0.0 | 368 | 1,052 | 7607 | 10 | 323.2 | 679.3 | 88.9 | 59.7 | 6.8 |
| TamilButtons | 50 | ramp 20 s (2.5 users/s) | 19.9 | 12.7 | 12.7 | 16.6 | 0.0 | 382 | 1,006 | 7615 | 10 | 329.3 | 748.3 | 91.2 | 70.1 | 6.6 |
