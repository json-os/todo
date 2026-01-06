# The Complete Recipe: Building Solid Apps with Data Access Modules

**Purpose**: A comprehensive, LLM-friendly guide for building decentralized Solid applications that are simple today but ready for tomorrow's features.

**Last Updated**: 2026-01-06
**Related**: [solid-json-progressive-enhancement.md](./solid-json-progressive-enhancement.md), [solid-json-schema.md](./solid-json-schema.md)

## Table of Contents

1. [Core Philosophy](#core-philosophy)
2. [The Data Access Module Pattern](#the-data-access-module-pattern)
3. [Step-by-Step Recipe](#step-by-step-recipe)
4. [Reference Implementation](#reference-implementation)
5. [Domain-Specific Examples](#domain-specific-examples)
6. [Testing Strategy](#testing-strategy)
7. [Deployment Checklist](#deployment-checklist)
8. [Common Patterns](#common-patterns)
9. [Troubleshooting](#troubleshooting)

---

## Core Philosophy

### The Three Principles

1. **Simple Today**: App works immediately with plain JSON, no complex setup
2. **Ready Tomorrow**: Add features by flipping flags, not rewriting code
3. **User Owned**: Data lives in user's pod, they control access and storage

### The Progressive Enhancement Path

```
Plain JSON → Validated → Semantic → Auto-Migrate → Full Interop
   Day 1       Week 4      Month 3     Month 6        Year 1
  (works)   (+safety)  (+JSON-LD)  (+evolution)  (+full RDF)
```

### Architecture Layers

```
┌─────────────────────────────────────┐
│         UI Components               │  ← Your app code
├─────────────────────────────────────┤
│    Data Access Module (DAM)         │  ← Abstraction layer
├─────────────────────────────────────┤
│  Storage Providers (Solid/nosdav)   │  ← Storage backends
├─────────────────────────────────────┤
│   Authentication (Solid/Nostr)      │  ← Identity layer
└─────────────────────────────────────┘
```

**Key Insight**: Keep layers separate. UI never talks directly to storage. DAM handles all data operations.

---

## The Data Access Module Pattern

### What is a DAM?

A Data Access Module is a **single class** that encapsulates all data operations for one domain object type (todos, events, notes, profiles, etc.).

**What it does**:
- ✅ Centralizes all storage operations (CRUD)
- ✅ Provides clean API to your app
- ✅ Handles caching, validation, migration
- ✅ Hides complexity (URLs, schemas, formats)
- ✅ Enables feature flags (opt-in enhancements)

**What it doesn't do**:
- ❌ UI rendering
- ❌ Authentication (delegates to auth layer)
- ❌ Business logic (that stays in your app)

### DAM Template

```javascript
// [domain]-data.js
class [Domain]Data {
  // === 1. SETUP ===
  constructor(options = {}) {
    this.storage = options.storage || getDefaultStorage();
    this.podURL = options.podURL || getCurrentPodURL();

    // Feature flags (all default false for backward compat)
    this.features = {
      validation: options.validation ?? false,
      jsonld: options.jsonld ?? false,
      autoMigrate: options.autoMigrate ?? false,
      offline: options.offline ?? true,
      realtime: options.realtime ?? false
    };

    // Internal state
    this._cache = new Map();
    this._subscribers = new Set();
    this._schema = null;
  }

  // === 2. CORE CRUD ===
  async get[Objects](containerId = 'default') {
    /* fetch + cache + validate + migrate */
  }

  async save[Objects](data, containerId = 'default') {
    /* validate + save + cache + notify */
  }

  async add[Object](item, containerId = 'default') {
    /* get + append + save */
  }

  async update[Object](id, updates, containerId = 'default') {
    /* get + map + save */
  }

  async delete[Object](id, containerId = 'default') {
    /* get + filter + save */
  }

  // === 3. REACTIVE UPDATES ===
  subscribe(callback) {
    /* register listener */
  }

  unsubscribe(callback) {
    /* remove listener */
  }

  _notify(event, data) {
    /* notify all subscribers */
  }

  // === 4. FUTURE HOOKS (no-ops initially) ===
  async _validate(data) {
    /* JSON Schema validation */
  }

  async _migrate(data) {
    /* LLM-assisted migration */
  }

  async _buildURL(path) {
    /* URL construction */
  }

  // === 5. UTILITIES ===
  clearCache() {
    /* clear cache */
  }

  async sync() {
    /* offline sync */
  }

  async export(format) {
    /* export data */
  }
}
```

---

## Step-by-Step Recipe

### Phase 1: Project Setup (Day 1)

#### Step 1: Create Project Structure

```bash
my-solid-app/
├── index.html           # Entry point
├── app.js              # Main app component
├── [domain]-data.js    # Your DAM
├── storage-config.js   # Storage discovery
├── auth.js             # Authentication
├── .well-known/
│   └── validation-schemas/
│       └── [domain].json   # JSON Schema
└── package.json        # Dependencies (optional)
```

#### Step 2: Set Up Authentication Layer

```javascript
// auth.js
class SolidAuth {
  constructor() {
    this.session = null;
  }

  async login(method = 'solid') {
    switch(method) {
      case 'solid':
        return await this.loginSolid();
      case 'nostr':
        return await this.loginNostr();
      case 'demo':
        return await this.loginDemo();
    }
  }

  async loginSolid() {
    // Use @inrupt/solid-client-authn-browser
    const session = await solidAuth.login({
      oidcIssuer: 'https://solidweb.org',
      redirectUrl: window.location.href
    });
    this.session = session;
    return session;
  }

  async loginNostr() {
    // Use window.nostr (NIP-07)
    if (!window.nostr) {
      throw new Error('Nostr extension not found');
    }
    const pubkey = await window.nostr.getPublicKey();
    this.session = { pubkey, method: 'nostr' };
    return this.session;
  }

  async loginDemo() {
    // Demo mode for development
    this.session = {
      webId: 'https://demo.pod/profile#me',
      method: 'demo'
    };
    return this.session;
  }

  async logout() {
    this.session = null;
    // Clear storage
    localStorage.removeItem('session');
  }

  getSession() {
    return this.session;
  }

  isAuthenticated() {
    return this.session !== null;
  }
}

export default new SolidAuth();
```

#### Step 3: Set Up Storage Discovery

```javascript
// storage-config.js
class StorageConfig {
  constructor() {
    this._cache = new Map();
    this.CACHE_TTL = 5 * 24 * 60 * 60 * 1000; // 5 days
  }

  async getStorageRoot(session) {
    // Check cache
    const cached = this._getCached('storageRoot');
    if (cached) return cached;

    let root;

    // Try different discovery methods
    if (session.method === 'solid') {
      root = await this._discoverSolidStorage(session.webId);
    } else if (session.method === 'nostr') {
      root = await this._discoverNostrStorage(session.pubkey);
    } else {
      root = 'https://demo.pod/storage/';
    }

    // Cache result
    this._setCache('storageRoot', root);
    return root;
  }

  async _discoverSolidStorage(webId) {
    // Fetch WebID profile
    const response = await fetch(webId, {
      headers: { 'Accept': 'application/ld+json' }
    });
    const profile = await response.json();

    // Look for storage predicate
    const storage = profile['http://www.w3.org/ns/pim/space#storage']?.[0]?.['@id'];
    return storage || await this._discoverFromRoot(webId);
  }

  async _discoverNostrStorage(pubkey) {
    // Fetch DID document
    const didURL = `https://nostr.social/.well-known/did/nostr/${pubkey}.json`;

    try {
      const response = await fetch(didURL);
      const did = await response.json();

      // Look for Storage service
      const service = did.service?.find(s => s.type === 'Storage');
      if (service?.serviceEndpoint) {
        return this._parseServiceEndpoint(service.serviceEndpoint);
      }
    } catch (err) {
      console.warn('DID discovery failed, using fallback');
    }

    // Fallback to nosdav.net
    return `https://nosdav.net/${pubkey}/`;
  }

  async _discoverFromRoot(webId) {
    // Extract root from WebID
    const url = new URL(webId);
    return `${url.origin}/`;
  }

  _parseServiceEndpoint(endpoint) {
    // Handle various formats
    if (Array.isArray(endpoint)) {
      return endpoint[0];
    }
    if (typeof endpoint === 'string') {
      try {
        const parsed = JSON.parse(endpoint);
        return Array.isArray(parsed) ? parsed[0] : parsed;
      } catch {
        return endpoint;
      }
    }
    return endpoint;
  }

  buildURL(path, storageRoot) {
    // Normalize paths
    const cleanPath = path.startsWith('/') ? path : `/${path}`;
    const cleanRoot = storageRoot.endsWith('/') ? storageRoot : `${storageRoot}/`;
    return `${cleanRoot}${cleanPath.slice(1)}`;
  }

  _getCached(key) {
    const cached = this._cache.get(key);
    if (!cached) return null;

    const { value, timestamp } = cached;
    if (Date.now() - timestamp > this.CACHE_TTL) {
      this._cache.delete(key);
      return null;
    }

    return value;
  }

  _setCache(key, value) {
    this._cache.set(key, {
      value,
      timestamp: Date.now()
    });
  }

  clearCache() {
    this._cache.clear();
  }
}

export default new StorageConfig();
```

### Phase 2: Build the Data Access Module (Day 1-2)

#### Step 4: Create Your DAM

Let's use **TodoData** as a complete example:

```javascript
// todo-data.js
import auth from './auth.js';
import storageConfig from './storage-config.js';

class TodoData {
  constructor(options = {}) {
    // Storage backend
    this.storage = options.storage || this._getDefaultStorage();

    // Feature flags
    this.features = {
      validation: options.validation ?? false,
      jsonld: options.jsonld ?? true,  // Todos already use JSON-LD
      autoMigrate: options.autoMigrate ?? false,
      offline: options.offline ?? true,
      realtime: options.realtime ?? false
    };

    // LLM provider for migrations
    this.llm = options.llm || null;

    // Internal state
    this._cache = new Map();
    this._subscribers = new Set();
    this._schema = null;
    this._storageRoot = null;
  }

  // === INITIALIZATION ===

  async initialize() {
    const session = auth.getSession();
    if (!session) {
      throw new Error('Not authenticated');
    }

    this._storageRoot = await storageConfig.getStorageRoot(session);

    if (this.features.validation) {
      this._schema = await this._loadSchema();
    }
  }

  // === CORE CRUD ===

  async getTodos(listId = 'default') {
    const cacheKey = `todos:${listId}`;

    // Check cache
    if (this._cache.has(cacheKey)) {
      return this._cache.get(cacheKey);
    }

    // Fetch from storage
    try {
      const url = this._buildURL(`/public/todo/${listId}.json`);
      const response = await fetch(url, {
        headers: { 'Accept': 'application/json' }
      });

      if (!response.ok) {
        if (response.status === 404) {
          return this._getDefaultTodos();
        }
        throw new Error(`Failed to fetch todos: ${response.status}`);
      }

      let todos = await response.json();

      // Auto-migration
      if (this.features.autoMigrate) {
        todos = await this._migrate(todos, url);
      }

      // Validation
      if (this.features.validation) {
        todos = await this._validate(todos);
      }

      // Cache result
      this._cache.set(cacheKey, todos);
      return todos;

    } catch (err) {
      console.error('Error fetching todos:', err);

      // Fallback to offline cache
      if (this.features.offline) {
        return this._getOfflineTodos(listId);
      }

      throw err;
    }
  }

  async saveTodos(todos, listId = 'default') {
    // Pre-save validation
    if (this.features.validation) {
      await this._validateBeforeSave(todos);
    }

    // Ensure proper structure
    const formatted = this._ensureStructure(todos);

    // Save to storage
    const url = this._buildURL(`/public/todo/${listId}.json`);

    try {
      const response = await fetch(url, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(this._schema && {
            'Link': `<${this._schema.$id}>; rel="validation-schema"`
          })
        },
        body: JSON.stringify(formatted, null, 2)
      });

      if (!response.ok) {
        throw new Error(`Failed to save todos: ${response.status}`);
      }

      // Update cache
      const cacheKey = `todos:${listId}`;
      this._cache.set(cacheKey, formatted);

      // Save offline backup
      if (this.features.offline) {
        this._saveOffline(listId, formatted);
      }

      // Notify subscribers
      this._notify('todos:saved', { listId, todos: formatted });

      return formatted;

    } catch (err) {
      console.error('Error saving todos:', err);

      // Queue for later if offline
      if (this.features.offline) {
        await this._queueForSync(listId, formatted);
      }

      throw err;
    }
  }

  async addTodo(todo, listId = 'default') {
    const todos = await this.getTodos(listId);

    // Create new todo with proper structure
    const newTodo = {
      '@id': todo['@id'] || `#${Date.now()}`,
      '@type': 'Task',
      'title': todo.title,
      'completed': todo.completed ?? false,
      'priority': todo.priority ?? false,
      'created': new Date().toISOString(),
      'updated': new Date().toISOString(),
      ...todo
    };

    // Add context if JSON-LD enabled
    if (this.features.jsonld && !newTodo['@context']) {
      newTodo['@context'] = 'https://schema.org';
    }

    todos.push(newTodo);
    await this.saveTodos(todos, listId);

    this._notify('todo:added', { listId, todo: newTodo });
    return newTodo;
  }

  async updateTodo(id, updates, listId = 'default') {
    const todos = await this.getTodos(listId);

    const updated = todos.map(t => {
      if (t['@id'] === id) {
        return {
          ...t,
          ...updates,
          updated: new Date().toISOString()
        };
      }
      return t;
    });

    await this.saveTodos(updated, listId);

    const todo = updated.find(t => t['@id'] === id);
    this._notify('todo:updated', { listId, todo });

    return todo;
  }

  async deleteTodo(id, listId = 'default') {
    const todos = await this.getTodos(listId);

    // Don't delete the Tracker item
    if (id === '#this') {
      throw new Error('Cannot delete Tracker item');
    }

    const filtered = todos.filter(t => t['@id'] !== id);
    await this.saveTodos(filtered, listId);

    this._notify('todo:deleted', { listId, id });
  }

  async toggleTodo(id, listId = 'default') {
    const todos = await this.getTodos(listId);
    const todo = todos.find(t => t['@id'] === id);

    if (!todo) {
      throw new Error(`Todo ${id} not found`);
    }

    return await this.updateTodo(id, {
      completed: !todo.completed
    }, listId);
  }

  async prioritizeTodo(id, listId = 'default') {
    return await this.updateTodo(id, {
      priority: true,
      updated: new Date().toISOString()
    }, listId);
  }

  // === REACTIVE UPDATES ===

  subscribe(callback) {
    this._subscribers.add(callback);
    return () => this._subscribers.delete(callback);
  }

  _notify(event, data) {
    this._subscribers.forEach(cb => {
      try {
        cb(event, data);
      } catch (err) {
        console.error('Subscriber error:', err);
      }
    });
  }

  // === VALIDATION ===

  async _loadSchema() {
    try {
      const url = this._buildURL('/.well-known/validation-schemas/todo.json');
      const response = await fetch(url);
      return await response.json();
    } catch (err) {
      console.warn('Schema not found, validation disabled');
      return null;
    }
  }

  async _validate(todos) {
    if (!this._schema) return todos;

    // Use Ajv for validation
    const Ajv = window.Ajv || (await import('https://esm.sh/ajv@8')).default;
    const ajv = new Ajv();

    const valid = ajv.validate(this._schema, todos);

    if (!valid) {
      console.error('Validation errors:', ajv.errors);
      throw new Error('Data validation failed');
    }

    return todos;
  }

  async _validateBeforeSave(todos) {
    return await this._validate(todos);
  }

  // === MIGRATION ===

  async _migrate(todos, url) {
    // Check if schema has changed
    const response = await fetch(url, { method: 'HEAD' });
    const currentSchema = response.headers.get('Link');

    if (!currentSchema || !this._schema) {
      return todos;
    }

    // Extract schema URL
    const match = currentSchema.match(/<([^>]+)>/);
    const currentSchemaURL = match?.[1];

    if (currentSchemaURL === this._schema.$id) {
      return todos; // No migration needed
    }

    console.log('Schema changed, migrating data...');

    // Use LLM for migration
    if (this.llm) {
      return await this._llmMigrate(todos, currentSchemaURL);
    }

    console.warn('No LLM provider, skipping migration');
    return todos;
  }

  async _llmMigrate(todos, oldSchemaURL) {
    const oldSchema = await fetch(oldSchemaURL).then(r => r.json());

    const prompt = `
Migrate todo list from old schema to new schema.

OLD SCHEMA: ${JSON.stringify(oldSchema, null, 2)}
NEW SCHEMA: ${JSON.stringify(this._schema, null, 2)}
OLD DATA: ${JSON.stringify(todos, null, 2)}

Return ONLY valid JSON array matching the new schema.
Preserve all task data, map fields carefully.
`;

    const response = await this.llm.complete(prompt);
    const migrated = JSON.parse(response);

    // Validate migrated data
    await this._validate(migrated);

    return migrated;
  }

  // === OFFLINE SUPPORT ===

  _getOfflineTodos(listId) {
    const key = `offline:todos:${listId}`;
    const stored = localStorage.getItem(key);
    return stored ? JSON.parse(stored) : this._getDefaultTodos();
  }

  _saveOffline(listId, todos) {
    const key = `offline:todos:${listId}`;
    localStorage.setItem(key, JSON.stringify(todos));
  }

  async _queueForSync(listId, todos) {
    const queue = JSON.parse(localStorage.getItem('sync-queue') || '[]');
    queue.push({
      listId,
      todos,
      timestamp: Date.now()
    });
    localStorage.setItem('sync-queue', JSON.stringify(queue));
  }

  async sync() {
    if (!this.features.offline) return;

    const queue = JSON.parse(localStorage.getItem('sync-queue') || '[]');

    for (const item of queue) {
      try {
        await this.saveTodos(item.todos, item.listId);
        console.log(`Synced ${item.listId}`);
      } catch (err) {
        console.error(`Failed to sync ${item.listId}:`, err);
        break; // Stop on first failure
      }
    }

    // Clear synced items
    localStorage.setItem('sync-queue', '[]');
  }

  // === UTILITIES ===

  _buildURL(path) {
    if (!this._storageRoot) {
      throw new Error('Storage not initialized. Call initialize() first.');
    }
    return storageConfig.buildURL(path, this._storageRoot);
  }

  _ensureStructure(todos) {
    // Ensure all todos have required fields
    return todos.map(t => ({
      '@id': t['@id'] || `#${Date.now()}`,
      '@type': t['@type'] || 'Task',
      ...(this.features.jsonld && { '@context': 'https://schema.org' }),
      ...t,
      updated: t.updated || new Date().toISOString()
    }));
  }

  _getDefaultTodos() {
    return [
      {
        '@id': '#this',
        '@type': 'Tracker',
        'title': 'My Todo List',
        'taskCount': 0,
        'completedCount': 0,
        ...(this.features.jsonld && { '@context': 'https://schema.org' })
      }
    ];
  }

  _getDefaultStorage() {
    // Return storage provider based on auth method
    return {
      save: async (url, data) => {
        const response = await fetch(url, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data, null, 2)
        });
        return response;
      },
      load: async (url) => {
        const response = await fetch(url);
        return await response.json();
      }
    };
  }

  clearCache() {
    this._cache.clear();
  }

  async export(format = 'json') {
    const todos = await this.getTodos();

    switch(format) {
      case 'json':
        return JSON.stringify(todos, null, 2);
      case 'csv':
        return this._exportCSV(todos);
      case 'ical':
        return this._exportICal(todos);
      default:
        throw new Error(`Unknown format: ${format}`);
    }
  }

  _exportCSV(todos) {
    const tasks = todos.filter(t => t['@type'] === 'Task');
    const header = 'Title,Completed,Created,Updated\n';
    const rows = tasks.map(t =>
      `"${t.title}",${t.completed},${t.created},${t.updated}`
    ).join('\n');
    return header + rows;
  }

  _exportICal(todos) {
    // Generate iCalendar format for tasks
    const tasks = todos.filter(t => t['@type'] === 'Task');
    let ical = 'BEGIN:VCALENDAR\nVERSION:2.0\nPRODID:-//My Solid App//EN\n';

    for (const task of tasks) {
      ical += 'BEGIN:VTODO\n';
      ical += `UID:${task['@id']}\n`;
      ical += `SUMMARY:${task.title}\n`;
      ical += `STATUS:${task.completed ? 'COMPLETED' : 'NEEDS-ACTION'}\n`;
      ical += `CREATED:${new Date(task.created).toISOString().replace(/[-:]/g, '').split('.')[0]}Z\n`;
      ical += 'END:VTODO\n';
    }

    ical += 'END:VCALENDAR';
    return ical;
  }
}

export default TodoData;
```

### Phase 3: Build the UI (Day 2-3)

#### Step 5: Create Main App Component

```javascript
// app.js
import { html, render, useState, useEffect } from 'https://esm.sh/htm/preact/standalone';
import auth from './auth.js';
import TodoData from './todo-data.js';

function App() {
  const [session, setSession] = useState(null);
  const [todos, setTodos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [data] = useState(() => new TodoData({
    validation: false,  // Start simple
    autoMigrate: false,
    offline: true
  }));

  // Initialize
  useEffect(() => {
    (async () => {
      const session = auth.getSession();
      if (session) {
        setSession(session);
        await data.initialize();
        const todos = await data.getTodos();
        setTodos(todos);
      }
      setLoading(false);
    })();

    // Subscribe to changes
    const unsubscribe = data.subscribe((event, payload) => {
      if (event.startsWith('todo:')) {
        // Refresh todos on any change
        data.getTodos().then(setTodos);
      }
    });

    return unsubscribe;
  }, []);

  // Auth handlers
  async function handleLogin(method) {
    const session = await auth.login(method);
    setSession(session);
    await data.initialize();
    const todos = await data.getTodos();
    setTodos(todos);
  }

  async function handleLogout() {
    await auth.logout();
    setSession(null);
    setTodos([]);
  }

  // Todo handlers
  async function handleAddTodo(e) {
    e.preventDefault();
    const title = e.target.title.value;

    if (!title.trim()) return;

    await data.addTodo({ title });
    e.target.reset();
  }

  async function handleToggle(id) {
    await data.toggleTodo(id);
  }

  async function handleDelete(id) {
    if (confirm('Delete this todo?')) {
      await data.deleteTodo(id);
    }
  }

  async function handlePrioritize(id) {
    await data.prioritizeTodo(id);
  }

  // Render
  if (loading) {
    return html`<div class="loading">Loading...</div>`;
  }

  if (!session) {
    return html`
      <div class="login">
        <h1>My Solid Todo App</h1>
        <button onClick=${() => handleLogin('solid')}>Login with Solid</button>
        <button onClick=${() => handleLogin('nostr')}>Login with Nostr</button>
        <button onClick=${() => handleLogin('demo')}>Demo Mode</button>
      </div>
    `;
  }

  const tasks = todos.filter(t => t['@type'] === 'Task');
  const tracker = todos.find(t => t['@id'] === '#this');

  return html`
    <div class="app">
      <header>
        <h1>${tracker?.title || 'My Todos'}</h1>
        <button onClick=${handleLogout}>Logout</button>
      </header>

      <form onSubmit=${handleAddTodo}>
        <input
          type="text"
          name="title"
          placeholder="What needs to be done?"
          autoFocus
        />
        <button type="submit">Add</button>
      </form>

      <ul class="todos">
        ${tasks.map(todo => html`
          <li key=${todo['@id']} class=${todo.completed ? 'completed' : ''}>
            <input
              type="checkbox"
              checked=${todo.completed}
              onChange=${() => handleToggle(todo['@id'])}
            />
            <span>${todo.title}</span>
            <button onClick=${() => handlePrioritize(todo['@id'])}>⭐</button>
            <button onClick=${() => handleDelete(todo['@id'])}>🗑️</button>
          </li>
        `)}
      </ul>

      <footer>
        ${tasks.length} total, ${tasks.filter(t => t.completed).length} completed
      </footer>
    </div>
  `;
}

// Mount app
render(html`<${App} />`, document.body);
```

#### Step 6: Create HTML Entry Point

```html
<!-- index.html -->
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>My Solid Todo App</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }

    body {
      font-family: system-ui, -apple-system, sans-serif;
      max-width: 600px;
      margin: 0 auto;
      padding: 20px;
    }

    .loading, .login {
      text-align: center;
      padding: 40px;
    }

    .login button {
      display: block;
      width: 100%;
      margin: 10px 0;
      padding: 12px;
      font-size: 16px;
      cursor: pointer;
    }

    header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 20px;
    }

    form {
      display: flex;
      gap: 10px;
      margin-bottom: 20px;
    }

    form input {
      flex: 1;
      padding: 10px;
      font-size: 16px;
      border: 1px solid #ddd;
      border-radius: 4px;
    }

    form button {
      padding: 10px 20px;
      font-size: 16px;
      background: #007bff;
      color: white;
      border: none;
      border-radius: 4px;
      cursor: pointer;
    }

    .todos {
      list-style: none;
    }

    .todos li {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 10px;
      border-bottom: 1px solid #eee;
    }

    .todos li.completed span {
      text-decoration: line-through;
      opacity: 0.6;
    }

    .todos li span {
      flex: 1;
    }

    .todos li button {
      padding: 5px 10px;
      border: none;
      background: transparent;
      cursor: pointer;
      font-size: 16px;
    }

    footer {
      margin-top: 20px;
      text-align: center;
      color: #666;
      font-size: 14px;
    }
  </style>
</head>
<body>
  <script type="module" src="./app.js"></script>
</body>
</html>
```

### Phase 4: Add Schema (Day 3-4)

#### Step 7: Create JSON Schema

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://my-solid-app.github.io/schemas/todo/v1.json",
  "title": "Todo List",
  "description": "Schema for todo list application",
  "type": "array",
  "items": {
    "oneOf": [
      {
        "title": "Task",
        "type": "object",
        "properties": {
          "@context": {
            "type": "string",
            "const": "https://schema.org"
          },
          "@id": {
            "type": "string",
            "pattern": "^#"
          },
          "@type": {
            "type": "string",
            "const": "Task"
          },
          "title": {
            "type": "string",
            "minLength": 1,
            "maxLength": 500
          },
          "completed": {
            "type": "boolean"
          },
          "priority": {
            "type": "boolean"
          },
          "created": {
            "type": "string",
            "format": "date-time"
          },
          "updated": {
            "type": "string",
            "format": "date-time"
          }
        },
        "required": ["@id", "@type", "title", "completed", "created", "updated"],
        "additionalProperties": false
      },
      {
        "title": "Tracker",
        "type": "object",
        "properties": {
          "@context": {
            "type": "string"
          },
          "@id": {
            "type": "string",
            "const": "#this"
          },
          "@type": {
            "type": "string",
            "const": "Tracker"
          },
          "title": {
            "type": "string"
          },
          "taskCount": {
            "type": "integer",
            "minimum": 0
          },
          "completedCount": {
            "type": "integer",
            "minimum": 0
          }
        },
        "required": ["@id", "@type"],
        "additionalProperties": false
      }
    ]
  },
  "x-jsonld": {
    "context": "https://schema.org",
    "typeMapping": {
      "Task": "schema:Action"
    }
  },
  "x-migration": {
    "type": "llm-assisted",
    "prompt": "Migrate todo items to new schema format. Preserve all task data."
  }
}
```

Save this at: `.well-known/validation-schemas/todo.json`

### Phase 5: Testing (Day 4-5)

#### Step 8: Create Tests

```javascript
// test/todo-data.test.js
import { describe, it, expect, beforeEach } from 'https://esm.sh/vitest';
import TodoData from '../todo-data.js';

describe('TodoData', () => {
  let data;
  let mockStorage;

  beforeEach(() => {
    mockStorage = {
      data: {},
      save: async (url, content) => {
        mockStorage.data[url] = content;
      },
      load: async (url) => {
        if (!mockStorage.data[url]) {
          throw { status: 404 };
        }
        return mockStorage.data[url];
      }
    };

    data = new TodoData({
      storage: mockStorage,
      validation: false
    });

    // Mock storage root
    data._storageRoot = 'https://test.pod/';
  });

  describe('getTodos', () => {
    it('returns default todos when none exist', async () => {
      const todos = await data.getTodos();
      expect(todos).toHaveLength(1);
      expect(todos[0]['@type']).toBe('Tracker');
    });

    it('returns cached todos on second call', async () => {
      await data.getTodos();
      const todos = await data.getTodos();
      expect(todos).toBeDefined();
    });
  });

  describe('addTodo', () => {
    it('adds a todo with proper structure', async () => {
      const todo = await data.addTodo({ title: 'Test task' });

      expect(todo['@id']).toBeDefined();
      expect(todo['@type']).toBe('Task');
      expect(todo.title).toBe('Test task');
      expect(todo.completed).toBe(false);
      expect(todo.created).toBeDefined();
    });

    it('notifies subscribers', async () => {
      let notified = false;
      data.subscribe((event) => {
        if (event === 'todo:added') notified = true;
      });

      await data.addTodo({ title: 'Test' });
      expect(notified).toBe(true);
    });
  });

  describe('updateTodo', () => {
    it('updates todo fields', async () => {
      const added = await data.addTodo({ title: 'Original' });
      const updated = await data.updateTodo(added['@id'], {
        title: 'Updated'
      });

      expect(updated.title).toBe('Updated');
      expect(updated.updated).not.toBe(added.updated);
    });
  });

  describe('deleteTodo', () => {
    it('removes todo from list', async () => {
      const todo = await data.addTodo({ title: 'Delete me' });
      await data.deleteTodo(todo['@id']);

      const todos = await data.getTodos();
      const found = todos.find(t => t['@id'] === todo['@id']);
      expect(found).toBeUndefined();
    });

    it('prevents deleting Tracker', async () => {
      await expect(
        data.deleteTodo('#this')
      ).rejects.toThrow();
    });
  });

  describe('toggleTodo', () => {
    it('toggles completion status', async () => {
      const todo = await data.addTodo({ title: 'Toggle me' });
      expect(todo.completed).toBe(false);

      const toggled = await data.toggleTodo(todo['@id']);
      expect(toggled.completed).toBe(true);

      const toggled2 = await data.toggleTodo(todo['@id']);
      expect(toggled2.completed).toBe(false);
    });
  });

  describe('export', () => {
    it('exports as JSON', async () => {
      await data.addTodo({ title: 'Task 1' });
      await data.addTodo({ title: 'Task 2' });

      const exported = await data.export('json');
      const parsed = JSON.parse(exported);

      expect(parsed).toHaveLength(3); // 2 tasks + 1 tracker
    });

    it('exports as CSV', async () => {
      await data.addTodo({ title: 'Task 1' });
      const csv = await data.export('csv');

      expect(csv).toContain('Title,Completed,Created,Updated');
      expect(csv).toContain('Task 1');
    });
  });
});
```

Run tests:

```bash
npm install -D vitest
npm test
```

---

## Domain-Specific Examples

### Calendar App

```javascript
// event-data.js
class EventData {
  async getEvents(calendarId = 'default') {
    const url = this._buildURL(`/public/calendar/${calendarId}.json`);
    // ... fetch and cache
  }

  async addEvent(event, calendarId = 'default') {
    const newEvent = {
      '@id': `#${Date.now()}`,
      '@type': 'Event',
      'name': event.name,
      'startDate': event.startDate,
      'endDate': event.endDate,
      'location': event.location || null,
      'description': event.description || null,
      ...event
    };
    // ... append and save
  }

  async getUpcoming(days = 7) {
    const events = await this.getEvents();
    const threshold = new Date();
    threshold.setDate(threshold.getDate() + days);

    return events.filter(e =>
      e['@type'] === 'Event' &&
      new Date(e.startDate) <= threshold &&
      new Date(e.startDate) >= new Date()
    );
  }

  async exportICalendar() {
    const events = await this.getEvents();
    return this._toICal(events);
  }
}
```

### Notes App

```javascript
// note-data.js
class NoteData {
  async getNotes(folderId = 'default') {
    const url = this._buildURL(`/private/notes/${folderId}/`);
    // ... fetch and cache
  }

