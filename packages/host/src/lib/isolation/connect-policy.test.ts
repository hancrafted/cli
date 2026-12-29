import { describe, expect, it } from 'vitest';
import { connectionVerdict } from './connect-policy.pure.ts';

const access = { hosts: ['api.model.invalid', '*.plans.invalid'], signInHosts: ['signin.invalid'] };

const kindsOf = (authorities: readonly string[], modelReached = false) =>
  authorities.map((authority) => connectionVerdict(access, modelReached, authority).kind);

describe('success cases', () => {
  it('lets a model host through, by its name and by a wildcard', () => {
    // ARRANGE
    const authorities = ['api.model.invalid:443', 'team.plans.invalid:443'];
    // ACT
    const actual = kindsOf(authorities);
    // ASSERT
    expect(actual).toEqual(['model', 'model']);
  });

  it('lets a sign-in host through until a model host was reached', () => {
    // ARRANGE
    const authority = 'signin.invalid:443';
    // ACT
    const actual = [...kindsOf([authority]), ...kindsOf([authority], true)];
    // ASSERT
    expect(actual).toEqual(['sign-in', 'refused']);
  });
});

describe('failure cases', () => {
  it('refuses a host that the description does not name', () => {
    // ARRANGE
    const authorities = ['api.github.com:443', 'github.com:443', 'evil.api.model.invalid:443'];
    // ACT
    const actual = kindsOf(authorities);
    // ASSERT
    expect(actual).toEqual(['refused', 'refused', 'refused']);
  });

  it('refuses an allowed name with another port, another case or a trailing dot', () => {
    // ARRANGE
    const authorities = [
      'api.model.invalid:80',
      'API.MODEL.INVALID:443',
      'api.model.invalid.:443',
      'api.model.invalid',
    ];
    // ACT
    const actual = kindsOf(authorities);
    // ASSERT
    expect(actual).toEqual(['refused', 'refused', 'refused', 'refused']);
  });
});

describe('edge cases', () => {
  it('lets no wildcard match its bare domain or a look-alike', () => {
    // ARRANGE
    const authorities = ['plans.invalid:443', 'evilplans.invalid:443', '.plans.invalid:443'];
    // ACT
    const actual = kindsOf(authorities);
    // ASSERT
    expect(actual).toEqual(['refused', 'refused', 'refused']);
  });

  it('refuses an authority that hides another host behind an allowed suffix', () => {
    // ARRANGE
    const authorities = ['evil.invalid:80/x.plans.invalid:443', 'user@evil.plans.invalid:443', 'a b.plans.invalid:443'];
    // ACT
    const actual = kindsOf(authorities);
    // ASSERT
    expect(actual).toEqual(['refused', 'refused', 'refused']);
  });
});
