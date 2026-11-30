import { isSize, splitVariant, variantText } from '../variant';

describe('shade and size (D76)', () => {
  test('a size on its own', () => {
    expect(isSize('50 ml')).toBe(true);
    expect(isSize('1.7 fl oz')).toBe(true);
    expect(isSize('30g')).toBe(true);
    expect(isSize('Ruby Woo')).toBe(false);
    expect(isSize('120')).toBe(false);
  });
  test('splits mixed text', () => {
    expect(splitVariant('50 ml')).toEqual({ shade: null, size: '50 ml' });
    expect(splitVariant('Ruby Woo 3 g')).toEqual({ shade: 'Ruby Woo', size: '3 g' });
    expect(splitVariant('120 · 30 ml')).toEqual({ shade: '120', size: '30 ml' });
    expect(splitVariant('Light (30ml)')).toEqual({ shade: 'Light', size: '30ml' });
    expect(splitVariant('Ruby Woo')).toEqual({ shade: 'Ruby Woo', size: null });
    expect(splitVariant('  ')).toEqual({ shade: null, size: null });
    expect(splitVariant(null)).toEqual({ shade: null, size: null });
  });
  test('reads them together', () => {
    expect(variantText('120', '30 ml')).toBe('120 · 30 ml');
    expect(variantText(null, '50 ml')).toBe('50 ml');
    expect(variantText(' ', null)).toBeNull();
  });
});