  async createNote(note, folderId = 'default') {
    const slug = this._slugify(note.title);
    const newNote = {
      '@id': `#${slug}`,
      '@type': 'TextDigitalDocument',
      'name': note.title,
      'text': note.content,
      'dateCreated': new Date().toISOString(),
      'dateModified': new Date().toISOString(),
      'keywords': note.tags || []
    };
    // ... save individual note file
  }

  async searchNotes(query) {
    const notes = await this.getNotes();
    return notes.filter(n =>
      n.name.toLowerCase().includes(query.toLowerCase()) ||
      n.text.toLowerCase().includes(query.toLowerCase())
    );
  }

  async exportMarkdown(noteId) {
    const note = await this.getNote(noteId);
    return `# ${note.name}\n\n${note.text}`;
  }

  _slugify(text) {
    return text.toLowerCase()
      .replace(/[^\w\s-]/g, '')
      .replace(/\s+/g, '-');
  }
}
```

### Profile App

```javascript
// profile-data.js
class ProfileData {
  async getProfile() {
    const url = this._buildURL('/profile/card');
    // ... fetch profile
  }

  async updateProfile(updates) {
    const profile = await this.getProfile();
    const updated = { ...profile, ...updates };

    if (this.features.validation) {
      await this._validate(updated);
    }

    const url = this._buildURL('/profile/card');
    await fetch(url, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updated)
    });

    this._cache.set('profile', updated);
    this._notify('profile:updated', updated);

    return updated;
  }

  async getAvatar() {
    const profile = await this.getProfile();
    return profile.image || profile.photo || null;
  }

  async setAvatar(imageFile) {
    // Upload image
    const imageURL = await this._uploadImage(imageFile);

    // Update profile
    return await this.updateProfile({ image: imageURL });
  }

  async _uploadImage(file) {
    const url = this._buildURL(`/public/images/${file.name}`);
    await fetch(url, {
      method: 'PUT',
      headers: { 'Content-Type': file.type },
      body: file
    });
    return url;
  }
}
```

---

## Common Patterns

### Pattern 1: List + Detail

Many apps have a list view and detail view:

```javascript
class ItemData {
  // List view - fetch metadata only
  async getItems() {
    const indexURL = this._buildURL('/items/index.json');
    return await fetch(indexURL).then(r => r.json());
  }

