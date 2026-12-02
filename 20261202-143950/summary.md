| Scenario | Users | Start | All running after (s) | Successful msg/s at full load | Successful msg/s whole step | Best 10 s msg/s | Failed % | p50 ms at full load | p95 ms at full load | Messages | Rasa containers | Rasa CPU avg (sum) | Rasa CPU peak (sum) | Action CPU peak | MongoDB CPU peak | Load generator CPU peak |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| EnglishButtons | 100 | ramp 30 s (3.3 users/s) | 31.0 | 22.6 | 22.6 | 30.5 | 0.0 | 709 | 2,381 | 20353 | 10 | 688.1 | 1,014.2 | 168.6 | 111.8 | 577.8 |
| TamilButtons | 100 | ramp 30 s (3.3 users/s) | 31.0 | 22.4 | 22.4 | 30.1 | 0.0 | 755 | 2,428 | 20189 | 10 | 699.4 | 1,012.6 | 185.6 | 112.2 | 11.8 |
