it('leases', () => {
  expect(lease()).toBe(1);
});
it('waits', () => {
  expect(wait()).toBe(3);
});
