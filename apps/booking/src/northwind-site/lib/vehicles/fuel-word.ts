/**
 * The fuel as a customer reads it. Cars are saved with "Petrol" whatever the
 * country; a company charging in US dollars has customers who say "Gas".
 */
export function fuelWord(fuel: string | null | undefined, currencyCode: string | null | undefined): string | null {
  const word = fuel?.trim() ?? "";
  if (word === "") return null;
  return /^petrol$/i.test(word) && (currencyCode ?? "USD").toUpperCase() === "USD" ? "Gas" : word;
}
