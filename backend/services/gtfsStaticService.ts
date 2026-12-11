import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { Readable } from 'node:stream';
import yauzl from 'yauzl';
import { parseCsvLine, stripBom } from '../utils/csvParser.js';
import {
  formatSecondsToDisplayTime,
  formatSecondsToGtfsTime,
  getWeekdayColumnForIsoDate,
  isoDateToGtfsYmd,
  parseGtfsTimeToSeconds,
} from '../utils/gtfsTime.js';

export interface GtfsAgency {
  agencyId: string;
  agencyName: string;
  agencyUrl: string;
  agencyTimezone: string;
}

export interface GtfsFeedInfo {
  publisherName: string;
  publisherUrl: string;
  lang: string;
  startDate: string;
  endDate: string;
  version: string;
}

export interface GtfsRouteSummary {
  routeId: string;
  routeShortName: string;
  routeLongName: string;
  routeType: number;
  agencyId: string;
  originStopName: string | null;
  destinationStopName: string | null;
  stopCount: number;
  tripCount: number;
  directionsCount: number;
}

export interface GtfsStopSummary {
  stopId: string;
  stopName: string;
  stopLat: number;
  stopLon: number;
  routesCount: number;
}

export interface GtfsRouteStopItem {
  stopId: string;
  stopName: string;
  stopLat: number;
  stopLon: number;
  stopSequence: number;
}

export interface GtfsRouteDirectionDetail {
  directionId: string;
  headsign: string;
  tripCount: number;
  shapeId: string | null;
  shapeSource: 'gtfs_shape' | 'stop_sequence';
  shapePoints: Array<[number, number]>;
  routeDistanceKm: number | null;
  stops: GtfsRouteStopItem[];
  sampleDepartures: Array<{
    tripId: string;
    departureTime: string;
    departureDisplay: string;
    serviceTier: string;
  }>;
}

export interface GtfsRouteDetail extends GtfsRouteSummary {
  directions: GtfsRouteDirectionDetail[];
}

export interface GtfsStopDepartureItem {
  tripId: string;
  routeId: string;
  routeShortName: string;
  routeLongName: string;
  tripHeadsign: string;
  serviceTier: string;
  arrivalTime: string;
  departureTime: string;
  departureDisplay: string;
  departureSeconds: number;
  stopSequence: number;
}

export interface GtfsJourneyResult {
  tripId: string;
  routeId: string;
  routeShortName: string;
  routeLongName: string;
  tripHeadsign: string;
  serviceTier: string;
  boardingStop: {
    stopId: string;
    stopName: string;
    stopLat: number;
    stopLon: number;
    departureTime: string;
    departureDisplay: string;
    stopSequence: number;
  };
  alightingStop: {
    stopId: string;
    stopName: string;
    stopLat: number;
    stopLon: number;
    arrivalTime: string;
    arrivalDisplay: string;
    stopSequence: number;
  };
  durationMinutes: number;
  intermediateStopsCount: number;
  matchType: 'exact_stop_id' | 'same_name_platform';
}

interface CalendarEntry {
  serviceId: string;
  monday: number;
  tuesday: number;
  wednesday: number;
  thursday: number;
  friday: number;
  saturday: number;
  sunday: number;
  startDate: string;
  endDate: string;
}

interface TripRecord {
  tripId: string;
  routeIdx: number;
  serviceId: string;
  directionId: string;
  shapeId: string;
  headsign: string;
  serviceTier: string;
  stopCount: number;
  firstDepSec: number;
}

interface GtfsStore {
  loadedAt: string;
  sourceUrl: string;
  agency: GtfsAgency | null;
  feedInfo: GtfsFeedInfo | null;
  routes: GtfsRouteSummary[];
  routeIdToIdx: Map<string, number>;
  routeShortToIdx: Map<string, number>;
  stops: GtfsStopSummary[];
  stopIdToIdx: Map<string, number>;
  stopsByNormName: Map<string, number[]>;
  trips: TripRecord[];
  calendars: Map<string, CalendarEntry>;
  calendarExceptions: Map<string, Map<string, number>>; // serviceId -> (YYYYMMDD -> exception_type)
  stopRows: number[][]; // stopIdx -> sorted row indices into typed arrays
  stopRoutes: number[][]; // stopIdx -> array of routeIdx
  routeDirections: Map<number, GtfsRouteDirectionDetail[]>;
  stCount: number;
  stTripIdx: Uint32Array;
  stStopIdx: Uint32Array;
  stArrSec: Int32Array;
  stDepSec: Int32Array;
  stSeq: Uint16Array;
}

const DEFAULT_GTFS_URL = 'https://maps.reclaim.city/gtfs/mtc.zip';
const DEFAULT_CACHE_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

function getGtfsUrl(): string {
  return process.env.GTFS_STATIC_URL || DEFAULT_GTFS_URL;
}

function getCacheTtlMs(): number {
  const parsed = Number(process.env.GTFS_CACHE_TTL_MS);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_CACHE_TTL_MS;
}

function getCacheZipPath(): string {
  const dir = process.env.GTFS_CACHE_DIR || path.join(os.tmpdir(), 'ztransit-cache');
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return path.join(dir, 'mtc.zip');
}

class GtfsStaticService {
  private store: GtfsStore | null = null;
  private loadingPromise: Promise<GtfsStore> | null = null;
  private lastError: string | null = null;

  public getStatus() {
    return {
      loaded: this.store !== null,
      loading: this.loadingPromise !== null,
      loadedAt: this.store?.loadedAt ?? null,
      lastError: this.lastError,
      stats: this.store
        ? {
            routes: this.store.routes.length,
            stops: this.store.stops.length,
            trips: this.store.trips.length,
            stopTimes: this.store.stCount,
            feedVersion: this.store.feedInfo?.version ?? null,
            agencyName: this.store.agency?.agencyName ?? null,
          }
        : null,
    };
  }

