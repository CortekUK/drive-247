// feat-024 · spec 02 · The customer rules, in the one file every app calls.
import { describe, expect, it } from "vitest";
import {
  cleanName,
  sniffFileType,
  validBirthDate,
  validName,
  validPassword,
  validPhone,
  validRejection,
} from "../../../../supabase/functions/_shared/customer-rules";

describe("02 customer details", () => {
  it.each([
    ["", false], ["   ", false], ["12345", false], ["--!!", false],
    ["Ada", true], ["  Ada Whitfield ", true], ["José", true], ["O'Neil-Smith", true],
  ])("02.1 #%# the name %j is valid: %s", (name, expected) => {
    expect(validName(name)).toBe(expected);
  });

  it("02.2 #1 a name is stored trimmed", () => {
    expect(cleanName("  Ada  ")).toBe("Ada");
    expect(cleanName("Ada   Whitfield")).toBe("Ada Whitfield");
  });

  it.each([
    ["12", false], ["+1 (21) 2", false], ["123456", false],
    ["1234567", true], ["+1 (212) 555-0147", true], ["0207 946 0958", true],
  ])("02.3 #%# the phone %j is valid: %s", (phone, expected) => {
    expect(validPhone(phone)).toBe(expected);
  });

  const today = "2026-12-10";
  it.each([
    ["0002-01-01", false], ["1899-12-31", false], ["1900-01-01", true], ["1990-06-15", true],
  ])("02.4 #%# the birth date %s is valid: %s", (date, expected) => {
    expect(validBirthDate(date, today)).toBe(expected);
  });

  it.each([
    ["2026-12-10", true], ["2026-12-11", false], ["2030-01-01", false],
  ])("02.5 #%# the birth date %s (today %s) is valid: %s", (date, expected) => {
    expect(validBirthDate(date, today)).toBe(expected);
  });

  it.each([
    ["Rejected", "", false], ["Rejected", "   ", false], ["Rejected", "No licence held 12 months", true], ["Active", "", true],
  ])("02.6 #%# status %s with reason %j is valid: %s", (status, reason, expected) => {
    expect(validRejection(status, reason)).toBe(expected);
  });

  it.each([
    [[0x25, 0x50, 0x44, 0x46, 0x2d], "pdf"],
    [[0xff, 0xd8, 0xff, 0xe0], "jpg"],
    [[0x89, 0x50, 0x4e, 0x47], "png"],
    [[0x4d, 0x5a, 0x90, 0x00], "exe"],
    [[0x00, 0x01, 0x02, 0x03], "unknown"],
  ])("02.8 #%# the bytes %j are a %s", (bytes, expected) => {
    expect(sniffFileType(new Uint8Array(bytes))).toBe(expected);
  });

  it.each([
    ["Ada", true], ["Ada2", false], ["R2D2 Smith", false],
  ])("02.11 #%# at sign-up the name %j is valid: %s", (name, expected) => {
    expect(validName(name, { signup: true })).toBe(expected);
  });

  it.each([
    ["short1A", false], ["alllowercase12", false], ["NoNumbersHereAtAll", false], ["Twelvechars1A", true],
  ])("02.12 #%# the password %j is valid: %s", (password, expected) => {
    expect(validPassword(password)).toBe(expected);
  });
});
