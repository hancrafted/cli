export interface Step {
  name?: string;
  uses?: string;
  run?: string;
  shell?: string;
  env?: Record<string, string>;
  with?: Record<string, string>;
}

export interface Job {
  needs?: string | string[];
  steps: Step[];
}

export interface Workflow {
  jobs: Record<string, Job>;
}
