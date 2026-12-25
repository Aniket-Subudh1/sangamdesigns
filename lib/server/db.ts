import "server-only";
import { type ClientSession, type Collection, type Db, MongoClient, ObjectId } from "mongodb";
import type {
  ActivityDoc,
  CategoryDoc,
  CreditDoc,
  CustomerDoc,
  EnquiryDoc,
  ExpenseDoc,
  GalleryDoc,
  MediaDoc,
  OrderDoc,
  ProductDoc,
  RateLimitDoc,
  RequestDoc,
  RequestPhotoDoc,
  SessionDoc,
  SettingDoc,
  StockMoveDoc,
  UserDoc,
} from "./docs";

export type Tx = ClientSession | undefined;

/** Every database this app may use starts with this name. */
const DB_PREFIX = "sangamdesigns";

const cached = globalThis as typeof globalThis & { __sangamMongo?: Promise<MongoClient> };

/** False until MONGODB_URI is set; the shop then runs on the built-in seed data. */
export function isDbConfigured() {
  return Boolean(process.env.MONGODB_URI);
}

/**
 * Opening a connection takes about 300 ms, so a server that stays running keeps
 * enough ready for one page. On Vercel many short-lived copies run side by side,
 * and each would hold its own, so there connections open only when needed. The
 * same goes for a build, which reads the shop from several processes at once.
 */
const READY_CONNECTIONS = process.env.VERCEL || process.env.NEXT_PHASE === "phase-production-build" ? 0 : 8;

export function getClient() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI is not set.");
  cached.__sangamMongo ??= new MongoClient(uri, { appName: "sangamdesigns", minPoolSize: READY_CONNECTIONS, maxPoolSize: 10, serverSelectionTimeoutMS: 10_000, socketTimeoutMS: 30_000 })
    .connect()
    .catch((error) => {
      cached.__sangamMongo = undefined;
      throw error;
    });
  return cached.__sangamMongo;
}

/**
 * The cluster is shared with other projects and its connection string can name
 * one of their databases, so ours is always chosen explicitly and checked.
 */
export async function getDb(): Promise<Db> {
  const name = process.env.MONGODB_DB;
  if (!name) throw new Error("MONGODB_DB is not set. Set it to sangamdesigns.");
  if (!name.startsWith(DB_PREFIX)) throw new Error(`MONGODB_DB must start with "${DB_PREFIX}" so other projects' data is never touched.`);
  return (await getClient()).db(name);
}

export type Collections = {
  products: Collection<ProductDoc>;
  categories: Collection<CategoryDoc>;
  gallery: Collection<GalleryDoc>;
  settings: Collection<SettingDoc>;
  orders: Collection<OrderDoc>;
  requests: Collection<RequestDoc>;
  requestPhotos: Collection<RequestPhotoDoc>;
  credits: Collection<CreditDoc>;
  customers: Collection<CustomerDoc>;
  enquiries: Collection<EnquiryDoc>;
  expenses: Collection<ExpenseDoc>;
  stockMoves: Collection<StockMoveDoc>;
  users: Collection<UserDoc>;
  sessions: Collection<SessionDoc>;
  rateLimits: Collection<RateLimitDoc>;
  activity: Collection<ActivityDoc>;
  media: Collection<MediaDoc>;
  counters: Collection<{ _id: string; value: number }>;
};

export async function collections(): Promise<Collections> {
  const db = await getDb();
  return {
    products: db.collection("products"),
    categories: db.collection("categories"),
    gallery: db.collection("gallery"),
    settings: db.collection("settings"),
    orders: db.collection("orders"),
    requests: db.collection("requests"),
    requestPhotos: db.collection("requestPhotos"),
    credits: db.collection("credits"),
    customers: db.collection("customers"),
    enquiries: db.collection("enquiries"),
    expenses: db.collection("expenses"),
    stockMoves: db.collection("stockMoves"),
    users: db.collection("users"),
    sessions: db.collection("sessions"),
    rateLimits: db.collection("rateLimits"),
    activity: db.collection("activity"),
    media: db.collection("media"),
    counters: db.collection("counters"),
  };
}

export function newId() {
  return new ObjectId().toHexString();
}

/** Runs `work` as one all-or-nothing database transaction. */
export async function inTransaction<T>(work: (tx: ClientSession) => Promise<T>): Promise<T> {
  const client = await getClient();
  return client.withSession((session) => session.withTransaction(() => work(session)));
}

export async function ensureIndexes() {
  const c = await collections();
  await Promise.all([
    c.products.createIndex({ slug: 1 }, { unique: true }),
    c.products.createIndex({ category: 1 }),
    c.orders.createIndex({ number: 1 }, { unique: true }),
    c.orders.createIndex({ token: 1 }, { unique: true }),
    c.orders.createIndex({ placedAt: -1 }),
    c.orders.createIndex({ status: 1, placedAt: -1 }),
    c.orders.createIndex({ customerId: 1 }),
    c.requests.createIndex({ orderId: 1 }, { name: "one_open_per_order", unique: true, partialFilterExpression: { open: true } }),
    c.requests.createIndex({ orderId: 1, createdAt: -1 }),
    c.requests.createIndex({ status: 1, createdAt: -1 }),
    c.requests.createIndex({ createdAt: -1 }),
    c.requestPhotos.createIndex({ orderId: 1 }),
    /* Photos added to a return that was never sent are deleted after a day. */
    c.requestPhotos.createIndex({ createdAt: 1 }, { expireAfterSeconds: 86_400, partialFilterExpression: { requestId: { $type: "null" } } }),
    c.credits.createIndex({ code: 1 }, { unique: true }),
    c.credits.createIndex({ customerId: 1 }),
    c.customers.createIndex({ phoneKey: 1 }, { unique: true, partialFilterExpression: { phoneKey: { $type: "string" } } }),
    c.customers.createIndex({ email: 1 }),
    c.enquiries.createIndex({ status: 1, createdAt: -1 }),
    c.expenses.createIndex({ date: -1 }),
    c.stockMoves.createIndex({ at: -1 }),
    c.stockMoves.createIndex({ productId: 1, at: -1 }),
    c.users.createIndex({ email: 1 }, { unique: true }),
    c.sessions.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    c.sessions.createIndex({ userId: 1 }),
    c.rateLimits.createIndex({ resetAt: 1 }, { expireAfterSeconds: 0 }),
    c.activity.createIndex({ at: -1 }),
    c.media.createIndex({ source: 1 }, { unique: true, partialFilterExpression: { source: { $type: "string" } } }),
  ]);
}
