# Local development

The first implemented operation creates a private session in PostgreSQL. Its OpenAPI 3.1 description is in [the session contract](../contracts/openapi.json). Swift, Kotlin and TypeScript wire types are generated from the same schema. The web submitter keeps the original command and operation ID when the service cannot confirm acceptance.

## Run the contract checks

Use Node 24.11.1 and PostgreSQL 18.3. Run the following from the repository root.

```sh
npm ci
npm run check:contracts
npm run typecheck
npm run test:local
```

The local test runner starts a password-protected disposable PostgreSQL cluster on loopback and shuts it down after the suite. Put the PostgreSQL tools on PATH or set `PG_BIN` to their bin directory. On Windows, for example, set `$env:PG_BIN = 'C:/Program Files/PostgreSQL/18/bin'` in PowerShell. CI can instead set `BLINDSIDE_TEST_DATABASE_URL` for an isolated database and run `npm test`.

For native interoperability, set `KOTLIN_HOME` to Kotlin 2.2.20 and `JAVA_HOME` to JDK 21. Run `node scripts/kotlin-contract.mjs`, then `node scripts/check-native.mjs`. With Swift available, compile and check both codecs together.

```sh
swiftc clients/apple/*.swift tests/native/main.swift -o .local/contract-test/swift-roundtrip
node scripts/check-native.mjs .local/contract-test/swift-roundtrip
```

Run `npm run generate` after a wire schema change and commit the generated types. An incompatible required field or clock representation requires a new schema version and an explicit upgrade path. The v1 reader rejects other versions and callers retain their original draft.