  // Detail view - fetch full item
  async getItem(id) {
    const itemURL = this._buildURL(`/items/${id}.json`);
    return await fetch(itemURL).then(r => r.json());
  }

  // Save updates detail file
  async updateItem(id, updates) {
    const item = await this.getItem(id);
    const updated = { ...item, ...updates };

    const itemURL = this._buildURL(`/items/${id}.json`);
    await fetch(itemURL, {
      method: 'PUT',
      body: JSON.stringify(updated)
    });

    // Update index
    await this._updateIndex(id, updated);

    return updated;
  }

  async _updateIndex(id, item) {
    const items = await this.getItems();
    const updated = items.map(i =>
      i.id === id ? { ...i, ...item } : i
    );

    const indexURL = this._buildURL('/items/index.json');
    await fetch(indexURL, {
      method: 'PUT',
      body: JSON.stringify(updated)
    });
  }
}
```

### Pattern 2: Multi-Container

Apps with folders/collections:

```javascript
class ItemData {
  async getContainers() {
    // Get list of containers
    const url = this._buildURL('/containers.json');
    return await fetch(url).then(r => r.json());
  }

  async getItems(containerId) {
    const url = this._buildURL(`/containers/${containerId}/items.json`);
    return await fetch(url).then(r => r.json());
  }

