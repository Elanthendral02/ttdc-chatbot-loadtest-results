| Scenario | Users | Start | All running after (s) | Successful msg/s at full load | Successful msg/s whole step | Best 10 s msg/s | Failed % | p50 ms at full load | p95 ms at full load | Messages | Rasa containers | Rasa CPU avg (sum) | Rasa CPU peak (sum) | Action CPU peak | MongoDB CPU peak | Load generator CPU peak |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| EnglishButtons | 100 | ramp 30 s (3.3 users/s) | 31.3 | 22.6 | 22.6 | 30.1 | 0.0 | 721 | 2,368 | 20372 | 10 | 700.7 | 1,014.8 | 181.0 | 106.9 | 11.6 |
| TamilButtons | 100 | ramp 30 s (3.3 users/s) | 31.3 | 22.4 | 22.4 | 30.6 | 0.0 | 747 | 2,467 | 20217 | 10 | 693.6 | 1,015.0 | 168.8 | 116.6 | 11.8 |
