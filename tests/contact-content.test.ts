/**
 * Contact copy gate.
 *
 * The copy and the error codes are authored in two different files -- strings in
 * content/site.json, codes in src/lib/contact.ts -- and a code with no matching
 * string would render an empty message to the one visitor who hit that failure.
 * These tests keep the two in lockstep.
 */
import { describe, expect, it } from 'vitest';
import { SiteSchema, site } from '../src/lib/site.ts';
import siteData from '../content/site.json';
import { ERROR_CODES } from '../src/lib/contact.ts';

describe('contact copy', () => {
  it('parses under the site schema', () => {
    expect(SiteSchema.safeParse(siteData).success).toBe(true);
  });

  it('has a string for every error code the endpoint can return', () => {
    const authored = Object.keys(site.contact.errors).sort();
    expect(authored).toEqual([...ERROR_CODES].sort());
  });

  it('has no code without copy and no copy without a code', () => {
    for (const code of ERROR_CODES) {
      const text = site.contact.errors[code];
      expect(text, `contact.errors.${code} is missing`).toBeTruthy();
      expect(text.trim().length, `contact.errors.${code} is empty`).toBeGreaterThan(0);
    }
  });

  it('rejects an unknown contact copy key', () => {
    const broken = {
      ...siteData,
      contact: { ...siteData.contact, unexpected: 'Not a real field' },
    };
    expect(SiteSchema.safeParse(broken).success).toBe(false);
  });

  it('rejects an unknown error key', () => {
    const broken = {
      ...siteData,
      contact: {
        ...siteData.contact,
        errors: { ...siteData.contact.errors, invented_code: 'Nope.' },
      },
    };
    expect(SiteSchema.safeParse(broken).success).toBe(false);
  });

  /*
   * The digit rule is the reason every error string says "longer than the form
   * accepts" rather than naming a count. If this ever stops failing, someone has
   * loosened prose() and the copy gate has quietly stopped meaning anything.
   */
  it('rejects error copy that names a limit as a number', () => {
    const broken = {
      ...siteData,
      contact: {
        ...siteData.contact,
        errors: {
          ...siteData.contact.errors,
          message_long: 'That message is over 4000 characters. Shorten it and send again.',
        },
      },
    };
    expect(SiteSchema.safeParse(broken).success).toBe(false);
  });

  it('contains no em dash in any contact string', () => {
    const strings = [
      ...Object.values(site.contact).filter((value): value is string => typeof value === 'string'),
      ...Object.values(site.contact.errors),
    ];
    for (const value of strings) {
      expect(value.includes('—'), `em dash in: ${value}`).toBe(false);
    }
  });

  /*
   * Errors have to say what to do next. A message that only names the problem
   * leaves the visitor stuck on a form that will not send.
   */
  it('gives every error an actionable second half', () => {
    for (const code of ERROR_CODES) {
      const text = site.contact.errors[code];
      const sentences = text.split(/(?<=\.)\s+/).filter((part) => part.trim() !== '');
      expect(
        sentences.length >= 2 || /^(enter|add|check|shorten|wait|reload|take)/i.test(text),
        `contact.errors.${code} does not tell the visitor what to do: "${text}"`,
      ).toBe(true);
    }
  });

  it('does not thank the visitor in the success state', () => {
    expect(/thank|patience|appreciate/i.test(site.contact.success_body)).toBe(false);
    expect(site.contact.success_title.trim().length).toBeGreaterThan(0);
  });
});
