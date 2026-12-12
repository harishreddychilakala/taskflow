const mongoose = require('mongoose');
const User = require('../../src/models/user.model');
const Project = require('../../src/models/project.model');
const Task = require('../../src/models/task.model');
const Issue = require('../../src/models/issue.model');
const Comment = require('../../src/models/comment.model');

const STORE = {
  User: [],
  Project: [],
  Task: [],
  Issue: [],
  Comment: [],
};

function newId() {
  return new mongoose.Types.ObjectId();
}

function toIdStr(val) {
  if (!val) return '';
  if (typeof val === 'string') return val;
  if (val._id) return val._id.toString();
  return val.toString();
}

function getByPath(obj, path) {
  return path.split('.').reduce((acc, part) => {
    if (acc === null || acc === undefined) return undefined;
    if (Array.isArray(acc)) {
      return acc.map((item) => (item ? item[part] : undefined));
    }
    return acc[part];
  }, obj);
}

function setByPath(obj, path, value) {
  const parts = path.split('.');
  let current = obj;
  for (const part of parts.slice(0, -1)) {
    if (!current[part] || typeof current[part] !== 'object') current[part] = {};
    current = current[part];
  }
  current[parts[parts.length - 1]] = value;
}

function matchesCondition(actual, expected) {
  if (expected instanceof RegExp) {
    return typeof actual === 'string' && expected.test(actual);
  }
  if (expected && typeof expected === 'object' && !(expected instanceof mongoose.Types.ObjectId) && !(expected instanceof Date)) {
    if ('$exists' in expected && (actual !== undefined) !== expected.$exists) return false;
    if ('$in' in expected) {
      const list = expected.$in.map((v) => toIdStr(v));
      if (Array.isArray(actual)) {
        return actual.some((a) => list.includes(toIdStr(a)));
      }
      return list.includes(toIdStr(actual));
    }
    if ('$lte' in expected && !(actual && new Date(actual) <= new Date(expected.$lte))) return false;
    if ('$gt' in expected && !(actual && new Date(actual) > new Date(expected.$gt))) return false;
    if ('$ne' in expected) {
      const neVal = expected.$ne === null ? null : toIdStr(expected.$ne);
      const actVal = actual === null || actual === undefined ? null : toIdStr(actual);
      if ('$lt' in expected) {
        return actVal !== neVal && actual && new Date(actual) < new Date(expected.$lt);
      }
      if (actVal === neVal) return false;
    }
    if ('$lt' in expected) {
      if (!(actual && new Date(actual) < new Date(expected.$lt))) return false;
    }
    return true;
  }

  if (Array.isArray(actual)) {
    return actual.some((item) => toIdStr(item) === toIdStr(expected));
  }
  if (expected === null) return actual === null || actual === undefined;
  return toIdStr(actual) === toIdStr(expected);
}

function matchesFilter(doc, filter = {}) {
  for (const [key, expected] of Object.entries(filter)) {
    if (key === '$or') {
      const anyMatch = expected.some((subFilter) => matchesFilter(doc, subFilter));
      if (!anyMatch) return false;
      continue;
    }
    const actual = getByPath(doc, key);
    if (!matchesCondition(actual, expected)) return false;
  }
  return true;
}

function clonePlain(val) {
  if (val === null || val === undefined) return val;
  if (val instanceof Date) return new Date(val.getTime());
  if (val instanceof mongoose.Types.ObjectId) return new mongoose.Types.ObjectId(val.toString());
  if (Array.isArray(val)) return val.map(clonePlain);
  if (typeof val === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(val)) {
      out[k] = clonePlain(v);
    }
    return out;
  }
  return val;
}

