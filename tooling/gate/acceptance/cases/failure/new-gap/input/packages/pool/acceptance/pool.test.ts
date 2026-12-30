it.fails('leases', () => {
  expect(lease()).toBe(1);
});
it.fails('waits', () => {
  expect(wait()).toBe(3);
});
