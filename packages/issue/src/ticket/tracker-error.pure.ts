export class PullRequestError extends Error {
  constructor(id: string) {
    super(`ticket ${id} is a pull request`);
  }
}

export class RefusedByTrackerError extends Error {}
