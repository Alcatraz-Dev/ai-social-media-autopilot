import "server-only";

/**
 * Export jobs live in process memory. Progress is the real FFmpeg percentage,
 * never a timer. Because of that, a job only survives as long as the Node
 * process: for durable production renders the same function should be wrapped
 * in the existing Inngest runner. The UI states this instead of pretending the
 * job is durable.
 */

export type StudioJobStatus = "queued" | "running" | "done" | "error";

export interface StudioJob {
  id: string;
  workspaceId: string;
  status: StudioJobStatus;
  progress: number;
  mediaId?: string;
  url?: string;
  error?: string;
  width?: number;
  height?: number;
  createdAt: number;
}

const globalForJobs = globalThis as unknown as {
  __socialiqStudioJobs?: Map<string, StudioJob>;
};

function registry(): Map<string, StudioJob> {
  if (!globalForJobs.__socialiqStudioJobs) {
    globalForJobs.__socialiqStudioJobs = new Map();
  }
  return globalForJobs.__socialiqStudioJobs;
}

export function createJob(workspaceId: string): StudioJob {
  const job: StudioJob = {
    id: `job_${Math.random().toString(36).slice(2, 12)}`,
    workspaceId,
    status: "queued",
    progress: 0,
    createdAt: Date.now(),
  };
  const map = registry();
  for (const [key, value] of map) {
    if (Date.now() - value.createdAt > 30 * 60 * 1000) map.delete(key);
  }
  map.set(job.id, job);
  return job;
}

export function getJob(id: string, workspaceId: string): StudioJob | null {
  const job = registry().get(id);
  if (!job || job.workspaceId !== workspaceId) return null;
  return job;
}

export function updateJob(id: string, patch: Partial<StudioJob>) {
  const job = registry().get(id);
  if (job) registry().set(id, { ...job, ...patch });
}
