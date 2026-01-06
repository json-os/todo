// todo-data.js - Data Access Module for todos
import auth from './auth.js';
import storageConfig from './storage-config.js';

class TodoData {
  constructor(options = {}) {
    // Feature flags (all default false for simplicity)
    this.features = {
      validation: options.validation ?? false,
      jsonld: options.jsonld ?? true,
      autoMigrate: options.autoMigrate ?? false,
      offline: options.offline ?? true,
      realtime: options.realtime ?? false
    };

    // Custom URI support
    this._customUri = options.customUri || null;

    // Internal state
    this._cache = new Map();
    this._subscribers = new Set();
    this._storageRoot = null;
  }

  // === INITIALIZATION ===

  async initialize() {
    const session = auth.getSession();
    if (!session) {
      throw new Error('Not authenticated');
    }

    this._storageRoot = await storageConfig.getStorageRoot(session);
    this._currentVersion = '0.0.1';  // Current schema version we write
  }

  // === VERSION DETECTION ===

  _detectVersion(data) {
    // Find Tracker item
    const tracker = data.find(t => t['@type'] === 'Tracker' || t['@id'] === '#this');

    // Check for explicit version
    if (tracker?.schemaVersion) {
      return tracker.schemaVersion;
    }

    // No version = legacy = 0.0.0
    return '0.0.0';
  }

  // === FORMAT DETECTION (Preserve + Layer) ===

  _detectFormat(data) {
    // Generic: check for wf: workflow predicates
    const dataStr = JSON.stringify(data);
    const hasWf = dataStr.includes('wf/flow') || dataStr.includes('wf:');
    const hasSchema = data.some(d => d['@type'] === 'Task' || d['@type'] === 'Tracker');

    if (hasWf) return 'wf';
    if (hasSchema) return 'schema';
    return 'unknown';
  }

  _extractValue(item, ...predicates) {
    // Common prefixes to expand
    const prefixes = {
      'dc:': 'http://purl.org/dc/elements/1.1/',
      'dct:': 'http://purl.org/dc/terms/',
      'wf:': 'http://www.w3.org/2005/01/wf/flow#',
      'schema:': 'http://schema.org/',
      'rdfs:': 'http://www.w3.org/2000/01/rdf-schema#'
    };

    for (const pred of predicates) {
      // Try prefixed and expanded forms
      const expanded = Object.entries(prefixes).reduce(
        (p, [prefix, uri]) => p.replace(prefix, uri), pred
      );

      const val = item[expanded] || item[pred];
      if (val) {
        // Handle JSON-LD value objects
        if (Array.isArray(val)) return val[0]?.['@value'] ?? val[0];
        if (val['@value']) return val['@value'];
        return val;
      }
    }
    return null;
  }

  _buildViewLayer(item, format) {
    // Schema.org format - already our format
    if (format === 'schema') {
      return {
        title: item.title,
        completed: item.completed ?? false,
        created: item.created,
        description: item.description
      };
    }

    // wf: workflow format
    if (format === 'wf') {
      const types = Array.isArray(item['@type']) ? item['@type'] : [item['@type']];

      // Check if this is a wf:Tracker (container, not a task)
      const isTracker = types.some(t => t && (t.includes('Tracker') || t.includes('wf/flow#Tracker')));
      if (isTracker) {
        return {
          title: this._extractValue(item, 'dct:title', 'dc:title', 'rdfs:label', 'title') || 'Tasks',
          isTracker: true
        };
      }

      // Known wf: states with their display info
      const stateMap = {
        'Research': { label: 'Research', color: '#9ca3af', open: true },
        'Someday': { label: 'Someday', color: '#9ca3af', open: true },
        'ToBeDone': { label: 'To Do', color: '#10b981', open: true },
        'NextSession': { label: 'Next', color: '#22c55e', open: true },
        'InProgress': { label: 'In Progress', color: '#f59e0b', open: true },
        'Works': { label: 'Works', color: '#8b5cf6', open: false },
        'Released': { label: 'Released', color: '#ec4899', open: false }
      };

      // Find the state from types
      let state = null;
      for (const t of types) {
        if (!t) continue;
        for (const [key, value] of Object.entries(stateMap)) {
          if (t.includes(key)) {
            state = { key, ...value };
            break;
          }
        }
        if (state) break;
      }

      return {
        title: this._extractValue(item, 'dc:title', 'dct:title', 'rdfs:label', 'title') || 'Untitled',
        completed: state ? !state.open : false,
        created: this._extractValue(item, 'dct:created', 'dc:created', 'dc:date'),
        description: this._extractValue(item, 'wf:description', 'dct:description', 'rdfs:comment'),
        state: state  // { key, label, color, open }
      };
    }

    // Unknown format - best effort
    return {
      title: item.title || item.name || item['@id'] || 'Unknown',
      completed: false,
      created: null
    };
  }

  _addViewLayer(todos) {
    const format = this._detectFormat(todos);
    this._dataFormat = format;

    console.log('📦 Detected format:', format);

    return todos.map(item => ({
      ...item,  // Preserve ALL original data
      _view: this._buildViewLayer(item, format),
      _format: format
    }));
  }

  // === CORE CRUD ===

