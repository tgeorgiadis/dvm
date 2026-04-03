import {
  boolean,
  convexTable,
  defineRelations,
  defineSchema,
  id,
  index,
  integer,
  json,
  text,
  timestamp,
  unique,
} from 'better-convex/orm'

/** Better Auth — user */
export const user = convexTable(
  'user',
  {
    name: text().notNull(),
    email: text().notNull(),
    emailVerified: boolean().notNull(),
    image: text(),
    createdAt: timestamp().notNull().defaultNow(),
    updatedAt: integer().notNull(),
  },
  (t) => [index('email').on(t.email)],
)

export const session = convexTable(
  'session',
  {
    token: text().notNull(),
    expiresAt: integer().notNull(),
    createdAt: timestamp().notNull().defaultNow(),
    updatedAt: integer().notNull(),
    ipAddress: text(),
    userAgent: text(),
    userId: id('user').notNull(),
  },
  (t) => [index('token').on(t.token), index('session_by_user').on(t.userId)],
)

export const account = convexTable(
  'account',
  {
    accountId: text().notNull(),
    providerId: text().notNull(),
    userId: id('user').notNull(),
    accessToken: text(),
    refreshToken: text(),
    idToken: text(),
    accessTokenExpiresAt: integer(),
    refreshTokenExpiresAt: integer(),
    scope: text(),
    password: text(),
    createdAt: timestamp().notNull().defaultNow(),
    updatedAt: integer().notNull(),
  },
  (t) => [index('accountId').on(t.accountId), index('account_by_user').on(t.userId)],
)

export const verification = convexTable(
  'verification',
  {
    identifier: text().notNull(),
    value: text().notNull(),
    expiresAt: integer().notNull(),
    createdAt: timestamp(),
    updatedAt: integer(),
  },
  (t) => [index('verification_identifier').on(t.identifier)],
)

export const jwks = convexTable('jwks', {
  publicKey: text().notNull(),
  privateKey: text().notNull(),
  createdAt: timestamp().notNull().defaultNow(),
})

/** DVM catalog */
export const monitors = convexTable(
  'monitors',
  {
    slug: text().notNull(),
    name: text().notNull(),
    description: text(),
    subModels: json().notNull(),
  },
  (t) => [unique('monitors_slug').on(t.slug)],
)

export const boards = convexTable(
  'boards',
  {
    monitorId: id('monitors').notNull(),
    code: text().notNull(),
    name: text().notNull(),
    sortOrder: integer().notNull(),
    description: text(),
    twentyFourInchOnly: boolean().notNull().default(false),
  },
  (t) => [
    index('boards_by_monitor').on(t.monitorId),
    unique('board_monitor_code').on(t.monitorId, t.code),
  ],
)

/** User-owned physical unit: points at a catalog monitor model + custom label */
export const userMonitors = convexTable(
  'userMonitors',
  {
    userId: id('user').notNull(),
    catalogMonitorId: id('monitors').notNull(),
    displayName: text().notNull(),
    createdAt: timestamp().notNull().defaultNow(),
  },
  (t) => [index('user_monitors_by_user').on(t.userId)],
)

/** Sony / vendor catalog line: shared across many board placements */
export const parts = convexTable(
  'parts',
  {
    /** Sony service manual Part No. (e.g. 1-215-882-00) */
    partNumber: text().notNull(),
    kind: text().notNull(),
    nominalDisplay: text(),
    capacitancePicofarads: integer(),
    resistanceMilliohms: integer(),
    tolerancePercentMillis: integer(),
    voltageRating: text(),
    esrLimitMicroohms: integer(),
    source: text(),
    datasheetUrl: text(),
    /** Owner-maintained links to distributors (DigiKey SKU, etc.); see `convex/lib/supplierRefs.ts` */
    supplierRefs: json(),
  },
  (t) => [unique('parts_part_number').on(t.partNumber)],
)