function selectFields(obj, selectSpec, modelName) {
  const copy = clonePlain(obj);
  if (modelName === 'User' && selectSpec !== '+passwordHash') {
    delete copy.passwordHash;
  }
  if (!selectSpec || selectSpec === '+passwordHash') return copy;

  const parts = selectSpec.split(/\s+/).filter(Boolean);
  const isExclusion = parts.every((p) => p.startsWith('-'));
  if (isExclusion) {
    for (const p of parts) delete copy[p.slice(1)];
    return copy;
  }
  const picked = { _id: copy._id };
  for (const p of parts) {
    const clean = p.replace(/^\+/, '');
    const rootField = clean.split('.')[0];
    if (rootField in copy) picked[rootField] = copy[rootField];
  }
  return picked;
}

function populateDoc(doc, populations = []) {
  if (!doc) return doc;
  const copy = clonePlain(doc);
  for (const { path, select } of populations) {
    if (path === 'members.user' && Array.isArray(copy.members)) {
      copy.members = copy.members.map((m) => {
        const user = STORE.User.find((u) => toIdStr(u._id) === toIdStr(m.user));
        return {
          ...m,
          user: user ? selectFields(user, select, 'User') : m.user,
        };
      });
    } else {
      const targetId = copy[path];
      if (!targetId) continue;
      let targetStore = null;
      if (['owner', 'assignee', 'reporter', 'resolvedBy', 'author'].includes(path)) {
        targetStore = 'User';
      } else if (path === 'project') {
        targetStore = 'Project';
      } else if (path === 'linkedTask') {
        targetStore = 'Task';
      }
      if (targetStore) {
        const found = STORE[targetStore].find((item) => toIdStr(item._id) === toIdStr(targetId));
        if (found) copy[path] = selectFields(found, select, targetStore);
      }
    }
  }
  return copy;
}

function wrapDoc(raw, modelName, { selectSpec, populations = [], lean = false } = {}) {
  if (!raw) return null;
  const base = lean ? clonePlain(raw) : populateDoc(raw, populations);
  const selected = selectFields(base, selectSpec, modelName);

  if (lean) return selected;

  const doc = { ...selected };
  doc.toJSON = () => {
    const json = clonePlain(doc);
    delete json.toJSON;
    delete json.save;
    if (modelName === 'User') {
      delete json.passwordHash;
      delete json.tokenVersion;
    }
    return json;
  };
  doc.save = async () => {
    const idx = STORE[modelName].findIndex((item) => toIdStr(item._id) === toIdStr(raw._id));
    const updated = clonePlain(doc);
    delete updated.toJSON;
    delete updated.save;
    updated.updatedAt = new Date();
    if (modelName === 'User' && raw.passwordHash && !updated.passwordHash) {
      updated.passwordHash = raw.passwordHash;
    }
    if (modelName === 'User' && updated.tokenVersion === undefined) {
      updated.tokenVersion = raw.tokenVersion || 0;
    }
    if (idx !== -1) STORE[modelName][idx] = updated;
    return wrapDoc(updated, modelName, { selectSpec, populations });
  };
  return doc;
}

class QueryBuilder {
  constructor(modelName, mode, filter) {
    this.modelName = modelName;
    this.mode = mode;
    this.filter = filter || {};
    this._select = null;
    this._sort = null;
    this._skip = 0;
    this._limit = null;
    this._populations = [];
    this._lean = false;
  }

  select(spec) {
    this._select = spec;
    return this;
  }

  sort(spec) {
    this._sort = spec;
    return this;
  }

  skip(n) {
    this._skip = n || 0;
    return this;
  }

  limit(n) {
    this._limit = n;
    return this;
  }

  populate(path, select) {
    this._populations.push({ path, select });
    return this;
  }

  session() {
    return this;
  }

  lean() {
    this._lean = true;
    return this;
  }

