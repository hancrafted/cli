import { exchange } from './exchange.mjs';

export default class JudgeProvider {
  constructor(options = {}) {
    this.options = options;
  }

  id() {
    return `agent:${this.options.config?.agent ?? 'claude'}-judge`;
  }

  callApi(prompt) {
    return exchange('judge', { options: { config: this.options.config }, prompt });
  }
}
