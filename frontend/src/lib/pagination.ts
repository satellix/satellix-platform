/*
 * Racunanje ostevilcenja strani. API uporablja offset in limit (ne stevilke strani),
 * zato tukaj pretvarjamo med obema pogledoma.
 */

export interface PageInfo {
  /** Trenutna stran, steto od 1. */
  currentPage: number;
  /** Stevilo vseh strani; najmanj 1, da je prikaz smiseln tudi pri praznem rezultatu. */
  totalPages: number;
  /** Zaporedna stevilka prvega in zadnjega prikazanega zapisa (od 1); 0, ce zapisov ni. */
  from: number;
  to: number;
}

export function pageInfo(offset: number, limit: number, totalItems: number, itemsOnPage: number): PageInfo {
  const safeLimit = Math.max(1, limit);
  return {
    currentPage: Math.floor(offset / safeLimit) + 1,
    totalPages: Math.max(1, Math.ceil(totalItems / safeLimit)),
    from: itemsOnPage === 0 ? 0 : offset + 1,
    to: offset + itemsOnPage,
  };
}

/** Offset, ki ustreza dani strani (stran 1 -> offset 0). */
export function offsetForPage(page: number, limit: number): number {
  return Math.max(0, (page - 1) * Math.max(1, limit));
}

export type PageSlot = number | "gap";

/**
 * Stevilke strani za prikaz: vedno prva in zadnja, okoli trenutne pa `radius` sosed.
 * Izpuscene dele oznaci "gap" (v vmesniku tri pike). Primer: 1 … 4 5 [6] 7 8 … 20.
 */
export function pageSlots(currentPage: number, totalPages: number, radius = 1): PageSlot[] {
  const pages = new Set<number>([1, totalPages]);
  for (let page = currentPage - radius; page <= currentPage + radius; page++) {
    if (page >= 1 && page <= totalPages) {
      pages.add(page);
    }
  }

  const sorted = [...pages].sort((a, b) => a - b);
  const slots: PageSlot[] = [];
  let previous = 0;
  for (const page of sorted) {
    if (page - previous === 2) {
      // Ce manjka samo ena stran, jo raje izpisemo, kot da narisemo pike.
      slots.push(page - 1);
    } else if (page - previous > 2) {
      slots.push("gap");
    }
    slots.push(page);
    previous = page;
  }
  return slots;
}
