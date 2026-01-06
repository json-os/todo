# My Solid Todo App

A simple todo application built with the **Data Access Module (DAM)** pattern, supporting both local demo mode and Solid pod storage.

## Features

- ✅ **Dual Authentication**: Choose between Demo Mode (localStorage) or Solid Pod (OIDC)
- ✅ **Progressive Enhancement**: Works today with plain JSON, ready for advanced features
- ✅ **Data Ownership**: Your todos live in your Solid pod or browser storage
- ✅ **Clean Architecture**: UI never touches storage directly, all through DAM
- ✅ **Reactive Updates**: Subscribe to data changes, UI auto-updates
- ✅ **JSON-LD Ready**: Semantic data structure for interoperability

## Quick Start

### Option 1: Demo Mode (No Account Needed)

1. Open `http://localhost:8000`
2. Click "Try Demo Mode"
3. Start adding todos!

Data is stored in your browser's localStorage.

### Option 2: Solid Pod

1. Get a Solid pod at [solidweb.org](https://solidweb.org) (or use your existing one)
2. Open `http://localhost:8000`
3. Click "Login with Solid Pod"
4. Authorize the app
5. Your todos are now saved to your pod!

Data is stored at: `https://your-pod.solidweb.org/public/todo/default.json`

## Architecture

```
┌─────────────────────────────────────┐
│         UI (app.js)                 │  ← Preact components
├─────────────────────────────────────┤
│    Data Access Module (todo-data)   │  ← Abstraction layer
├─────────────────────────────────────┤
│  Storage (localStorage or Solid)    │  ← Dual backend
├─────────────────────────────────────┤
│   Auth (Demo or Solid OIDC)         │  ← Dual authentication
└─────────────────────────────────────┘
```

## How It Works

### Demo Mode
- **Auth**: Creates fake session, stores in localStorage
- **Storage**: Uses `localStorage` for todo data
- **URL**: `demo://storage/` (signals localStorage backend)

### Solid Pod Mode
- **Auth**: OAuth/OIDC flow via solid-oidc library
- **Storage**: HTTP requests to your Solid pod
- **URL**: Discovered from your WebID profile (e.g., `https://your-pod.solidweb.org/`)

### The Magic: DAM Pattern

The Data Access Module (`todo-data.js`) abstracts storage completely:

```js
// UI just calls this
await data.addTodo({ title: 'Buy milk' })

// DAM handles:
// - Get current todos (from cache or storage)
// - Create proper structure (@id, @type, JSON-LD)
// - Save to localStorage OR Solid pod (based on auth)
// - Update cache
// - Notify subscribers → UI updates
```

## File Structure

```
├── index.html           # Entry point + CSS
├── app.js              # UI component (Preact)
├── auth.js             # Dual authentication (demo + Solid)
├── storage-config.js   # Storage discovery
├── todo-data.js        # Data Access Module (DAM)
└── README.md           # This file
```

## What Each File Does

### `auth.js`
- Manages login/logout
- **Demo mode**: Fake session in localStorage
- **Solid mode**: Real OIDC via solid-oidc library
- Provides `getFetch()` → returns authenticated fetch for Solid

### `storage-config.js`
- Discovers where to store data
- **Demo mode**: Returns `'demo://storage/'`
- **Solid mode**: Fetches WebID → extracts pod URL
- Builds full URLs for reading/writing

### `todo-data.js`
- **The core abstraction layer**
- CRUD: `getTodos()`, `addTodo()`, `updateTodo()`, `deleteTodo()`
- Handles both localStorage and HTTP requests
- Caching, subscriptions, data structure
- Feature flags: validation, JSON-LD, auto-migration

### `app.js`
- UI component (Preact)
- Shows login screen or todo list
- **Never touches storage directly**
- Only calls DAM methods

## Development

Start local server:
```bash
python3 -m http.server 8000
```

Visit: http://localhost:8000

## Next Steps

Following the [building-solid-apps-recipe.md](./building-solid-apps-recipe.md):

1. ✅ **Phase 1**: Project setup (DONE)
2. ✅ **Phase 2**: Build DAM (DONE)
3. ✅ **Phase 3**: Build UI (DONE)
4. **Phase 4**: Add JSON Schema validation
5. **Phase 5**: Add tests
6. **Phase 6**: Deploy to GitHub Pages

## Feature Flags (Ready to Enable)

```js
new TodoData({
  validation: false,    // Flip to enable JSON Schema validation
  jsonld: true,         // Already enabled!
  autoMigrate: false,   // Flip to enable LLM-assisted migration
  offline: true,        // Already enabled!
  realtime: false       // Flip to enable realtime sync polling
})
```

## License

MIT
