it('leases', () => {
  expect(lease()).toBe(2);
});
it.fails('waits', () => {
  expect(wait()).toBe(3);
});
