import { useState } from "react";

const sections = [
  {
    id: "setup",
    title: "1. Setup & Connection",
    emoji: "🔌",
    color: "#00d4aa",
    topics: [
      {
        title: "Installing & Connecting",
        explanation:
          "Mongoose is an ODM (Object Document Mapper) for MongoDB. It adds schema validation, middleware, and query helpers on top of the raw MongoDB driver.",
        code: `// Install
npm install mongoose

// connect.js
const mongoose = require('mongoose');

// Basic connection
await mongoose.connect('mongodb://localhost:27017/mydb');

// With options (production-ready)
await mongoose.connect(process.env.MONGO_URI, {
  serverSelectionTimeoutMS: 5000,
  socketTimeoutMS: 45000,
});

// Connection events
mongoose.connection.on('connected', () => console.log('✅ Connected'));
mongoose.connection.on('error', (err) => console.log('❌ Error:', err));
mongoose.connection.on('disconnected', () => console.log('🔌 Disconnected'));

// Graceful shutdown
process.on('SIGINT', async () => {
  await mongoose.connection.close();
  process.exit(0);
});`,
        nuance:
          "💡 Always use environment variables for connection strings. Never hardcode credentials. Use a single connection file and import it — Mongoose caches the connection automatically.",
      },
      {
        title: "Defining Schemas",
        explanation:
          "A Schema defines the shape of documents in your MongoDB collection. Think of it as a blueprint.",
        code: `const { Schema, model } = require('mongoose');

// Basic schema
const userSchema = new Schema({
  name:     { type: String, required: true, trim: true },
  email:    { type: String, required: true, unique: true, lowercase: true },
  age:      { type: Number, min: 0, max: 120 },
  role:     { type: String, enum: ['user', 'admin'], default: 'user' },
  tags:     [String],                        // Array of strings
  address: {                                  // Nested object
    city:   String,
    zip:    String,
  },
  createdAt: { type: Date, default: Date.now },
  isActive:  { type: Boolean, default: true },
});

// Export the model
const User = model('User', userSchema);
module.exports = User;`,
        nuance:
          "💡 The first arg to model() is the model name — Mongoose auto-pluralizes it to find/create the collection ('User' → 'users'). To override: model('User', schema, 'myCustomCollection')",
      },
      {
        title: "Schema Types & Validators",
        explanation:
          "Mongoose supports rich schema types with built-in and custom validators.",
        code: `const productSchema = new Schema({
  // Built-in validators
  name: {
    type: String,
    required: [true, 'Product name is required'], // Custom error message
    minlength: [3, 'Name too short'],
    maxlength: 100,
  },

  price: {
    type: Number,
    required: true,
    min: [0, 'Price cannot be negative'],
  },

  sku: {
    type: String,
    unique: true,
    match: [/^[A-Z]{3}-\d{4}$/, 'SKU must be like ABC-1234'], // Regex
  },

  // Custom validator
  discount: {
    type: Number,
    validate: {
      validator: (v) => v >= 0 && v <= 100,
      message: (props) => \`\${props.value} is not a valid discount (0-100)\`,
    },
  },

  // Virtual (not stored in DB, computed)
  // Added separately: productSchema.virtual('finalPrice')...
});

// Custom instance method
productSchema.methods.applyDiscount = function() {
  return this.price * (1 - this.discount / 100);
};

// Static method (on the Model)
productSchema.statics.findBySku = function(sku) {
  return this.findOne({ sku });
};`,
        nuance:
          "💡 unique: true in schema creates a MongoDB index, not a Mongoose validator — so duplicate key errors come as MongoServerError (code 11000), not a Mongoose ValidationError. Handle them separately!",
      },
    ],
  },
  {
    id: "create",
    title: "2. Creating Documents",
    emoji: "✍️",
    color: "#ff6b6b",
    topics: [
      {
        title: "save() vs create() vs insertMany()",
        explanation:
          "Three ways to insert documents — each with different use cases.",
        code: `const User = require('./models/User');

// ── Method 1: new + save() ──────────────────────────
// Best when you need to run instance methods or middleware before saving
const user = new User({ name: 'Alice', email: 'alice@example.com' });
user.name = user.name.toUpperCase(); // mutate before save
const saved = await user.save();
// Returns the saved document with _id populated

// ── Method 2: Model.create() ───────────────────────
// Shorthand — creates + saves in one step
const user2 = await User.create({
  name: 'Bob',
  email: 'bob@example.com',
  age: 25,
});

// Create multiple at once
const [u1, u2] = await User.create([
  { name: 'Carol', email: 'carol@test.com' },
  { name: 'Dave',  email: 'dave@test.com' },
]);

// ── Method 3: insertMany() ─────────────────────────
// Best for bulk inserts — MUCH faster, but skips middleware
const result = await User.insertMany([
  { name: 'Eve',   email: 'eve@test.com' },
  { name: 'Frank', email: 'frank@test.com' },
], { ordered: false }); // ordered:false = continue on error
console.log(result.insertedCount); // 2`,
        nuance:
          "💡 insertMany() bypasses Mongoose middleware (pre/post save hooks) and validators by default. Pass { runValidators: true } for validation. Use create() when you need hooks to fire.",
      },
      {
        title: "Handling Save Errors",
        explanation:
          "Always handle the two main error types: ValidationError and duplicate key errors.",
        code: `const saveUser = async (data) => {
  try {
    const user = await User.create(data);
    return user;
  } catch (err) {
    // Validation errors (schema violations)
    if (err.name === 'ValidationError') {
      const messages = Object.values(err.errors).map(e => e.message);
      throw new Error('Validation failed: ' + messages.join(', '));
    }

    // Duplicate key (unique constraint)
    if (err.code === 11000) {
      const field = Object.keys(err.keyValue)[0];
      throw new Error(\`\${field} '\${err.keyValue[field]}' already exists\`);
    }

    throw err; // Unknown error — re-throw
  }
};`,
        nuance:
          "💡 err.code === 11000 is the MongoDB duplicate key error code. err.keyValue tells you exactly which field and value caused the conflict. Always distinguish these from ValidationErrors in your error handler.",
      },
    ],
  },
  {
    id: "read",
    title: "3. Reading — Queries",
    emoji: "🔍",
    color: "#4ecdc4",
    topics: [
      {
        title: "find, findOne, findById",
        explanation:
          "The most common read operations. Mongoose queries are NOT Promises by default — they're thenables (Query objects). Always await them.",
        code: `// ── find() — returns array (empty [] if none) ──────
const allUsers = await User.find();
const admins   = await User.find({ role: 'admin' });

// Select only specific fields (projection)
const names = await User.find({}, 'name email'); // include
const noPass = await User.find({}, '-password');  // exclude with -

// ── findOne() — returns first match or null ─────────
const alice = await User.findOne({ email: 'alice@example.com' });
if (!alice) throw new Error('User not found');

// ── findById() — shorthand for findOne({ _id: id }) ─
const user = await User.findById('64ab12cd...');
// Same as: User.findOne({ _id: '64ab12cd...' })

// ── Chaining query methods ──────────────────────────
const results = await User
  .find({ isActive: true })
  .select('name email age')     // fields to return
  .sort({ age: -1 })            // -1 = desc, 1 = asc
  .limit(10)                    // max 10 results
  .skip(20)                     // pagination offset
  .lean();                      // return plain JS objects (faster!)`,
        nuance:
          "💡 .lean() is a performance game-changer. It returns plain JS objects instead of full Mongoose documents — no getters, setters, or methods. Use it for read-only operations where you don't need to call .save().",
      },
      {
        title: "Query Operators",
        explanation:
          "MongoDB's powerful comparison, logical, and array operators — all usable in Mongoose.",
        code: `// ── Comparison Operators ───────────────────────────
await User.find({ age: { $gt: 18 } });           // greater than
await User.find({ age: { $gte: 18, $lte: 65 } }); // range
await User.find({ role: { $in: ['admin','mod'] }}); // in array
await User.find({ role: { $nin: ['banned'] } });    // not in
await User.find({ bio: { $exists: true } });        // field exists
await User.find({ bio: { $ne: null } });            // not equal

// ── Logical Operators ───────────────────────────────
await User.find({ $and: [{ age: { $gte: 18 } }, { isActive: true }] });
await User.find({ $or: [{ role: 'admin' }, { age: { $lt: 13 } }] });
await User.find({ $nor: [{ isActive: false }, { role: 'banned' }] });

// ── String / Regex ──────────────────────────────────
await User.find({ name: /alice/i });              // regex (case-insensitive)
await User.find({ name: { $regex: 'ali', $options: 'i' } });
await User.find({ email: { $regex: /@gmail\\.com$/ } }); // ends with

// ── Array Operators ─────────────────────────────────
await User.find({ tags: 'nodejs' });              // array contains value
await User.find({ tags: { $all: ['node','mongo'] } }); // has ALL
await User.find({ tags: { $size: 3 } });          // array of length 3
await User.find({ 'tags.0': 'nodejs' });          // first element equals

// ── Nested Fields ───────────────────────────────────
await User.find({ 'address.city': 'Mumbai' });    // dot notation`,
        nuance:
          "💡 For text search, use MongoDB text indexes: schema.index({ name: 'text', bio: 'text' }) then User.find({ $text: { $search: 'alice' } }). Much more powerful than regex for full-text search.",
      },
      {
        title: "Pagination Pattern",
        explanation:
          "The right way to paginate — using skip/limit for offset pagination, or cursor-based for large datasets.",
        code: `// ── Offset Pagination (simple, works for most cases) ─
const paginate = async (page = 1, limit = 10, filter = {}) => {
  const skip = (page - 1) * limit;

  const [docs, total] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    User.countDocuments(filter),
  ]);

  return {
    docs,
    total,
    page,
    pages: Math.ceil(total / limit),
    hasNext: page * limit < total,
    hasPrev: page > 1,
  };
};

const result = await paginate(2, 10, { isActive: true });

// ── Cursor-based Pagination (for large/real-time data) ─
// Use the last document's _id as cursor
const getNextPage = async (lastId, limit = 10) => {
  const query = lastId ? { _id: { $gt: lastId } } : {};
  return User.find(query).sort({ _id: 1 }).limit(limit).lean();
};`,
        nuance:
          "💡 skip() becomes slow on huge datasets (MongoDB still scans skipped docs). For collections with millions of docs, always use cursor-based pagination. For small/medium datasets, offset pagination is fine.",
      },
    ],
  },
  {
    id: "update",
    title: "4. Updating Documents",
    emoji: "✏️",
    color: "#f7dc6f",
    topics: [
      {
        title: "Update Methods Compared",
        explanation:
          "Mongoose has many update methods. Knowing which one to use is key.",
        code: `// ── findByIdAndUpdate ──────────────────────────────
// Returns OLD doc by default. Use { new: true } for updated doc.
const updated = await User.findByIdAndUpdate(
  id,
  { $set: { name: 'Alice Updated', age: 30 } },
  { new: true, runValidators: true }  // ALWAYS add these options
);

// ── findOneAndUpdate ────────────────────────────────
const user = await User.findOneAndUpdate(
  { email: 'alice@example.com' },     // filter
  { $set: { isActive: false } },      // update
  { new: true }
);

// ── updateOne — updates first match, no doc returned ─
const res = await User.updateOne(
  { _id: id },
  { $set: { name: 'Bob' } }
);
console.log(res.modifiedCount); // 0 or 1

// ── updateMany — updates all matches ───────────────
const res2 = await User.updateMany(
  { role: 'user' },
  { $set: { tier: 'free' } }
);
console.log(res2.modifiedCount); // n docs updated

// ── replaceOne — replaces ENTIRE document (dangerous!) ─
await User.replaceOne({ _id: id }, { name: 'New', email: 'new@new.com' });`,
        nuance:
          "💡 NEVER forget runValidators: true with update operations. By default, Mongoose skips schema validation on updates — a nasty gotcha. Also, findByIdAndUpdate bypasses pre('save') hooks. Use save() if you need hooks.",
      },
      {
        title: "Update Operators (The Power Moves)",
        explanation:
          "MongoDB's update operators let you modify documents without loading them into memory first — much more efficient.",
        code: `// $set — set specific fields
await User.updateOne({ _id: id }, { $set: { name: 'Alice', age: 25 } });

// $unset — remove fields
await User.updateOne({ _id: id }, { $unset: { bio: '' } });

// $inc — increment/decrement numbers
await User.updateOne({ _id: id }, { $inc: { loginCount: 1, credits: -5 } });

// $push — add to array
await User.updateOne({ _id: id }, { $push: { tags: 'nodejs' } });

// $addToSet — add to array only if NOT already present (like a set)
await User.updateOne({ _id: id }, { $addToSet: { tags: 'nodejs' } });

// $pull — remove from array by value
await User.updateOne({ _id: id }, { $pull: { tags: 'nodejs' } });

// $pop — remove first (-1) or last (1) element of array
await User.updateOne({ _id: id }, { $pop: { tags: 1 } });

// Combine operators
await User.updateOne(
  { _id: id },
  {
    $set:  { lastLogin: new Date() },
    $inc:  { loginCount: 1 },
    $push: { loginHistory: { date: new Date(), ip: '1.2.3.4' } },
  }
);

// upsert — update if exists, insert if not
await User.updateOne(
  { email: 'new@test.com' },
  { $set: { name: 'New User' } },
  { upsert: true }
);`,
        nuance:
          "💡 $addToSet is your best friend for tags, categories, and roles — it guarantees uniqueness in arrays without loading the document. Combining $set, $inc, $push in one updateOne() is atomic and extremely efficient.",
      },
    ],
  },
  {
    id: "delete",
    title: "5. Deleting Documents",
    emoji: "🗑️",
    color: "#e74c3c",
    topics: [
      {
        title: "Delete Methods",
        explanation: "Know when to use hard delete vs soft delete.",
        code: `// ── Hard Delete ────────────────────────────────────

// findByIdAndDelete — returns deleted doc
const deleted = await User.findByIdAndDelete(id);
if (!deleted) throw new Error('User not found');

// deleteOne — returns { deletedCount: 0|1 }
const res = await User.deleteOne({ email: 'alice@test.com' });

// deleteMany — bulk delete
const res2 = await User.deleteMany({ isActive: false });
console.log(res2.deletedCount); // how many removed

// ── Soft Delete Pattern (BETTER for production) ──────
// Don't actually delete — just mark as deleted
const softDeleteSchema = new Schema({
  name: String,
  deletedAt: { type: Date, default: null }, // null = active
});

// Soft delete
await User.updateOne({ _id: id }, { $set: { deletedAt: new Date() } });

// Restore
await User.updateOne({ _id: id }, { $set: { deletedAt: null } });

// Always filter out soft-deleted docs
const activeUsers = await User.find({ deletedAt: null });

// Use a pre-query hook to auto-filter (advanced)
softDeleteSchema.pre(/^find/, function() {
  this.where({ deletedAt: null }); // auto-applied to all finds!
});`,
        nuance:
          "💡 In production, almost always prefer soft delete. Hard deletes are irreversible and can break foreign key references in other collections. Soft delete lets you recover data and audit history.",
      },
    ],
  },
  {
    id: "populate",
    title: "6. Relationships & Populate",
    emoji: "🔗",
    color: "#9b59b6",
    topics: [
      {
        title: "Referencing & Populating",
        explanation:
          "Mongoose's populate() replaces ObjectId references with the actual documents — like a JOIN in SQL.",
        code: `// ── Define schemas with references ─────────────────
const postSchema = new Schema({
  title:   String,
  author:  { type: Schema.Types.ObjectId, ref: 'User' }, // reference
  tags:    [{ type: Schema.Types.ObjectId, ref: 'Tag' }], // array ref
});

// ── Basic populate ──────────────────────────────────
const post = await Post.findById(id).populate('author');
// author is now the full User document, not just the ObjectId

// ── Select specific fields from populated doc ───────
const post2 = await Post.findById(id).populate('author', 'name email -_id');

// ── Populate multiple fields ─────────────────────────
const post3 = await Post
  .findById(id)
  .populate('author', 'name')
  .populate('tags', 'name color');

// ── Nested populate (populate inside populated doc) ──
const post4 = await Post.findById(id).populate({
  path: 'author',
  select: 'name',
  populate: {           // populate author's company too
    path: 'company',
    select: 'name logo',
  },
});

// ── Populate with filter ─────────────────────────────
const post5 = await Post.findById(id).populate({
  path: 'comments',
  match: { approved: true },  // only approved comments
  options: { limit: 5, sort: { createdAt: -1 } },
});`,
        nuance:
          "💡 populate() does a SEPARATE query behind the scenes — it's not a real JOIN. For very large datasets, consider embedding documents instead, or use MongoDB's $lookup in aggregation for a single-query join.",
      },
    ],
  },
  {
    id: "aggregation",
    title: "7. Aggregation Pipeline",
    emoji: "⚡",
    color: "#e67e22",
    topics: [
      {
        title: "Aggregation Basics",
        explanation:
          "The aggregation pipeline is MongoDB's most powerful feature — it lets you transform, filter, group, and analyze data in complex ways.",
        code: `// Pipeline = array of stages, each transforms the data

// ── Example: Sales analytics ─────────────────────────
const stats = await Order.aggregate([
  // Stage 1: $match — filter (like find())
  { $match: { status: 'completed', createdAt: { $gte: new Date('2024-01-01') } } },

  // Stage 2: $group — group and compute aggregates
  {
    $group: {
      _id: '$userId',             // group by userId
      totalSpent: { $sum: '$amount' },
      orderCount: { $count: {} },
      avgOrder:   { $avg: '$amount' },
      lastOrder:  { $max: '$createdAt' },
    },
  },

  // Stage 3: $lookup — JOIN another collection
  {
    $lookup: {
      from: 'users',              // collection to join
      localField: '_id',          // our field
      foreignField: '_id',        // their field
      as: 'userInfo',             // output array field
    },
  },

  // Stage 4: $unwind — flatten the array to objects
  { $unwind: '$userInfo' },

  // Stage 5: $project — shape the output
  {
    $project: {
      _id: 0,
      name:       '$userInfo.name',
      email:      '$userInfo.email',
      totalSpent: 1,
      orderCount: 1,
      avgOrder:   { $round: ['$avgOrder', 2] },
    },
  },

  // Stage 6: $sort
  { $sort: { totalSpent: -1 } },

  // Stage 7: $limit
  { $limit: 10 },
]);`,
        nuance:
          "💡 Always put $match and $limit FIRST in the pipeline — they reduce the dataset early and make everything after it faster. A $match after $group means you're sorting/grouping all data first — very slow on large collections.",
      },
      {
        title: "Advanced Aggregation",
        explanation:
          "Power features: $facet for multi-dimensional analytics, $bucket for histograms, $addFields for computed fields.",
        code: `// $facet — run multiple aggregations in parallel (great for dashboards)
const dashboard = await Product.aggregate([
  { $match: { isActive: true } },
  {
    $facet: {
      byCategory: [
        { $group: { _id: '$category', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ],
      priceStats: [
        { $group: {
          _id: null,
          min: { $min: '$price' },
          max: { $max: '$price' },
          avg: { $avg: '$price' },
        }},
      ],
      priceHistogram: [
        { $bucket: {
          groupBy: '$price',
          boundaries: [0, 50, 100, 500, 1000],
          default: '1000+',
          output: { count: { $sum: 1 } },
        }},
      ],
    },
  },
]);

// $addFields — add computed fields without changing other fields
const enriched = await User.aggregate([
  {
    $addFields: {
      fullName:   { $concat: ['$firstName', ' ', '$lastName'] },
      ageGroup:   {
        $switch: {
          branches: [
            { case: { $lt: ['$age', 18] }, then: 'minor' },
            { case: { $lt: ['$age', 65] }, then: 'adult' },
          ],
          default: 'senior',
        },
      },
    },
  },
]);`,
        nuance:
          "💡 $facet is incredibly powerful for dashboards — instead of 5 separate queries, you do 1 aggregation that runs multiple sub-pipelines in parallel. Huge performance win.",
      },
    ],
  },
  {
    id: "middleware",
    title: "8. Middleware & Hooks",
    emoji: "🪝",
    color: "#1abc9c",
    topics: [
      {
        title: "Pre & Post Hooks",
        explanation:
          "Mongoose middleware (hooks) let you run code before/after operations — perfect for hashing passwords, logging, cascading deletes, etc.",
        code: `const bcrypt = require('bcrypt');

// ── pre('save') — runs before .save() ──────────────
userSchema.pre('save', async function(next) {
  // 'this' = the document being saved
  if (!this.isModified('password')) return next(); // skip if not changed
  this.password = await bcrypt.hash(this.password, 12);
  next();
});

// ── post('save') — runs after .save() ──────────────
userSchema.post('save', function(doc, next) {
  console.log(\`User \${doc.name} was saved with id \${doc._id}\`);
  next();
});

// ── pre('find') — modify queries before execution ──
userSchema.pre(/^find/, function(next) {
  // 'this' = the Query object
  this.find({ isActive: { $ne: false } }); // auto-filter inactive
  this.start = Date.now();
  next();
});

// ── post('find') — after find queries ──────────────
userSchema.post(/^find/, function(docs, next) {
  console.log(\`Query took \${Date.now() - this.start}ms\`);
  next();
});

// ── Cascade delete (pre deleteOne) ─────────────────
userSchema.pre('deleteOne', { document: true }, async function(next) {
  // Delete all posts when user is deleted
  await Post.deleteMany({ author: this._id });
  await Comment.deleteMany({ user: this._id });
  next();
});

// ── pre('validate') — before validation ────────────
userSchema.pre('validate', function(next) {
  if (this.role === 'admin' && !this.adminCode) {
    this.invalidate('adminCode', 'Admin code is required');
  }
  next();
});`,
        nuance:
          "💡 Pre hooks receive next() — you MUST call it or the operation hangs forever. In async hooks, throw an error instead of calling next(err). Also note: update hooks (pre findOneAndUpdate) have 'this' as the Query, not the document.",
      },
    ],
  },
  {
    id: "indexes",
    title: "9. Indexes & Performance",
    emoji: "⚡",
    color: "#3498db",
    topics: [
      {
        title: "Creating & Using Indexes",
        explanation:
          "Indexes are the #1 performance optimization in MongoDB. Without them, every query does a full collection scan.",
        code: `// ── Single field index ─────────────────────────────
userSchema.index({ email: 1 });        // ascending
userSchema.index({ createdAt: -1 });   // descending

// ── Compound index ──────────────────────────────────
// Order matters! This index serves queries on { role },
// { role, age }, but NOT { age } alone
userSchema.index({ role: 1, age: -1 });

// ── Unique index ─────────────────────────────────────
userSchema.index({ email: 1 }, { unique: true });

// ── Sparse index (only indexes docs WHERE field exists) ─
userSchema.index({ googleId: 1 }, { sparse: true });

// ── TTL index (auto-delete after N seconds) ──────────
sessionSchema.index({ createdAt: 1 }, { expireAfterSeconds: 3600 }); // 1hr

// ── Text index (for full-text search) ────────────────
productSchema.index({ name: 'text', description: 'text' });
// Usage:
const results = await Product.find({ $text: { $search: 'bluetooth headphones' } });

// ── Partial index (only index docs matching filter) ──
userSchema.index(
  { email: 1 },
  { partialFilterExpression: { isActive: true } } // only index active users
);

// ── Check which index a query uses (in Mongo shell) ──
// db.users.find({ email: 'x' }).explain('executionStats')`,
        nuance:
          "💡 Too many indexes slow down writes — every write must update all indexes. Rule of thumb: index fields you query/sort/filter on frequently. Drop unused indexes. Use .explain() to verify your indexes are being hit.",
      },
    ],
  },
  {
    id: "transactions",
    title: "10. Transactions",
    emoji: "🔒",
    color: "#8e44ad",
    topics: [
      {
        title: "ACID Transactions",
        explanation:
          "MongoDB supports multi-document ACID transactions (requires replica set or Atlas). Use when you need all-or-nothing operations.",
        code: `// Transactions require a session
const transferMoney = async (fromId, toId, amount) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    // Debit sender
    const sender = await Account.findOneAndUpdate(
      { _id: fromId, balance: { $gte: amount } }, // ensure enough balance
      { $inc: { balance: -amount } },
      { new: true, session }  // ← pass session to every operation!
    );

    if (!sender) throw new Error('Insufficient balance');

    // Credit receiver
    await Account.findByIdAndUpdate(
      toId,
      { $inc: { balance: amount } },
      { session }
    );

    // Create transaction record
    await Transaction.create([{
      from: fromId,
      to: toId,
      amount,
      type: 'transfer',
    }], { session });

    // If all succeeded, commit
    await session.commitTransaction();
    console.log('✅ Transfer complete');

  } catch (err) {
    // If anything failed, rollback ALL changes
    await session.abortTransaction();
    console.error('❌ Transfer failed, rolled back:', err.message);
    throw err;

  } finally {
    session.endSession(); // always end the session
  }
};`,
        nuance:
          "💡 Transactions have performance overhead — only use them when you genuinely need atomicity across multiple documents/collections. For single-document updates, MongoDB is already atomic without transactions.",
      },
    ],
  },
  {
    id: "virtuals",
    title: "11. Virtuals & Methods",
    emoji: "🧬",
    color: "#27ae60",
    topics: [
      {
        title: "Virtuals, Methods & Statics",
        explanation:
          "Virtuals are computed properties not stored in DB. Methods are instance functions. Statics are model-level functions.",
        code: `const userSchema = new Schema({
  firstName: String,
  lastName:  String,
  birthDate: Date,
  salary:    Number,
});

// ── Virtual (computed, not stored) ──────────────────
userSchema.virtual('fullName').get(function() {
  return \`\${this.firstName} \${this.lastName}\`;
});

// Writable virtual
userSchema.virtual('fullName').set(function(name) {
  const [first, ...rest] = name.split(' ');
  this.firstName = first;
  this.lastName  = rest.join(' ');
});

// Age virtual
userSchema.virtual('age').get(function() {
  const today = new Date();
  const birth  = this.birthDate;
  return today.getFullYear() - birth.getFullYear();
});

// IMPORTANT: virtuals are not in JSON by default
userSchema.set('toJSON',   { virtuals: true });
userSchema.set('toObject', { virtuals: true });

// ── Instance Methods (on the document) ─────────────
userSchema.methods.comparePassword = async function(candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

userSchema.methods.generateAuthToken = function() {
  return jwt.sign({ id: this._id, role: this.role }, process.env.JWT_SECRET);
};

// Usage: const token = user.generateAuthToken();

// ── Statics (on the Model) ──────────────────────────
userSchema.statics.findByEmail = function(email) {
  return this.findOne({ email: email.toLowerCase() });
};

userSchema.statics.getActiveAdmins = function() {
  return this.find({ role: 'admin', isActive: true }).select('name email');
};

// Usage: const user = await User.findByEmail('alice@test.com');`,
        nuance:
          "💡 Virtuals are NOT queryable — you can't do User.find({ fullName: 'Alice B' }). They only exist on the document in memory. For queryable computed fields, store them in the DB and use pre-save hooks to compute them.",
      },
    ],
  },
  {
    id: "patterns",
    title: "12. Pro Patterns",
    emoji: "🏆",
    color: "#f39c12",
    topics: [
      {
        title: "Repository Pattern",
        explanation:
          "Wrap your Mongoose models in repository classes to keep your business logic separate from database logic.",
        code: `// userRepository.js — abstracts all DB operations
class UserRepository {
  async findById(id, options = {}) {
    const query = User.findById(id);
    if (options.select)   query.select(options.select);
    if (options.populate) query.populate(options.populate);
    if (options.lean)     query.lean();
    return query.exec();
  }

  async findPaginated({ page = 1, limit = 10, filter = {}, sort = {} }) {
    const skip = (page - 1) * limit;
    const [docs, total] = await Promise.all([
      User.find(filter).sort(sort).skip(skip).limit(limit).lean(),
      User.countDocuments(filter),
    ]);
    return { docs, total, pages: Math.ceil(total / limit) };
  }

  async create(data) {
    const user = new User(data);
    return user.save();
  }

  async update(id, data) {
    return User.findByIdAndUpdate(id, { $set: data }, {
      new: true,
      runValidators: true,
    }).lean();
  }

  async softDelete(id) {
    return User.findByIdAndUpdate(id,
      { $set: { deletedAt: new Date() } },
      { new: true }
    );
  }
}

module.exports = new UserRepository(); // singleton`,
        nuance:
          "💡 The Repository Pattern makes your code testable (you can mock the repository), and keeps controllers clean. It's also easier to swap MongoDB for another database later.",
      },
      {
        title: "Common Gotchas & Best Practices",
        explanation:
          "The mistakes everyone makes with Mongoose — learn them without pain.",
        code: `// ❌ GOTCHA 1: Forgetting await
const user = User.findById(id); // Returns a Query, not a doc!
const user2 = await User.findById(id); // ✅ correct

// ❌ GOTCHA 2: Mutating and not saving
const user = await User.findById(id);
user.name = 'Alice'; // mutated in memory
// FORGOT user.save() — not saved to DB!

// ❌ GOTCHA 3: No runValidators on update
await User.findByIdAndUpdate(id, { age: -5 }); // ❌ bypasses validation!
await User.findByIdAndUpdate(id, { age: -5 }, { runValidators: true }); // ✅

// ❌ GOTCHA 4: ObjectId comparison
const id1 = user._id;
const id2 = user._id;
id1 === id2; // false! Objects compared by reference
id1.equals(id2); // ✅ Use .equals() for ObjectId comparison
id1.toString() === id2.toString(); // ✅ Or convert to string

// ❌ GOTCHA 5: Storing passwords in plain text
// Always hash: pre('save') hook with bcrypt

// ✅ BEST PRACTICE: Use lean() for read-only queries
const users = await User.find().lean(); // 2-3x faster, plain objects

// ✅ BEST PRACTICE: countDocuments > deprecated count()
const total = await User.countDocuments({ isActive: true });

// ✅ BEST PRACTICE: Select only what you need
const user = await User.findById(id).select('name email role'); // don't fetch 50 fields if you need 3

// ✅ BEST PRACTICE: Use explain() to debug slow queries
const plan = await User.find({ email: 'x' }).explain('executionStats');
console.log(plan.executionStats.totalDocsExamined); // should be 1 with index`,
        nuance:
          "💡 The most common production issues: 1) Missing indexes causing full collection scans, 2) Forgetting runValidators, 3) N+1 query problem (use populate or aggregation), 4) Not handling 11000 duplicate key errors.",
      },
    ],
  },
];

