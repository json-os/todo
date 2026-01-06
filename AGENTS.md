# AGENTS.md - LLM Guide for Solid App Development

## Overview

This document describes patterns for building Solid-compatible web apps that can read/write Linked Data. Use this as a recipe for creating new apps.

## Architecture Pattern

```
┌─────────────────────────────────────┐
│           UI Layer (app.js)         │  Preact/React components
├─────────────────────────────────────┤
│    Data Access Module (todo-data)   │  Abstraction layer
├─────────────────────────────────────┤
│         Auth Layer (auth.js)        │  Solid OIDC / Demo mode
├─────────────────────────────────────┤
│     Storage (Solid Pod / Local)     │  HTTP or localStorage
└─────────────────────────────────────┘
```

## Key Files

| File | Purpose |
|------|---------|
| `index.html` | Entry point, CSS styles |
| `app.js` | UI components, state management |
| `auth.js` | Authentication (Solid OIDC + demo mode) |
| `todo-data.js` | Data access, format detection, CRUD |
| `storage-config.js` | Storage discovery from WebID |

## Data Format (JSON-LD)

### Our Schema (schema.org based)

```json
[
  {
    "@context": { "@vocab": "urn:solid:", "schema": "https://schema.org/" },
    "@id": "#this",
    "@type": "Tracker",
    "title": "My Todo List",
    "schemaVersion": "0.0.1"
  },
  {
    "@id": "#1704901234567",
    "@type": "Task",
    "title": "Buy groceries",
    "completed": false,
    "created": "2026-01-06T10:30:00.000Z",
    "updated": "2026-01-06T10:30:00.000Z"
  }
]
```

### External Format Support (wf: Workflow)

The app supports reading external formats via the **Preserve + Layer** pattern:

```javascript
// Original data preserved, view layer computed
{
  ...originalData,           // Keep ALL original properties
  _view: {                   // Computed for UI
    title: "...",
    completed: true/false,
    created: "..."
  },
  _format: "wf"              // Format identifier
}
```

## Core Patterns

### 1. Dual-Mode Authentication

```javascript
// auth.js supports both modes
async login(method, issuer) {
  switch(method) {
    case 'solid': return this.loginSolid(issuer);  // Real Solid OIDC
    case 'demo': return this.loginDemo();          // localStorage
  }
}
```

### 2. Format Detection

```javascript
_detectFormat(data) {
  const dataStr = JSON.stringify(data);
  if (dataStr.includes('wf/flow')) return 'wf';      // Workflow ontology
  if (data.some(d => d['@type'] === 'Task')) return 'schema';
  return 'unknown';
}
```

### 3. Universal Predicate Extraction

```javascript
_extractValue(item, ...predicates) {
  const prefixes = {
    'dc:': 'http://purl.org/dc/elements/1.1/',
    'dct:': 'http://purl.org/dc/terms/',
    'rdfs:': 'http://www.w3.org/2000/01/rdf-schema#',
    'wf:': 'http://www.w3.org/2005/01/wf/flow#'
  };
  // Try each predicate, expand prefixes, handle JSON-LD value objects
}
```

### 4. State Mapping (wf: → boolean)

```javascript
// wf: states that mean "incomplete"
const openPatterns = /Research|Someday|ToBeDone|NextSession|InProgress|Open/i;
const isOpen = types.some(t => openPatterns.test(t));
completed = !isOpen;  // Closed states = completed
```

### 5. Read-Only Mode for External Data

```javascript
const isReadOnly = todos.some(t => t._format === 'wf');
// Hide add form, disable checkboxes, show badge
```

### 6. URI Parameter for Custom Sources

```javascript
// ?uri=https://example.com/tasks.ttl
const todoUri = new URLSearchParams(location.search).get('uri');
```

## Adding New Format Support

To support a new RDF format:

1. **Detect it** in `_detectFormat()`:
```javascript
if (dataStr.includes('newformat:')) return 'newformat';
```

2. **Build view layer** in `_buildViewLayer()`:
```javascript
if (format === 'newformat') {
  return {
    title: this._extractValue(item, 'newformat:title', 'dc:title'),
    completed: /* map to boolean */,
    created: this._extractValue(item, 'newformat:date')
  };
}
```

3. **Add prefixes** to `_extractValue()`:
```javascript
'newformat:': 'http://example.org/newformat#'
```

## Content Negotiation

Request JSON-LD from Solid servers:
```javascript
fetch(url, {
  headers: { 'Accept': 'application/ld+json, application/json' }
});
```

## Versioning

Track schema versions in the Tracker item:
```json
{
  "@id": "#this",
  "@type": "Tracker",
  "schemaVersion": "0.0.1",
  "mainEntityOfPage": {
    "@type": "DigitalDocument",
    "schemaVersion": "0.0.1"
  }
}
```

## UI Patterns

### Modern Styling
- Gradient backgrounds
- Glass-morphism (backdrop-filter: blur)
- Smooth animations (fadeIn, hover transforms)
- Soft shadows and rounded corners

### Responsive State Display
- Incomplete tasks at top, completed at bottom
- Newest first within each group
- Timestamps as relative time ("5m ago", "2d ago")

## Common Predicates

| Concept | Predicates to try (in order) |
|---------|------------------------------|
| Title | `dc:title`, `dct:title`, `rdfs:label`, `schema:name` |
| Created | `dct:created`, `dc:created`, `schema:dateCreated` |
| Description | `wf:description`, `dct:description`, `rdfs:comment` |

## Testing External Data

```bash
# SolidOS Roadmap (wf: format)
?uri=https://solidos.solidcommunity.net/public/Roadmap/Tasks/state.ttl

# Any JSON-LD endpoint
?uri=https://example.com/data.jsonld
```

## Error Handling

- 404: Return default empty tracker
- Invalid format: Best-effort extraction with fallbacks
- Auth failure: Show login screen
- Network error: Use cached data if available

---

*This recipe enables building Solid apps that work with multiple Linked Data formats while maintaining a clean, modern UI.*