  async moveItem(itemId, fromContainer, toContainer) {
    // Remove from old container
    const fromItems = await this.getItems(fromContainer);
    const item = fromItems.find(i => i.id === itemId);
    const filtered = fromItems.filter(i => i.id !== itemId);
    await this._saveItems(filtered, fromContainer);

    // Add to new container
    const toItems = await this.getItems(toContainer);
    toItems.push(item);
    await this._saveItems(toItems, toContainer);

    this._notify('item:moved', { itemId, fromContainer, toContainer });
  }
}
```

### Pattern 3: Relationships

Apps with linked data:

```javascript
class ItemData {
  async getRelated(itemId, relationType) {
    const item = await this.getItem(itemId);
    const relatedIds = item[relationType] || [];

    return await Promise.all(
      relatedIds.map(id => this.getItem(id))
    );
  }

  async addRelationship(fromId, toId, relationType) {
    const from = await this.getItem(fromId);

    if (!from[relationType]) {
      from[relationType] = [];
    }

    if (!from[relationType].includes(toId)) {
      from[relationType].push(toId);
      await this.updateItem(fromId, from);
    }
  }

  async removeRelationship(fromId, toId, relationType) {
    const from = await this.getItem(fromId);

    if (from[relationType]) {
      from[relationType] = from[relationType].filter(id => id !== toId);
      await this.updateItem(fromId, from);
    }
  }
}
```

### Pattern 4: Aggregations

Apps with stats/summaries:

```javascript
class ItemData {
  async getStats() {
    const items = await this.getItems();

    return {
      total: items.length,
      byType: this._countByField(items, '@type'),
      byStatus: this._countByField(items, 'status'),
      recent: items.slice(-10).reverse(),
      oldestUpdate: Math.min(...items.map(i => new Date(i.updated)))
    };
  }

