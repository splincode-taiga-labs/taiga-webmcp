#!/usr/bin/env bash
# Compile and execute the packed library outside the development workspace.
set -euo pipefail

cd "$(dirname "$0")/.."
consumer="$(mktemp -d)"
trap 'rm -rf "$consumer"' EXIT

angular="$(node -p "require('./package.json').dependencies['@angular/core']")"
typescript="$(node -p "require('./package.json').devDependencies.typescript")"
rxjs="$(node -p "require('./package.json').dependencies.rxjs")"
tslib="$(node -p "require('./package.json').dependencies.tslib")"

npm pack --pack-destination "$consumer" ./dist/webmcp
cd "$consumer"
npm init -y >/dev/null
npm install --no-audit --no-fund ./*.tgz \
  "@angular/core@$angular" "@angular/compiler@$angular" \
  "@angular/compiler-cli@$angular" "typescript@$typescript" "rxjs@$rxjs" "tslib@$tslib"

cat > tsconfig.json <<'EOF'
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "strict": true,
    "skipLibCheck": true,
    "outDir": "./out",
    "types": []
  },
  "angularCompilerOptions": {
    "strictTemplates": true
  },
  "files": ["app.ts"]
}
EOF

cat > app.ts <<'EOF'
import {type ApplicationConfig, Component, provideExperimentalWebMcpTools, signal} from '@angular/core';
import {tuiWebMcpFilterTool} from '@taiga-ui-labs/webmcp';

const query = signal('');

export const appConfig: ApplicationConfig = {
  providers: [
    provideExperimentalWebMcpTools([
      tuiWebMcpFilterTool({
        name: 'filter',
        description: 'Filter records.',
        setQuery: (value, signal) => {
          signal?.throwIfAborted();
          query.set(value);
        },
      }),
    ]),
  ],
};

@Component({selector: 'app-root', template: '{{ query() }}'})
export class App {
  protected readonly query = query;
}
EOF

./node_modules/.bin/ngc -p tsconfig.json

node --input-type=module <<'EOF'
import assert from 'node:assert/strict';
import {tuiWebMcpFilterTool, tuiWebMcpReadTool} from '@taiga-ui-labs/webmcp';

let query = '';
const filter = tuiWebMcpFilterTool({
  name: 'filter',
  description: 'Filter records.',
  setQuery: (value) => { query = value; },
});
const read = tuiWebMcpReadTool({
  name: 'read',
  description: 'Read the filter.',
  read: () => ({query}),
});

assert.equal((await filter.execute({query: 'Ada'})).isError, undefined);
assert.equal((await read.execute()).content[0].text, '{"query":"Ada"}');
assert.equal((await filter.execute({query: 42})).isError, true);
assert.equal(query, 'Ada');

const asyncFilter = tuiWebMcpFilterTool({
  name: 'asyncFilter',
  description: 'Filter records asynchronously.',
  setQuery: async (value) => {
    await Promise.resolve();
    query = value;
  },
});
assert.equal((await asyncFilter.execute({query: 'Grace'})).isError, undefined);
assert.equal(query, 'Grace');

const canceled = new AbortController();
canceled.abort();
assert.equal((await asyncFilter.execute({query: 'Ada'}, {signal: canceled.signal})).isError, true);
assert.equal(query, 'Grace');
EOF
