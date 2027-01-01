const CASES = 'packages/pools/acceptance/cases';
it('leases', () => {
  expect(leasesIn(CASES)).toBe(1);
});
