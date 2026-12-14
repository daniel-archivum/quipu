import { run } from './job.mjs';

// Runs once and exits. A non-zero exit code is how the scheduler learns the run failed.
run()
  .then((result) => console.log(JSON.stringify(result)))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