/** One BOM slot: board + ref des (+ applicability); points at a catalog part */
export const boardPlacements = convexTable(
  'boardPlacements',
  {
    boardId: id('boards').notNull(),
    refDes: text().notNull(),
    applicability: text().notNull().default('all_d24'),
    partId: id('parts').notNull(),
    notes: text(),
  },
  (t) => [
    index('board_placements_by_board').on(t.boardId),
    unique('placement_board_ref_app').on(t.boardId, t.refDes, t.applicability),
  ],
)

export const measurementSessions = convexTable(
  'measurementSessions',
  {
    userId: id('user').notNull(),
    userMonitorId: id('userMonitors').notNull(),
    title: text().notNull(),
    createdAt: timestamp().notNull().defaultNow(),
  },
  (t) => [
    index('sessions_by_user').on(t.userId),
    index('sessions_by_user_monitor').on(t.userMonitorId),
  ],
)

export const componentMeasurements = convexTable(
  'componentMeasurements',
  {
    userId: id('user').notNull(),
    /** Board placement id (URLs use `/components/$id` with this id) */
    placementId: id('boardPlacements').notNull(),
    sessionId: id('measurementSessions'),
    measurementKind: text().notNull(),
    /** e.g. { type: \"capacitance\", picofarads: 47000000 } */
    value: json().notNull(),
    temperatureC: integer(),
    instrument: text(),
    notes: text(),
    createdAt: timestamp().notNull().defaultNow(),
    /** When set, row is hidden from UI and “latest” queries but kept for audit. */
    deletedAt: timestamp(),
  },
  (t) => [
    index('meas_by_user').on(t.userId),
    index('meas_by_placement').on(t.placementId),
    index('meas_by_session').on(t.sessionId),
  ],
)

const tables = {
  user,
  session,
  account,
  verification,
  jwks,
  monitors,
  boards,
  userMonitors,
  parts,
  boardPlacements,
  measurementSessions,
  componentMeasurements,
}

export default defineSchema(tables, { strict: false })

export const relations = defineRelations(tables, (r) => ({
  user: {
    sessions: r.many.session(),
    accounts: r.many.account(),
    userMonitors: r.many.userMonitors(),
    measurementSessions: r.many.measurementSessions(),
    componentMeasurements: r.many.componentMeasurements(),
  },
  session: {
    user: r.one.user({ from: r.session.userId, to: r.user.id }),
  },
  account: {
    user: r.one.user({ from: r.account.userId, to: r.user.id }),
  },
  monitors: {
    boards: r.many.boards(),
    userMonitors: r.many.userMonitors(),
  },
  boards: {
    monitor: r.one.monitors({ from: r.boards.monitorId, to: r.monitors.id }),
    boardPlacements: r.many.boardPlacements(),
  },
  userMonitors: {
    user: r.one.user({ from: r.userMonitors.userId, to: r.user.id }),
    catalogMonitor: r.one.monitors({
      from: r.userMonitors.catalogMonitorId,
      to: r.monitors.id,
    }),
    measurementSessions: r.many.measurementSessions(),
  },
  parts: {
    boardPlacements: r.many.boardPlacements(),
  },
  boardPlacements: {
    board: r.one.boards({ from: r.boardPlacements.boardId, to: r.boards.id }),
    part: r.one.parts({ from: r.boardPlacements.partId, to: r.parts.id }),
    measurements: r.many.componentMeasurements(),
  },
  measurementSessions: {
    user: r.one.user({ from: r.measurementSessions.userId, to: r.user.id }),
    userMonitor: r.one.userMonitors({
      from: r.measurementSessions.userMonitorId,
      to: r.userMonitors.id,
    }),
    measurements: r.many.componentMeasurements(),
  },
  componentMeasurements: {
    user: r.one.user({ from: r.componentMeasurements.userId, to: r.user.id }),
    placement: r.one.boardPlacements({
      from: r.componentMeasurements.placementId,
      to: r.boardPlacements.id,
    }),
    session: r.one.measurementSessions({
      from: r.componentMeasurements.sessionId,
      to: r.measurementSessions.id,
    }),
  },
}))

export { tables }