  async getTodos(listId = 'default') {
    const cacheKey = `todos:${listId}`;

    // Check cache
    if (this._cache.has(cacheKey)) {
      return this._cache.get(cacheKey);
    }

    // Use custom URI if provided, otherwise build default URL
    const url = this._customUri || this._buildURL(`/public/todo/todo.json`);

    try {
      let todos;

      if (this._storageRoot === 'demo://storage/') {
        // Use localStorage for demo mode
        const stored = localStorage.getItem(url);
        if (!stored) {
          todos = this._getDefaultTodos();
        } else {
          todos = JSON.parse(stored);
        }
      } else {
        // Fetch from real Solid pod
        const fetchFn = auth.getFetch();
        console.log('🔐 Fetching with auth:', url);
        const response = await fetchFn(url, {
          headers: { 'Accept': 'application/ld+json, application/json' }
        });
        console.log('📡 Response status:', response.status, response.statusText);

        if (!response.ok) {
          if (response.status === 404) {
            // File doesn't exist yet, return defaults
            todos = this._getDefaultTodos();
          } else {
            throw new Error(`Failed to fetch todos: ${response.status}`);
          }
        } else {
          todos = await response.json();
        }
      }

      // Detect version for logging
      const version = this._detectVersion(todos);
      console.log('📋 Loaded todos (schema version:', version + ')');

      // Add view layer (Preserve + Layer pattern)
      const enhanced = this._addViewLayer(todos);

      // Cache result
      this._cache.set(cacheKey, enhanced);
      return enhanced;

    } catch (err) {
      console.error('Error fetching todos:', err);
      return this._getDefaultTodos();
    }
  }

  async saveTodos(todos, listId = 'default') {
    // Add version metadata to Tracker
    const versioned = this._addVersionMetadata(todos);

    // Ensure proper structure
    const formatted = this._ensureStructure(versioned);

    // Use custom URI if provided, otherwise build default URL
    const url = this._customUri || this._buildURL(`/public/todo/todo.json`);

    try {
      if (this._storageRoot === 'demo://storage/') {
        // Use localStorage for demo mode
        localStorage.setItem(url, JSON.stringify(formatted, null, 2));
      } else {
        // Save to real Solid pod
        const fetchFn = auth.getFetch();
        console.log('🔐 Saving with auth:', url);
        const response = await fetchFn(url, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(formatted, null, 2)
        });
        console.log('📡 Response status:', response.status, response.statusText);

        if (!response.ok) {
          throw new Error(`Failed to save todos: ${response.status}`);
        }
      }

      // Update cache
      const cacheKey = `todos:${listId}`;
      this._cache.set(cacheKey, formatted);

      // Notify subscribers
      this._notify('todos:saved', { listId, todos: formatted });

      return formatted;

    } catch (err) {
      console.error('Error saving todos:', err);
      throw err;
    }
  }

  async addTodo(todo, listId = 'default') {
    const todos = await this.getTodos(listId);

    // Create new todo with proper structure (matching existing format)
    const newTodo = {
      '@context': { '@vocab': 'urn:solid:' },
      '@id': todo['@id'] || `#${Date.now()}`,
      '@type': 'Task',
      'title': todo.title,
      'completed': todo.completed ?? false,
      'created': new Date().toISOString(),
      'updated': new Date().toISOString(),
      ...todo
    };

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

  // === UTILITIES ===

  _buildURL(path) {
    if (!this._storageRoot) {
      throw new Error('Storage not initialized. Call initialize() first.');
    }
    return storageConfig.buildURL(path, this._storageRoot);
  }

  _addVersionMetadata(todos) {
    return todos.map(t => {
      // Only add version metadata to Tracker
      if (t['@type'] === 'Tracker' || t['@id'] === '#this') {
        return {
          '@context': {
            '@vocab': 'urn:solid:',
            'schema': 'https://schema.org/'
          },
          ...t,
          schemaVersion: this._currentVersion,
          mainEntityOfPage: {
            '@id': '',
            '@type': 'DigitalDocument',
            schemaVersion: this._currentVersion
          }
        };
      }
      // Tasks unchanged
      return t;
    });
  }

  _ensureStructure(todos) {
    // Ensure all todos have required fields
    return todos.map(t => ({
      '@context': t['@context'] || { '@vocab': 'urn:solid:' },
      '@id': t['@id'] || `#${Date.now()}`,
      '@type': t['@type'] || 'Task',
      ...t,
      updated: t.updated || new Date().toISOString()
    }));
  }

  _getDefaultTodos() {
    return [
      {
        '@context': {
          '@vocab': 'urn:solid:',
          'schema': 'https://schema.org/'
        },
        '@id': '#this',
        '@type': 'Tracker',
        'schemaVersion': this._currentVersion || '0.0.1',
        'title': 'My Todo List',
        'created': new Date().toISOString(),
        'taskCount': 0,
        'completedCount': 0,
        'lastUpdated': new Date().toISOString(),
        'mainEntityOfPage': {
          '@id': '',
          '@type': 'DigitalDocument',
          'schemaVersion': this._currentVersion || '0.0.1'
        }
      }
    ];
  }

  clearCache() {
    this._cache.clear();
  }
}

export default TodoData;