  _countByField(items, field) {
    return items.reduce((acc, item) => {
      const value = item[field];
      acc[value] = (acc[value] || 0) + 1;
      return acc;
    }, {});
  }

  async getTimeline(days = 30) {
    const items = await this.getItems();
    const threshold = new Date();
    threshold.setDate(threshold.getDate() - days);

    return items.filter(i =>
      new Date(i.created) >= threshold
    ).sort((a, b) =>
      new Date(b.created) - new Date(a.created)
    );
  }
}
```

---

## Deployment Checklist

### Pre-Launch

- [ ] Authentication works (Solid, Nostr, or demo)
- [ ] Storage discovery works
- [ ] CRUD operations tested
- [ ] Offline mode works (localStorage fallback)
- [ ] Error messages are user-friendly
- [ ] Schema file published to `.well-known/`
- [ ] CORS headers configured on server
- [ ] HTTPS enabled
- [ ] All dependencies loaded from CDN (or bundled)

### Launch Day

- [ ] Deploy to GitHub Pages or hosting
- [ ] Test with real Solid pod
- [ ] Test with real Nostr keys
- [ ] Monitor errors (Sentry, LogRocket, etc.)
- [ ] Create demo video/GIF
- [ ] Write announcement post

### Post-Launch

- [ ] Gather user feedback
- [ ] Add validation (flip flag)
- [ ] Add JSON-LD if not already
- [ ] Consider auto-migration
- [ ] Add export features
- [ ] Add multi-device sync

---

## Troubleshooting

### CORS Errors

**Problem**: `Access-Control-Allow-Origin` error when fetching from pod

**Solution**:
1. Ensure pod server has CORS enabled
2. Check authentication headers are correct
3. Use Solid-compliant authentication library

```javascript
// Add proper headers
fetch(url, {
  headers: {
    'Accept': 'application/json',
    'Authorization': `DPoP ${token}`,
  }
})
```

### Schema Not Found

**Problem**: Validation fails because schema can't be loaded

**Solution**:
1. Publish schema to `.well-known/validation-schemas/`
2. Make schema publicly readable
3. Add fallback to skip validation if schema missing

```javascript
async _loadSchema() {
  try {
    const url = this._buildURL('/.well-known/validation-schemas/todo.json');
    const response = await fetch(url);
    if (!response.ok) throw new Error('Schema not found');
    return await response.json();
  } catch (err) {
    console.warn('Schema not found, validation disabled');
    this.features.validation = false;
    return null;
  }
}
```

### Offline Sync Conflicts

**Problem**: User makes changes offline on two devices, creates conflict

**Solution**: Implement conflict resolution strategy

```javascript
async sync() {
  const queue = this._getSyncQueue();

  for (const change of queue) {
    try {
      // Fetch current remote version
      const remote = await this.getItems(change.containerId);

      // Check for conflicts
      const conflict = this._detectConflict(remote, change);

      if (conflict) {
        // Let user resolve
        await this._resolveConflict(conflict);
      } else {
        // Safe to sync
        await this.saveItems(change.items, change.containerId);
      }
    } catch (err) {
      console.error('Sync failed:', err);
      break;
    }
  }
}

