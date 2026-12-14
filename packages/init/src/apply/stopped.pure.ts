export class Stopped extends Error {
  constructor() {
    super('interrupted');
    this.name = 'Stopped';
  }
}