  public warmUp(): void {
    void this.ensureLoaded().catch((err) => {
      console.error('[GTFS] Background warm-up failed:', err instanceof Error ? err.message : err);
    });
  }

  public async ensureLoaded(forceReload = false): Promise<GtfsStore> {
    if (this.store && !forceReload) {
      const age = Date.now() - Date.parse(this.store.loadedAt);
      if (age < getCacheTtlMs()) {
        return this.store;
      }
    }
    if (this.loadingPromise) {
      return this.loadingPromise;
    }

    this.loadingPromise = this.loadAndIndex()
      .then((store) => {
        this.store = store;
        this.lastError = null;
        return store;
      })
      .catch((err) => {
        const message = err instanceof Error ? err.message : 'Failed to load GTFS dataset';
        this.lastError = message;
        if (this.store) {
          console.warn('[GTFS] Reload failed, serving existing in-memory cache:', message);
          return this.store;
        }
        throw err;
      })
      .finally(() => {
        this.loadingPromise = null;
      });

    return this.loadingPromise;
  }

  private async downloadZipIfNeeded(zipPath: string): Promise<void> {
    const url = getGtfsUrl();
    const ttl = getCacheTtlMs();
    const hasExisting = fs.existsSync(zipPath);

    if (hasExisting) {
      const stat = fs.statSync(zipPath);
      if (stat.size > 100_000 && Date.now() - stat.mtimeMs < ttl) {
        return;
      }
    }

    const tmpPath = `${zipPath}.tmp.${process.pid}`;
    try {
      console.log(`[GTFS] Downloading static feed from ${url}...`);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 90_000);
      const response = await fetch(url, { signal: controller.signal });
      clearTimeout(timer);

      if (!response.ok || !response.body) {
        throw new Error(`HTTP ${response.status} downloading GTFS archive`);
      }

      const fileStream = fs.createWriteStream(tmpPath);
      const readable = Readable.fromWeb(response.body as unknown as import('stream/web').ReadableStream);
      await new Promise<void>((resolve, reject) => {
        readable.pipe(fileStream);
        readable.on('error', reject);
        fileStream.on('finish', resolve);
        fileStream.on('error', reject);
      });

      fs.renameSync(tmpPath, zipPath);
      console.log(`[GTFS] Downloaded ${fs.statSync(zipPath).size} bytes to ${zipPath}`);
    } catch (err) {
      if (fs.existsSync(tmpPath)) {
        fs.unlinkSync(tmpPath);
      }
      if (hasExisting && fs.statSync(zipPath).size > 100_000) {
        console.warn('[GTFS] Download failed, falling back to cached ZIP:', err);
        return;
      }
      throw err;
    }
  }

  private openZip(zipPath: string): Promise<yauzl.ZipFile> {
    return new Promise((resolve, reject) => {
      yauzl.open(zipPath, { lazyEntries: true }, (err, zipFile) => {
        if (err || !zipFile) {
          reject(err ?? new Error('Unable to open GTFS ZIP file'));
          return;
        }
        resolve(zipFile);
      });
    });
  }

  private async readSmallEntries(
    zipPath: string,
    targetFiles: Set<string>
  ): Promise<Map<string, string>> {
    const zipFile = await this.openZip(zipPath);
    const contents = new Map<string, string>();

    return new Promise((resolve, reject) => {
      zipFile.on('error', reject);
      zipFile.on('end', () => resolve(contents));
      zipFile.on('entry', (entry: yauzl.Entry) => {
        const baseName = path.posix.basename(entry.fileName);
        if (!targetFiles.has(baseName)) {
          zipFile.readEntry();
          return;
        }
        zipFile.openReadStream(entry, (streamErr, stream) => {
          if (streamErr || !stream) {
            reject(streamErr ?? new Error(`Failed reading ${entry.fileName}`));
            return;
          }
          const chunks: Buffer[] = [];
          stream.on('data', (chunk: Buffer) => chunks.push(chunk));
          stream.on('error', reject);
          stream.on('end', () => {
            contents.set(baseName, Buffer.concat(chunks).toString('utf8'));
            zipFile.readEntry();
          });
        });
      });
      zipFile.readEntry();
    });
  }

  private async streamLinesFromZipEntry(
    zipPath: string,
    targetFile: string,
    onLine: (line: string, lineIndex: number) => void,
    optional = false
  ): Promise<boolean> {
    const zipFile = await this.openZip(zipPath);

    return new Promise((resolve, reject) => {
      let found = false;
      zipFile.on('error', reject);
      zipFile.on('end', () => {
        if (!found) {
          if (optional) {
            resolve(false);
          } else {
            reject(new Error(`Missing ${targetFile} in GTFS archive`));
          }
        } else {
          resolve(true);
        }
      });
      zipFile.on('entry', (entry: yauzl.Entry) => {
        const baseName = path.posix.basename(entry.fileName);
        if (baseName !== targetFile) {
          zipFile.readEntry();
          return;
        }
        found = true;
        zipFile.openReadStream(entry, (streamErr, stream) => {
          if (streamErr || !stream) {
            reject(streamErr ?? new Error(`Failed opening ${targetFile}`));
            return;
          }
          const rl = readline.createInterface({
            input: stream,
            crlfDelay: Infinity,
          });
          let idx = 0;
          rl.on('line', (line) => {
            onLine(line, idx++);
          });
          rl.on('error', reject);
          rl.on('close', () => {
            zipFile.close();
            resolve(true);
          });
        });
      });
      zipFile.readEntry();
    });
  }

  private parseCsvTable(raw: string): { headers: string[]; rows: string[][] } {
    const lines = stripBom(raw).split(/\r?\n/);
    if (lines.length === 0) return { headers: [], rows: [] };
    const headers = parseCsvLine(lines[0]).map((h) => h.trim());
    const rows: string[][] = [];
    for (let i = 1; i < lines.length; i++) {
      const line = lines[i];
      if (!line || !line.trim()) continue;
      rows.push(parseCsvLine(line));
    }
    return { headers, rows };
  }

  private async loadAndIndex(): Promise<GtfsStore> {
    const startMs = Date.now();
    const zipPath = getCacheZipPath();
    await this.downloadZipIfNeeded(zipPath);

    // Pass 1: Read small metadata/reference files
    const smallFiles = new Set([
      'agency.txt',
      'feed_info.txt',
      'calendar.txt',
      'calendar_dates.txt',
      'routes.txt',
      'stops.txt',
    ]);
    const files = await this.readSmallEntries(zipPath, smallFiles);

    // Agency
    let agency: GtfsAgency | null = null;
    if (files.has('agency.txt')) {
      const { headers, rows } = this.parseCsvTable(files.get('agency.txt')!);
      if (rows.length > 0) {
        const col = (name: string) => headers.indexOf(name);
        const r = rows[0];
        agency = {
          agencyId: r[col('agency_id')] || '',
          agencyName: r[col('agency_name')] || '',
          agencyUrl: r[col('agency_url')] || '',
          agencyTimezone: r[col('agency_timezone')] || 'Asia/Kolkata',
        };
      }
    }

    // Feed Info
    let feedInfo: GtfsFeedInfo | null = null;
    if (files.has('feed_info.txt')) {
      const { headers, rows } = this.parseCsvTable(files.get('feed_info.txt')!);
      if (rows.length > 0) {
        const col = (name: string) => headers.indexOf(name);
        const r = rows[0];
        feedInfo = {
          publisherName: r[col('feed_publisher_name')] || '',
          publisherUrl: r[col('feed_publisher_url')] || '',
          lang: r[col('feed_lang')] || 'en',
          startDate: r[col('feed_start_date')] || '',
          endDate: r[col('feed_end_date')] || '',
          version: r[col('feed_version')] || '',
        };
      }
    }

    // Calendar
    const calendars = new Map<string, CalendarEntry>();
    if (files.has('calendar.txt')) {
      const { headers, rows } = this.parseCsvTable(files.get('calendar.txt')!);
      const idx = {
        serviceId: headers.indexOf('service_id'),
        monday: headers.indexOf('monday'),
        tuesday: headers.indexOf('tuesday'),
        wednesday: headers.indexOf('wednesday'),
        thursday: headers.indexOf('thursday'),
        friday: headers.indexOf('friday'),
        saturday: headers.indexOf('saturday'),
        sunday: headers.indexOf('sunday'),
        startDate: headers.indexOf('start_date'),
        endDate: headers.indexOf('end_date'),
      };
      for (const r of rows) {
        const serviceId = r[idx.serviceId]?.trim();
        if (!serviceId) continue;
        calendars.set(serviceId, {
          serviceId,
          monday: Number(r[idx.monday] || 0),
          tuesday: Number(r[idx.tuesday] || 0),
          wednesday: Number(r[idx.wednesday] || 0),
          thursday: Number(r[idx.thursday] || 0),
          friday: Number(r[idx.friday] || 0),
          saturday: Number(r[idx.saturday] || 0),
          sunday: Number(r[idx.sunday] || 0),
          startDate: r[idx.startDate]?.trim() || '00000000',
          endDate: r[idx.endDate]?.trim() || '99999999',
        });
      }
    }

    // Calendar Dates (optional)
    const calendarExceptions = new Map<string, Map<string, number>>();
    if (files.has('calendar_dates.txt')) {
      const { headers, rows } = this.parseCsvTable(files.get('calendar_dates.txt')!);
      const sIdx = headers.indexOf('service_id');
      const dIdx = headers.indexOf('date');
      const eIdx = headers.indexOf('exception_type');
      for (const r of rows) {
        const serviceId = r[sIdx]?.trim();
        const date = r[dIdx]?.trim();
        const excType = Number(r[eIdx] || 0);
        if (!serviceId || !date || !excType) continue;
        let map = calendarExceptions.get(serviceId);
        if (!map) {
          map = new Map();
          calendarExceptions.set(serviceId, map);
        }
        map.set(date, excType);
      }
    }

    // Routes
    const routes: GtfsRouteSummary[] = [];
    const routeIdToIdx = new Map<string, number>();
    const routeShortToIdx = new Map<string, number>();
    if (files.has('routes.txt')) {
      const { headers, rows } = this.parseCsvTable(files.get('routes.txt')!);
      const idCol = headers.indexOf('route_id');
      const shortCol = headers.indexOf('route_short_name');
      const longCol = headers.indexOf('route_long_name');
      const typeCol = headers.indexOf('route_type');
      const agencyCol = headers.indexOf('agency_id');

      for (const r of rows) {
        const routeId = r[idCol]?.trim();
        if (!routeId) continue;
        const routeShortName = (r[shortCol] ?? routeId).trim();
        const routeLongName = (r[longCol] ?? '').trim();
        const routeIdx = routes.length;
        routeIdToIdx.set(routeId, routeIdx);
        routeIdToIdx.set(routeId.toUpperCase(), routeIdx);
        if (routeShortName) {
          routeShortToIdx.set(routeShortName.toUpperCase(), routeIdx);
        }
        routes.push({
          routeId,
          routeShortName,
          routeLongName,
          routeType: Number(r[typeCol] ?? 3),
          agencyId: (r[agencyCol] ?? '').trim(),
          originStopName: null,
          destinationStopName: null,
          stopCount: 0,
          tripCount: 0,
          directionsCount: 0,
        });
      }
    }

    // Stops
    const stops: GtfsStopSummary[] = [];
    const stopIdToIdx = new Map<string, number>();
    const stopsByNormName = new Map<string, number[]>();
    if (files.has('stops.txt')) {
      const { headers, rows } = this.parseCsvTable(files.get('stops.txt')!);
      const idCol = headers.indexOf('stop_id');
      const nameCol = headers.indexOf('stop_name');
      const latCol = headers.indexOf('stop_lat');
      const lonCol = headers.indexOf('stop_lon');

      for (const r of rows) {
        const stopId = r[idCol]?.trim();
        const stopName = r[nameCol]?.trim();
        const stopLat = Number(r[latCol]);
        const stopLon = Number(r[lonCol]);
        if (!stopId || !stopName || !Number.isFinite(stopLat) || !Number.isFinite(stopLon)) {
          continue;
        }
        const stopIdx = stops.length;
        stopIdToIdx.set(stopId, stopIdx);
        stops.push({
          stopId,
          stopName,
          stopLat,
          stopLon,
          routesCount: 0,
        });
        const norm = stopName.toLowerCase().replace(/\s+/g, ' ').trim();
        const list = stopsByNormName.get(norm);
        if (list) list.push(stopIdx);
        else stopsByNormName.set(norm, [stopIdx]);
      }
    }

    // Pass 2: Stream trips.txt
    const trips: TripRecord[] = [];
    const tripIdToIdx = new Map<string, number>();
    let tripHeaders: Record<string, number> = {};
    await this.streamLinesFromZipEntry(zipPath, 'trips.txt', (line, lineIdx) => {
      if (lineIdx === 0) {
        const headers = parseCsvLine(stripBom(line)).map((h) => h.trim());
        tripHeaders = {
          tripId: headers.indexOf('trip_id'),
          routeId: headers.indexOf('route_id'),
          serviceId: headers.indexOf('service_id'),
          directionId: headers.indexOf('direction_id'),
          shapeId: headers.indexOf('shape_id'),
          headsign: headers.indexOf('trip_headsign'),
          serviceTier: headers.indexOf('service_tier'),
        };
        return;
      }
      if (!line.trim()) return;
      const cols = parseCsvLine(line);
      const tripId = cols[tripHeaders.tripId]?.trim();
      const routeId = cols[tripHeaders.routeId]?.trim();
      if (!tripId || !routeId) return;
      const routeIdx = routeIdToIdx.get(routeId);
      if (routeIdx === undefined) return;

      const tripIdx = trips.length;
      tripIdToIdx.set(tripId, tripIdx);
      routes[routeIdx].tripCount++;
      trips.push({
        tripId,
        routeIdx,
        serviceId: cols[tripHeaders.serviceId]?.trim() || 'Regular',
        directionId: cols[tripHeaders.directionId]?.trim() || '0',
        shapeId: tripHeaders.shapeId >= 0 ? cols[tripHeaders.shapeId]?.trim() || '' : '',
        headsign: cols[tripHeaders.headsign]?.trim() || '',
        serviceTier:
          tripHeaders.serviceTier >= 0 ? cols[tripHeaders.serviceTier]?.trim() || '' : '',
        stopCount: 0,
        firstDepSec: Number.MAX_SAFE_INTEGER,
      });
    });

    // Pass 3: Stream stop_times.txt into compact typed arrays
    let capacity = 1_600_000;
    let stTripIdx = new Uint32Array(capacity);
    let stStopIdx = new Uint32Array(capacity);
    let stArrSec = new Int32Array(capacity);
    let stDepSec = new Int32Array(capacity);
    let stSeq = new Uint16Array(capacity);
    let stCount = 0;

    const growTypedArrays = () => {
      const nextCap = Math.floor(capacity * 1.5);
      const nTrip = new Uint32Array(nextCap);
      const nStop = new Uint32Array(nextCap);
      const nArr = new Int32Array(nextCap);
      const nDep = new Int32Array(nextCap);
      const nSeq = new Uint16Array(nextCap);
      nTrip.set(stTripIdx);
      nStop.set(stStopIdx);
      nArr.set(stArrSec);
      nDep.set(stDepSec);
      nSeq.set(stSeq);
      stTripIdx = nTrip;
      stStopIdx = nStop;
      stArrSec = nArr;
      stDepSec = nDep;
      stSeq = nSeq;
      capacity = nextCap;
    };

    const stopRows: number[][] = Array.from({ length: stops.length }, () => []);
    const stopRouteSets: Set<number>[] = Array.from({ length: stops.length }, () => new Set());

    let stHeaders: Record<string, number> = {};
    await this.streamLinesFromZipEntry(zipPath, 'stop_times.txt', (line, lineIdx) => {
      if (lineIdx === 0) {
        const headers = parseCsvLine(stripBom(line)).map((h) => h.trim());
        stHeaders = {
          tripId: headers.indexOf('trip_id'),
          arr: headers.indexOf('arrival_time'),
          dep: headers.indexOf('departure_time'),
          stopId: headers.indexOf('stop_id'),
          seq: headers.indexOf('stop_sequence'),
        };
        return;
      }
      if (!line.trim()) return;
      const cols = parseCsvLine(line);
      const tripId = cols[stHeaders.tripId]?.trim();
      const stopId = cols[stHeaders.stopId]?.trim();
      const tripIdx = tripId ? tripIdToIdx.get(tripId) : undefined;
      const stopIdx = stopId ? stopIdToIdx.get(stopId) : undefined;
      if (tripIdx === undefined || stopIdx === undefined) return;

      const arrSec = parseGtfsTimeToSeconds(cols[stHeaders.arr] || '');
      const depSec = parseGtfsTimeToSeconds(cols[stHeaders.dep] || '');
      const effectiveArr = arrSec >= 0 ? arrSec : depSec;
      const effectiveDep = depSec >= 0 ? depSec : arrSec;
      if (effectiveArr < 0 || effectiveDep < 0) return;

      const seq = Number.parseInt(cols[stHeaders.seq] || '0', 10);
      if (!Number.isFinite(seq) || seq < 0) return;

      if (stCount >= capacity) {
        growTypedArrays();
      }
      const rowIdx = stCount++;
      stTripIdx[rowIdx] = tripIdx;
      stStopIdx[rowIdx] = stopIdx;
      stArrSec[rowIdx] = effectiveArr;
      stDepSec[rowIdx] = effectiveDep;
      stSeq[rowIdx] = Math.min(65535, seq);

      const trip = trips[tripIdx];
      trip.stopCount++;
      if (effectiveDep < trip.firstDepSec) {
        trip.firstDepSec = effectiveDep;
      }

      stopRows[stopIdx].push(rowIdx);
      stopRouteSets[stopIdx].add(trip.routeIdx);
    });

    // Sort each stop's stop_time row indices by departure seconds
    for (let s = 0; s < stops.length; s++) {
      const rowsForStop = stopRows[s];
      if (rowsForStop.length > 1) {
        rowsForStop.sort((a, b) => stDepSec[a] - stDepSec[b]);
      }
    }

    const stopRoutes: number[][] = stopRouteSets.map((set, idx) => {
      stops[idx].routesCount = set.size;
      return Array.from(set);
    });

    // Build canonical directions & ordered stops per route
    // Find the trip with maximum stops per (routeIdx, directionId)
    const canonicalTripByRouteDir = new Map<string, number>();
    const tripCountByRouteDir = new Map<string, number>();
    const tripsByRouteDir = new Map<string, number[]>();

    for (let t = 0; t < trips.length; t++) {
      const trip = trips[t];
      if (trip.stopCount === 0) continue;
      const key = `${trip.routeIdx}::${trip.directionId}`;
      tripCountByRouteDir.set(key, (tripCountByRouteDir.get(key) ?? 0) + 1);
      const list = tripsByRouteDir.get(key);
      if (list) list.push(t);
      else tripsByRouteDir.set(key, [t]);

      const prevBest = canonicalTripByRouteDir.get(key);
      if (prevBest === undefined || trip.stopCount > trips[prevBest].stopCount) {
        canonicalTripByRouteDir.set(key, t);
      }
    }

    // Invert canonical trips -> collect their stop_times in one scan of TypedArrays
    const canonicalTripSet = new Map<number, Array<{ stopIdx: number; seq: number }>>();
    for (const tripIdx of canonicalTripByRouteDir.values()) {
      canonicalTripSet.set(tripIdx, []);
    }
    for (let r = 0; r < stCount; r++) {
      const tIdx = stTripIdx[r];
      const bucket = canonicalTripSet.get(tIdx);
      if (bucket) {
        bucket.push({ stopIdx: stStopIdx[r], seq: stSeq[r] });
      }
    }

    // Collect canonical shape IDs & stream optional shapes.txt for road-following polylines
    const neededShapeIds = new Set<string>();
    for (const bestTripIdx of canonicalTripByRouteDir.values()) {
      const sId = trips[bestTripIdx].shapeId;
      if (sId) neededShapeIds.add(sId);
    }

    const shapePointsRaw = new Map<
      string,
      Array<{ lat: number; lon: number; seq: number }>
    >();
    if (neededShapeIds.size > 0) {
      let shHeaders: Record<string, number> = {};
      await this.streamLinesFromZipEntry(
        zipPath,
        'shapes.txt',
        (line, lineIdx) => {
          if (lineIdx === 0) {
            const headers = parseCsvLine(stripBom(line)).map((h) => h.trim());
            shHeaders = {
              shapeId: headers.indexOf('shape_id'),
              lat: headers.indexOf('shape_pt_lat'),
              lon: headers.indexOf('shape_pt_lon'),
              seq: headers.indexOf('shape_pt_sequence'),
            };
            return;
          }
          if (!line.trim()) return;
          const cols = parseCsvLine(line);
          const shapeId = cols[shHeaders.shapeId]?.trim();
          if (!shapeId || !neededShapeIds.has(shapeId)) return;

          const lat = Number(cols[shHeaders.lat]);
          const lon = Number(cols[shHeaders.lon]);
          const seq = Number.parseInt(cols[shHeaders.seq] || '0', 10);
          if (!Number.isFinite(lat) || !Number.isFinite(lon) || !Number.isFinite(seq)) {
            return;
          }
          let arr = shapePointsRaw.get(shapeId);
          if (!arr) {
            arr = [];
            shapePointsRaw.set(shapeId, arr);
          }
          arr.push({ lat, lon, seq });
        },
        true
      );
    }

    const shapePolylines = new Map<string, Array<[number, number]>>();
    for (const [shapeId, pts] of shapePointsRaw.entries()) {
      pts.sort((a, b) => a.seq - b.seq);
      shapePolylines.set(
        shapeId,
        pts.map((p) => [p.lat, p.lon])
      );
    }

    const calcPolylineKm = (coords: Array<[number, number]>): number | null => {
      if (coords.length < 2) return null;
      let totalKm = 0;
      const toRad = (deg: number) => (deg * Math.PI) / 180;
      for (let i = 1; i < coords.length; i++) {
        const [lat1, lon1] = coords[i - 1];
        const [lat2, lon2] = coords[i];
        const dLat = toRad(lat2 - lat1);
        const dLon = toRad(lon2 - lon1);
        const a =
          Math.sin(dLat / 2) * Math.sin(dLat / 2) +
          Math.cos(toRad(lat1)) *
            Math.cos(toRad(lat2)) *
            Math.sin(dLon / 2) *
            Math.sin(dLon / 2);
        totalKm += 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
      }
      return Math.round(totalKm * 10) / 10;
    };

    const routeDirections = new Map<number, GtfsRouteDirectionDetail[]>();
    for (const [key, bestTripIdx] of canonicalTripByRouteDir.entries()) {
      const [routeIdxStr, directionId] = key.split('::');
      const routeIdx = Number(routeIdxStr);
      const rawStops = canonicalTripSet.get(bestTripIdx) ?? [];
      rawStops.sort((a, b) => a.seq - b.seq);

      const mappedStops: GtfsRouteStopItem[] = rawStops.map((item) => {
        const stop = stops[item.stopIdx];
        return {
          stopId: stop.stopId,
          stopName: stop.stopName,
          stopLat: stop.stopLat,
          stopLon: stop.stopLon,
          stopSequence: item.seq,
        };
      });

      const dirTrips = (tripsByRouteDir.get(key) ?? []).slice().sort(
        (a, b) => trips[a].firstDepSec - trips[b].firstDepSec
      );
      const sampleDepartures = dirTrips.slice(0, 60).map((tIdx) => {
        const tr = trips[tIdx];
        return {
          tripId: tr.tripId,
          departureTime: formatSecondsToGtfsTime(tr.firstDepSec),
          departureDisplay: formatSecondsToDisplayTime(tr.firstDepSec),
          serviceTier: tr.serviceTier,
        };
      });

      const shapeId = trips[bestTripIdx].shapeId || null;
      const gtfsShapePts = shapeId ? shapePolylines.get(shapeId) : undefined;
      const hasGtfsShape = Boolean(gtfsShapePts && gtfsShapePts.length >= 2);
      const shapePoints: Array<[number, number]> = hasGtfsShape
        ? gtfsShapePts!
        : mappedStops.map((s) => [s.stopLat, s.stopLon]);

      const detail: GtfsRouteDirectionDetail = {
        directionId,
        headsign:
          trips[bestTripIdx].headsign ||
          (mappedStops.length > 0
            ? `${mappedStops[0].stopName} to ${mappedStops[mappedStops.length - 1].stopName}`
            : routes[routeIdx].routeLongName),
        tripCount: tripCountByRouteDir.get(key) ?? 0,
        shapeId,
        shapeSource: hasGtfsShape ? 'gtfs_shape' : 'stop_sequence',
        shapePoints,
        routeDistanceKm: calcPolylineKm(shapePoints),
        stops: mappedStops,
        sampleDepartures,
      };

      const existing = routeDirections.get(routeIdx);
      if (existing) existing.push(detail);
      else routeDirections.set(routeIdx, [detail]);
    }

    for (let rIdx = 0; rIdx < routes.length; rIdx++) {
      const dirs = routeDirections.get(rIdx);
      if (dirs && dirs.length > 0) {
        dirs.sort((a, b) => a.directionId.localeCompare(b.directionId));
        routes[rIdx].directionsCount = dirs.length;
        const primary = dirs[0];
        routes[rIdx].stopCount = primary.stops.length;
        if (primary.stops.length > 0) {
          routes[rIdx].originStopName = primary.stops[0].stopName;
          routes[rIdx].destinationStopName = primary.stops[primary.stops.length - 1].stopName;
        }
      }
    }

    const elapsedMs = Date.now() - startMs;
    console.log(
      `[GTFS] Indexed ${routes.length} routes, ${stops.length} stops, ${trips.length} trips, ${stCount} stop_times in ${elapsedMs}ms`
    );

    return {
      loadedAt: new Date().toISOString(),
      sourceUrl: getGtfsUrl(),
      agency,
      feedInfo,
      routes,
      routeIdToIdx,
      routeShortToIdx,
      stops,
      stopIdToIdx,
      stopsByNormName,
      trips,
      calendars,
      calendarExceptions,
      stopRows,
      stopRoutes,
      routeDirections,
      stCount,
      stTripIdx,
      stStopIdx,
      stArrSec,
      stDepSec,
      stSeq,
    };
  }

  private isServiceActiveOnDate(
    store: GtfsStore,
    serviceId: string,
    isoDate: string
  ): boolean {
    const ymd = isoDateToGtfsYmd(isoDate);
    const weekdayCol = getWeekdayColumnForIsoDate(isoDate);
    if (!ymd || !weekdayCol) return false;

    const exceptions = store.calendarExceptions.get(serviceId);
    if (exceptions) {
      const exc = exceptions.get(ymd);
      if (exc === 2) return false;
      if (exc === 1) return true;
    }

    const cal = store.calendars.get(serviceId);
    if (!cal) return false;
    if (ymd < cal.startDate || ymd > cal.endDate) return false;
    return cal[weekdayCol] === 1;
  }

  public async searchRoutes(query: string, limit: number, offset: number) {
    const store = await this.ensureLoaded();
    const q = query.trim().toLowerCase();

    const matched = q
      ? store.routes
          .filter(
            (r) =>
              r.routeShortName.toLowerCase().includes(q) ||
              r.routeLongName.toLowerCase().includes(q) ||
              r.routeId.toLowerCase().includes(q) ||
              (r.originStopName && r.originStopName.toLowerCase().includes(q)) ||
              (r.destinationStopName && r.destinationStopName.toLowerCase().includes(q))
          )
          .sort((a, b) => {
            const aExact = a.routeShortName.toLowerCase() === q ? 0 : a.routeShortName.toLowerCase().startsWith(q) ? 1 : 2;
            const bExact = b.routeShortName.toLowerCase() === q ? 0 : b.routeShortName.toLowerCase().startsWith(q) ? 1 : 2;
            if (aExact !== bExact) return aExact - bExact;
            return a.routeShortName.localeCompare(b.routeShortName, undefined, { numeric: true });
          })
      : store.routes
          .slice()
          .sort((a, b) =>
            a.routeShortName.localeCompare(b.routeShortName, undefined, { numeric: true })
          );

    return {
      total: matched.length,
      limit,
      offset,
      routes: matched.slice(offset, offset + limit),
    };
  }

  public async getRouteById(routeId: string): Promise<GtfsRouteDetail | null> {
    const store = await this.ensureLoaded();
    let routeIdx = store.routeIdToIdx.get(routeId);
    if (routeIdx === undefined) {
      routeIdx = store.routeIdToIdx.get(routeId.toUpperCase());
    }
    if (routeIdx === undefined) {
      routeIdx = store.routeShortToIdx.get(routeId.toUpperCase());
    }
    if (routeIdx === undefined) return null;

    const summary = store.routes[routeIdx];
    const directions = store.routeDirections.get(routeIdx) ?? [];
    return {
      ...summary,
      directions,
    };
  }

  public async getRouteSummaryMap(): Promise<Map<string, GtfsRouteSummary>> {
    const store = await this.ensureLoaded();
    const map = new Map<string, GtfsRouteSummary>();
    for (const r of store.routes) {
      map.set(r.routeId, r);
      map.set(r.routeShortName, r);
    }
    return map;
  }

  public async getStopNameMap(): Promise<Map<string, string>> {
    const store = await this.ensureLoaded();
    const map = new Map<string, string>();
    for (const s of store.stops) {
      map.set(s.stopId, s.stopName);
    }
    return map;
  }

  public async searchStops(query: string, limit: number, offset: number) {
    const store = await this.ensureLoaded();
    const q = query.trim().toLowerCase();

    const matched = q
      ? store.stops
          .filter(
            (s) =>
              s.stopName.toLowerCase().includes(q) || s.stopId.toLowerCase().includes(q)
          )
          .sort((a, b) => {
            const aStarts = a.stopName.toLowerCase().startsWith(q) ? 0 : 1;
            const bStarts = b.stopName.toLowerCase().startsWith(q) ? 0 : 1;
            if (aStarts !== bStarts) return aStarts - bStarts;
            if (b.routesCount !== a.routesCount) return b.routesCount - a.routesCount;
            return a.stopName.localeCompare(b.stopName);
          })
      : store.stops.slice().sort((a, b) => b.routesCount - a.routesCount);

    return {
      total: matched.length,
      limit,
      offset,
      stops: matched.slice(offset, offset + limit),
    };
  }

  public async getStopById(stopId: string) {
    const store = await this.ensureLoaded();
    const stopIdx = store.stopIdToIdx.get(stopId);
    if (stopIdx === undefined) return null;

    const stop = store.stops[stopIdx];
    const routeIndices = store.stopRoutes[stopIdx] ?? [];
    const routes = routeIndices
      .map((rIdx) => store.routes[rIdx])
      .sort((a, b) =>
        a.routeShortName.localeCompare(b.routeShortName, undefined, { numeric: true })
      );

    return {
      stop,
      routes,
    };
  }

  public async getStopTimes(
    stopId: string,
    options: {
      isoDate: string;
      routeId?: string;
      fromTimeSec?: number;
      limit: number;
    }
  ) {
    const store = await this.ensureLoaded();
    const stopIdx = store.stopIdToIdx.get(stopId);
    if (stopIdx === undefined) return null;

    const stop = store.stops[stopIdx];
    const rowIndices = store.stopRows[stopIdx] ?? [];
    const filterRouteIdx = options.routeId
      ? store.routeIdToIdx.get(options.routeId) ??
        store.routeShortToIdx.get(options.routeId.toUpperCase())
      : undefined;

    const departures: GtfsStopDepartureItem[] = [];
    let totalMatching = 0;

    for (let i = 0; i < rowIndices.length; i++) {
      const rIdx = rowIndices[i];
      const depSec = store.stDepSec[rIdx];
      if (options.fromTimeSec !== undefined && depSec < options.fromTimeSec) {
        continue;
      }

      const tripIdx = store.stTripIdx[rIdx];
      const trip = store.trips[tripIdx];
      if (filterRouteIdx !== undefined && trip.routeIdx !== filterRouteIdx) {
        continue;
      }
      if (!this.isServiceActiveOnDate(store, trip.serviceId, options.isoDate)) {
        continue;
      }

      totalMatching++;
      if (departures.length < options.limit) {
        const route = store.routes[trip.routeIdx];
        departures.push({
          tripId: trip.tripId,
          routeId: route.routeId,
          routeShortName: route.routeShortName,
          routeLongName: route.routeLongName,
          tripHeadsign: trip.headsign,
          serviceTier: trip.serviceTier,
          arrivalTime: formatSecondsToGtfsTime(store.stArrSec[rIdx]),
          departureTime: formatSecondsToGtfsTime(depSec),
          departureDisplay: formatSecondsToDisplayTime(depSec),
          departureSeconds: depSec,
          stopSequence: store.stSeq[rIdx],
        });
      }
    }

    return {
      stop,
      date: options.isoDate,
      totalMatching,
      departures,
    };
  }

  public async planJourney(options: {
    fromStopId: string;
    toStopId: string;
    isoDate: string;
    afterTimeSec?: number;
    limit: number;
    includeSameNamePlatforms?: boolean;
  }) {
    const store = await this.ensureLoaded();
    const fromIdx = store.stopIdToIdx.get(options.fromStopId);
    const toIdx = store.stopIdToIdx.get(options.toStopId);
    if (fromIdx === undefined || toIdx === undefined) {
      return {
        error: 'UNKNOWN_STOP' as const,
        fromStop: fromIdx !== undefined ? store.stops[fromIdx] : null,
        toStop: toIdx !== undefined ? store.stops[toIdx] : null,
      };
    }

    const fromStop = store.stops[fromIdx];
    const toStop = store.stops[toIdx];

    const findDirectJourneys = (
      fromIndices: number[],
      toIndices: number[],
      matchType: 'exact_stop_id' | 'same_name_platform'
    ): GtfsJourneyResult[] => {
      // Map tripIdx -> earliest boarding stop row matching fromIndices
      const boardingByTrip = new Map<
        number,
        { rowIdx: number; stopIdx: number; depSec: number; seq: number }
      >();

      for (const fIdx of fromIndices) {
        const rows = store.stopRows[fIdx] ?? [];
        for (let i = 0; i < rows.length; i++) {
          const rIdx = rows[i];
          const depSec = store.stDepSec[rIdx];
          if (options.afterTimeSec !== undefined && depSec < options.afterTimeSec) {
            continue;
          }
          const tripIdx = store.stTripIdx[rIdx];
          const seq = store.stSeq[rIdx];
          const prev = boardingByTrip.get(tripIdx);
          if (!prev || seq < prev.seq) {
            boardingByTrip.set(tripIdx, { rowIdx: rIdx, stopIdx: fIdx, depSec, seq });
          }
        }
      }

      const results: GtfsJourneyResult[] = [];
      const seenTrip = new Set<number>();

      for (const tIdx of toIndices) {
        const rows = store.stopRows[tIdx] ?? [];
        for (let i = 0; i < rows.length; i++) {
          const rIdx = rows[i];
          const tripIdx = store.stTripIdx[rIdx];
          if (seenTrip.has(tripIdx)) continue;

          const board = boardingByTrip.get(tripIdx);
          if (!board) continue;

          const alightSeq = store.stSeq[rIdx];
          if (alightSeq <= board.seq) continue;

          const trip = store.trips[tripIdx];
          if (!this.isServiceActiveOnDate(store, trip.serviceId, options.isoDate)) {
            continue;
          }

          const arrSec = store.stArrSec[rIdx];
          if (arrSec < board.depSec) continue;

          seenTrip.add(tripIdx);
          const route = store.routes[trip.routeIdx];
          const bStop = store.stops[board.stopIdx];
          const aStop = store.stops[tIdx];
          const durationMinutes = Math.max(1, Math.round((arrSec - board.depSec) / 60));

          results.push({
            tripId: trip.tripId,
            routeId: route.routeId,
            routeShortName: route.routeShortName,
            routeLongName: route.routeLongName,
            tripHeadsign: trip.headsign,
            serviceTier: trip.serviceTier,
            boardingStop: {
              stopId: bStop.stopId,
              stopName: bStop.stopName,
              stopLat: bStop.stopLat,
              stopLon: bStop.stopLon,
              departureTime: formatSecondsToGtfsTime(board.depSec),
              departureDisplay: formatSecondsToDisplayTime(board.depSec),
              stopSequence: board.seq,
            },
            alightingStop: {
              stopId: aStop.stopId,
              stopName: aStop.stopName,
              stopLat: aStop.stopLat,
              stopLon: aStop.stopLon,
              arrivalTime: formatSecondsToGtfsTime(arrSec),
              arrivalDisplay: formatSecondsToDisplayTime(arrSec),
              stopSequence: alightSeq,
            },
            durationMinutes,
            intermediateStopsCount: Math.max(0, alightSeq - board.seq - 1),
            matchType,
          });
        }
      }

      results.sort((a, b) =>
        a.boardingStop.departureTime.localeCompare(b.boardingStop.departureTime)
      );
      return results;
    };

    let journeys = findDirectJourneys([fromIdx], [toIdx], 'exact_stop_id');
    let usedSameNamePlatforms = false;

    if (journeys.length === 0 && options.includeSameNamePlatforms !== false) {
      const fromNorm = fromStop.stopName.toLowerCase().replace(/\s+/g, ' ').trim();
      const toNorm = toStop.stopName.toLowerCase().replace(/\s+/g, ' ').trim();
      const fromAlts = store.stopsByNormName.get(fromNorm) ?? [fromIdx];
      const toAlts = store.stopsByNormName.get(toNorm) ?? [toIdx];
      if (fromAlts.length > 1 || toAlts.length > 1) {
        const altJourneys = findDirectJourneys(fromAlts, toAlts, 'same_name_platform');
        if (altJourneys.length > 0) {
          journeys = altJourneys;
          usedSameNamePlatforms = true;
        }
      }
    }

    return {
      error: null,
      fromStop,
      toStop,
      date: options.isoDate,
      usedSameNamePlatforms,
      totalMatching: journeys.length,
      journeys: journeys.slice(0, options.limit),
    };
  }
}

export const gtfsStaticService = new GtfsStaticService();
