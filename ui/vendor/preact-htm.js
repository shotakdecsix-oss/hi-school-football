// Preact・hooks・htm をまとめて読み込む入口（ビルドなし）。使い方は README.md。
import { h, render, Component, createContext, Fragment } from './preact.module.js';
import htm from './htm.module.js';

export const html = htm.bind(h);
export { h, render, Component, createContext, Fragment };
export { useState, useEffect, useLayoutEffect, useMemo, useCallback, useRef, useReducer, useContext, useErrorBoundary } from './hooks.module.js';
