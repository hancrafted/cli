import { exchange, run } from './exchange.mjs';

export default class JudgeProvider {
  constructor(options = {}) {
    this.options = options;
  }

  id() {
    return `agent:${this.options.config?.agent ?? run.judgeAgent ?? 'claude'}-judge`;
  }

  callApi(prompt) {
    return exchange('judge', { options: { config: this.options.config }, prompt });
  }
}
