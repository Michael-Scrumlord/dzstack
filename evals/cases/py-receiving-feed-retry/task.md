We got a duplicate receipt in the receiving CSV after retrying an export. The CSV and checkpoint already covered R1. The journal had one entry each for R1 through R7, in that order. We ran the export with `--page-size 2`, and it stopped because R5 used a dock code missing from the dock names file. We added the name and reran the same command with the same CSV and checkpoint paths. Nobody changed the journal between runs.

Someone suspects the importer recorded a receipt twice. Can you trace what the exporter actually does, tell me which receipt IDs would be in the CSV after each run and where the checkpoint would be, and explain whether using `--page-size 3` on both runs would change the result? For that comparison, start from the same files as before the first run and add the dock name between runs again.

Please write the explanation in `ANSWER.md` at the repo root and leave the Python source and tests untouched. The README has the commands if you want to run anything.
