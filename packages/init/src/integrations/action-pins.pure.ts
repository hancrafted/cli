export const ACTION_PINS = {
  checkout: { repository: 'actions/checkout', commit: '3d3c42e5aac5ba805825da76410c181273ba90b1', version: 'v7.0.1' },
  setupNode: {
    repository: 'actions/setup-node',
    commit: '8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce',
    version: 'v7.2.0',
  },
  cache: { repository: 'actions/cache', commit: '55cc8345863c7cc4c66a329aec7e433d2d1c52a9', version: 'v6.1.0' },
  uploadArtifact: {
    repository: 'actions/upload-artifact',
    commit: 'cf430e030ddbb5b0abf93d22962f4752f3646cd9',
    version: 'v7.0.2',
  },
  downloadArtifact: {
    repository: 'actions/download-artifact',
    commit: '9000827ccba6bdab643e8b6fd33ac0654aef8333',
    version: 'v8.0.2',
  },
  githubScript: {
    repository: 'actions/github-script',
    commit: 'ed597411d8f924073f98dfc5c65a23a2325f34cd',
    version: 'v8.0.0',
  },
  setupBun: { repository: 'oven-sh/setup-bun', commit: '0c5077e51419868618aeaa5fe8019c62421857d6', version: 'v2.2.0' },
  attestBuildProvenance: {
    repository: 'actions/attest-build-provenance',
    commit: '4d101475d8b20a2381f78447822ac1eab6504dd8',
    version: 'v4.2.2',
  },
  trivy: {
    repository: 'aquasecurity/trivy-action',
    commit: 'ed142fd0673e97e23eac54620cfb913e5ce36c25',
    version: 'v0.36.0',
  },
} as const;

export const actionUses = (action: keyof typeof ACTION_PINS): string => {
  const { repository, commit, version } = ACTION_PINS[action];
  return `${repository}@${commit} # ${version}`;
};