_detectConflict(remote, local) {
  // Compare timestamps, checksums, etc.
  return remote.updated > local.timestamp;
}
```

### Authentication Loops

**Problem**: Redirect loop during authentication

**Solution**: Track auth state properly

```javascript
class SolidAuth {
  async handleRedirect() {
    // Check if returning from login
    const params = new URLSearchParams(window.location.search);

    if (params.has('code')) {
      // Complete OAuth flow
      await this.completeLogin(params.get('code'));

      // Clean URL
      window.history.replaceState({}, '', window.location.pathname);
    }
  }

  async completeLogin(code) {
    // Exchange code for token
    const session = await this.exchangeCode(code);
    this.session = session;
    localStorage.setItem('session', JSON.stringify(session));
  }
}
```

### Cache Staleness

**Problem**: UI shows stale data after another device updates

**Solution**: Add cache invalidation

```javascript
class ItemData {
  constructor(options) {
    super(options);

    // Poll for changes if realtime enabled
    if (this.features.realtime) {
      this._startPolling();
    }
  }

  _startPolling() {
    setInterval(async () => {
      const keys = Array.from(this._cache.keys());

      for (const key of keys) {
        const url = this._getURLFromKey(key);
        const response = await fetch(url, { method: 'HEAD' });
        const lastModified = response.headers.get('Last-Modified');

        if (this._hasChanged(key, lastModified)) {
          this._cache.delete(key);
          await this.getItems(); // Refresh
        }
      }
    }, 30000); // Poll every 30s
  }
}
```

---

## Summary: The Recipe

1. **Set up auth layer** - Handle Solid/Nostr/demo login
2. **Set up storage discovery** - Find user's pod URL
3. **Create Data Access Module** - One class per domain object
4. **Add feature flags** - All default false (backward compatible)
5. **Implement CRUD** - get, save, add, update, delete
6. **Add caching** - Map for in-memory cache
7. **Add subscriptions** - Notify UI of changes
8. **Add future hooks** - _validate, _migrate (no-ops initially)
9. **Build UI** - Use DAM API, keep it separate
10. **Create schema** - JSON Schema in .well-known/
11. **Test thoroughly** - Unit tests for DAM
12. **Deploy** - GitHub Pages or any static host
13. **Enable features progressively** - Validation → JSON-LD → Migration

**Result**: App that works today with plain JSON, but ready to add advanced features by flipping flags.

---

## Quick Start Checklist

Start building your Solid app in 30 minutes:

**Minute 0-5**: Clone template
```bash
git clone https://github.com/solid-json/app-template my-app
cd my-app
```

**Minute 5-10**: Customize DAM
```javascript
// Change 'todo' to your domain object
class MyData extends TodoData {
  // Override methods as needed
}
```

**Minute 10-20**: Build UI
```javascript
// Use Preact, React, Vue, or vanilla JS
function App() {
  const [items, setItems] = useState([]);
  const [data] = useState(() => new MyData());
  // ...
}
```

**Minute 20-25**: Create schema
```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://my-app.com/schema.json",
  "type": "array",
  "items": { /* your item structure */ }
}
```

**Minute 25-30**: Deploy
```bash
git push origin main
# Enable GitHub Pages
# Visit https://username.github.io/my-app
```

**Done!** You have a working Solid app.

---

*For questions and support, see [GitHub Discussions](https://github.com/solid-json/spec/discussions)*
