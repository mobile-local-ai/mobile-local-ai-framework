import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { startAppServerAfterBrowser } from '../src/runtime-launch.js';

test('starts App Server only after internalbrowser returns successfully', () => {
  const browser = new EventEmitter();
  const events = [];
  startAppServerAfterBrowser(browser, {
    startAppServer: () => events.push('app-server'),
    onFailure: (error) => events.push(`failure:${error.message}`),
  });
  assert.deepEqual(events, []);
  browser.emit('close', 0);
  assert.deepEqual(events, ['app-server']);
});

test('does not start App Server when internalbrowser fails', () => {
  const browser = new EventEmitter();
  const events = [];
  startAppServerAfterBrowser(browser, {
    startAppServer: () => events.push('app-server'),
    onFailure: (error) => events.push(`failure:${error.code}`),
  });
  browser.emit('error', Object.assign(new Error('missing command'), { code: 'ENOENT' }));
  browser.emit('close', -2);
  assert.deepEqual(events, ['failure:ENOENT']);
});
