/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type { FunctionReference } from "convex/server";
import type { GenericId as Id } from "convex/values";

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: {
  catalog: {
    addUserMonitor: FunctionReference<
      "mutation",
      "public",
      { catalogMonitorId: string; displayName: string },
      { userMonitorId: string }
    >;
    evaluateMeasurement: FunctionReference<
      "query",
      "public",
      {
        placementId: string;
        value:
          | { picofarads: number; type: "capacitance" }
          | { microOhms: number; type: "esr" }
          | { milliOhms: number; type: "resistance" };
      },
      {
        reasons: Array<string>;
        status: "ok" | "replace_recommended" | "uncertain";
      }
    >;
    getBoard: FunctionReference<
      "query",
      "public",
      { boardId: string },
      {
        code: string;
        description: string | null;
        id: string;
        name: string;
        twentyFourInchOnly: boolean;
      } | null
    >;
    getComponent: FunctionReference<
      "query",
      "public",
      { componentId: string },
      {
        applicability: string;
        boardId: string;
        capacitancePicofarads: number | null;
        datasheetUrl: string | null;
        esrLimitMicroohms: number | null;
        id: string;
        kind: string;
        monitorSlug: string;
        nominalDisplay: string | null;
        notes: string | null;
        partNumber: string | null;
        refDes: string;
        resistanceMilliohms: number | null;
        source: string | null;
        supplierRefs: {
          digikey?: {
            manufacturerPartNumber?: string;
            partNumber: string;
            productUrl?: string;
          };
          lcsc?: {
            manufacturerPartNumber?: string;
            partNumber: string;
            productUrl?: string;
          };
          matchMeta?: {
            at: number;
            note?: string;
            source: "digikey_api" | "manual";
          };
          mouser?: {
            manufacturerPartNumber?: string;
            partNumber: string;
            productUrl?: string;
          };
          needsReview?: boolean;
        } | null;
        tolerancePercentMillis: number | null;
        voltageRating: string | null;
      } | null
    >;
    getMonitorBySlug: FunctionReference<
      "query",
      "public",
      { slug: string },
      {
        description: string | null;
        id: string;
        name: string;
        slug: string;
        subModels: Array<string>;
      } | null
    >;
    getUserMonitor: FunctionReference<
      "query",
      "public",
      { userMonitorId: string },
      {
        catalogName: string;
        catalogSlug: string;
        displayName: string;
        id: string;
      } | null
    >;
    listBoards: FunctionReference<
      "query",
      "public",
      { monitorSlug: string },
      Array<{
        code: string;
        description: string | null;
        id: string;
        name: string;
        sortOrder: number;
        twentyFourInchOnly: boolean;
      }>
    >;
    listComponents: FunctionReference<
      "query",
      "public",
      { boardId: string },
      Array<{
        applicability: string;
        capacitancePicofarads: number | null;
        datasheetUrl: string | null;
        esrLimitMicroohms: number | null;
        id: string;
        kind: string;
        nominalDisplay: string | null;
        notes: string | null;
        partNumber: string | null;
        refDes: string;
        supplierRefs: {
          digikey?: {
            manufacturerPartNumber?: string;
            partNumber: string;
            productUrl?: string;
          };
          lcsc?: {
            manufacturerPartNumber?: string;
            partNumber: string;
            productUrl?: string;
          };
          matchMeta?: {
            at: number;
            note?: string;
            source: "digikey_api" | "manual";
          };
          mouser?: {
            manufacturerPartNumber?: string;
            partNumber: string;
            productUrl?: string;
          };
          needsReview?: boolean;
        } | null;
        tolerancePercentMillis: number | null;
        voltageRating: string | null;
      }>
    >;
    listMonitors: FunctionReference<
      "query",
      "public",
      {},
      Array<{
        description: string | null;
        id: string;
        name: string;
        slug: string;
        subModels: Array<string>;
      }>
    >;
    listMyMonitors: FunctionReference<
      "query",
      "public",
      {},
      Array<{
        catalogName: string;
        catalogSlug: string;
        createdAt: string;
        displayName: string;
        id: string;
      }>
    >;
    myLatestMeasurementByComponent: FunctionReference<
      "query",
      "public",
      { placementIds: Array<string> },
      Record<
        string,
        {
          createdAt: string;
          lastCapacitance: {
            createdAt: string;
            indicator: {
              kind: "ok" | "warn" | "replace";
              title: string;
            } | null;
            measurementId: string;
            value: any;
          } | null;
          lastEsr: {
            createdAt: string;
            indicator: {
              kind: "ok" | "warn" | "replace";
              title: string;
            } | null;
            measurementId: string;
            value: any;
          } | null;
          measurementKind: string;
          value: any;
        } | null
      >
    >;
    orderListForBoard: FunctionReference<
      "query",
      "public",
      { boardId: string },
      Array<{
        capacitancePicofarads: number | null;
        kind: string;
        nominalDisplay: string | null;
        partId: string;
        partNumber: string;
        quantity: number;
        supplierRefs: {
          digikey?: {
            manufacturerPartNumber?: string;
            partNumber: string;
            productUrl?: string;
          };
          lcsc?: {
            manufacturerPartNumber?: string;
            partNumber: string;
            productUrl?: string;
          };
          matchMeta?: {
            at: number;
            note?: string;
            source: "digikey_api" | "manual";
          };
          mouser?: {
            manufacturerPartNumber?: string;
            partNumber: string;
            productUrl?: string;
          };
          needsReview?: boolean;
        } | null;
        voltageRating: string | null;
      }>
    >;
    orderListForMonitor: FunctionReference<
      "query",
      "public",
      { monitorSlug: string },
      Array<{
        capacitancePicofarads: number | null;
        kind: string;
        nominalDisplay: string | null;
        partId: string;
        partNumber: string;
        quantity: number;
        supplierRefs: {
          digikey?: {
            manufacturerPartNumber?: string;
            partNumber: string;
            productUrl?: string;
          };
          lcsc?: {
            manufacturerPartNumber?: string;
            partNumber: string;
            productUrl?: string;
          };
          matchMeta?: {
            at: number;
            note?: string;
            source: "digikey_api" | "manual";
          };
          mouser?: {
            manufacturerPartNumber?: string;
            partNumber: string;
            productUrl?: string;
          };
          needsReview?: boolean;
        } | null;
        voltageRating: string | null;
      }>
    >;
    seedD24IfEmpty: FunctionReference<
      "mutation",
      "public",
      {},
      { monitorId?: string; seeded: boolean }
    >;
    syncD24Catalog: FunctionReference<
      "mutation",
      "public",
      {},
      {
        boardsCreated: number;
        boardsUpdated: number;
        componentChunkSize: number;
        componentRowsTotal: number;
        componentSync: "scheduled";
        monitorId: string;
      }
    >;
  };
  measurements: {
    addMeasurement: FunctionReference<
      "mutation",
      "public",
      {
        instrument?: string;
        measurementKind: "capacitance" | "esr" | "resistance";
        notes?: string;
        placementId: string;
        sessionId?: string;
        temperatureC?: number;
        value:
          | { picofarads: number; type: "capacitance" }
          | { microOhms: number; type: "esr" }
          | { milliOhms: number; type: "resistance" };
      },
      { measurementId: string }
    >;
    createSession: FunctionReference<
      "mutation",
      "public",
      { title: string; userMonitorId: string },
      { sessionId: string }
    >;
    getMySession: FunctionReference<
      "query",
      "public",
      { sessionId: string },
      { id: string; title: string; userMonitorId: string } | null
    >;
    listMySessions: FunctionReference<
      "query",
      "public",
      { userMonitorId?: string },
      Array<{
        catalogMonitorName: string;
        createdAt: string;
        id: string;
        monitorDisplayName: string;
        title: string;
        userMonitorId: string;
      }>
    >;
    softDeleteMeasurement: FunctionReference<
      "mutation",
      "public",
      { measurementId: string },
      { ok: true }
    >;
  };
  userSession: {
    getSessionUser: FunctionReference<
      "query",
      "public",
      {},
      { email: string; id: string; name: string | null } | null
    >;
  };
};

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: {
  catalog: {
    removePc64pSocketsMisassignedToPa: FunctionReference<
      "mutation",
      "internal",
      {},
      any
    >;
    syncD24CatalogComponentsChunk: FunctionReference<
      "mutation",
      "internal",
      { offset: number },
      any
    >;
    wipeAllComponentMeasurements: FunctionReference<
      "mutation",
      "internal",
      {},
      any
    >;
    wipeAllMeasurementSessions: FunctionReference<
      "mutation",
      "internal",
      {},
      any
    >;
  };
  digikey: {
    clearPartSupplierRefs: FunctionReference<
      "mutation",
      "internal",
      { partId: Id<"parts"> },
      any
    >;
    getPartRow: FunctionReference<
      "query",
      "internal",
      { partId: Id<"parts"> },
      any
    >;
    kickoffDigiKeySyncAllParts: FunctionReference<
      "mutation",
      "internal",
      {
        delayMsBetweenChunks?: number;
        onlyWithoutDigiKey?: boolean;
        pageSize?: number;
      },
      any
    >;
    listPartIdsPage: FunctionReference<
      "query",
      "internal",
      { cursor: string | null; pageSize: number },
      any
    >;
    setPartSupplierRefs: FunctionReference<
      "mutation",
      "internal",
      { partId: Id<"parts">; supplierRefs: any },
      any
    >;
  };
  digikeyNode: {
    searchDigiKeyAndSaveBatch: FunctionReference<
      "action",
      "internal",
      { partIds: Array<Id<"parts">> },
      any
    >;
    searchDigiKeyAndSavePart: FunctionReference<
      "action",
      "internal",
      { partId: Id<"parts"> },
      any
    >;
    syncDigiKeyAllPartsChunk: FunctionReference<
      "action",
      "internal",
      {
        cursor: string | null;
        delayMsBetweenChunks: number;
        onlyWithoutDigiKey: boolean;
        pageSize: number;
      },
      any
    >;
  };
  generated: {
    auth: {
      create: FunctionReference<
        "mutation",
        "internal",
        { input: { data: any; model: string }; select?: Array<string> },
        any
      >;
      deleteMany: FunctionReference<
        "mutation",
        "internal",
        {
          input: { model: string; where?: Array<any> };
          paginationOpts: {
            cursor: string | null;
            endCursor?: string | null;
            id?: number;
            maximumBytesRead?: number;
            maximumRowsRead?: number;
            numItems: number;
          };
        },
        any
      >;
      deleteOne: FunctionReference<
        "mutation",
        "internal",
        { input: { model: string; where?: Array<any> } },
        any
      >;
      findMany: FunctionReference<
        "query",
        "internal",
        {
          join?: any;
          limit?: number;
          model: string;
          offset?: number;
          paginationOpts: {
            cursor: string | null;
            endCursor?: string | null;
            id?: number;
            maximumBytesRead?: number;
            maximumRowsRead?: number;
            numItems: number;
          };
          sortBy?: { direction: "asc" | "desc"; field: string };
          where?: Array<{
            connector?: "AND" | "OR";
            field: string;
            operator?:
              | "lt"
              | "lte"
              | "gt"
              | "gte"
              | "eq"
              | "in"
              | "not_in"
              | "ne"
              | "contains"
              | "starts_with"
              | "ends_with";
            value:
              | string
              | number
              | boolean
              | Array<string>
              | Array<number>
              | null;
          }>;
        },
        any
      >;
      findOne: FunctionReference<
        "query",
        "internal",
        {
          join?: any;
          model: string;
          select?: Array<string>;
          where?: Array<{
            connector?: "AND" | "OR";
            field: string;
            operator?:
              | "lt"
              | "lte"
              | "gt"
              | "gte"
              | "eq"
              | "in"
              | "not_in"
              | "ne"
              | "contains"
              | "starts_with"
              | "ends_with";
            value:
              | string
              | number
              | boolean
              | Array<string>
              | Array<number>
              | null;
          }>;
        },
        any
      >;
      getLatestJwks: FunctionReference<"action", "internal", {}, any>;
      rotateKeys: FunctionReference<"action", "internal", {}, any>;
      updateMany: FunctionReference<
        "mutation",
        "internal",
        {
          input: { model: string; update: any; where?: Array<any> };
          paginationOpts: {
            cursor: string | null;
            endCursor?: string | null;
            id?: number;
            maximumBytesRead?: number;
            maximumRowsRead?: number;
            numItems: number;
          };
        },
        any
      >;
      updateOne: FunctionReference<
        "mutation",
        "internal",
        { input: { model: string; update: any; where?: Array<any> } },
        any
      >;
    };
    server: {
      aggregateBackfill: FunctionReference<"mutation", "internal", any, any>;
      aggregateBackfillChunk: FunctionReference<
        "mutation",
        "internal",
        any,
        any
      >;
      aggregateBackfillStatus: FunctionReference<
        "mutation",
        "internal",
        any,
        any
      >;
      migrationCancel: FunctionReference<"mutation", "internal", any, any>;
      migrationRun: FunctionReference<"mutation", "internal", any, any>;
      migrationRunChunk: FunctionReference<"mutation", "internal", any, any>;
      migrationStatus: FunctionReference<"mutation", "internal", any, any>;
      reset: FunctionReference<"action", "internal", any, any>;
      resetChunk: FunctionReference<
        "mutation",
        "internal",
        { cursor: string | null; tableName: string },
        any
      >;
      scheduledDelete: FunctionReference<"mutation", "internal", any, any>;
      scheduledMutationBatch: FunctionReference<
        "mutation",
        "internal",
        any,
        any
      >;
    };
  };
};

export declare const components: {};
