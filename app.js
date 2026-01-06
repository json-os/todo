// app.js - Main application component
import { html, render, useState, useEffect } from 'https://esm.sh/htm/preact/standalone';
import auth from './auth.js';
import TodoData from './todo-data.js';

function App() {
  // Get URI from query string if provided
  const [todoUri] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('uri') || null;
  });

  const [session, setSession] = useState(null);
  const [todos, setTodos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showPodPicker, setShowPodPicker] = useState(false);
  const [selectedPod, setSelectedPod] = useState(() => {
    // Remember last used pod
    return localStorage.getItem('lastPodIssuer') || 'https://solidweb.org';
  });
  const [customPod, setCustomPod] = useState(() => {
    // Pre-fill custom pod input with last used pod if it's not in common pods
    const lastPod = localStorage.getItem('lastPodIssuer') || '';
    const commonPodUrls = [
      'https://solidweb.org',
      'https://inrupt.net',
      'https://solidweb.me'
    ];
    return commonPodUrls.includes(lastPod) ? '' : lastPod;
  });
  const [data] = useState(() => new TodoData({
    validation: false,  // Start simple
    autoMigrate: false,
    offline: true,
    jsonld: true,
    customUri: todoUri  // Pass custom URI if provided
  }));

  // Format timestamp for display
  function formatTimestamp(isoDate) {
    if (!isoDate) return '';
    const date = new Date(isoDate);
    const now = new Date();
    const diffMs = now - date;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;

    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }

  // Initialize
  useEffect(() => {
    (async () => {
      // Check if we're returning from OAuth redirect
      if (window.location.search.includes('code=') || window.location.search.includes('state=')) {
        const redirectSession = await auth.handleRedirect();
        if (redirectSession) {
          setSession(redirectSession);
          await data.initialize();
          const todos = await data.getTodos();
          setTodos(todos);
          setLoading(false);
          return;
        }
      }

      // Try to restore existing session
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
  async function handleLogin(method, issuer = null) {
    if (method === 'solid') {
      // Save the last used pod
      const podUrl = issuer || selectedPod;
      localStorage.setItem('lastPodIssuer', podUrl);
    }

    const session = await auth.login(method, issuer || selectedPod);
    setSession(session);
    await data.initialize();
    const todos = await data.getTodos();
    setTodos(todos);
  }

  function handleSelectPod() {
    setShowPodPicker(true);
  }

  function handlePodSelected(podUrl) {
    // Normalize URL: add https:// if no protocol present
    const normalizedUrl = podUrl.match(/^https?:\/\//) ? podUrl : `https://${podUrl}`;
    setSelectedPod(normalizedUrl);
    setShowPodPicker(false);
    handleLogin('solid', normalizedUrl);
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

  async function getDataUrl() {
    // If custom URI provided, use it directly
    if (todoUri) {
      return todoUri;
    }

    // Get the actual storage URL for Solid mode
    if (session?.method === 'solid') {
      try {
        await data.initialize();
        const storageRoot = data._storageRoot;
        if (storageRoot) {
          return `${storageRoot}public/todo/default.json`;
        }
      } catch (err) {
        console.error('Failed to get storage URL:', err);
      }
    }
    // For demo mode, create a blob URL
    const blob = new Blob([JSON.stringify(todos, null, 2)], { type: 'application/json' });
    return URL.createObjectURL(blob);
  }

  async function handleViewRawData(e) {
    e.preventDefault();
    const url = await getDataUrl();
    window.open(url, '_blank');
  }

  // Render
  if (loading) {
    return html`<div class="loading">Loading...</div>`;
  }

  if (!session) {
    const commonPods = [
      { name: 'Solid Community', url: 'https://solidweb.org' },
      { name: 'solidweb.org', url: 'https://solidweb.org' },
      { name: 'inrupt.net', url: 'https://inrupt.net' },
      { name: 'solidweb.me', url: 'https://solidweb.me' }
    ];

    return html`
      <div class="login">
        <h1>My Solid Todo App</h1>
        <p>A simple todo app using the Data Access Module pattern</p>

        <div class="login-options">
          ${!showPodPicker && html`
            <button class="btn-primary" onClick=${handleSelectPod}>
              Login with Solid Pod
            </button>

            <div class="divider">
              <span>or</span>
            </div>

            <button class="btn-secondary" onClick=${() => handleLogin('demo')}>
              Try Demo Mode
            </button>
          `}

          ${showPodPicker && html`
            <div class="pod-picker">
              <h3>Select Your Pod Provider</h3>

              <div class="pod-list">
                ${commonPods.map(pod => html`
                  <button
                    key=${pod.url}
                    class="pod-option ${selectedPod === pod.url ? 'selected' : ''}"
                    onClick=${() => handlePodSelected(pod.url)}
                  >
                    <span class="pod-name">${pod.name}</span>
                    <span class="pod-url">${pod.url}</span>
                  </button>
                `)}
              </div>

              <div class="custom-pod">
                <label>Or enter custom pod URL:</label>
                <input
                  type="url"
                  placeholder="https://your-pod-provider.com"
                  value=${customPod}
                  onInput=${(e) => setCustomPod(e.target.value)}
                  onKeyPress=${(e) => e.key === 'Enter' && customPod && handlePodSelected(customPod)}
                />
                <button
                  class="btn-custom"
                  disabled=${!customPod}
                  onClick=${() => handlePodSelected(customPod)}
                >
                  Use Custom Pod
                </button>
              </div>

              <button class="btn-back" onClick=${() => setShowPodPicker(false)}>
                ← Back
              </button>
            </div>
          `}
        </div>

        ${!showPodPicker && html`
          <div class="info">
            <p><strong>Solid Pod:</strong> Use your existing Solid pod or create one at <a href="https://solidweb.org" target="_blank">solidweb.org</a></p>
            <p><strong>Demo Mode:</strong> Try the app locally using your browser's storage (no account needed)</p>
          </div>
        `}
      </div>
    `;
  }

  // Detect if read-only (external format like wf:)
  const isReadOnly = todos.some(t => t._format === 'wf');

  // Filter tasks - use _view for display, support both schema and wf formats
  const tasks = todos
    .filter(t => {
      // Skip tracker items
      if (t['@id'] === '#this' || t['@id']?.includes('#this')) return false;
      if (t['@type'] === 'Tracker') return false;
      // Include if has viewable title
      return t._view?.title;
    })
    .sort((a, b) => {
      // First: Incomplete tasks first, completed tasks at bottom
      const aCompleted = a._view?.completed ?? a.completed;
      const bCompleted = b._view?.completed ?? b.completed;
      if (aCompleted !== bCompleted) {
        return aCompleted ? 1 : -1;
      }
      // Second: Within each group, sort by timestamp (newest first)
      const dateA = new Date(a._view?.created || a.created || 0);
      const dateB = new Date(b._view?.created || b.created || 0);
      return dateB - dateA;
    });

  // Find tracker for title (support both formats)
  const tracker = todos.find(t => {
    if (t['@id'] === '#this') return true;
    if (t['@type'] === 'Tracker') return true;
    // wf: format tracker
    const types = Array.isArray(t['@type']) ? t['@type'] : [t['@type']];
    return types.some(type => type && (type.includes('wf:Tracker') || type.includes('wf/flow#Tracker')));
  });
  const trackerTitle = tracker?._view?.title || tracker?.title ||
    (isReadOnly ? 'Tasks' : 'My Todos');

  const completedCount = tasks.filter(t => t._view?.completed ?? t.completed).length;

  return html`
    <div class="app">
      <header>
        <div class="header-left">
          <h1>${trackerTitle}</h1>
          ${isReadOnly && html`
            <span class="read-only-badge">Read-only</span>
          `}
          ${!isReadOnly && session.method === 'solid' && html`
            <span class="webid">${session.webId}</span>
          `}
        </div>
        <button onClick=${handleLogout}>Logout</button>
      </header>

      ${!isReadOnly && html`
        <form onSubmit=${handleAddTodo}>
          <input
            type="text"
            name="title"
            placeholder="What needs to be done?"
            autoFocus
          />
          <button type="submit">Add</button>
        </form>
      `}

      <ul class="todos">
        ${tasks.map(todo => html`
          <li key=${todo['@id']} class=${(todo._view?.completed ?? todo.completed) ? 'completed' : ''}>
            <input
              type="checkbox"
              checked=${todo._view?.completed ?? todo.completed}
              disabled=${isReadOnly}
              onChange=${() => !isReadOnly && handleToggle(todo['@id'])}
            />
            <div class="todo-content">
              <span class="todo-title">${todo._view?.title ?? todo.title}</span>
              <div class="todo-meta">
                <span class="todo-time">${formatTimestamp(todo._view?.created ?? todo.created)}</span>
                ${todo._view?.state && html`
                  <span
                    class="state-badge"
                    style="background-color: ${todo._view.state.color}20; color: ${todo._view.state.color}; border-color: ${todo._view.state.color}40"
                  >
                    ${todo._view.state.label}
                  </span>
                `}
              </div>
            </div>
            ${!isReadOnly && html`
              <button onClick=${() => handleDelete(todo['@id'])}>Delete</button>
            `}
          </li>
        `)}
      </ul>

      ${tasks.length === 0 && !isReadOnly && html`
        <div class="empty">No todos yet. Add one above!</div>
      `}

      ${tasks.length === 0 && isReadOnly && html`
        <div class="empty">No tasks found in this tracker.</div>
      `}

      ${tasks.length > 0 && html`
        <footer>
          <span>${tasks.length} total, ${completedCount} completed</span>
          <a href="#" onClick=${handleViewRawData} class="view-data-link">
            View data
          </a>
        </footer>
      `}
    </div>
  `;
}

// Mount app
render(html`<${App} />`, document.body);