  _execute() {
    const rows = STORE[this.modelName].filter((d) => matchesFilter(d, this.filter));
    if (this.mode === 'delete') {
      if (rows.length === 0) return null;
      const index = STORE[this.modelName].indexOf(rows[0]);
      const [removed] = STORE[this.modelName].splice(index, 1);
      return wrapDoc(removed, this.modelName);
    }
    if (this.mode === 'one') {
      if (rows.length === 0) return null;
      return wrapDoc(rows[0], this.modelName, {
        selectSpec: this._select,
        populations: this._populations,
        lean: this._lean,
      });
    }

    let result = [...rows];
    if (this._sort) {
      const entries = Object.entries(this._sort);
      result.sort((a, b) => {
        for (const [field, dir] of entries) {
          const av = a[field] ?? '';
          const bv = b[field] ?? '';
          if (av < bv) return -1 * dir;
          if (av > bv) return 1 * dir;
        }
        return 0;
      });
    }
    if (this._skip) result = result.slice(this._skip);
    if (this._limit !== null) result = result.slice(0, this._limit);

    return result.map((r) =>
      wrapDoc(r, this.modelName, {
        selectSpec: this._select,
        populations: this._populations,
        lean: this._lean,
      })
    );
  }

  then(resolve, reject) {
    try {
      resolve(this._execute());
    } catch (err) {
      reject(err);
    }
  }
}

function attachModelMock(Model, modelName, defaultsFn) {
  jest.spyOn(Model, 'find').mockImplementation((filter) => new QueryBuilder(modelName, 'many', filter));
  jest.spyOn(Model, 'findOne').mockImplementation((filter) => new QueryBuilder(modelName, 'one', filter));
  jest
    .spyOn(Model, 'findById')
    .mockImplementation((id) => new QueryBuilder(modelName, 'one', { _id: id }));
  jest.spyOn(Model, 'findOneAndUpdate').mockImplementation(async (filter, update = {}) => {
    const item = STORE[modelName].find((record) => matchesFilter(record, filter));
    if (!item) return null;
    if (update.$inc) {
      for (const [path, value] of Object.entries(update.$inc)) {
        setByPath(item, path, (getByPath(item, path) || 0) + value);
      }
    }
    if (update.$set) {
      for (const [path, value] of Object.entries(update.$set)) setByPath(item, path, value);
    }
    item.updatedAt = new Date();
    return wrapDoc(item, modelName);
  });

  jest.spyOn(Model, 'countDocuments').mockImplementation(async (filter = {}) => {
    return STORE[modelName].filter((d) => matchesFilter(d, filter)).length;
  });

  jest.spyOn(Model, 'create').mockImplementation(async (payload) => {
    if (Array.isArray(payload)) {
      const created = [];
      for (const item of payload) created.push(await Model.create(item));
      return created;
    }
    const now = new Date();
    const record = {
      _id: newId(),
      createdAt: now,
      updatedAt: now,
      ...defaultsFn(payload),
    };

    if (modelName === 'User') {
      if (STORE.User.some((u) => u.email === record.email)) {
        const err = new Error('Duplicate key');
        err.code = 11000;
        err.keyPattern = { email: 1 };
        throw err;
      }
    }
    if (modelName === 'Project') {
      if (STORE.Project.some((p) => p.key === record.key)) {
        const err = new Error('Duplicate key');
        err.code = 11000;
        err.keyPattern = { key: 1 };
        throw err;
      }
    }

    STORE[modelName].push(record);
    return wrapDoc(record, modelName);
  });

  jest.spyOn(Model, 'findByIdAndUpdate').mockImplementation(async (id, update = {}) => {
    const item = STORE[modelName].find((d) => toIdStr(d._id) === toIdStr(id));
    if (!item) return null;
    if (update.$inc) {
      for (const [k, v] of Object.entries(update.$inc)) {
        item[k] = (item[k] || 0) + v;
      }
    }
    if (update.$set) {
      Object.assign(item, update.$set);
    }
    item.updatedAt = new Date();
    return wrapDoc(item, modelName);
  });

  jest.spyOn(Model, 'findByIdAndDelete').mockImplementation(async (id) => {
    const idx = STORE[modelName].findIndex((d) => toIdStr(d._id) === toIdStr(id));
    if (idx === -1) return null;
    const [removed] = STORE[modelName].splice(idx, 1);
    return wrapDoc(removed, modelName);
  });

  jest
    .spyOn(Model, 'findOneAndDelete')
    .mockImplementation((filter) => new QueryBuilder(modelName, 'delete', filter));

  jest.spyOn(Model, 'updateOne').mockImplementation(async (filter, update = {}) => {
    const item = STORE[modelName].find((d) => matchesFilter(d, filter));
    if (!item) return { modifiedCount: 0 };
    if (update.$set) {
      for (const [path, value] of Object.entries(update.$set)) setByPath(item, path, value);
    }
    if (update.$inc) {
      for (const [path, value] of Object.entries(update.$inc)) {
        setByPath(item, path, (getByPath(item, path) || 0) + value);
      }
    }
    item.updatedAt = new Date();
    return { modifiedCount: 1 };
  });

  jest.spyOn(Model, 'updateMany').mockImplementation(async (filter, update = {}) => {
    let count = 0;
    for (const item of STORE[modelName]) {
      if (matchesFilter(item, filter)) {
        if (update.$set) Object.assign(item, update.$set);
        item.updatedAt = new Date();
        count += 1;
      }
    }
    return { modifiedCount: count };
  });

  jest.spyOn(Model, 'deleteOne').mockImplementation(async (filter) => {
    const idx = STORE[modelName].findIndex((d) => matchesFilter(d, filter));
    if (idx === -1) return { deletedCount: 0 };
    STORE[modelName].splice(idx, 1);
    return { deletedCount: 1 };
  });

  jest.spyOn(Model, 'deleteMany').mockImplementation(async (filter) => {
    const before = STORE[modelName].length;
    STORE[modelName] = STORE[modelName].filter((d) => !matchesFilter(d, filter));
    return { deletedCount: before - STORE[modelName].length };
  });
}

