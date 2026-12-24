/*
 * Podatki za demo nacin (mock). To NISO pravi podatki iz CelesTraka ali N2YO: imena in NORAD
 * stevilke znanih satelitov so resnicni, ostale vrednosti pa so priblizne in sluzijo samo
 * temu, da je vmesnik mogoce pokazati brez zagnanih mikrostoritev.
 */
import type { components } from "@/api/generated/satellite";

type SatelliteDetail = components["schemas"]["SatelliteDetail"];

/** Zapis kataloga z dodatnima podatkoma o orbiti, iz katerih mock izracuna pozicije. */
export interface CatalogFixture extends SatelliteDetail {
  /** Naklon orbite v stopinjah; doloca, do katere zemljepisne sirine satelit seze. */
  inclinationDeg: number;
}

function entry(
  noradId: number,
  name: string,
  internationalDesignator: string | null,
  owner: string | null,
  launchDate: string | null,
  orbitalPeriodMinutes: number | null,
  inclinationDeg: number,
): CatalogFixture {
  return { noradId, name, internationalDesignator, owner, launchDate, orbitalPeriodMinutes, inclinationDeg };
}

const WELL_KNOWN: CatalogFixture[] = [
  entry(20580, "HST", "1990-037B", "US", "1990-04-24", 94.4, 28.5),
  entry(24876, "GPS BIIR-2  (PRN 13)", "1997-035A", "US", "1997-07-23", 717.9, 55.6),
  entry(25338, "NOAA 15", "1998-030A", "US", "1998-05-13", 101.0, 98.6),
  entry(25544, "ISS (ZARYA)", "1998-067A", "ISS", "1998-11-20", 92.94, 51.6),
  entry(25994, "TERRA", "1999-068A", "US", "1999-12-18", 98.8, 98.2),
  entry(27424, "AQUA", "2002-022A", "US", "2002-05-04", 98.8, 98.2),
  entry(28654, "NOAA 18", "2005-018A", "US", "2005-05-20", 102.0, 99.0),
  entry(29155, "GOES 13", "2006-018A", "US", "2006-05-24", 1436.1, 0.1),
  entry(33591, "NOAA 19", "2009-005A", "US", "2009-02-06", 102.1, 99.1),
  entry(36585, "GPS BIIF-1  (PRN 25)", "2010-022A", "US", "2010-05-28", 717.9, 55.0),
  entry(37846, "GSAT0101 (GALILEO-PFM)", "2011-060A", "ESA", "2011-10-21", 844.7, 56.0),
  entry(39084, "LANDSAT 8", "2013-008A", "US", "2013-02-11", 98.8, 98.2),
  entry(39216, "ASTRA 2E", "2013-056A", "SES", "2013-09-30", 1436.1, 0.05),
  entry(39634, "SENTINEL-1A", "2014-016A", "ESA", "2014-04-03", 98.7, 98.2),
  entry(40697, "SENTINEL-2A", "2015-028A", "ESA", "2015-06-23", 100.6, 98.6),
  entry(40732, "METEOSAT-11 (MSG-4)", "2015-034A", "EUME", "2015-07-15", 1436.1, 0.5),
  entry(41866, "GOES 16", "2016-071A", "US", "2016-11-19", 1436.1, 0.03),
  entry(41917, "IRIDIUM 106", "2017-003A", "US", "2017-01-14", 100.4, 86.4),
  entry(43013, "NOAA 20 (JPSS-1)", "2017-073A", "US", "2017-11-18", 101.4, 98.7),
  entry(44057, "ONEWEB-0012", "2019-010A", "UK", "2019-02-27", 109.4, 87.9),
  // Slovenska satelita; lastnik "SVN" je tudi primer v pogodbi.
  entry(46277, "NEMO-HD", null, "SVN", "2020-09-03", 95.2, 97.5),
  entry(46280, "TRISAT", null, "SVN", "2020-09-03", 95.1, 97.5),
  entry(48274, "CSS (TIANHE)", "2021-035A", "PRC", "2021-04-29", 91.6, 41.5),
  entry(49260, "LANDSAT 9", "2021-088A", "US", "2021-09-27", 98.8, 98.2),
  // Zapis brez podatkov: pogodba dovoljuje null, vmesnik mora to prikazati kot "Unknown".
  entry(58001, "OBJECT A", null, null, null, null, 97.4),
];

/** Vec zaporednih satelitov iste konstelacije, da ima katalog dovolj zapisov za ostevilcenje strani. */
function constellation(
  prefix: string,
  count: number,
  firstNoradId: number,
  firstNumber: number,
  owner: string,
  period: number,
  inclination: number,
  launchYear: number,
): CatalogFixture[] {
  return Array.from({ length: count }, (_, index) => {
    // Izstrelitve po skupinah: vsakih 20 satelitov nova izstrelitev.
    const batch = Math.floor(index / 20);
    const month = String((batch % 12) + 1).padStart(2, "0");
    const year = launchYear + Math.floor(batch / 12);
    const launchNumber = String(10 + batch).padStart(3, "0");
    const piece = String.fromCharCode(65 + (index % 20));
    return entry(
      firstNoradId + index,
      `${prefix}-${firstNumber + index}`,
      `${year}-${launchNumber}${piece}`,
      owner,
      `${year}-${month}-15`,
      period,
      inclination,
    );
  });
}

/** Celoten demo katalog, urejen po NORAD ID (kot privzeto razvrscanje API-ja). */
export const CATALOG: CatalogFixture[] = [
  ...WELL_KNOWN,
  ...constellation("STARLINK", 180, 44713, 1007, "US", 95.6, 53.0, 2019),
  ...constellation("ONEWEB", 40, 45131, 20, "UK", 109.4, 87.9, 2020),
].sort((a, b) => a.noradId - b.noradId);

export function findInCatalog(noradId: number): CatalogFixture | undefined {
  return CATALOG.find((item) => item.noradId === noradId);
}

/** Cas "zadnjega uvoza kataloga" v demo nacinu: danes ob 03:00 UTC (kot cron v storitvi). */
export function catalogSyncedAt(now: number = Date.now()): string {
  const date = new Date(now);
  date.setUTCHours(3, 0, 0, 0);
  if (date.getTime() > now) {
    date.setUTCDate(date.getUTCDate() - 1);
  }
  return date.toISOString();
}
