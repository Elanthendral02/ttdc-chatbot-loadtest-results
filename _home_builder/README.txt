TTDC chatbot load tests - results home page
===========================================

After you paste a new run folder into the results folder, open a terminal in the
results folder and run:

    node _home_builder\build_home.js

It rebuilds index.html (the page that lists every run, grouped by date).

Publishing to GitHub Pages (org-only site)
------------------------------------------
After the build, in the same terminal:

    git add .
    git commit -m "Add run <folder name>"
    git push

The site updates about a minute later at the same link. .gitignore keeps the large
*_messages.csv and *_conversations.csv files out of GitHub (the conversation pages
still show every message).

What it changes
  - Writes index.html in the results folder.
  - Adds a dark "<- All test runs" bar at the top of each run's report pages.
    Running it again does not add a second bar.

Folder naming
  Download each run folder from the server straight into the results folder.
  A plain server name like 20261202-115304 is named from its own settings
  ("Smoke 1 User"). If you add a suffix, that is used instead. The run folder must
  sit directly in results and needs summary.csv.

Needs Node.js. No packages to install.