export default function MongooseMastery() {
  const [activeSection, setActiveSection] = useState(0);
  const [activeTopic, setActiveTopic] = useState(0);
  const [copiedIndex, setCopiedIndex] = useState(null);

  const section = sections[activeSection];
  const topic = section.topics[activeTopic];

  const handleCopy = (code, idx) => {
    navigator.clipboard.writeText(code);
    setCopiedIndex(idx);
    setTimeout(() => setCopiedIndex(null), 1500);
  };

  return (
    <div
      style={{
        display: "flex",
        height: "100vh",
        background: "#0d1117",
        fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
        color: "#e6edf3",
        overflow: "hidden",
      }}
    >
      {/* Sidebar */}
      <div
        style={{
          width: "240px",
          minWidth: "240px",
          background: "#161b22",
          borderRight: "1px solid #30363d",
          overflowY: "auto",
          padding: "16px 0",
        }}
      >
        <div
          style={{
            padding: "0 16px 16px",
            borderBottom: "1px solid #30363d",
            marginBottom: "8px",
          }}
        >
          <div
            style={{
              fontSize: "11px",
              color: "#8b949e",
              letterSpacing: "1px",
              marginBottom: "4px",
            }}
          >
            MONGOOSE
          </div>
          <div style={{ fontSize: "16px", fontWeight: 700, color: "#58a6ff" }}>
            MASTERY GUIDE
          </div>
        </div>

        {sections.map((sec, i) => (
          <button
            key={sec.id}
            onClick={() => {
              setActiveSection(i);
              setActiveTopic(0);
            }}
            style={{
              display: "block",
              width: "100%",
              textAlign: "left",
              padding: "8px 16px",
              background:
                activeSection === i ? `${sec.color}15` : "transparent",
              border: "none",
              borderLeft:
                activeSection === i
                  ? `3px solid ${sec.color}`
                  : "3px solid transparent",
              color: activeSection === i ? sec.color : "#8b949e",
              fontSize: "12px",
              cursor: "pointer",
              transition: "all 0.15s",
              fontFamily: "inherit",
              lineHeight: "1.5",
            }}
          >
            <span style={{ marginRight: "8px" }}>{sec.emoji}</span>
            {sec.title}
          </button>
        ))}
      </div>

      {/* Main Content */}
      <div
        style={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
        }}
      >
        {/* Topic tabs */}
        <div
          style={{
            background: "#161b22",
            borderBottom: "1px solid #30363d",
            padding: "0 24px",
            display: "flex",
            gap: "4px",
            overflowX: "auto",
          }}
        >
          {section.topics.map((t, i) => (
            <button
              key={i}
              onClick={() => setActiveTopic(i)}
              style={{
                padding: "12px 16px",
                background: "transparent",
                border: "none",
                borderBottom:
                  activeTopic === i
                    ? `2px solid ${section.color}`
                    : "2px solid transparent",
                color: activeTopic === i ? "#e6edf3" : "#8b949e",
                fontSize: "12px",
                cursor: "pointer",
                fontFamily: "inherit",
                whiteSpace: "nowrap",
                transition: "all 0.15s",
              }}
            >
              {t.title}
            </button>
          ))}
        </div>

        {/* Content area */}
        <div style={{ flex: 1, overflowY: "auto", padding: "24px" }}>
          {/* Header */}
          <div style={{ marginBottom: "20px" }}>
            <div
              style={{
                display: "inline-block",
                background: `${section.color}20`,
                border: `1px solid ${section.color}40`,
                color: section.color,
                padding: "4px 10px",
                borderRadius: "4px",
                fontSize: "11px",
                letterSpacing: "1px",
                marginBottom: "8px",
              }}
            >
              {section.emoji} {section.title}
            </div>
            <h1
              style={{
                margin: "0 0 8px",
                fontSize: "20px",
                fontWeight: 700,
                color: "#e6edf3",
              }}
            >
              {topic.title}
            </h1>
            <p
              style={{
                margin: 0,
                color: "#8b949e",
                fontSize: "13px",
                lineHeight: "1.6",
                maxWidth: "700px",
              }}
            >
              {topic.explanation}
            </p>
          </div>

          {/* Code block */}
          <div
            style={{
              background: "#0d1117",
              border: "1px solid #30363d",
              borderRadius: "8px",
              overflow: "hidden",
              marginBottom: "16px",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                padding: "8px 16px",
                background: "#161b22",
                borderBottom: "1px solid #30363d",
              }}
            >
              <span
                style={{
                  color: "#8b949e",
                  fontSize: "11px",
                  letterSpacing: "0.5px",
                }}
              >
                JavaScript / Node.js
              </span>
              <button
                onClick={() =>
                  handleCopy(topic.code, `${activeSection}-${activeTopic}`)
                }
                style={{
                  background:
                    copiedIndex === `${activeSection}-${activeTopic}`
                      ? `${section.color}30`
                      : "#21262d",
                  border: `1px solid ${
                    copiedIndex === `${activeSection}-${activeTopic}`
                      ? section.color
                      : "#30363d"
                  }`,
                  color:
                    copiedIndex === `${activeSection}-${activeTopic}`
                      ? section.color
                      : "#8b949e",
                  padding: "4px 12px",
                  borderRadius: "4px",
                  fontSize: "11px",
                  cursor: "pointer",
                  fontFamily: "inherit",
                  transition: "all 0.2s",
                }}
              >
                {copiedIndex === `${activeSection}-${activeTopic}`
                  ? "✓ Copied!"
                  : "Copy"}
              </button>
            </div>
            <pre
              style={{
                margin: 0,
                padding: "20px",
                overflowX: "auto",
                fontSize: "12.5px",
                lineHeight: "1.7",
                color: "#e6edf3",
                whiteSpace: "pre",
              }}
            >
              <code
                dangerouslySetInnerHTML={{
                  __html: topic.code
                    .replace(
                      /\/\/ ──.*──+/g,
                      (m) => `<span style="color:#8b949e">${m}</span>`
                    )
                    .replace(
                      /(\/\/.*$)/gm,
                      (m) => `<span style="color:#8b949e">${m}</span>`
                    )
                    .replace(
                      /('.*?'|".*?"|`[\s\S]*?`)/g,
                      (m) => `<span style="color:#a5d6ff">${m}</span>`
                    )
                    .replace(
                      /\b(const|let|var|async|await|function|return|new|this|try|catch|throw|if|else|require|module|exports|class|import|from|of)\b/g,
                      (m) => `<span style="color:#ff7b72">${m}</span>`
                    )
                    .replace(
                      /\b(\d+)\b/g,
                      (m) => `<span style="color:#79c0ff">${m}</span>`
                    ),
                }}
              />
            </pre>
          </div>

          {/* Nuance callout */}
          <div
            style={{
              background: "#161b22",
              border: `1px solid ${section.color}40`,
              borderLeft: `3px solid ${section.color}`,
              borderRadius: "6px",
              padding: "14px 18px",
            }}
          >
            <p
              style={{
                margin: 0,
                fontSize: "13px",
                lineHeight: "1.7",
                color: "#c9d1d9",
              }}
            >
              {topic.nuance}
            </p>
          </div>

          {/* Navigation */}
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              marginTop: "24px",
              paddingTop: "16px",
              borderTop: "1px solid #21262d",
            }}
          >
            <button
              onClick={() => {
                if (activeTopic > 0) setActiveTopic((t) => t - 1);
                else if (activeSection > 0) {
                  setActiveSection((s) => s - 1);
                  setActiveTopic(sections[activeSection - 1].topics.length - 1);
                }
              }}
              disabled={activeSection === 0 && activeTopic === 0}
              style={{
                background: "#21262d",
                border: "1px solid #30363d",
                color: "#8b949e",
                padding: "8px 16px",
                borderRadius: "6px",
                fontSize: "12px",
                cursor: "pointer",
                fontFamily: "inherit",
                opacity: activeSection === 0 && activeTopic === 0 ? 0.4 : 1,
              }}
            >
              ← Previous
            </button>
            <span
              style={{
                color: "#8b949e",
                fontSize: "11px",
                alignSelf: "center",
              }}
            >
              {activeSection + 1}/{sections.length} • {activeTopic + 1}/
              {section.topics.length}
            </span>
            <button
              onClick={() => {
                if (activeTopic < section.topics.length - 1)
                  setActiveTopic((t) => t + 1);
                else if (activeSection < sections.length - 1) {
                  setActiveSection((s) => s + 1);
                  setActiveTopic(0);
                }
              }}
              disabled={
                activeSection === sections.length - 1 &&
                activeTopic === section.topics.length - 1
              }
              style={{
                background: section.color,
                border: "none",
                color: "#0d1117",
                padding: "8px 16px",
                borderRadius: "6px",
                fontSize: "12px",
                cursor: "pointer",
                fontFamily: "inherit",
                fontWeight: 700,
                opacity:
                  activeSection === sections.length - 1 &&
                  activeTopic === section.topics.length - 1
                    ? 0.4
                    : 1,
              }}
            >
              Next →
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
