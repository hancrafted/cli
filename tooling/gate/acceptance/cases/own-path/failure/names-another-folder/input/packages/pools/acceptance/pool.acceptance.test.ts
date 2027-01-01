const CASES = 'packages/queue/acceptance/cases';
it('leases', () => {
  expect(leasesIn(CASES)).toBe(1);
});
