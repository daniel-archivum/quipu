"""Runs once and exits. A non-zero exit code is how the scheduler learns the run failed."""

import json

from app.job import run

if __name__ == "__main__":
    print(json.dumps(run()), flush=True)
