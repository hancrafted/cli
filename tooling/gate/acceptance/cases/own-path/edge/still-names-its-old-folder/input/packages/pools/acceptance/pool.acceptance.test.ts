const CASES = 'packages/pool/acceptance/cases';
it('leases', () => {
  expect(leasesIn(CASES)).toBe(1);
});
