// Jest's DOM project (the page editor's web view code): what a web view has and jsdom lacks.
const { TextDecoder, TextEncoder } = require('node:util');

globalThis.TextEncoder ??= TextEncoder;
globalThis.TextDecoder ??= TextDecoder;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
