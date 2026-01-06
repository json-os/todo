# Data Versioning Guide for Solid Applications

**Purpose**: A comprehensive guide to versioning JSON-LD data schemas in Solid applications using the Data Access Module (DAM) pattern.

**Last Updated**: 2026-01-06
**Schema Version**: 0.0.1
**Related**: [building-solid-apps-recipe.md](./building-solid-apps-recipe.md)

---

## Table of Contents

1. [The Problem](#the-problem)
2. [Design Decisions](#design-decisions)
3. [Versioning Strategy](#versioning-strategy)
4. [Technical Implementation](#technical-implementation)
5. [The Version Property](#the-version-property)
6. [Migration Patterns](#migration-patterns)
7. [Examples](#examples)
8. [Future Evolution](#future-evolution)

---

## The Problem

### Context

When building decentralized applications on Solid, data schemas evolve over time:
- New features require new fields
- Standard vocabularies change (e.g., `urn:solid:` → `schema.org`)
- Data structures improve (e.g., `completed: true/false` → `actionStatus: "CompletedActionStatus"`)

### Challenge

How do you evolve your data format without breaking:
1. ✅ Existing data in users' pods
2. ✅ Other applications reading your data
3. ✅ Your own application reading old data

### Core Question

**"What version of the data schema does this document conform to?"**

This is NOT:
- ❌ The document version (when it was modified)
- ❌ The ontology version (vocabulary definitions)
- ❌ The software version (app release)

This IS:
- ✅ The **data structure/schema version** (format of the JSON-LD)

---

## Design Decisions

### 1. Version Property Selection

After analyzing multiple options, we chose **`schema:schemaVersion`**:

#### Why `schema:schemaVersion`?

From [schema.org/schemaVersion](https://schema.org/schemaVersion):
> "Indicates (by URL or string) a particular version of a schema used in some CreativeWork."

**Perfect semantic match** for our use case! ✅

#### Alternatives Considered

| Property | Semantics | Why Not? |
|----------|-----------|----------|
| `owl:versionInfo` | Ontology version | For ontologies, not data |
| `pav:version` | Resource version | Good, but less well-known |
| `schema:version` | Creative work version | For document/software versions |
| `adms:representationTechnique` | Data format variant | Deprecated, moved to SEMIC |
| Custom `schemaVersion` | Unqualified | Not RDF-standard |

#### Historical Context

From a 2013 W3C mailing list discussion (Melvin Carvalho):
> "Looking for a string that says the data in the document is of a certain kind e.g. opensocial v0.1 vs opensocial v0.2"

Phil Archer recommended `adms:representationTechnique`, but ADMS is now deprecated.

**Decision**: Use `schema:schemaVersion` as it's:
- ✅ W3C standard (schema.org)
- ✅ Active maintenance
- ✅ Exact semantic match
- ✅ Widely understood

### 2. Version Placement

**Decision**: Place `schemaVersion` on the **Tracker** (metadata object), not on every Task.

**Rationale**:
- The Tracker represents the document/container
- Individual tasks inherit the schema version
- Avoids redundancy
- Clean separation: document metadata vs. data items

### 3. Document Metadata Pattern

**Decision**: Use `mainEntityOfPage` to embed document metadata.

```json
{
  "@id": "#this",
  "@type": "Tracker",
  "schemaVersion": "0.0.1",
  "mainEntityOfPage": {
    "@id": "",  // ← Empty string = this document
    "@type": "DigitalDocument",
    "schemaVersion": "0.0.1"
  }
}
```

**Why `@id: ""`?**
- In JSON-LD, `""` resolves to the current document URL
- Portable: works regardless of where the file is hosted
- No hardcoded URLs needed

**Benefits**:
- Separation of concerns (data vs. document metadata)
- Can add author, license, dateModified, etc.
- Standard schema.org pattern

---

## Versioning Strategy

### Semantic Versioning Approach

We use a **semantic versioning** scheme: `MAJOR.MINOR.PATCH`

```
0.0.x - Legacy/stabilization (backward compat within 0.0)
0.1.x - First evolution (schema.org vocabulary)
0.2.x - Second evolution (typed literals, etc.)
1.0.0 - Stable release
```

### Four-Phase Evolution Plan

```
Phase 1: Lock Down Legacy (v0.0.x)
├─ Read existing data (no version? assume 0.0.0)
├─ Write with explicit version (0.0.1)
└─ Document what 0.0.x means

Phase 2: Design Next Version (v0.1.x)
├─ Research standard vocabularies
├─ Design schema carefully
├─ Write JSON Schema file
└─ Document field mappings (0.0.x → 0.1.x)

Phase 3: Support Both Versions
├─ Read 0.0.x and 0.1.x
├─ Write new items as 0.1.x
├─ Preserve version on update
└─ No forced migration

Phase 4: Optional Auto-Migration
├─ Add feature flag: autoUpgrade
├─ Use LLM-assisted migration (from recipe)
└─ User controls when to upgrade
```

### Version Detection Algorithm

```javascript
function detectVersion(data) {
  // 1. Find Tracker item
  const tracker = data.find(t => t['@type'] === 'Tracker');

  // 2. Check for explicit version
  if (tracker?.schemaVersion) {
    return tracker.schemaVersion;
  }

  // 3. No version = legacy
  return '0.0.0';
}
```

**Rules**:
- No `schemaVersion` field → **0.0.0** (legacy)
- Has `schemaVersion` → Use that version
- Invalid version → Error (fail fast)

---

## Technical Implementation

### Data Access Module (DAM) Pattern

The DAM abstracts all format complexity from the UI:

```
UI: "Add todo with title 'Buy milk'"
  ↓
DAM: Detects current version, applies correct format
  ↓
Storage: Receives properly versioned data
```

**Key Insight**: UI code **never changes** when schema evolves!

### Core Methods

#### 1. Version Detection

```javascript
class TodoData {
  async initialize() {
    this._currentVersion = '0.0.1';  // Version we write
  }

  _detectVersion(data) {
    const tracker = data.find(t => t['@type'] === 'Tracker');
    return tracker?.schemaVersion || '0.0.0';
  }
}
```

#### 2. Reading (Backward Compatible)

```javascript
async getTodos() {
  const data = await fetch(url).then(r => r.json());

  // Detect version
  const version = this._detectVersion(data);
  console.log('Loaded schema version:', version);

  // Return as-is (no transformation yet)
  return data;
}
```

**Supports**:
- ✅ Data with no version (0.0.0)
- ✅ Data with version 0.0.1
- ✅ Future versions (0.1.x, etc.)

#### 3. Writing (Adds Version)

```javascript
async saveTodos(todos) {
  // Add version metadata to Tracker
  const versioned = this._addVersionMetadata(todos);

  // Save to storage
  await fetch(url, {
    method: 'PUT',
    body: JSON.stringify(versioned, null, 2)
  });
}

_addVersionMetadata(todos) {
  return todos.map(t => {
    // Only modify Tracker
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
```

**Behavior**:
- First save → Adds version fields to Tracker
- Subsequent saves → Preserves version fields
- Tasks → Unchanged (inherit from Tracker)

---

## The Version Property

### Schema.org Definition

**Property**: `schemaVersion`
**Expected Type**: Text or URL
**Description**: Indicates (by URL or string) a particular version of a schema used in some CreativeWork.

### Usage in Context

```json
{
  "@context": {
    "@vocab": "urn:solid:",
    "schema": "https://schema.org/"
  },
  "@id": "#this",
  "@type": "Tracker",
  "schemaVersion": "0.0.1"
}
```

Or with full URI:

```json
{
  "@context": "https://schema.org/",
  "schemaVersion": "https://melvincarvalho.com/schemas/todo/v0.0.1"
}
```

### RDF Representation

```turtle
@prefix schema: <https://schema.org/> .
@prefix solid: <urn:solid:> .

<#this> a solid:Tracker ;
    schema:schemaVersion "0.0.1" ;
    solid:title "My Todo List" .
```

### SPARQL Queries

Find all documents using schema version 0.0.1:

```sparql
PREFIX schema: <https://schema.org/>

SELECT ?doc WHERE {
  ?doc schema:schemaVersion "0.0.1" .
}
```

Find all schema versions in use:

```sparql
PREFIX schema: <https://schema.org/>

SELECT DISTINCT ?version WHERE {
  ?doc schema:schemaVersion ?version .
}
ORDER BY ?version
```

---

## Migration Patterns

### Pattern 1: Read Both, Write New (Recommended)

**Strategy**: Support old format forever, write new format going forward.

```javascript
async getTodos() {
  const data = await fetch(...);
  const version = this._detectVersion(data);

  // Parse based on version
  if (version.startsWith('0.0.')) {
    return this._parseV0_0(data);
  }
  if (version.startsWith('0.1.')) {
    return this._parseV0_1(data);
  }
}

async addTodo(todo) {
  // Always write in current version
  const newTodo = this._createV0_1Todo(todo);
  // ...
}
```

**Benefits**:
- ✅ No breaking changes
- ✅ Gradual migration
- ✅ User choice (update when they want)

### Pattern 2: Auto-Upgrade on Save

**Strategy**: Convert all data to latest version when saving.

```javascript
async saveTodos(todos) {
  if (this.features.autoUpgrade) {
    todos = todos.map(t => {
      const version = t.schemaVersion || '0.0.0';
      if (version === '0.0.0' || version === '0.0.1') {
        return this._migrateToV0_1(t);
      }
      return t;
    });
  }

  await fetch(url, { body: JSON.stringify(todos) });
}
```

**Benefits**:
- ✅ Clean data (all same version)
- ⚠️ User loses old format (can't downgrade)

### Pattern 3: LLM-Assisted Migration

**Strategy**: Use LLM to migrate data when schema changes significantly.

```javascript
async _llmMigrate(data, fromVersion, toVersion) {
  const oldSchema = await this._loadSchema(fromVersion);
  const newSchema = await this._loadSchema(toVersion);

  const prompt = `
Migrate todo data from schema v${fromVersion} to v${toVersion}.

OLD SCHEMA (v${fromVersion}):
${JSON.stringify(oldSchema, null, 2)}

NEW SCHEMA (v${toVersion}):
${JSON.stringify(newSchema, null, 2)}

DATA TO MIGRATE:
${JSON.stringify(data, null, 2)}

Return ONLY valid JSON matching the new schema.
Map fields carefully:
- title → name
- completed → actionStatus (true="CompletedActionStatus", false="PotentialActionStatus")
- created → startTime (with @type: xsd:dateTime)
`;

  const migrated = await this.llm.complete(prompt);

  // Validate result
  await this._validate(JSON.parse(migrated), toVersion);

  return JSON.parse(migrated);
}
```

**Benefits**:
- ✅ Handles complex transformations
- ✅ Works for major version jumps
- ✅ Preserves semantic meaning

---

## Examples

### Example 1: Todo List Evolution

#### Version 0.0.0 (Legacy - No Version)

```json
[
  {
    "@context": { "@vocab": "urn:solid:" },
    "@id": "#this",
    "@type": "Tracker",
    "title": "My Todo List",
    "taskCount": 2,
    "completedCount": 1
  },
  {
    "@context": { "@vocab": "urn:solid:" },
    "@id": "#1234",
    "@type": "Task",
    "title": "Buy milk",
    "completed": false,
    "created": "2026-01-06T10:00:00Z"
  }
]
```

#### Version 0.0.1 (Explicit Version)

```json
[
  {
    "@context": {
      "@vocab": "urn:solid:",
      "schema": "https://schema.org/"
    },
    "@id": "#this",
    "@type": "Tracker",
    "schemaVersion": "0.0.1",
    "title": "My Todo List",
    "taskCount": 2,
    "completedCount": 1,
    "mainEntityOfPage": {
      "@id": "",
      "@type": "DigitalDocument",
      "schemaVersion": "0.0.1"
    }
  },
  {
    "@context": { "@vocab": "urn:solid:" },
    "@id": "#1234",
    "@type": "Task",
    "title": "Buy milk",
    "completed": false,
    "created": "2026-01-06T10:00:00Z"
  }
]
```

**Changes**:
- ✅ Added `schemaVersion: "0.0.1"`
- ✅ Added `schema` to context
- ✅ Added `mainEntityOfPage` with document metadata
- ✅ Tasks unchanged (backward compatible)

#### Version 0.1.0 (Schema.org Vocabulary - Future)

```json
[
  {
    "@context": "https://schema.org/",
    "@id": "#this",
    "@type": "DigitalDocument",
    "schemaVersion": "0.1.0",
    "name": "My Todo List",
    "about": "Todo list using schema.org vocabulary",
    "mainEntity": {
      "@type": "ItemList",
      "numberOfItems": 2
    },
    "mainEntityOfPage": {
      "@id": "",
      "@type": "DigitalDocument",
      "schemaVersion": "0.1.0"
    }
  },
  {
    "@context": "https://schema.org/",
    "@id": "#1234",
    "@type": "Action",
    "name": "Buy milk",
    "actionStatus": "PotentialActionStatus",
    "startTime": {
      "@type": "DateTime",
      "@value": "2026-01-06T10:00:00Z"
    }
  }
]
```

**Changes**:
- `@context` → schema.org only
- `Task` → `Action` (schema.org type)
- `title` → `name` (schema.org property)
- `completed: true/false` → `actionStatus: "CompletedActionStatus" | "PotentialActionStatus"`
- `created` → `startTime` with typed literal

### Example 2: Mixed Versions in One File

**Scenario**: User has old tasks (0.0.0) and adds new task (0.0.1).

```json
[
  {
    "@context": {
      "@vocab": "urn:solid:",
      "schema": "https://schema.org/"
    },
    "@id": "#this",
    "@type": "Tracker",
    "schemaVersion": "0.0.1",
    "mainEntityOfPage": { "@id": "", "@type": "DigitalDocument", "schemaVersion": "0.0.1" }
  },
  {
    "@context": { "@vocab": "urn:solid:" },
    "@id": "#old-task",
    "@type": "Task",
    "title": "Old task",
    "completed": true
  },
  {
    "@context": { "@vocab": "urn:solid:" },
    "@id": "#new-task",
    "@type": "Task",
    "title": "New task",
    "completed": false
  }
]
```

**Note**: Only Tracker has version. Tasks inherit the schema version from Tracker.

---

## Future Evolution

### Version 0.1.x Roadmap

**Goals**:
1. Use standard vocabularies (schema.org)
2. Better RDF alignment
3. Typed literals for dates
4. Clearer semantics

**Design Principles**:
1. **Research first** - Survey schema.org, Activity Streams, other vocabularies
2. **Document mappings** - Create clear 0.0.x → 0.1.x mapping table
3. **Write JSON Schema** - Formal schema definition
4. **Test with validators** - Ensure RDF validity
5. **Pilot with small dataset** - Test migration before committing

### Version 1.0.0 Criteria

Before declaring 1.0.0:
- [ ] Schema is stable (no breaking changes planned)
- [ ] Widely tested in production
- [ ] Multiple apps can read/write the format
- [ ] Documentation complete
- [ ] JSON Schema published
- [ ] Migration tools available
- [ ] Community feedback incorporated

### Progressive Enhancement Path

```
v0.0.0: Plain JSON-LD (legacy, unversioned)
  ↓
v0.0.1: + Explicit versioning
  ↓
v0.1.0: + schema.org vocabulary
  ↓
v0.2.0: + JSON Schema validation
  ↓
v0.3.0: + Auto-migration (LLM-assisted)
  ↓
v1.0.0: Stable release
  ↓
v2.0.0: Full RDF interop (SPARQL, inference, etc.)
```

---

## Best Practices

### DO ✅

1. **Always include version in Tracker** when writing
2. **Default to 0.0.0** when no version present
3. **Log version on load** for debugging
4. **Document version changes** in schema files
5. **Test migration paths** before releasing new versions
6. **Preserve old versions** during updates (unless auto-upgrade)
7. **Use `@id: ""`** for document metadata (portable)
8. **Separate concerns**: data metadata (Tracker) vs. document metadata (mainEntityOfPage)

### DON'T ❌

1. **Don't force migration** - let users choose when to upgrade
2. **Don't break backward compat** within same MAJOR version
3. **Don't hardcode URLs** - use relative `@id: ""`
4. **Don't version every item** - version at container level (Tracker)
5. **Don't guess at schemas** - research standard vocabularies first
6. **Don't skip documentation** - future you needs to know what 0.0.1 meant
7. **Don't use custom properties** when standard ones exist
8. **Don't change version without changing format**

---

## Troubleshooting

### Problem: Version detected as 0.0.0 but should be 0.0.1

**Cause**: Tracker doesn't have `schemaVersion` field.

**Solution**:
```javascript
// Check if Tracker has version
const tracker = todos.find(t => t['@type'] === 'Tracker');
console.log('Tracker version:', tracker.schemaVersion);

// If missing, trigger a save to add it
await data.saveTodos(todos);
```

### Problem: Mixed contexts causing errors

**Cause**: Some items use `urn:solid:`, others use `schema.org`.

**Solution**: This is valid JSON-LD! Each item can have its own context. No action needed.

### Problem: mainEntityOfPage @id not resolving

**Cause**: File served without base URL.

**Solution**: Ensure file is served via HTTP(S), not from filesystem. Or explicitly set base:

```json
{
  "@context": [
    { "@base": "https://melvincarvalho.com/public/todo/todo.json" },
    { "@vocab": "urn:solid:" }
  ]
}
```

### Problem: Can't query by version in SPARQL

**Cause**: `schema:schemaVersion` not in all RDF stores by default.

**Solution**: Load schema.org vocabulary into your RDF store first.

---

## References

### Standards

- [Schema.org - schemaVersion](https://schema.org/schemaVersion)
- [JSON-LD 1.1 Specification](https://www.w3.org/TR/json-ld11/)
- [Semantic Versioning 2.0.0](https://semver.org/)

### Historical Context

- [W3C Linked Data Mailing List (2013) - Data Format Version Discussion](https://lists.w3.org/Archives/Public/public-lod/)
- [ADMS (Asset Description Metadata Schema)](https://semiceu.github.io/ADMS/)
- [PAV Ontology (Provenance, Authoring, Versioning)](http://purl.org/pav/)

### Related Work

- [Solid Protocol](https://solidproject.org/TR/protocol)
- [Building Solid Apps Recipe](./building-solid-apps-recipe.md)
- [JSON Schema](https://json-schema.org/)

---

## Summary

### Key Takeaways

1. **Use `schema:schemaVersion`** - Standard, well-defined, widely understood
2. **Version at container level** - Tracker has version, tasks inherit
3. **Default to 0.0.0** for legacy data - Explicit versioning from 0.0.1 onward
4. **Read both formats** - Never break backward compatibility
5. **Write current version** - Always use latest stable version when saving
6. **Document metadata separately** - Use `mainEntityOfPage` with `@id: ""`
7. **Plan evolution carefully** - Research, document, test before major changes
8. **Let users control migration** - Feature flags for auto-upgrade

### The Versioning Workflow

```
1. Read data → Detect version (default 0.0.0)
2. Parse using version-specific logic
3. User interacts with data
4. Save data → Add version metadata (0.0.1)
5. Future: New version released (0.1.0)
6. Read both 0.0.x and 0.1.x
7. Write new items as 0.1.x
8. Optional: Auto-migrate 0.0.x → 0.1.x
```

**Result**: Smooth evolution without breaking changes! 🎯

---

*Last Updated: 2026-01-06*
*Version: 0.0.1*
*Author: Melvin Carvalho (https://melvincarvalho.com/#me)*
*License: CC0 1.0 Universal (Public Domain)*
