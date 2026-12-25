import { z } from 'zod';

import { todayISO } from '@/domain/library';

export const emailSchema = z.string().trim().toLowerCase().pipe(z.email('Enter a valid email address.'));

export const signInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Enter your password.'),
});
export type SignInInput = z.infer<typeof signInSchema>;

/** Length in bytes as the server counts it: Armenian and Cyrillic letters are two, emoji four. */
const utf8Length = (v: string) => {
  let n = 0;
  for (const ch of v) {
    const c = ch.codePointAt(0) ?? 0;
    n += c < 0x80 ? 1 : c < 0x800 ? 2 : c < 0x10000 ? 3 : 4;
  }
  return n;
};

export const signUpSchema = z.object({
  /** Your name: optional, shown on Profile and with reviews you write. */
  name: z.string().trim().max(60, 'Keep it under 60 characters.'),
  email: emailSchema,
  password: z
    .string()
    .min(8, 'Use at least 8 characters.')
    // The server takes at most 72 bytes.
    .refine((v) => utf8Length(v) <= 72, 'That’s too long. Use a shorter password.'),
});
export type SignUpInput = z.infer<typeof signUpSchema>;

export const newPasswordSchema = signUpSchema.pick({ password: true });
export type NewPasswordInput = z.infer<typeof newPasswordSchema>;

export const displayNameSchema = z
  .string()
  .trim()
  .max(60, 'Keep it under 60 characters.')
  .transform((v) => (v.length ? v : null));

// ---------------------------------------------------------------------------
// Library (Milestone 2)
// ---------------------------------------------------------------------------
const optionalText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .transform((v) => (v.length ? v : null));

export const noteSchema = optionalText(5000, 'Keep notes under 5,000 characters.');
export const submissionNoteSchema = optionalText(500, 'Keep this under 500 characters.');

// Invisible characters come along with a name copied from a web page; one of only those would be blank.
const oneSpace = (v: string) => v.replace(/[\u200B\u2060\uFEFF\u00AD]/g, '').replace(/\s+/g, ' ');

/** "Add manually": a product that isn't in the catalogue, private to this person. */
export const personalProductSchema = z.object({
  brand: z.string().transform(oneSpace).pipe(z.string().trim().min(1, 'Enter the brand.').max(120, 'Keep the brand under 120 characters.')),
  name: z.string().transform(oneSpace).pipe(z.string().trim().min(1, 'Enter the product name.').max(200, 'Keep the name under 200 characters.')),
  // Shade and size are two fields (D76): "120" and "30 ml".
  shade: optionalText(120, 'Keep the shade under 120 characters.'),
  size: optionalText(60, 'Keep the size under 60 characters.'),
  category: z.enum(['makeup', 'skincare', 'fragrance', 'haircare', 'body', 'tools', 'other'], 'Choose a category.'),
  status: z.enum(['owned', 'wishlist', 'finished']),
  notes: noteSchema,
});
export type PersonalProductForm = z.input<typeof personalProductSchema>;
export type PersonalProductInput = z.output<typeof personalProductSchema>;

const isRealDate = (v: string) => {
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
};

/** Finished date as typed: blank, or a real calendar date written YYYY-MM-DD. */
export const finishedDateSchema = z
  .string()
  .trim()
  .refine((v) => v === '' || (/^\d{4}-\d{2}-\d{2}$/.test(v) && isRealDate(v)), 'Use a date like 2026-10-28.')
  .transform((v) => (v.length ? v : null));

/** Opening date as typed: blank, or a real date written YYYY-MM-DD that isn't in the future. */
export const openedDateSchema = z
  .string()
  .trim()
  .refine((v) => v === '' || (/^\d{4}-\d{2}-\d{2}$/.test(v) && isRealDate(v)), 'Use a date like 2026-10-28.')
  .refine((v) => v === '' || v <= todayISO(), 'That date hasn’t happened yet.')
  .transform((v) => (v.length ? v : null));

/** A public review's text: optional, up to 2,000 characters; blank means none. */
export const reviewBodySchema = z
  .string()
  .trim()
  .max(2000, 'Keep your review under 2,000 characters.')
  .transform((v) => (v.length ? v : null));

export const collectionNameSchema = z
  .string()
  .trim()
  .min(1, 'Give your collection a name.')
  .max(80, 'Keep the name under 80 characters.');
