// Long jobs the page can ask for, run in a worker of their own: the
// Validation checks.

import { runValidation } from './validation.js';

export async function runTask(job, onProgress, cancelled) {
  if (job.name === 'validate') return runValidation(onProgress, job.only ?? null, cancelled);
  throw new Error(`Unknown job: ${job.name}`);
}
