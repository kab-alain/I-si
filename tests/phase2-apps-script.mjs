import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

let secret;
let reads = 0;
const context = vm.createContext({
  PropertiesService: {getScriptProperties: () => ({getProperty: () => secret})},
  ContentService: {MimeType:{JSON:'JSON'}, createTextOutput: value => ({value, setMimeType() {}})},
});
vm.runInContext(readFileSync('google-apps-script/Code.gs','utf8'),context);
context.getStats = () => { reads++; return {total: 0}; };
const result = output => JSON.parse(output.value);
const post = key => result(context.doPost({postData:{contents:JSON.stringify({action:'getStats',secret:key})}}));
assert.ok(result(context.doGet()).error);
assert.ok(post(undefined).error);
secret = randomBytes(32).toString('hex');
assert.ok(post('invalid').error);
assert.equal(reads,0);
assert.deepEqual(post(secret),{total:0});
assert.equal(reads,1);
console.log('Apps Script adapter passed: GET, unconfigured and invalid requests denied; authenticated statistics read accepted.');
