import { snippetFitScale } from '../helpers/snippetFit';

describe('snippet fit scale', () => {
  test('grows a short paste to 75% of the previous fill scale', () => {
    expect(snippetFitScale(233, 110, 105, 24)).toBeCloseTo(1.664);
  });

  test('keeps a paste that already fills the column at its natural size', () => {
    expect(snippetFitScale(233, 120, 102, 120)).toBe(1);
  });

  test('does not shrink a paste that is already larger than the column', () => {
    expect(snippetFitScale(200, 80, 233, 96)).toBe(1);
  });

  test('caps how far a short paste can grow', () => {
    expect(snippetFitScale(455, 110, 105, 24)).toBe(2.25);
  });

  test('stays at natural size when a measurement is missing', () => {
    expect(snippetFitScale(0, 110, 105, 24)).toBe(1);
    expect(snippetFitScale(233, 110, 0, 24)).toBe(1);
    expect(snippetFitScale(233, 110, 105, Number.NaN)).toBe(1);
  });
});