function installInMemoryModels() {
  attachModelMock(User, 'User', (p) => ({
    name: p.name,
    email: p.email.toLowerCase(),
    passwordHash: p.passwordHash,
    globalRole: p.globalRole || 'user',
    avatarColor: p.avatarColor || '#4F46E5',
    tokenVersion: 0,
  }));

  attachModelMock(Project, 'Project', (p) => ({
    name: p.name,
    key: p.key.toUpperCase(),
    description: p.description || '',
    status: p.status || 'active',
    owner: p.owner,
    members: (p.members || []).map((m) => ({
      user: m.user,
      role: m.role || 'member',
      joinedAt: m.joinedAt || new Date(),
    })),
    taskCounter: 0,
    issueCounter: 0,
    kanbanFence: p.kanbanFence || 0,
    kanbanLock: p.kanbanLock || { owner: null, expiresAt: null },
    kanbanRevision: p.kanbanRevision || 0,
  }));

  attachModelMock(Task, 'Task', (p) => ({
    project: p.project,
    key: p.key,
    title: p.title,
    description: p.description || '',
    status: p.status || 'todo',
    priority: p.priority || 'medium',
    position: p.position ?? 0,
    assignee: p.assignee ?? null,
    reporter: p.reporter,
    dueDate: p.dueDate ?? null,
    tags: p.tags || [],
    completedAt: p.completedAt ?? null,
  }));

  attachModelMock(Issue, 'Issue', (p) => ({
    project: p.project,
    key: p.key,
    title: p.title,
    description: p.description,
    type: p.type || 'bug',
    severity: p.severity || 'medium',
    status: p.status || 'open',
    linkedTask: p.linkedTask ?? null,
    reporter: p.reporter,
    assignee: p.assignee ?? null,
    resolutionNotes: p.resolutionNotes || '',
    resolvedBy: p.resolvedBy ?? null,
    resolvedAt: p.resolvedAt ?? null,
  }));

  attachModelMock(Comment, 'Comment', (p) => ({
    project: p.project,
    targetType: p.targetType,
    targetModel: p.targetModel,
    targetId: p.targetId,
    author: p.author,
    body: p.body,
    isEdited: false,
  }));
}

function clearInMemoryModels() {
  for (const key of Object.keys(STORE)) {
    STORE[key] = [];
  }
}

module.exports = {
  STORE,
  installInMemoryModels,
  clearInMemoryModels,
};
