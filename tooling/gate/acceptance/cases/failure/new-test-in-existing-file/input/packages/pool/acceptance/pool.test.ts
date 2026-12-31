it('leases', () => {
  expect(lease()).toBe(1);
});
it.fails('waits', () => {
  expect(wait()).toBe(3);
});
it('is new', () => {});
