<a name="1.5.1"></a>
# [1.5.1](https://github.com/ts-stack/markdown/releases/tag/1.5.1) (2026-12-23)

### Bug Fixes

- **Security:** Fixed ReDoS (CWE-1333) backtracking in `BlockLexer` (`heading`, `fences`, and `fences` embedded in `paragraph`) and `InlineLexer` (`_href` in `link`, and `code`). Added single-pass `execFences()` and `execCode()` methods to avoid quadratic backtracking on long fence and backtick runs. Reported by F1Security Team HLML (@HLMLSAMDO).

<a name="1.5.0"></a>
## [1.5.0](https://github.com/ts-stack/markdown/releases/tag/1.5.0) (2023-08-24)

### Features

- Now `Marked.parse` merges options ([#28](https://github.com/ts-stack/markdown/issues/28)):

```ts
import { Marked, MarkedOptions } from '@ts-stack/markdown';

const options: MarkedOptions = { sanitize: true };
console.log(Marked.parse('some string', options)); // work with v1.5 (fail with v1.4 and earlier)
```

<a name="1.4.0"></a>
## [1.4.0](https://github.com/ts-stack/markdown/releases/tag/1.4.0) (2021-03-29)

### Features

- Allow multiple words on gfm code ([#20](https://github.com/ts-stack/markdown/pull/20)).

<a name="1.3.0"></a>
## [1.3.0](https://github.com/ts-stack/markdown/releases/tag/1.3.0) (2020-10-07)

### Features

- Added support for Angular Package Format. With this feature you can use this library both on the frontend and on the backend, and on the frontend the webpack can choose the most suitable package for a specific client.
